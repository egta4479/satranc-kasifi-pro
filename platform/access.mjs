// Account family is fixed at registration. School roles remain separate, authoritative memberships.
export const modeOfRole=role=>role==='Oyuncu'?'student':role==='Veli'?'parent':['Öğretmen','Yönetici'].includes(role)?'staff':null
export const roleAllowed=(mode,role)=>!!mode&&mode===modeOfRole(role)
export function modeForRegistration(admission){
 if(admission?.op==='create')return {mode:'staff',createSchool:true}
 if(admission?.op==='join')return {mode:modeOfRole(admission.expectedRole),createSchool:false}
 return {mode:'student',createSchool:false}
}
export async function pinMode(db,uid,mode,createSchool=false){
 if(!['student','parent','staff'].includes(mode))throw Error('Geçersiz hesap türü.')
 await db.stmt('INSERT INTO account_modes(account,mode,create_school) VALUES(?,?,?) ON CONFLICT(account) DO NOTHING').run(uid,mode,Number(createSchool&&mode==='staff'))
}
export async function access(db,uid){
 if(!uid)return {mode:null,canCreate:false}
 const {stmt}=db
 let row=await stmt('SELECT mode,create_school FROM account_modes WHERE account=?').get(uid)
 if(!row){
  const account=await stmt('SELECT id FROM accounts WHERE id=?').get(uid)
  if(!account)return {mode:null,canCreate:false}
  const roles=(await stmt('SELECT data FROM members WHERE k=?').all(uid)).map(x=>JSON.parse(x.data).role)
  // Least privilege for ambiguous legacy accounts. No old membership or progress is deleted.
  // Unlinked historical accounts lack role provenance: default student, not staff.
  const mode=roles.includes('Oyuncu')?'student':roles.includes('Veli')?'parent':roles.some(r=>modeOfRole(r)==='staff')?'staff':'student'
  await pinMode(db,uid,mode,mode==='staff'&&roles.includes('Yönetici'))
  row=await stmt('SELECT mode,create_school FROM account_modes WHERE account=?').get(uid)
 }
 let canCreate= row.mode==='staff'&&!!row.create_school
 if(row.mode==='staff'&&!canCreate){
  canCreate=(await stmt('SELECT data FROM members WHERE k=?').all(uid)).some(x=>JSON.parse(x.data).role==='Yönetici')
 }
 return {mode:row.mode,canCreate}
}
export async function setupAccess(db){
 await db.exec(`CREATE TABLE IF NOT EXISTS account_modes(
 account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 mode TEXT NOT NULL CHECK(mode IN ('student','parent','staff')),
 create_school INTEGER NOT NULL CHECK(create_school IN (0,1))
 );`)
 // Pin every preexisting account before service startup, including accounts with no current school.
 await db.tx(async()=>{
  for(const {id} of await db.stmt('SELECT id FROM accounts WHERE id NOT IN (SELECT account FROM account_modes)').all())await access(db,id)
  await db.stmt("DELETE FROM sessions WHERE account IN (SELECT account FROM account_modes WHERE mode='parent')").run()
 })
}
