// Run in mobile/ with Node 24, Java 21, Android SDK and your own upload key.
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
const env=process.env,code=Number(env.ANDROID_VERSION_CODE),version=env.ANDROID_VERSION_NAME||'2.4.0'
if(!Number.isSafeInteger(code)||code<1||code>2100000000||!/^\d+\.\d+\.\d+$/.test(version))throw Error('ANDROID_VERSION_CODE ve ANDROID_VERSION_NAME gerekli.')
for(const k of ['SCHOOL_ORIGIN','ANDROID_KEYSTORE','ANDROID_KEY_ALIAS','ANDROID_STORE_PASSWORD'])if(!env[k])throw Error(k+' gerekli.')
const key=resolve(env.ANDROID_KEYSTORE);if(!existsSync(key))throw Error('Android upload anahtarı bulunamadı.')
const sdk=env.ANDROID_HOME||env.ANDROID_SDK_ROOT
if(!sdk||!existsSync(resolve(sdk,'platforms/android-36/android.jar')))throw Error('Android SDK 36 gerekli.')
const run=(file,args,opts={})=>execFileSync(file,args,{stdio:'inherit',...opts})
run(process.execPath,['prepare.mjs',env.SCHOOL_ORIGIN,'android'])
const vars='android/variables.gradle',v=readFileSync(vars,'utf8')
for(const k of ['compileSdkVersion','targetSdkVersion'])if(!new RegExp(k+'\\s*=\\s*36\\b').test(v))throw Error('Capacitor Android SDK 36 hedefi doğrulanamadı: '+k)
const app='android/app/build.gradle',a=readFileSync(app,'utf8')
if(!/versionCode\s+\d+/.test(a)||!/versionName\s+["'][^"']+["']/.test(a))throw Error('Gradle sürüm alanları bulunamadı.')
writeFileSync(app,a.replace(/versionCode\s+\d+/, 'versionCode '+code).replace(/versionName\s+["'][^"']+["']/, 'versionName "'+version+'"'))
if(process.platform==='win32')run('cmd.exe',['/d','/s','/c','gradlew.bat bundleRelease --no-daemon'],{cwd:'android'})
else run('sh',['gradlew','bundleRelease','--no-daemon'],{cwd:'android'})
const source='android/app/build/outputs/bundle/release/app-release.aab',out='release/satranc-kasifi-pro-'+version+'.aab'
mkdirSync('release',{recursive:true});copyFileSync(source,out)
run('jarsigner',['-keystore',key,'-storepass:env','ANDROID_STORE_PASSWORD',...(env.ANDROID_KEY_PASSWORD?['-keypass:env','ANDROID_KEY_PASSWORD']:[]),out,env.ANDROID_KEY_ALIAS])
run('jarsigner',['-verify',out])
console.log('İmzalı Android App Bundle: '+out)
