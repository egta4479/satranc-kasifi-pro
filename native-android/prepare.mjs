import {fileURLToPath} from 'node:url'
import {configureLanSecurity,readLanCA} from '../mobile/lan-security.mjs'
const root=fileURLToPath(new URL('.',import.meta.url))
const origin=process.env.SCHOOL_ORIGIN
if(!origin)throw Error('SCHOOL_ORIGIN HTTPS adresini belirtin.')
const url=new URL(origin)
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Yalnız HTTPS sunucu kökü kullanın.')
const ca=process.env.KASIF_LAN_CA?readLanCA(process.env.KASIF_LAN_CA,origin):null
configureLanSecurity(root,ca)
console.log('Native derleme hazır:',url.origin,ca?'LAN CA: '+ca.fingerprint:'Sistem CA')
