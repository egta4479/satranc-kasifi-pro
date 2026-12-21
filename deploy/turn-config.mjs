import {randomBytes} from 'node:crypto'
import {isIP} from 'node:net'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
export function turnConfig(host,ip,cert){
 if(typeof host!=='string'||!(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)))throw Error('TURN için ayrı bir DNS adı girin.')
 if(isIP(ip)!==4)throw Error('Sunucuya atanmış genel IPv4 adresi gerekli.')
 const [a,b]=ip.split('.').map(Number)
 if(a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a>=224)throw Error('Özel, yerel veya ayrılmış IPv4 kullanmayın.')
 if(typeof cert!=='string'||!cert.startsWith('/')||/[\r\n\x00$"'#]/.test(cert))throw Error('Sertifika klasörü mutlak Linux yolu olmalı.')
 return {TURN_HOST:host.toLowerCase(),TURN_PUBLIC_IP:ip,TURN_CERT_DIR:resolve(cert),CHAT_TURN_SECRET:randomBytes(36).toString('hex')}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const v=turnConfig(...process.argv.slice(2));writeFileSync('.env.turn',Object.entries(v).map(([k,x])=>k+'='+x).join('\n')+'\n',{flag:'wx',mode:0o600});console.log('.env.turn hazır. Sertifika, DNS ve güvenlik duvarı ayarlarını doğrulayın.')
}
