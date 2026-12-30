// Render the existing licensed SVGs at APK build time, preserving the original files
// and licenses alongside the display bitmaps. No network or new artwork required.
import {PIECE_THEMES,PIECE_CODES,pieceFilename} from '../platform/piece-theme-model.mjs'
import {mkdirSync,copyFileSync,writeFileSync,readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {flattenSahne,validatePiecePng} from './piece-render.mjs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
const root=fileURLToPath(new URL('../',import.meta.url))
const dest=join(root,'native-android/app/src/main/assets/piece-themes')
mkdirSync(dest,{recursive:true})
const temporary=mkdtempSync(join(tmpdir(),'kasif-piece-'))
try{
for(const theme of PIECE_THEMES.filter(t=>t.id!=='classic')){
 const output=join(dest,theme.id),source=join(root,'public/piece-assets',theme.id)
 mkdirSync(output,{recursive:true})
 copyFileSync(join(source,theme.licenseFile),join(output,theme.licenseFile))
 for(const code of PIECE_CODES){
  const name=pieceFilename(theme.id,code),original=join(source,name),png=join(output,code+'.png')
  copyFileSync(original,join(output,name))
  // Keep the bundled SVG byte-for-byte identical; only use the expanded
  // temporary SVG for producing Android's bitmap.
  const renderSource=theme.id==='sahne'?join(temporary,code+'.svg'):original
  if(theme.id==='sahne')writeFileSync(renderSource,flattenSahne(readFileSync(original,'utf8')))
  execFileSync(process.env.INKSCAPE||'inkscape',[renderSource,'--export-type=png','--export-width=384','--export-height=384','--export-filename='+png],{stdio:'pipe'})
  const data=readFileSync(png)
  validatePiecePng(data,theme.id,code)
 }
}
}finally{rmSync(temporary,{recursive:true,force:true})}
writeFileSync(join(dest,'catalog.json'),JSON.stringify(PIECE_THEMES))
console.log('Native taş setleri: 5 tema, 48 PNG, özgün SVG ve lisanslar hazır.')
