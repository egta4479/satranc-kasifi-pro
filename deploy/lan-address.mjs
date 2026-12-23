import {isIP} from 'node:net'
import {networkInterfaces} from 'node:os'
export function isPrivateIPv4(ip){
 if(typeof ip!=='string'||isIP(ip)!==4)return false
 const [a,b]=ip.split('.').map(Number)
 return a===10||a===192&&b===168||a===172&&b>=16&&b<=31
}
export function lanOrigin(ip){
 if(!isPrivateIPv4(ip))throw Error('Yalnızca özel ağ IPv4 adresi kullanılabilir (192.168.x.x, 10.x.x.x, 172.16–31.x.x).')
 return 'https://'+ip+':8443'
}
export function validateLanOrigin(origin){
 const u=new URL(origin)
 if(u.protocol!=='https:'||u.port!=='8443'||u.href!==u.origin+'/'||u.username||u.password||!isPrivateIPv4(u.hostname))throw Error('Yerel test adresi https://ÖZEL_IPV4:8443 olmalı.')
 return u
}
export function lanInterfaces(interfaces=networkInterfaces()){
 return Object.entries(interfaces).flatMap(([name,rows])=>(rows||[]).filter(r=>!r.internal&&isPrivateIPv4(r.address)).map(r=>({name,ip:r.address})))
}
