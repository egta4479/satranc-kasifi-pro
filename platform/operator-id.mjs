// Run only on the trusted server console, after registering the intended operator account.
import {database} from './database.mjs'
import {access} from './access.mjs'
const handle=String(process.argv[2]||'').trim().toLowerCase()
if(!/^[a-z0-9._-]{4,32}$/.test(handle))throw Error('Kullanım: npm run pro:operator-id -- kullaniciadi')
const db=await database(process.env.DATABASE_URL||'school-data/kasif.sqlite')
try {
 const row=await db.stmt('SELECT id FROM accounts WHERE handle=?').get(handle)
 if(!row)throw Error('Hesap bulunamadı.')
 if((await access(db,row.id)).mode!=='staff')throw Error('Platform yöneticisi için ayrı kurum hesabı gereklidir.')
 console.log('PRO_ADMIN_ACCOUNT_ID='+row.id)
}finally{await db.close()}
