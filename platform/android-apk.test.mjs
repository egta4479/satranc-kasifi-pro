import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,copyFileSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

test('Android debug and release package orchestration, signing order, validation and output paths',async t=>{
 const root=mkdtempSync(join(tmpdir(),'kasif-android-')),mobile=join(root,'mobile'),sdk=join(root,'sdk')
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const put=(file,data='stub')=>{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data)}
 put(join(root,'package.json'),'{"version":"2.4.1"}')
 mkdirSync(mobile);copyFileSync('mobile/android-build.mjs',join(mobile,'android-build.mjs'));copyFileSync('mobile/lan-security.mjs',join(mobile,'lan-security.mjs'));mkdirSync(join(root,'deploy'));copyFileSync('deploy/lan-address.mjs',join(root,'deploy/lan-address.mjs'))
 put(join(sdk,'platforms/android-36/android.jar'))
 put(join(sdk,'build-tools/36.0.0/lib/apksigner.jar'))
 put(join(sdk,'build-tools/36.0.0',process.platform==='win32'?'zipalign.exe':'zipalign'))
 put(join(root,'upload.jks'))
 put(join(mobile,'android/variables.gradle'),'compileSdkVersion = 36\ntargetSdkVersion = 36')
 put(join(mobile,'android/app/build.gradle'),'versionCode 1\nversionName "1.0"')
 const env={SCHOOL_ORIGIN:'https://school.example.org',ANDROID_HOME:sdk,ANDROID_VERSION_CODE:'19'}
 const {buildAndroid,androidOptions}=await import(pathToFileURL(join(mobile,'android-build.mjs')))
 assert.throws(()=>androidOptions({env:{...env,SCHOOL_ORIGIN:'http://192.168.1.1'}}),/HTTPS/)
 assert.throws(()=>androidOptions({env,release:true}),/KEYSTORE/)
 assert.throws(()=>androidOptions({env:{...env,ANDROID_VERSION_CODE:'0'}}),/VERSION/)
 const calls=[]
 function run(file,args){
  calls.push({file,args})
  const task=args.join(' ')
  const dir=join(mobile,'android/app/build/outputs')
  if(task.includes('assembleDebug'))put(join(dir,'apk/debug/app-debug.apk'),'debug')
  if(task.includes('assembleRelease')){put(join(dir,'apk/release/app-release-unsigned.apk'),'unsigned');put(join(dir,'bundle/release/app-release.aab'),'bundle')}
  if(file.endsWith('zipalign')||file.endsWith('zipalign.exe'))put(args.at(-1),'aligned')
  if(file==='java'&&args.includes('sign'))put(args[args.indexOf('--out')+1],'signed')
 }
 const [debug]=buildAndroid({env,run});assert.match(debug,/-test\.apk$/);assert.equal(readFileSync(debug,'utf8'),'debug')
 assert.ok(calls.some(c=>c.args.includes('verify')))
 const lanCA=resolve('platform/fixtures/lan-test-ca.crt')
 const [lan]=buildAndroid({env,origin:'https://192.168.1.4:8443',lanCA,run});assert.match(lan,/-lan-test\.apk$/)
 const lanManifest=join(mobile,'android/app/src/debug/AndroidManifest.xml');assert.ok(existsSync(lanManifest))
 assert.throws(()=>androidOptions({env,origin:'https://192.168.1.4:8443',release:true,lanCA}),/yalnızca test/)
 calls.length=0
 const signingEnv={...env,ANDROID_KEYSTORE:join(root,'upload.jks'),ANDROID_KEY_ALIAS:'key',ANDROID_STORE_PASSWORD:'never-in-command',ANDROID_KEY_PASSWORD:'also-secret'}
 const [aab,apk]=buildAndroid({release:true,env:signingEnv,run})
 assert.equal(existsSync(lanManifest),false);assert.match(aab,/\.aab$/);assert.match(apk,/\.apk$/);assert.equal(readFileSync(apk,'utf8'),'signed')
 const alignment=calls.findIndex(c=>c.file.includes('zipalign')),signing=calls.findIndex(c=>c.file==='java'&&c.args.includes('sign')),verify=calls.findIndex(c=>c.file==='java'&&c.args.includes('verify'))
 assert.ok(alignment>=0&&alignment<signing&&signing<verify)
 assert.ok(calls[signing].args.includes('env:ANDROID_STORE_PASSWORD'));assert.ok(!JSON.stringify(calls).includes('never-in-command'))
 assert.match(readFileSync(join(mobile,'android/app/build.gradle'),'utf8'),/versionCode 19/)
 assert.throws(()=>buildAndroid({release:true,env:{...signingEnv,ANDROID_VERSION_NAME:'2.4.2'},run(file,args){run(file,args);if(file==='java'&&args.includes('verify'))throw Error('signature rejected')}}),/signature rejected/)
 assert.ok(!existsSync(join(mobile,'release/satranc-kasifi-pro-2.4.2.apk')))
})
