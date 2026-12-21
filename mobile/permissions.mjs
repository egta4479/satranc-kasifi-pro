// Idempotent additions to the generated Capacitor projects. No background capture permissions.
export function androidPermissions(xml){
 if(!/<manifest\b/.test(xml)||!xml.includes('</manifest>'))throw Error('AndroidManifest.xml beklenen yapıda değil.')
 for(const name of ['android.permission.CAMERA','android.permission.RECORD_AUDIO','android.permission.MODIFY_AUDIO_SETTINGS']){
  if(!xml.includes('android:name="'+name+'"'))xml=xml.replace('</manifest>','    <uses-permission android:name="'+name+'" />\n</manifest>')
 }
 return xml
}
export function iosPermissions(xml){
 if(!xml.includes('</dict>')||!xml.includes('</plist>'))throw Error('Info.plist beklenen yapıda değil.')
 const values={NSCameraUsageDescription:'Yalnız sizin başlattığınız görüntülü görüşmede kamera kullanılır.',NSMicrophoneUsageDescription:'Sesli mesaj ve sizin katıldığınız görüşmeler için mikrofon kullanılır.'}
 for(const [key,value] of Object.entries(values)){
  if(!xml.includes('<key>'+key+'</key>')){const end=xml.lastIndexOf('</dict>');xml=xml.slice(0,end)+'\t<key>'+key+'</key>\n\t<string>'+value+'</string>\n'+xml.slice(end)}
 }
 return xml
}
