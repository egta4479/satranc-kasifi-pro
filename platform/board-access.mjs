export function moveText(m){
 if(!m)return ''
 const names={k:'şah',q:'vezir',r:'kale',b:'fil',n:'at',p:'piyon'}
 return (m.color==='w'?'Beyaz':'Siyah')+' '+names[m.piece]+', '+m.from+' karesinden '+m.to+' karesine'+(m.captured?', taş aldı':'')+(m.promotion?', '+names[m.promotion]+' oldu':'')+(/[+#]$/.test(m.san||'')?(m.san.endsWith('#')?', şah mat':', şah çekti'):'')+'.'
}
export function squareIndex(i,key){
 if(key==='ArrowLeft')return i%8?i-1:i
 if(key==='ArrowRight')return i%8<7?i+1:i
 if(key==='ArrowUp')return Math.max(i%8,i-8)
 if(key==='ArrowDown')return Math.min(56+i%8,i+8)
 return i
}
export const speechAvailable=()=>typeof globalThis.speechSynthesis!=='undefined'&&typeof globalThis.SpeechSynthesisUtterance==='function'
export function speakMove(text){
 if(!text||!speechAvailable())return false
 try{const u=new SpeechSynthesisUtterance(text);u.lang='tr-TR';const v=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('tr'));if(!v)return false;u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u);return true}catch{return false}
}
const KEY='kasif-device-board-access'
export function readBoardAccess(){
 try{const x=JSON.parse(localStorage.getItem(KEY));return {contrast:x?.contrast===true,large:x?.large===true}}catch{return {contrast:false,large:false}}
}
export function applyBoardAccess(x=readBoardAccess()){
 document.documentElement.dataset.boardContrast=x.contrast?'yes':'no'
 document.documentElement.dataset.boardLarge=x.large?'yes':'no'
 try{localStorage.setItem(KEY,JSON.stringify(x))}catch{}
}
