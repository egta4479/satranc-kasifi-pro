// Account modes are retained for backward compatibility and legacy operator credentials.
// Every active ordinary account plays; management comes exclusively from community membership.
export const modeOfRole=role=>role==='Oyuncu'?'student':role==='Veli'?'parent':['Öğretmen','Yönetici'].includes(role)?'staff':null
export const isPlayerMode=mode=>mode==='student'||mode==='staff'
export const roleAllowed=(mode,role)=>isPlayerMode(mode)&&['Oyuncu','Öğretmen','Yönetici'].includes(role)
export const legacyRoleAllowed=(mode,role)=>!!mode&&mode===modeOfRole(role)
export function modeForRegistration(admission){
 return {mode:'student',createSchool:true}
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
 const operator=row.mode==='staff'&&(uid===process.env.PRO_ADMIN_ACCOUNT_ID||!!await stmt('SELECT account FROM dedicated_operators WHERE account=?').get(uid))
 return {mode:row.mode,canCreate:isPlayerMode(row.mode)&&!operator,accountType:operator?'operator':isPlayerMode(row.mode)?'player':'archived'}
}
export async function setupAccess(db){
 await db.exec(`CREATE TABLE IF NOT EXISTS account_modes(
 account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 mode TEXT NOT NULL CHECK(mode IN ('student','parent','staff')),
 create_school INTEGER NOT NULL CHECK(create_school IN (0,1))
 );
 CREATE TABLE IF NOT EXISTS dedicated_operators(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE);`)
 // Pin every preexisting account before service startup, including accounts with no current school.
 await db.tx(async()=>{
  for(const {id} of await db.stmt('SELECT id FROM accounts WHERE id NOT IN (SELECT account FROM account_modes)').all())await access(db,id)
  await db.stmt("DELETE FROM sessions WHERE account IN (SELECT account FROM account_modes WHERE mode='parent')").run()
 })
}

// One-time archive of memberships that were already unauthorized under the old account-family rules.
// Preserve their original JSON and all other records; never silently grant access during migration.
export async function migrateCommunities(db){
 await db.exec(`CREATE TABLE IF NOT EXISTS community_migrations(id TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS community_membership_archive(school TEXT NOT NULL,account TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(school,account));`)
 await db.tx(async()=>{
  const inserted=await db.stmt("INSERT INTO community_migrations(id) VALUES(?) ON CONFLICT(id) DO NOTHING").run('unified-v3')
  if(!inserted.changes)return
  for(const row of await db.stmt('SELECT m.school,m.k,m.data,a.mode FROM members m LEFT JOIN account_modes a ON a.account=m.k').all()){
   const role=JSON.parse(row.data).role
   if(role==='Veli'||legacyRoleAllowed(row.mode,role))continue
   await db.stmt('INSERT INTO community_membership_archive VALUES(?,?,?) ON CONFLICT(school,account) DO NOTHING').run(row.school,row.k,row.data)
   await db.stmt('DELETE FROM members WHERE school=? AND k=?').run(row.school,row.k)
  }
 })
}
