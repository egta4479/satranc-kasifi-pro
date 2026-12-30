// Render the existing licensed SVGs at APK build time, preserving the original files
// and licenses alongside the display bitmaps. No network or new artwork required.
import {PIECE_THEMES,PIECE_CODES,pieceFilename} from '../platform/piece-theme-model.mjs'
import {mkdirSync,copyFileSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
const root=fileURLToPath(new URL('../',import.meta.url))
const dest=join(root,'native-android/app/src/main/assets/piece-themes')
mkdirSync(dest,{recursive:true})
for(const theme of PIECE_THEMES.filter(t=>t.id!=='classic')){
 const output=join(dest,theme.id),source=join(root,'public/piece-assets',theme.id)
 mkdirSync(output,{recursive:true})
 copyFileSync(join(source,theme.licenseFile),join(output,theme.licenseFile))
 for(const code of PIECE_CODES){
  const name=pieceFilename(theme.id,code),original=join(source,name),png=join(output,code+'.png')
  copyFileSync(original,join(output,name))
  execFileSync(process.env.INKSCAPE||'inkscape',[original,'--export-type=png','--export-width=384','--export-height=384','--export-filename='+png],{stdio:'pipe'})
  const data=readFileSync(png)
  if(data.length<100||data.readUInt32BE(16)!==384||data.readUInt32BE(20)!==384)throw Error('Geçersiz taş görseli: '+theme.id+'/'+code)
 }
}
writeFileSync(join(dest,'catalog.json'),JSON.stringify(PIECE_THEMES))
console.log('Native taş setleri: 5 tema, 48 PNG, özgün SVG ve lisanslar hazır.')
