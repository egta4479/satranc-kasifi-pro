import {useState,useEffect,useRef} from 'react'
import {Board} from './play.jsx'
import {remaining} from '../lib/clock.mjs'
const api=async body=>{const r=await fetch('/api/guest-league',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const x=await r.json();if(!r.ok)throw Error(x.error||'Lig bilgisi alınamadı.');return x.events}
const clock=t=>Math.floor(Math.max(0,Math.ceil(t/1000))/60)+':'+String(Math.max(0,Math.ceil(t/1000))%60).padStart(2,'0')
export function GuestLeague(){
 const [rows,R]=useState([]),[id,I]=useState(''),[err,E]=useState(''),[busy,B]=useState(false),[time,T]=useState(Date.now()),fresh=useRef(0),request=useRef(0),alive=useRef(true),inflight=useRef(false)
 useEffect(()=>{alive.current=true;async function load(){if(inflight.current)return;const n=++request.current;try{const result=await api({op:'list'});if(alive.current&&n===request.current){fresh.current=Date.now();R(result);E('')}}catch(e){if(alive.current&&n===request.current)E(e.message)}}
 load();const timer=setInterval(load,2500),ticker=setInterval(()=>T(Date.now()),500)
 return()=>{alive.current=false;clearInterval(timer);clearInterval(ticker)}},[])
 const selected=rows.find(x=>x.event===id),g=selected?.game
 async function act(op,extra={}){
  if(inflight.current||!g)return
  inflight.current=true;B(true);++request.current
  try{const data=await api({op,school:selected.school,event:id,round:selected.round,index:selected.index,game:g.id,previous:'',replay:g.replays,ply:g.moves.length,...extra});if(alive.current){R(data);fresh.current=Date.now();E('')}}catch(e){if(alive.current)E(e.message)}finally{inflight.current=false;if(alive.current)B(false)}
 }
 if(!rows.length&&!err)return null
 const clocks=g?.time?remaining(g,selected.now+Math.max(0,time-fresh.current)):null
 const can=g&&!g.result&&!g.bye&&!selected.closed&&!busy&&Date.now()-fresh.current<8000&&g.moves.length%2===(selected.side==='w'?0:1)
 return <section className="guest-leagues"><h2>Okullar arası çevrimiçi ligler</h2>{err&&<p role="alert">{err}</p>}
 {rows.map(e=><button key={e.event} className={'row '+(id===e.event?'on':'')} onClick={()=>I(e.event)}>{e.title} · {e.host}<small>{e.closed?'Tamamlandı':e.round?'Tur '+e.round+' / '+e.limit:'İlk tur bekleniyor'}</small></button>)}
 {selected&&<div><h3>{selected.title}</h3>{!g?<p>Ev sahibi yeni eşleşmeyi başlatınca masan görünecek.</p>:g.bye?<p>Bu tur bay geçtin.</p>:<><p role="status">{g.result?'Sonuç: '+g.result:can?'Sıra sende':'Rakibin hamlesi veya bağlantı bekleniyor.'}</p><p>Taşların: {selected.side==='w'?'Beyaz':'Siyah'}{clocks&&' · Beyaz '+clock(clocks[0])+' · Siyah '+clock(clocks[1])}</p><Board key={g.id} moves={g.moves} orientation={selected.side} canMove={!!can} onMove={m=>act('move',m)}/>{!g.result&&<button disabled={busy} onClick={()=>confirm('Bu maçı terk etmek istiyor musun?')&&act('resign')}>Maçı terk et</button>}</> }<button onClick={()=>I('')}>Masayı kapat</button></div>}
 <small>Bu müsabakalarda özel sohbet, kamera ve mikrofon kapalıdır. Hakemlik ev sahibi okula aittir.</small></section>
}
