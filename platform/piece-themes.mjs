import {PIECE_THEMES,PIECE_CODES,CLASSIC_GLYPHS,pieceUrl,validTheme} from './piece-theme-model.mjs'
let current='classic',logged=false,loading=null,revision=0,dialog
const guestKey='kasif-pro-guest-piece-theme'
const preloaded=new Map()
function apply(theme){
 current=validTheme(theme)?theme:'classic'
 document.documentElement.dataset.pieceTheme=current
}
function ready(theme){
 if(theme==='classic')return Promise.resolve()
 if(!preloaded.has(theme)){
  const p=Promise.all(PIECE_CODES.map(code=>new Promise((resolve,reject)=>{
   const img=new Image();img.onload=resolve;img.onerror=()=>reject(Error('Taş görselleri yüklenemedi.'));img.src=pieceUrl(theme,code)
  })))
  preloaded.set(theme,p);p.catch(()=>preloaded.delete(theme))
 }
 return preloaded.get(theme)
}
export function loadPieceTheme(){
 const seq=++revision
 loading=(async()=>{
  let theme='classic'
  try{
   const r=await fetch('/api/piece-theme',{cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error('Tema okunamadı')
   const data=await r.json()
   if(seq!==revision)return
   logged=!!data.logged
   theme=logged?data.theme:sessionStorage.getItem(guestKey)||'classic'
   if(!validTheme(theme))theme='classic'
   await ready(theme)
   if(seq===revision)apply(theme)
  }catch{if(seq===revision)apply('classic')}
 })()
 return loading
}
export async function savePieceTheme(theme){
 if(!validTheme(theme))throw Error('Geçersiz taş teması.')
 if(loading)await loading
 await ready(theme)
 if(logged){
  const r=await fetch('/api/piece-theme',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({theme})})
  const data=await r.json();if(!r.ok)throw Error(data.error||'Tema kaydedilemedi.')
 }else sessionStorage.setItem(guestKey,theme)
 apply(theme)
}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n}
export function openPieceThemes(){
 if(dialog?.open)return
 if(dialog)dialog.remove()
 dialog=el('dialog','kasif-piece-dialog')
 dialog.setAttribute('aria-labelledby','kasif-piece-title')
 const title=el('h2','','Taş teması');title.id='kasif-piece-title'
 const tip=el('p','','Temayı önizle. Beğenirsen kaydet; maç ve eğitim tahtalarına uygulanır.')
 const label=el('label','','Taş seti'),select=el('select')
 for(const theme of PIECE_THEMES){const o=el('option','',theme.name);o.value=theme.id;select.append(o)}
 select.value=current;label.append(select)
 const board=el('div','kasif-piece-preview');board.dataset.piecePreview='';board.dataset.pieceTheme='classic';board.setAttribute('aria-hidden','true')
 // Two full opposing ranks, with pawns on separate ranks for scale/context.
 const order=['R','N','B','Q','K','B','N','R']
 for(let i=0;i<32;i++){
  const row=Math.floor(i/8), col=i%8, side=row<2?'b':'w',type=row===1||row===2?'P':order[col],key=side+type
  const cell=el('div',(row+col)%2?'dark':'light'),piece=el('span','',CLASSIC_GLYPHS[key]);piece.dataset.kasifPiece=key;cell.append(piece);board.append(cell)
 }
 const info=el('p','kasif-piece-info'),status=el('p','kasif-piece-status');status.setAttribute('role','status')
 const credits=el('a','','Lisans ve tasarım bilgisi');credits.target='_blank';credits.rel='noopener noreferrer'
 const save=el('button','primary','Temayı kaydet'),close=el('button','','Vazgeç');save.type=close.type='button'
 const actions=el('div','kasif-piece-actions');actions.append(save,close)
 let previewSeq=0
 async function preview(){
  const seq=++previewSeq,theme=PIECE_THEMES.find(x=>x.id===select.value)||PIECE_THEMES[0]
  info.textContent=theme.description+(theme.author?' · '+theme.author:'')
  credits.hidden=!theme.licenseFile
  if(theme.licenseFile)credits.href='/piece-assets/'+theme.id+'/'+encodeURIComponent(theme.licenseFile)
  save.disabled=true;status.textContent='Önizleme hazırlanıyor…'
  try{await ready(theme.id);if(seq!==previewSeq)return;board.dataset.pieceTheme=theme.id;save.disabled=false;status.textContent=''}
  catch{if(seq===previewSeq){board.dataset.pieceTheme='classic';status.textContent='Görseller yüklenemedi; klasik set korunuyor.'}}
 }
 select.addEventListener('change',preview)
 save.addEventListener('click',async()=>{save.disabled=true;select.disabled=true;close.disabled=true;status.textContent='Kaydediliyor…';try{await savePieceTheme(select.value);dialog.close()}catch(e){status.textContent=e.message;save.disabled=false}finally{select.disabled=false;close.disabled=false}})
 close.addEventListener('click',()=>dialog.close())
 dialog.append(title,tip,label,board,info,credits,status,actions);document.body.append(dialog);dialog.showModal();preview()
}
if(typeof window!=='undefined'&&typeof document!=='undefined'){
 window.kasifPieceThemes={open:openPieceThemes,load:loadPieceTheme}
 loadPieceTheme()
}
