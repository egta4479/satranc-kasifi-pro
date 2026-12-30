import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {flattenSahne,validatePiecePng,pngCoverage} from './piece-render.mjs'
import {PIECE_CODES,pieceFilename} from '../platform/piece-theme-model.mjs'
const source=code=>readFileSync(new URL('../public/piece-assets/sahne/'+pieceFilename('sahne',code),import.meta.url),'utf8')

test('all twelve Sahne SVGs expand every use, including clip paths, without changing original geometry',()=>{
 for(const code of PIECE_CODES){
  const original=source(code),expanded=flattenSahne(original)
  assert.doesNotMatch(expanded,/<use\b/,code)
  const expected=[...original.matchAll(/<use\s+href="#([\w-]+)"([^<>]*?)\s*\/>/g)]
  for(const [,id,attrs] of expected){
   const path=[...original.matchAll(/<path\s+id="([\w-]+)"\s+d="([^"]+)"\s*\/>/g)].find(m=>m[1]===id)
   assert.ok(path,code)
   assert.ok(expanded.includes(`<path d="${path[2]}"${attrs}/>`),code)
  }
  assert.equal((expanded.match(/<clipPath\b/g)||[]).length,(original.match(/<clipPath\b/g)||[]).length)
 }
 assert.throws(()=>flattenSahne('<svg><use href="#missing"/></svg>'),/bilinmeyen/)
 assert.throws(()=>flattenSahne('<svg><path id="a" d="M0 0"/><use href="#a" transform="scale(2)"/></svg>'),/desteklenmeyen/)
})

test('renderer rejects missing Sahne bodies and accepts all expanded black/white pieces',()=>{
 const temp=mkdtempSync(join(tmpdir(),'kasif-render-test-'))
 try{
  const render=(svg,name)=>{
   const p=join(temp,name+'.svg'),png=join(temp,name+'.png');writeFileSync(p,svg)
   execFileSync(process.env.INKSCAPE||'inkscape',[p,'--export-type=png','--export-width=384','--export-height=384','--export-filename='+png],{stdio:'pipe'})
   return readFileSync(png)
  }
  const broken=render(source('bK').replace(/<use\b[^>]*\/>/g,''),'missing-body')
  assert.ok(pngCoverage(broken).opaque<.14)
  assert.throws(()=>validatePiecePng(broken,'sahne','bK'),/Taş gövdesi eksik/)
  for(const code of PIECE_CODES){
   const png=render(flattenSahne(source(code)),code)
   const c=validatePiecePng(png,'sahne',code)
   assert.ok(c.opaque>.20,code)
   if(code==='bP')assert.throws(()=>validatePiecePng(png,'sahne','wP'),/Taş gövdesi eksik/)
  }
  assert.throws(()=>pngCoverage(Buffer.from('not PNG')),/RGBA PNG/)
 }finally{rmSync(temp,{recursive:true,force:true})}
})
