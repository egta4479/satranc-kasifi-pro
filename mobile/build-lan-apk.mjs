import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildAndroid} from './android-build.mjs'
const file=name=>fileURLToPath(new URL('../.lan-test/'+name,import.meta.url))
try{buildAndroid({origin:readFileSync(file('origin.txt'),'utf8').trim(),lanCA:file('root.crt')})}
catch(e){console.error(e.code==='ENOENT'?'Önce node deploy/lan-start.mjs ile yerel HTTPS sunucusunu başlatın; sonra Android SDK ve mobil bağımlılıklarını kurun.':e.message);process.exitCode=1}
