import {useState,useEffect,useRef} from 'react'
import {moveText,speakMove,speechAvailable,readBoardAccess,applyBoardAccess,squareIndex} from './board-access.mjs'
export function BoardAppearance(){
 const [prefs,S]=useState(readBoardAccess)
 function change(key){const next={...prefs,[key]:!prefs[key]};S(next);applyBoardAccess(next)}
 return <div className="board-access-controls"><label><input type="checkbox" checked={prefs.large} onChange={()=>change('large')}/> Büyük taşlar</label><label><input type="checkbox" checked={prefs.contrast} onChange={()=>change('contrast')}/> Yüksek tahta kontrastı</label><small>Bu cihazdaki maç ve okul tahtalarına uygulanır.</small></div>
}
export function MoveAnnouncement({move,count}){
 const [enabled,S]=useState(false),[notice,setNotice]=useState(''),previous=useRef(count)
 const text=moveText(move)
 useEffect(()=>{if(enabled&&count===previous.current+1)speakMove(text);previous.current=count},[count,text,enabled])
 useEffect(()=>()=>{if(enabled&&speechAvailable())speechSynthesis.cancel()},[enabled])
 return <div className="board-announcement"><p role="status" aria-atomic="true">{text||'Henüz hamle yapılmadı.'}</p>{speechAvailable()&&<button type="button" aria-pressed={enabled} onClick={()=>{if(!enabled){if(!speakMove('Sesli hamle bildirimi açık.')){S(false);setNotice('Cihazında kullanılabilir Türkçe ses bulunamadı.');return}}else speechSynthesis.cancel();setNotice('');S(!enabled)}}>{enabled?'Sesli hamle: Açık':'Sesli hamle: Kapalı'}</button>}{notice&&<small role="status">{notice}</small>}{enabled&&<small>Türkçe ses kalitesi cihazdaki ses motoruna bağlıdır.</small>}</div>
}
export function boardKey(e,i,clear){
 if(e.key==='Escape'){e.preventDefault();clear?.();return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault();e.currentTarget.parentElement.children[squareIndex(i,e.key)]?.focus()
}
