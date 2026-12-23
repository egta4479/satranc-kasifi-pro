// A private, specific CA on the DEBUG variant only; never disable certificate validation.
import {X509Certificate} from 'node:crypto'
import {existsSync,readFileSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {validateLanOrigin} from '../deploy/lan-address.mjs'
const marker='<!-- kasif-generated-lan-test -->'
export function readLanCA(file,origin){
 const u=validateLanOrigin(origin),pem=readFileSync(file,'utf8').trim()
 if(!/^-----BEGIN CERTIFICATE-----[\r\n]+[a-zA-Z0-9+/=\r\n]+-----END CERTIFICATE-----$/.test(pem))throw Error('Yalnızca bir açık PEM kök sertifikası kullanın (özel anahtar değil).')
 const cert=new X509Certificate(pem)
 if(!cert.ca||!cert.verify(cert.publicKey)||Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<=Date.now())throw Error('Geçerli, kendinden imzalı kök CA gerekli.')
 return {origin:u.origin,host:u.hostname,pem:pem+'\n',fingerprint:cert.fingerprint256}
}
export function configureLanSecurity(android,ca){
 const debug=resolve(android,'app/src/debug'),manifest=resolve(debug,'AndroidManifest.xml'),xml=resolve(debug,'res/xml/kasif_lan_network.xml'),raw=resolve(debug,'res/raw/kasif_lan_ca.crt')
 const ours=existsSync(manifest)&&readFileSync(manifest,'utf8').includes(marker)
 if(!ca){if(ours)for(const file of [manifest,xml,raw])rmSync(file,{force:true});return}
 if(existsSync(manifest)&&!ours)throw Error('Mevcut özel debug manifesti korunuyor; LAN güvenlik ayarı otomatik eklenemedi.')
 // No changes to main/release manifest. Its trust remains the system default.
 const files=[
 [manifest,'<?xml version="1.0" encoding="utf-8"?>\n'+marker+'\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n <application android:networkSecurityConfig="@xml/kasif_lan_network" android:usesCleartextTraffic="false" />\n</manifest>\n'],
 [xml,'<?xml version="1.0" encoding="utf-8"?>\n<network-security-config>\n <base-config cleartextTrafficPermitted="false"><trust-anchors><certificates src="system"/></trust-anchors></base-config>\n <domain-config cleartextTrafficPermitted="false"><domain includeSubdomains="false">'+ca.host+'</domain><trust-anchors><certificates src="@raw/kasif_lan_ca"/></trust-anchors></domain-config>\n</network-security-config>\n'],
 [raw,ca.pem]]
 for(const [file,data] of files){mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data)}
}
