// Shared Android build configuration; never logs signing secrets.
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,copyFileSync,mkdirSync,mkdtempSync,rmSync,renameSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readLanCA,configureLanSecurity} from './lan-security.mjs'
const here=dirname(fileURLToPath(import.meta.url))
const project=JSON.parse(readFileSync(resolve(here,'../package.json'),'utf8'))

export function androidOptions({env=process.env,origin,release=false,lanCA}={}){
 const site=new URL(origin||env.SCHOOL_ORIGIN||'about:blank')
 if(site.protocol!=='https:'||site.username||site.password||site.href!==site.origin+'/')throw Error('Telefonun erişebildiği HTTPS kök sunucu adresi gerekli.')
 if(release&&lanCA)throw Error('Yerel CA yalnızca test APK’sında kullanılabilir.')
 const ca=lanCA?readLanCA(resolve(lanCA),site.origin):null
 const version=env.ANDROID_VERSION_NAME||project.version,code=Number(env.ANDROID_VERSION_CODE??(release?NaN:1))
 if(!Number.isSafeInteger(code)||code<1||code>2100000000||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Geçerli ANDROID_VERSION_CODE ve ANDROID_VERSION_NAME gerekli.')
 const sdk=env.ANDROID_HOME||env.ANDROID_SDK_ROOT
 if(!sdk||!existsSync(resolve(sdk,'platforms/android-36/android.jar')))throw Error('Android SDK 36 gerekli. ANDROID_HOME veya ANDROID_SDK_ROOT ayarlayın.')
 const tools=resolve(sdk,'build-tools/36.0.0'),signer=resolve(tools,'lib/apksigner.jar'),align=resolve(tools,process.platform==='win32'?'zipalign.exe':'zipalign')
 if(!existsSync(signer)||!existsSync(align))throw Error('Android Build Tools 36.0.0 gerekli.')
 let key
 if(release){
  for(const k of ['ANDROID_KEYSTORE','ANDROID_KEY_ALIAS','ANDROID_STORE_PASSWORD'])if(!env[k])throw Error(k+' gerekli.')
  key=resolve(env.ANDROID_KEYSTORE);if(!existsSync(key))throw Error('Android upload anahtarı bulunamadı.')
 }
 return {ca,origin:site.origin,version,code,sdk,signer,align,key,env:{...env,SCHOOL_ORIGIN:site.origin,ANDROID_HOME:sdk}}
}

export function apkSigningArgs(o,source,out){
 return ['-jar',o.signer,'sign','--ks',o.key,'--ks-key-alias',o.env.ANDROID_KEY_ALIAS,'--ks-pass','env:ANDROID_STORE_PASSWORD','--key-pass','env:'+ (o.env.ANDROID_KEY_PASSWORD?'ANDROID_KEY_PASSWORD':'ANDROID_STORE_PASSWORD'),'--out',out,source]
}
export function buildAndroid({release=false,origin,lanCA,env=process.env,run=execFileSync}={}){
 const o=androidOptions({release,origin,lanCA,env})
 const execute=(file,args,opts={})=>run(file,args,{cwd:here,env:o.env,stdio:'inherit',...opts})
 execute(process.execPath,['prepare.mjs',o.origin,'android'])
 configureLanSecurity(resolve(here,'android'),o.ca)
 const v=readFileSync(resolve(here,'android/variables.gradle'),'utf8')
 for(const k of ['compileSdkVersion','targetSdkVersion'])if(!new RegExp(k+'\\s*=\\s*36\\b').test(v))throw Error('Capacitor Android SDK 36 hedefi doğrulanamadı: '+k)
 const app=resolve(here,'android/app/build.gradle'),a=readFileSync(app,'utf8')
 if(!/versionCode\s+\d+/.test(a)||!/versionName\s+["'][^"']+["']/.test(a))throw Error('Gradle sürüm alanları bulunamadı.')
 writeFileSync(app,a.replace(/versionCode\s+\d+/,'versionCode '+o.code).replace(/versionName\s+["'][^"']+["']/,'versionName "'+o.version+'"'))
 const tasks=release?['bundleRelease','assembleRelease']:['assembleDebug'],cwd=resolve(here,'android')
 if(process.platform==='win32')execute('cmd.exe',['/d','/s','/c','gradlew.bat '+tasks.join(' ')+' --no-daemon'],{cwd})
 else execute('sh',['gradlew',...tasks,'--no-daemon'],{cwd})
 const destination=resolve(here,'release'),base='satranc-kasifi-pro-'+o.version,outputs=resolve(cwd,'app/build/outputs')
 mkdirSync(destination,{recursive:true})
 const stage=mkdtempSync(resolve(destination,'.build-')),files=[]
 try{
  if(release){
   const aab=resolve(stage,base+'.aab'),apk=resolve(stage,base+'.apk'),aligned=resolve(stage,'aligned.apk')
   copyFileSync(resolve(outputs,'bundle/release/app-release.aab'),aab)
   execute('jarsigner',['-keystore',o.key,'-storepass:env','ANDROID_STORE_PASSWORD',...(o.env.ANDROID_KEY_PASSWORD?['-keypass:env','ANDROID_KEY_PASSWORD']:[]),aab,o.env.ANDROID_KEY_ALIAS])
   execute('jarsigner',['-verify',aab])
   execute(o.align,['-P','16','-f','4',resolve(outputs,'apk/release/app-release-unsigned.apk'),aligned])
   execute('java',apkSigningArgs(o,aligned,apk))
   execute('java',['-jar',o.signer,'verify','--verbose',apk])
   files.push(aab,apk)
  }else{
   const apk=resolve(stage,base+(o.ca?'-lan-test.apk':'-test.apk'))
   copyFileSync(resolve(outputs,'apk/debug/app-debug.apk'),apk)
   execute('java',['-jar',o.signer,'verify','--verbose',apk])
   files.push(apk)
  }
  const result=files.map(file=>{const output=resolve(destination,file.split(/[\\/]/).at(-1));renameSync(file,output);return output})
  for(const output of result)console.log('Android paketi hazır: '+output)
  return result
 }finally{rmSync(stage,{recursive:true,force:true})}
}
