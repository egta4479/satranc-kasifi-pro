import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {isPrivateIPv4,lanOrigin,validateLanOrigin,lanInterfaces} from '../deploy/lan-address.mjs'
import {readLanCA,configureLanSecurity} from '../mobile/lan-security.mjs'

test('LAN uses explicitly selected private IPv4, HTTPS and isolated Docker ports',()=>{
 for(const ip of ['192.168.1.8','10.1.2.3','172.16.2.3','172.31.2.3'])assert.equal(isPrivateIPv4(ip),true)
 for(const ip of ['8.8.8.8','127.0.0.1','169.254.1.1','172.15.2.3','172.32.1.1','0.0.0.0','::1','192.168.001.1','192.168.1.2\n'])assert.throws(()=>lanOrigin(ip))
 assert.equal(lanOrigin('192.168.1.8'),'https://192.168.1.8:8443')
 for(const url of ['https://school.example.com:8443','http://192.168.1.8:8443','https://192.168.1.8:443','https://192.168.1.8:8443/login','https://x@192.168.1.8:8443'])assert.throws(()=>validateLanOrigin(url))
 assert.deepEqual(lanInterfaces({WiFi:[{address:'192.168.1.8',internal:false}],Loopback:[{address:'127.0.0.1',internal:true}]}),[{name:'WiFi',ip:'192.168.1.8'}])
 const compose=readFileSync('compose.lan.yaml','utf8'),caddy=readFileSync('deploy/Caddyfile.lan','utf8'),script=readFileSync('deploy/lan-start.mjs','utf8')
 assert.match(compose,/ports: !reset \[\]/);assert.match(compose,/LAN_IP[^\n]+:8443:8443\/tcp/);assert.match(compose,/LAN_IP[^\n]+:3479:3478\/tcp/)
 assert.match(compose,/--allowed-peer-ip=172\.29\.254\.2/);assert.match(compose,/--denied-peer-ip=0\.0\.0\.0-255\.255\.255\.255/)
 assert.match(caddy,/tls internal/);assert.match(caddy,/default_sni \{\$LAN_IP\}/);assert.match(script,/satranc-kasifi-lan/);assert.match(script,/get\(origin\+'\/health\/ready',\{ca,/)
 assert.doesNotMatch(script,/rejectUnauthorized\s*:\s*false/)
})
test('LAN root is restricted to debug source set and exact private IP; normal build clears generated trust',t=>{
 const root=mkdtempSync(join(tmpdir(),'kasif-lan-test-'));t.after(()=>rmSync(root,{recursive:true,force:true}))
 const fixture='platform/fixtures/lan-test-ca.crt',origin=lanOrigin('192.168.1.8')
 const ca=readLanCA(fixture,origin)
 assert.equal(ca.host,'192.168.1.8')
 assert.throws(()=>readLanCA(fixture,'https://example.org:8443'))
 const wrong=join(root,'wrong.crt');writeFileSync(wrong,readFileSync(fixture,'utf8')+'\n-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----')
 assert.throws(()=>readLanCA(wrong,origin))
 configureLanSecurity(root,ca)
 const debug=join(root,'app/src/debug'),manifest=join(debug,'AndroidManifest.xml'),xml=join(debug,'res/xml/kasif_lan_network.xml'),pem=join(debug,'res/raw/kasif_lan_ca.crt')
 assert.match(readFileSync(manifest,'utf8'),/networkSecurityConfig="@xml\/kasif_lan_network"/)
 assert.match(readFileSync(xml,'utf8'),/<domain includeSubdomains="false">192\.168\.1\.8<\/domain>/)
 assert.doesNotMatch(readFileSync(xml,'utf8'),/cleartextTrafficPermitted="true"|src="user"/)
 assert.equal(readFileSync(pem,'utf8'),ca.pem)
 assert.equal(existsSync(join(root,'app/src/main/AndroidManifest.xml')),false)
 configureLanSecurity(root,null)
 for(const file of [manifest,xml,pem])assert.equal(existsSync(file),false)
 writeFileSync(manifest,'<manifest/>')
 assert.throws(()=>configureLanSecurity(root,ca),/korunuyor/)
 configureLanSecurity(root,null);assert.equal(readFileSync(manifest,'utf8'),'<manifest/>')
})
