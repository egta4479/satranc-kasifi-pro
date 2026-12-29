import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'

test('Live call is a separate first panel, with labelled remote and self media and explicit consent',async()=>{
 const result=await build({stdin:{contents:`
 import {renderToStaticMarkup} from 'react-dom/server'
 import {Game} from './platform/play.jsx'
 const user=(alias)=>({id:alias,alias,rating:1500})
 const base={id:'test',side:'w',control:'free',rated:false,white:user('Beyaz'),black:user('Siyah'),now:Date.now(),moves:[],messages:[],time:null,result:'',communication:{allowed:{basic:true,preset:true,text:true,audio:true,video:true,media:{audio:true,video:true}},relay:true,messages:[],call:null}}
 export function render(overrides={},call=null,allowed=base.communication.allowed,relay=true){
  const game={...base,...overrides,communication:{...base.communication,call,allowed,relay}}
  return renderToStaticMarkup(<Game game={game} act={()=>{}} busy={false} onBack={()=>{}}/>)
 }
 `,loader:'jsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom/server','react/jsx-runtime']})
 const mod={exports:{}}
 new Function('require','module','exports',result.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
 const {render}=mod.exports,ready=render()
 const live=ready.indexOf('class="match-live-panel"'),actions=ready.indexOf('Maç işlemleri'),chat=ready.indexOf('class="match-chat"')
 assert.ok(live>=0&&live<actions&&actions<chat)
 assert.equal((ready.match(/class="match-live-panel"/g)||[]).length,1)
 assert.match(ready,/Sesli görüşme<\/button>/)
 assert.match(ready,/Görüntülü görüşme<\/button>/)
 assert.match(ready,/Mesaj yaz…/)
 const ringing={id:'call',kind:'video',caller:'theirs',status:'ringing'}
 const ring=render({},ringing)
 assert.match(ring,/Kabul et ve kamerayı aç/);assert.match(ring,/kameran ve mikrofonun açılır/);assert.match(ring,/Reddet/);assert.doesNotMatch(ring,/<video/);assert.match(ring,/Zil sesini etkinleştir/)
 const accepted=render({},{...ringing,status:'accepted'})
 assert.match(accepted,/class="chat-video " hidden=""/);assert.doesNotMatch(accepted,/Zil sesini etkinleştir/)
 assert.match(accepted,/class="chat-remote"><video[^>]*aria-label="Rakibin görüşme akışı"/)
 assert.match(accepted,/class="chat-self"><video[^>]*muted[^>]*aria-label="Kendi kameram"/)
 assert.ok(accepted.indexOf('class="chat-remote"')<accepted.indexOf('class="chat-self"'))
 assert.match(accepted,/>Rakip<\/span>/);assert.match(accepted,/>Sen<\/span>/)
 assert.doesNotMatch(accepted,/Mikrofon ve kamerayla bağlan/);assert.match(accepted,/Görüşme bu cihazda başlatılmadı veya kabul edilmedi/);assert.match(accepted,/Görüşmeyi bitir/)
 const audioRing=render({},{...ringing,kind:'audio'});assert.match(audioRing,/Kabul et ve mikrofonu aç/);assert.doesNotMatch(audioRing,/kamerayı aç/)
 const audio=render({},{...ringing,kind:'audio',status:'accepted'})
 assert.match(audio,/chat-video audio-only/);assert.doesNotMatch(audio,/Mikrofonla bağlan/);assert.doesNotMatch(audio,/Mikrofon ve kamerayla bağlan/)
 const blocked=render({},null,{basic:true,media:{audio:false,video:false},audio:false,video:false})
 assert.match(blocked,/Görüşme izni kapalı/);assert.match(blocked,/<button disabled="">[^<]*<svg/)
 assert.doesNotMatch(render({result:'1-0'}),/class="match-live-panel"/)
 const css=readFileSync('platform/play.css','utf8')
 assert.match(css,/\.chat-self\{position:absolute;top:10px;right:10px;width:32%/)
 assert.match(css,/\.chat-video\[hidden\]\{display:none\}/)
 assert.match(css,/\.chat-video\.audio-only \.chat-self\{display:none\}/)
})
