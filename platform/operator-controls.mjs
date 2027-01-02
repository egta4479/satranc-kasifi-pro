import {setupCenter} from './operator-center.mjs'
import {randomUUID} from 'node:crypto'
import {ProError} from './progress-pro.mjs'
export async function setupOperatorControls(db){
 await db.exec(`CREATE TABLE IF NOT EXISTS platform_account_holds(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,stamp BIGINT NOT NULL,reason TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS platform_operator_audit(id TEXT PRIMARY KEY,actor TEXT REFERENCES accounts(id) ON DELETE SET NULL,target TEXT REFERENCES accounts(id) ON DELETE SET NULL,action TEXT NOT NULL,reason TEXT NOT NULL,stamp BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS platform_operator_audit_stamp ON platform_operator_audit(stamp);`)
 await setupCenter(db)
}
export const suspensionReasons=['safety','abuse','security','support']
export async function suspended(db,uid){
 return !!(uid&&await db.stmt('SELECT account FROM platform_account_holds WHERE account=?').get(uid))
}
// The account row also serializes login/session issuance against suspension on Postgres.
export async function accountControl(db,actor,{handle,action,reason}){
 if(!['suspend','restore','revokeSessions'].includes(action)||!suspensionReasons.includes(reason)||typeof handle!=='string'||!/^[a-z0-9._-]{4,32}$/.test(handle))throw new ProError('İşlem veya gerekçe geçersiz.')
 const {stmt,tx}=db
 return tx(async()=>{
  const target=await stmt('SELECT id FROM accounts WHERE handle=?'+(db.postgres?' FOR UPDATE':'')).get(handle)
  if(!target)throw new ProError('Hesap bulunamadı.',404)
  if(target.id===actor||target.id===process.env.PRO_ADMIN_ACCOUNT_ID)throw new ProError('Platform yöneticisinin kendi hesabına bu işlem uygulanamaz.',403)
  const now=Date.now()
  if(action==='suspend'){
   await stmt('INSERT INTO platform_account_holds(account,stamp,reason) VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET stamp=excluded.stamp,reason=excluded.reason').run(target.id,now,reason)
   await stmt('DELETE FROM play_queue WHERE account=?').run(target.id)
   await stmt('DELETE FROM play_invites WHERE sender=? OR target=?').run(target.id,target.id)
   await stmt('DELETE FROM chat_calls WHERE game IN (SELECT id FROM play_games WHERE white=? OR black=?)').run(target.id,target.id)
  }
  if(action==='restore')await stmt('DELETE FROM platform_account_holds WHERE account=?').run(target.id)
  if(action!=='restore')await stmt('DELETE FROM sessions WHERE account=?').run(target.id)
  await stmt('INSERT INTO platform_operator_audit(id,actor,target,action,reason,stamp) VALUES(?,?,?,?,?,?)').run(randomUUID(),actor,target.id,action,reason,now)
  return {ok:true,revokedAccount:action==='restore'?null:target.id}
 })
}
