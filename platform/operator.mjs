import {issue} from './license.mjs'
import {ProError,uuid} from './progress-pro.mjs'
import {access} from './access.mjs'
export const isOperator=uid=>typeof uid==='string'&&uuid.test(process.env.PRO_ADMIN_ACCOUNT_ID||'')&&uid===process.env.PRO_ADMIN_ACCOUNT_ID
export async function operatorAction(db,uid,a){
 if(!isOperator(uid)||(await access(db,uid)).mode!=='staff')throw new ProError('Platform yöneticisi yetkisi gerekli.',403)
 const {stmt}=db
 if(a.op==='overview'){
  const counts={}
  for(const table of ['accounts','schools','kids','events','pro_learning'])counts[table]=Number((await stmt('SELECT COUNT(*) AS n FROM '+table).get()).n)
  const schools=await stmt('SELECT s.id,s.name,l.plan,l.expires,l.seats FROM schools s LEFT JOIN licenses l ON l.school=s.id ORDER BY s.name LIMIT 200').all()
  return {counts,schools,licenseConfigured:typeof process.env.LICENSE_KEY==='string'&&process.env.LICENSE_KEY.length>=32}
 }
 if(a.op==='issue'){
  if(typeof a.school!=='string'||!uuid.test(a.school)||!(await stmt('SELECT id FROM schools WHERE id=?').get(a.school)))throw new ProError('Okul seçiniz.')
  const seats=Number(a.seats)
  if(!Number.isSafeInteger(seats)||seats<1||seats>10000||!['Okul','Kulüp'].includes(a.plan)||!/^\d{4}-\d{2}-\d{2}$/.test(a.expires)||!(Date.parse(a.expires+'T23:59:59+03:00')>Date.now()))throw new ProError('Kontenjan, plan veya geçerlilik tarihi hatalı.')
  if(!process.env.LICENSE_KEY||process.env.LICENSE_KEY.length<32)throw new ProError('Sunucuda lisans anahtarı yapılandırılmamış.')
  return {code:issue(a.school,seats,a.expires,a.plan)}
 }
 throw new ProError('Geçersiz işlem.')
}
