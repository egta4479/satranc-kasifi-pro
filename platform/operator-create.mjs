// Execute through the private, interactive server console, not in CI or a public log.
import {database} from './database.mjs'
import {provisionOperator} from './operator-provision.mjs'
if(!process.stdout.isTTY||!process.stdin.isTTY)throw Error('Güvenlik için özel etkileşimli terminal kullanın (docker exec -it).')
if(process.argv.length!==3)throw Error('Kullanım: npm run pro:operator-create -- kullaniciadi')
const db=await database(process.env.DATABASE_URL||'school-data/kasif.sqlite')
try{
 const result=await provisionOperator(db,process.argv[2])
 console.log('Kullanıcı adı: '+result.handle)
 console.log('Parola (yalnız bu kez): '+result.password)
 console.log('Kurtarma kodu (yalnız bu kez): '+result.recovery)
 console.log('PRO_ADMIN_ACCOUNT_ID='+result.id)
 console.log('Parola ve kurtarma kodunu güvenli biçimde saklayın, paylaşmayın. Yalnız ID değerini sunucunun özel .env dosyasına ekleyin.')
}finally{await db.close()}
