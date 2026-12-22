import {spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
const n=Number(process.argv[2]||240)
if(!Number.isInteger(n)||n<20||n>1000||n%2)throw Error('20–1000 arasında çift kullanıcı sayısı girin.')
const base=['compose','-p','kasif-load-'+randomBytes(6).toString('hex'),'-f','compose.load.yaml']
function run(...args){
 const r=spawnSync('docker',[...base,...args],{stdio:'inherit',env:{...process.env,LOAD_USERS:String(n)}})
 if(r.error||r.status)throw r.error||Error('Docker yük testi başarısız.')
}
try{run('up','-d','--wait','db','redis');run('run','--rm','--build','runner')}finally{run('down','-v')}
