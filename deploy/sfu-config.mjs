import {randomBytes} from 'node:crypto'
import {resolve} from 'node:path'
import {readOrCreate,productionOrigin} from './docker-start.mjs'
import {createClassSfu} from '../platform/class-sfu.mjs'
const host=new URL(productionOrigin('https://'+(process.argv[2]||''))).hostname
readOrCreate(resolve('.env.sfu'),{CLASS_SFU_HOST:host,CLASS_SFU_KEY:'kasif'+randomBytes(12).toString('hex'),CLASS_SFU_SECRET:randomBytes(36).toString('hex')},v=>{
 if(v.CLASS_SFU_HOST!==host||!/^kasif[a-f0-9]{24}$/.test(v.CLASS_SFU_KEY)||!/^[a-f0-9]{72}$/.test(v.CLASS_SFU_SECRET))throw Error('SFU ayarları uyuşmuyor; mevcut dosya korunuyor.')
 createClassSfu({...v,CLASS_SFU_URL:'wss://'+host,CLASS_SFU_API:'http://livekit:7880'})
})
console.log('SFU ayarları hazır. DNS ve 7881/TCP, 7882/UDP erişimini doğrulayın.')
