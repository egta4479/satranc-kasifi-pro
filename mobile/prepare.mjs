import { existsSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import {androidPermissions,iosPermissions} from './permissions.mjs'
const require = createRequire(import.meta.url)
const site = new URL(process.env.SCHOOL_ORIGIN || process.argv[2] || 'about:blank')
if (site.protocol !== 'https:' || site.username || site.password || site.href !== site.origin + '/')
  throw Error('Okul sunucusunun HTTPS kök adresini girin.')
const config = {
  appId: process.env.APP_ID || 'org.satranckasifi.pro',
  appName: 'Satranç Kaşifi Pro',
  webDir: 'www',
  server: { url: site.origin, cleartext: false, errorPath: 'index.html' },
  android: { allowMixedContent: false },
  ios: { contentInset: 'always' },
}
writeFileSync('capacitor.config.json', JSON.stringify(config, null, 2))
function cap(...args) {
  execFileSync(process.execPath, [require.resolve('@capacitor/cli/bin/capacitor'), ...args], {
    stdio: 'inherit',
  })
}
const target=process.argv[3]||'all'
if(!['android','ios','all'].includes(target))throw Error('Hedef android, ios veya all olmalı.')
for (const os of target==='all'?['android','ios']:[target]) {
  if (!existsSync(os)) cap('add', os)
  cap('sync', os)
  const file=os==='android'?'android/app/src/main/AndroidManifest.xml':'ios/App/App/Info.plist'
  writeFileSync(file,(os==='android'?androidPermissions:iosPermissions)(readFileSync(file,'utf8')))
}
