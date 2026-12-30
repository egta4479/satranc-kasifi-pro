import {BoardAppearance,MoveAnnouncement,boardKey} from './board-access.jsx'
import {useState,useEffect,useRef,useCallback,useMemo} from 'react'
import {ArrowLeft,ArrowRight,Users,Zap,Bot,Tablet,Trophy,Clock,History,ShieldCheck,UserPlus,Copy,Flag,RefreshCw,Download,Settings,Check,ChevronsUpDown} from 'lucide-react'
import {Chess} from '../lib/chess.mjs'
import {controls} from '../lib/play-rules.mjs'
import {remaining} from '../lib/clock.mjs'
import {Analysis} from './tools.jsx'
import {MatchChat,MatchLiveCall,ChannelSettings} from './communication.jsx'
import {MatchMessageNotice,OtherMatchCall} from './message-notice.jsx'
import {activeGames,canStart,ownTurn} from './active-games.mjs'
const labels=Object.fromEntries(controls.map(x=>[x.id,x.label]))
const pieces='♔♕♖♗♘♙♚♛♜♝♞♟'
const types=['şah','vezir','kale','fil','at','piyon']
const typeIndex=t=>'kqrbnp'.indexOf(t)
const formatTime=t=>Math.floor(Math.ceil(t/1000)/60)+':'+String(Math.ceil(t/1000)%60).padStart(2,'0')
const scoreText=(result,side)=>result==='½'?'Beraberlik':result===(side==='w'?'1-0':'0-1')?'Kazandın!':'Maç tamamlandı'
const makeChess=moves=>{const c=new Chess();for(const m of moves)c.move(m);return c}
async function api(op){
 const r=await fetch('/api/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(op)})
 const data=await r.json();if(!r.ok)throw Error(data.error||'Oyun sunucusuna ulaşılamadı.');return data
}
export function Board({moves,orientation='w',canMove,onMove}){
 const c=useMemo(()=>makeChess(moves),[moves.join(' ')]),[sel,S]=useState(''),[promo,P]=useState('q'),[flip,F]=useState(false)
 useEffect(()=>S(''),[moves.length,canMove])
 const cells=c.board().flat().map((x,i)=>({x,key:'abcdefgh'[i%8]+(8-Math.floor(i/8))}))
 if((orientation==='b')!==flip)cells.reverse()
 const legal=sel&&canMove?c.moves({square:sel,verbose:true}).map(x=>x.to):[]
 const last=c.history({verbose:true}).at(-1)
 return <><div className="play-board" role="group" aria-label="Satranç tahtası">{cells.map(({x,key},i)=><button type="button" key={key} aria-label={key+(x?' '+(x.color==='w'?'beyaz':'siyah')+' '+types[typeIndex(x.type)]:' boş')+(legal.includes(key)?' · yasal hedef':'')} aria-pressed={key===sel} className={(('abcdefgh'.indexOf(key[0])+Number(key[1]))%2?'dark':'light')+(key===sel?' selected':legal.includes(key)?' destination':'')+((last?.from===key||last?.to===key)?' last':'')} onClick={()=>{if(!canMove)return;if(legal.includes(key)){onMove({from:sel,to:key,promotion:promo});S('')}else S(x?.color===c.turn()?key:'')}} onKeyDown={e=>boardKey(e,i,()=>S(''))}>
 {i%8===0&&<span className="play-rank">{key[1]}</span>}{i>=56&&<span className="play-file">{key[0]}</span>}{x&&<span className={'play-piece '+(x.color==='w'?'white':'black')} data-kasif-piece={x.color+x.type.toUpperCase()}>{pieces[typeIndex(x.type)+(x.color==='w'?0:6)]}</span>}{legal.includes(key)&&!x&&<span className="play-dot"/>}</button>)}</div>
 <MoveAnnouncement move={last} count={moves.length}/><details><summary>Tahta erişilebilirliği</summary><BoardAppearance/></details><div className="play-board-tools"><button type="button" onClick={()=>{F(!flip);S('')}}><ChevronsUpDown/> Tahtayı çevir</button>{canMove&&<label>Terfi<select value={promo} onChange={e=>P(e.target.value)}><option value="q">Vezir</option><option value="n">At</option><option value="r">Kale</option><option value="b">Fil</option></select></label>}</div></>
}
function exportPgn(g){
 const c=makeChess(g.moves);c.setHeader('White',g.white?.alias||'Beyaz');c.setHeader('Black',g.black?.alias||'Siyah');c.setHeader('Result',g.result==='½'?'1/2-1/2':g.result||'*')
 const u=URL.createObjectURL(new Blob([c.pgn()],{type:'application/x-chess-pgn;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='satranc-maci.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)
}
export function Game({game,act,busy,onBack}){
 const [clock,C]=useState(Date.now()),[analysis,A]=useState(false)
 const offset=useMemo(()=>game.now-Date.now(),[game.now])
 useEffect(()=>{C(Date.now());if(game.result||!game.time)return;const t=setInterval(()=>C(Date.now()),200);return()=>clearInterval(t)},[game.id,game.now,game.result])
 const time=remaining(game,clock+offset),turn=game.moves.length%2,can=!game.result&&!busy&&turn===(game.side==='w'?0:1)
 const move=a=>act({op:'move',game:game.id,ply:game.moves.length,...a})
 const op=(name,extra={})=>act({op:name,game:game.id,...extra})
 return <div className="play-game-layout"><section className="play-board-card"><div className="line"><button className="link" onClick={onBack}><ArrowLeft/> Oyun merkezine dön</button><span className="play-label">{labels[game.control]} · {game.rated?'Dereceli':'Dostluk maçı'}</span></div>
 <div className="play-player"><span className="play-avatar">♚</span><div className="grow"><b>{game.black.alias}</b><small>Siyah · {game.black.rating}</small></div>{time&&<strong className={turn===1&&!game.result?'play-clock running':'play-clock'}>{formatTime(time[1])}</strong>}</div>
 <p className="play-turn" role="status">{game.result?scoreText(game.result,game.side)+' · '+game.reason:can?'Sıra sende.':'Rakibin hamlesi bekleniyor.'}</p>
 <Board moves={game.moves} orientation={game.side} canMove={can} onMove={move}/>
 <div className="play-player"><span className="play-avatar">♔</span><div className="grow"><b>{game.white.alias}</b><small>Beyaz · {game.white.rating}</small></div>{time&&<strong className={turn===0&&!game.result?'play-clock running':'play-clock'}>{formatTime(time[0])}</strong>}</div>
 </section><div className="play-game-side"><MatchLiveCall game={game}/><section><h2>{game.result?'Maç sonucu':'Maç işlemleri'}</h2><p>Sen {game.side==='w'?'beyaz':'siyah'} taşlarla oynuyorsun.</p>{game.result?<><div className="play-result"><strong>{game.result}</strong><p>{game.reason}</p>{game.ratingChange&&<small>Derece değişimi: {game.ratingChange[game.side==='w'?0:1]>0?'+':''}{game.ratingChange[game.side==='w'?0:1]}</small>}</div><div className="play-actions"><button className="primary" disabled={busy} onClick={()=>op('rematch',{control:game.control})}>Rövanş iste</button><button onClick={()=>exportPgn(game)}><Download/> PGN indir</button><button disabled={!game.moves.length} onClick={()=>A(!analysis)}>{analysis?'Analizi kapat':'Maçı analiz et'}</button>{game.moves.length>0&&<a className="btn" href={'/learn/personal/coach6.html?playGame='+encodeURIComponent(game.id)+'#review'}>Eğitimimde hataları çalış</a>}</div></>:<div className="play-actions">{game.drawOffer==='theirs'?<><p>Rakibin beraberlik teklif ediyor.</p><button className="primary" disabled={busy} onClick={()=>op('drawAccept')}>Kabul et</button><button disabled={busy} onClick={()=>op('drawDecline')}>Reddet</button></>:<button disabled={busy||game.drawOffer==='mine'} onClick={()=>op('draw')}>{game.drawOffer==='mine'?'Beraberlik teklifi gönderildi':'Beraberlik teklif et'}</button>}<button disabled={busy} onClick={()=>{if(confirm('Maçı terk etmek istiyor musun?'))op('resign')}}><Flag/> Terk et</button></div>}
 <button className="link" disabled={busy} onClick={()=>{const other=game.side==='w'?game.black:game.white;if(confirm('Bu oyuncuyla yeni iletişimi ve maçları engellemek istiyor musun?'))act({op:'block',person:other.id})}}>Rakibi engelle</button>
 </section><section><h2>Hamleler</h2><div className="play-notation">{game.moves.length?game.moves.map((m,i)=><span key={i}>{i%2===0?Math.floor(i/2)+1+'. ':''}{m}</span>):<small>İlk hamle bekleniyor.</small>}</div></section>
 {<MatchChat game={game} act={act} busy={busy}/>}</div>
 {analysis&&game.result&&<section className="play-analysis"><h2>Stockfish ile maç analizi</h2><Analysis game={game} staff={false}/></section>}</div>
}
function OfflineGame({engine=false}){
 const [moves,M]=useState([]),[level,L]=useState('0'),[thinking,T]=useState(false),[err,E]=useState(''),[retry,R]=useState(0),[side,S]=useState('w'),[started,B]=useState(!engine),[analysis,A]=useState(false)
 const c=useMemo(()=>makeChess(moves),[moves.join(' ')]),ended=c.isGameOver()
 const currentTurn=c.turn()
 useEffect(()=>{
  if(!engine||!started||ended||currentTurn===side)return
  let live=true,worker,timer;T(true);E('')
  const fail=()=>{if(live){E('Motor yanıt vermedi. Yeniden deneyebilirsin.');T(false);worker?.terminate()}}
  try{
   worker=new Worker('/stockfish.js')
   worker.onerror=fail
   worker.onmessage=({data})=>{
    if(!live)return
    if(data==='uciok'){worker.postMessage('setoption name Skill Level value '+level);worker.postMessage('isready')}
    else if(data==='readyok'){worker.postMessage('position fen '+c.fen());worker.postMessage('go depth '+({0:3,7:7,14:10,20:13}[level])+' movetime '+({0:250,7:500,14:900,20:1400}[level]))}
    else if(typeof data==='string'&&data.startsWith('bestmove')){
     const m=data.split(' ')[1];try{const ch=new Chess(c.fen()),v=ch.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]||'q'});M(old=>[...old,v.san]);T(false);worker.terminate();clearTimeout(timer)}catch{fail()}
    }
   }
   timer=setTimeout(fail,20000);worker.postMessage('uci')
  }catch{fail()}
  return()=>{live=false;clearTimeout(timer);worker?.terminate()}
 },[engine,started,ended,currentTurn,side,moves.length,level,retry])
 function move(a){try{const v=c.move(a);M(old=>[...old,v.san])}catch{E('Bu hamle yapılamaz.')}}
 function reset(){M([]);B(!engine);T(false);E('');A(false)}
 const result=ended?(c.isCheckmate()?(currentTurn==='w'?'0-1':'1-0'):'½'):''
 return <section className="play-offline"><div className="line"><h2>{engine?'Bilgisayara karşı':'Aynı cihazda iki kişi'}</h2><button onClick={reset}><RefreshCw/> Yeni oyun</button></div>
 {engine&&!started?<div className="play-actions"><label>Rakip seviyesi<select value={level} onChange={e=>L(e.target.value)}><option value="0">Başlangıç</option><option value="7">Orta</option><option value="14">İleri</option><option value="20">Usta</option></select></label><label>Taş rengin<select value={side} onChange={e=>S(e.target.value)}><option value="w">Beyaz</option><option value="b">Siyah</option></select></label><button className="primary" onClick={()=>B(true)}>Maça başla</button></div>:<><p role="status">{ended?(c.isCheckmate()?'Mat · '+result:'Beraberlik'):thinking?'Bilgisayar düşünüyor…':currentTurn==='w'?'Beyazın sırası':'Siyahın sırası'}</p><Board moves={moves} orientation={engine?side:'w'} canMove={!ended&&(!engine||currentTurn===side&&!thinking)} onMove={move}/>{err&&<p role="alert">{err}</p>}{err&&engine&&!ended&&currentTurn!==side&&<button onClick={()=>R(x=>x+1)}>Motoru yeniden dene</button>}<p className="play-notation">{moves.join(' ')}</p><button disabled={!moves.length} onClick={()=>exportPgn({moves,result})}><Download/> PGN indir</button>{ended&&moves.length>0&&<><button onClick={()=>A(!analysis)}>{analysis?'Analizi kapat':'Maçı analiz et'}</button>{analysis&&<Analysis game={{moves,result}} staff={false}/>}</>}</>}
 <small>Bu antrenman derecesizdir; çevrimiçi sıralamaya işlenmez.</small></section>
}
function Control({value,onChange,rated=false}){
 return <div className="play-controls" role="group" aria-label="Zaman kontrolü">{controls.filter(x=>!rated||x.id!=='free').map(x=><button type="button" aria-pressed={value===x.id} className={value===x.id?'chosen':''} key={x.id} onClick={()=>onChange(x.id)}><Clock/>{x.label}</button>)}</div>
}
function Policy({rule,onSave,busy}){
 const [enabled,E]=useState(rule.enabled),[cross,C]=useState(rule.cross),[reports,RP]=useState(null)
 useEffect(()=>{E(rule.enabled);C(rule.cross)},[rule.enabled,rule.cross])
 return <div className="play-policy"><b>{rule.name} · {rule.role}{rule.group?' · '+rule.group:''}</b><label className="check"><input type="checkbox" checked={enabled} onChange={e=>E(e.target.checked)}/> {rule.role==='Veli'?'Bağlı çocuğum':rule.role==='Öğretmen'?'Bu sınıfın öğrencileri':'Okul öğrencileri'} serbest maç yapabilsin</label>{rule.role!=='Öğretmen'&&<label className="check"><input type="checkbox" checked={cross} onChange={e=>C(e.target.checked)}/> Okul dışı oyunlara izin ver</label>}<button className="primary" disabled={busy||enabled===rule.enabled&&cross===rule.cross} onClick={()=>onSave({op:'schoolPolicy',school:rule.school,group:rule.group,enabled,cross})}>İzinleri kaydet</button><ChannelSettings value={rule.channels} directMedia={rule.directMedia} busy={busy} title="Maç iletişim izinleri" onSave={(channels,directMedia)=>onSave({op:'chatPolicy',school:rule.school,group:rule.group,channels,directMedia})}/>{rule.role==='Yönetici'&&<><button onClick={async()=>{const v=await onSave({op:'chatReports',school:rule.school});if(v)RP(v.rows)}}>İletişim bildirimlerini göster</button>{reports&&<div className="chat-reports">{reports.length?reports.map(r=><div key={r.id}><b>{r.reason}</b><small>{r.reporterNick||r.reporter} → {r.targetNick||r.target} · {new Date(r.at).toLocaleString('tr-TR')}</small>{r.excerpt&&<p>{r.excerpt}</p>}<small>{r.status==='new'?'Yeni bildirim':r.status==='dismissed'?'İşlem gerekmiyor':'İncelendi'}{r.holdUntil>Date.now()?' · İletişim kısıtlı: '+new Date(r.holdUntil).toLocaleString('tr-TR'):''}</small><div className="play-actions">{[['reviewed','İncelendi'],['dismissed','İşlem gerekmiyor'],['hold24','24 saat iletişimi durdur'],['hold7','7 gün iletişimi durdur'],...(r.holdUntil>Date.now()?[['release','Kısıtlamayı kaldır']]:[])].map(([action,label])=><button key={action} disabled={busy} onClick={async()=>{if(action.startsWith('hold')&&!window.confirm('Bu öğrencinin maç iletişimini geçici olarak durdurmak istiyor musunuz? Maç yapmaya devam edebilir.'))return;const v=await onSave({op:'chatModerate',school:rule.school,id:r.id,action});if(v)RP(v.rows)}}>{label}</button>)}</div></div>):<p>Bildirim yok.</p>}</div>}</>}</div>
}
function PlayerName({me,act,busy}){
 if(!me.canShowUsername)return null
 return <div className="play-name-choice">
  <small>Maçlarda görünen ad: <b>{me.alias}</b></small>
  <button disabled={busy} onClick={()=>{if(me.showUsername||window.confirm('Kullanıcı adın rakiplerine ve izinli sıralamalarda görünecek. Kişisel bilgi içermediğini kontrol et. Onaylıyor musun?'))act({op:'playerName',show:!me.showUsername})}}>{me.showUsername?'Kullanıcı adımı gizle':'Kullanıcı adımı göster · '+me.username}</button>
 </div>
}
function Safety({lobby,act,busy}){
 const [enabled,E]=useState(lobby.me.enabled),[cross,C]=useState(lobby.me.cross),[personalFriends,PF]=useState(lobby.me.personalFriends),[confirm,V]=useState(false),[blocks,B]=useState([])
 useEffect(()=>{E(lobby.me.enabled);C(lobby.me.cross);PF(lobby.me.personalFriends)},[lobby.me.enabled,lobby.me.cross,lobby.me.personalFriends])
 return <section><h2>Güvenli oyun ayarları</h2><PlayerName me={lobby.me} act={act} busy={busy}/><p>Karşılıklı arkadaş kodları ve onaylı kişiler kullanılır. Kullanıcı adın varsayılan olarak rakiplerine ve izinli sıralamalarda görünür. İstersen gizleyebilirsin. Diğer hesap bilgilerin paylaşılmaz.</p><div className="play-policy"><label className="check"><input type="checkbox" checked={enabled} onChange={e=>E(e.target.checked)}/> Hesabımla çevrimiçi serbest maç yapabilirim</label><label className="check"><input type="checkbox" checked={personalFriends} onChange={e=>PF(e.target.checked)}/> Tanıdığım bireysel arkadaşlarla (karşılıklı kod ve onay)</label><label className="check"><input type="checkbox" checked={cross} onChange={e=>C(e.target.checked)}/> Okul dışı oyuncularla genel eşleşme ve arkadaşlık</label>{cross&&!lobby.me.cross&&<label className="check"><input type="checkbox" checked={confirm} onChange={e=>V(e.target.checked)}/> Yetişkinim veya velimle birlikte bu tercihi yapıyorum</label>}<button className="primary" disabled={busy||cross&&!lobby.me.cross&&!confirm} onClick={()=>act({op:'settings',enabled,cross,personalFriends,adultConfirmed:confirm})}>Hesap tercihlerini kaydet</button><small>Etkin izin: {lobby.me.effective.enabled?'Serbest maç açık':'Serbest maç kapalı'} · {lobby.me.effective.cross?'Okul dışı oyun açık':'Okul dışı oyun kapalı'}</small></div>
 {<ChannelSettings value={lobby.me.channels} directMedia={lobby.me.directMedia} busy={busy} title="Kendi maç iletişim tercihlerim" onSave={(channels,directMedia)=>act({op:'chatPrefs',channels,directMedia})}/>}<p>İletişim seçenekleri varsayılan olarak açıktır. Yazılı sohbet ve canlı görüşme, oyun izinleri bulunan çevrimiçi dostluk ve dereceli maçlarda kullanılabilir. Canlı görüşme karşılıklı onay ve medya sunucusu gerektirir. Sesli mesaj kaydı için karşılıklı arkadaşlık ve derecesiz maç gerekir. Okula kayıtlı olmak şart değildir. Öğretmen, okul yönetimi, bağlı veli veya oyunculardan biri istediği kanalı kapatabilir; kapalı olan izin önceliklidir.</p>
 {lobby.rules.map(r=><Policy key={r.school+'-'+r.role+'-'+(r.group||'')} rule={r} onSave={act} busy={busy}/>)}
 <small>Okula bağlı öğrencide okul yöneticisi ve bağlı veli izni olmadan okul dışı maç açılamaz. İzinler yeni eşleşmeleri sınırlar; devam eden maçlar tamamlanabilir. Yetişkin beyanı bağımsız kimlik doğrulaması değildir.</small>
 <h2>Engellenen oyuncular</h2><button onClick={async()=>{const r=await act({op:'blocks'});if(r)B(r.rows)}}>Engellenenleri göster</button>{blocks.map(x=><div key={x.id} className="line"><b>{x.alias}</b><button disabled={busy} onClick={async()=>{const r=await act({op:'unblock',person:x.id});if(r)B(old=>old.filter(v=>v.id!==x.id))}}>Engeli kaldır</button></div>)}</section>
}
function OnlineLobby({lobby,act,busy,openGame,tab,T}){
 const [control,C]=useState('rapid'),[friendControl,FC]=useState('rapid'),[rated,R]=useState(false),[friendCode,F]=useState(''),[status,S]=useState(''),[kind,K]=useState('class'),[ranking,Rank]=useState([])
 if(!lobby)return <section><p>Oyun merkezi yükleniyor…</p></section>
 const me=lobby.me
 async function copy(){try{await navigator.clipboard.writeText(me.code);S('Arkadaş kodu kopyalandı.')}catch{S('Kodu seçip elle kopyalayabilirsin.')}}
 return <>{activeGames(lobby).length>0&&<ActiveGames lobby={lobby} openGame={openGame} busy={busy}/>}
 {tab==='safety'?<Safety lobby={lobby} act={act} busy={busy}/>:tab==='history'?<section><h2>Maç geçmişi</h2>{lobby.history.length?lobby.history.map(g=><button className="play-history" key={g.id} onClick={()=>openGame(g.id)}><span><b>{g.opponent}</b><small>{labels[g.control]} · {g.rated?'Dereceli':'Derecesiz'} · {new Date(g.closed).toLocaleDateString('tr-TR')}</small></span><strong>{g.result}</strong><ArrowRight/></button>):<p>Henüz tamamlanmış çevrimiçi maçın yok.</p>}</section>:tab==='rank'?<section><h2>Başarı sıralaması</h2><p>Dereceli hızlı maçların Glicko-2 puanları. Sınıf ve okul sıralamaları takma adla gösterilir.</p><div className="play-actions"><label>Kapsam<select value={kind} onChange={e=>{K(e.target.value);Rank([])}}><option value="class">Sınıf</option><option value="school">Okul</option><option value="global" disabled={!me.effective.cross}>Genel (izinli oyuncular)</option></select></label><button className="primary" disabled={busy} onClick={async()=>{const r=await act({op:'leaderboard',kind});if(r)Rank(r.rows)}}>Sıralamayı göster</button></div>{ranking.length?<table><thead><tr><th>Oyuncu</th><th>Derece</th><th>Maç</th></tr></thead><tbody>{ranking.map((x,i)=><tr key={x.id}><td>{i+1}. {x.alias}{x.self?' (sen)':''}</td><td>{x.rating}</td><td>{x.games}</td></tr>)}</tbody></table>:<p>Bu kapsamdaki sonuçları görmek için sıralamayı yükle.</p>}</section>:<>
 <div className="play-online-grid"><section><div className="play-title"><Zap/><h2>Hızlı maç</h2></div><p>İzin verilen oyuncular arasından uygun rakip bul.</p><div className="play-profile"><span className="play-avatar">♞</span><span><b>{me.alias}</b><small>Glicko-2 {me.rating} · {me.games} dereceli maç</small></span></div><label className="check"><input type="checkbox" checked={rated} onChange={e=>{R(e.target.checked);if(e.target.checked&&control==='free')C('rapid')}}/> Dereceli maç (en fazla 350 puan farkı)</label><Control rated={rated} value={control} onChange={C}/>
 <PlayerName me={me} act={act} busy={busy}/>{lobby.queue?<div className="play-queue"><p role="status">Rakip aranıyor · {labels[lobby.queue.control]}{lobby.queue.rated?' · Dereceli':''}</p><small>Arama iki dakika açık kalır.</small><button disabled={busy} onClick={()=>act({op:'unqueue'})}>Aramayı iptal et</button></div>:<button className="primary play-wide" disabled={busy||!me.effective.enabled||!canStart(lobby,control,rated)} onClick={()=>act({op:'queue',control,rated})}><Zap/> Rakip bul</button>}
 {!me.effective.enabled&&<p role="status">Oyun izni kapalı.</p>}{!me.effective.regions.length&&!me.effective.cross&&<p>Rastgele eşleşme için güvenli oyun ayarlarında genel oyun tercihini açman gerekir. Tanıdığın bireysel arkadaşlarla kod ve karşılıklı onay yoluyla oynayabilirsin. <button className="link" onClick={()=>T('safety')}>Ayarları aç</button></p>}</section>
 <section><div className="play-title"><Users/><h2>Arkadaşlarımla oyna</h2></div><p>Arkadaşının özel kodunu al ve karşılıklı onayla.</p><details><summary>Arkadaş kodum</summary><input aria-label="Arkadaş kodum" readOnly value={me.code} onFocus={e=>e.target.select()}/><div className="play-actions"><button onClick={copy}><Copy/> Kopyala</button><button disabled={busy} onClick={()=>act({op:'rotateCode'})}>Kodu yenile</button></div><small>Kodu sadece tanıdığın kişilerle paylaş. Kod hesap parolan değildir.</small>{status&&<p role="status">{status}</p>}</details><form onSubmit={async e=>{e.preventDefault();const r=await act({op:'friendRequest',code:friendCode});if(r)F('')}}><label>Arkadaş kodu<input value={friendCode} onChange={e=>F(e.target.value)} minLength={32} maxLength={32} required autoComplete="off" spellCheck={false}/></label><button disabled={busy||!me.effective.enabled}><UserPlus/> Arkadaşlık isteği gönder</button></form>
 <p><b>Arkadaş maçının süresi</b> · Süresiz maçlarda birden fazla rakiple oynayabilirsin.</p><Control value={friendControl} onChange={FC}/>{lobby.friends.map(x=><div className="play-friend" key={x.id}><span className={'play-presence '+(x.online?'online':'')}/><div className="grow"><b>{x.alias}</b><small>{x.online?'Çevrimiçi':'Çevrimdışı'} · {x.status==='received'?'Gelen istek':x.status==='sent'?'Onay bekliyor':x.rating+' puan'}</small></div>{x.status==='received'?<button className="primary" disabled={busy} onClick={()=>act({op:'friendAccept',person:x.id})}><Check/> Kabul et</button>:x.status==='friend'?<button disabled={busy||!x.mayPlay||!canStart(lobby,friendControl,false,x.id)} onClick={()=>act({op:'challenge',person:x.id,control:friendControl})}>Maç iste</button>:null}<button disabled={busy} onClick={()=>act({op:'friendRemove',person:x.id})}>{x.status==='friend'?'Kaldır':'İptal'}</button><button className="link" disabled={busy} onClick={()=>{if(confirm('Bu oyuncuyu engellemek istiyor musun?'))act({op:'block',person:x.id})}}>Engelle</button></div>)}
 </section></div><section><h2>Maç davetleri</h2>{!lobby.invites.length&&<p>Şu anda bekleyen maç daveti yok.</p>}{lobby.invites.map(i=><div className="play-friend" key={i.id}><div className="grow"><b>{i.person.alias}</b><small>{labels[i.control]} · {i.incoming?'Sana maç teklif etti.':'Yanıt bekleniyor.'}</small></div>{i.incoming&&<button className="primary" disabled={busy||!canStart(lobby,i.control,false,i.person.id)} onClick={()=>act({op:'accept',id:i.id})}>Maça başla</button>}<button disabled={busy} onClick={()=>act({op:'decline',id:i.id})}>{i.incoming?'Reddet':'İptal et'}</button></div>)}</section></>}</>
}
function ActiveGames({lobby,openGame,busy,selected=null}){
 const games=activeGames(lobby)
 return <section className="play-active-games"><h2>Devam eden maçlar ({games.length})</h2><div className="play-active-list">{games.map(g=><button key={g.id} disabled={busy||selected===g.id} className={selected===g.id?'chosen':''} onClick={()=>openGame(g.id)}><b>{(g.side==='w'?g.black:g.white)?.alias}</b><small>{labels[g.control]} · {ownTurn(g)?'Sıra sende':'Rakibinin sırası'}</small></button>)}</div></section>
}
export function PlayCenter({logged,home,exit,accountMode}){
 const [tab,T]=useState(['parent','staff'].includes(accountMode)?'safety':'online'),[lobby,L]=useState(null),[game,G]=useState(null),[error,E]=useState(''),[busy,B]=useState(false),[connected,C]=useState(false),[notice,N]=useState('')
 const selected=useRef(null),inflight=useRef(false),acting=useRef(false),live=useRef(true),generation=useRef(0),activeId=useRef(null)
 const refresh=useCallback(async()=>{
  if(!logged||!live.current||inflight.current||acting.current)return
  inflight.current=true;const gen=generation.current
  try{
   const data=await api({op:'lobby'})
   if(!live.current||gen!==generation.current)return
   L(data);const games=activeGames(data),previous=activeId.current;activeId.current=games.map(g=>g.id).join(',')
   if(!selected.current&&!previous&&games.length){const requested=new URLSearchParams(location.search).get('game'),initial=games.find(g=>g.id===requested)||(games.length===1?games[0]:null);if(initial){selected.current=initial.id;G(initial)}}
   else if(selected.current){let id=selected.current;const value=games.find(g=>g.id===id)||(await api({op:'game',game:id})).game;if(live.current&&gen===generation.current&&selected.current===id)G(value)}

  }catch(e){if(live.current)E(e.message)}finally{inflight.current=false}
 },[logged])
 useEffect(()=>{
  live.current=true;if(!logged)return()=>{live.current=false}
  let ws,timer,reconnect,done=false
  function connect(){if(done)return;ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/play-live');ws.onopen=()=>{C(true);refresh()};ws.onmessage=()=>refresh();ws.onerror=()=>{};ws.onclose=()=>{C(false);if(!done)reconnect=setTimeout(connect,1800)}}
  connect();refresh();timer=setInterval(refresh,2000)
  return()=>{done=true;live.current=false;clearInterval(timer);clearTimeout(reconnect);ws?.close()}
 },[logged,refresh])
 async function act(a){
  if(acting.current)return
  acting.current=true;generation.current++;B(true);E('');N('')
  try{const r=await api(a);if(typeof r.game==='string'){selected.current=r.game;const v=await api({op:'game',game:r.game});G(v.game)}
   else if(r.game?.id){selected.current=r.game.id;G(r.game)}
   if(['friendRequest','challenge','rematch'].includes(a.op))N('İstek gönderildi.')
   if(a.op==='playerName')N('Maçta görünen ad güncellendi.')
   if(['settings','schoolPolicy','chatPrefs','chatPolicy'].includes(a.op))N('Oyun izinleri kaydedildi.')
   return r
  }catch(e){E(e.message)}finally{acting.current=false;B(false);refresh()}
 }
 async function openGame(id){if(acting.current)return;selected.current=id;await act({op:'game',game:id})}
 function closeGame(){selected.current=null;G(null);T('online')}
 function navigate(t){if(activeGames(lobby).some(g=>g.control!=='free')&&['computer','local'].includes(t)){N('Önce devam eden çevrimiçi maçını tamamla.');return}selected.current=null;G(null);T(t)}
 const ongoing=activeGames(lobby)
 const snapshots=ongoing.filter(g=>!(game?.id===g.id&&game.result)).map(g=>game?.id===g.id&&!game.result&&game.now>=g.now?game:g)
 if(game&&!game.result&&!snapshots.some(g=>g.id===game.id))snapshots.push(game)
 useEffect(()=>{
  const open=e=>{if(e.data?.type==='kasif-open-active-match'){const target=ongoing.find(g=>g.id===e.data.gameId)||(!e.data.gameId?ongoing[0]:null);if(target&&game?.id!==target.id)void openGame(target.id)}}
  navigator.serviceWorker?.addEventListener('message',open)
  return()=>navigator.serviceWorker?.removeEventListener('message',open)
 },[ongoing.map(g=>g.id).join(','),game?.id])
 const tabs=[['online','Çevrimiçi',Users],['computer','Bilgisayar',Bot],['local','Aynı cihaz',Tablet],['history','Maçlarım',History],['rank','Sıralama',Trophy],['safety','Güvenlik',ShieldCheck]]
 return <div className="play-shell"><header className="pro-header"><button onClick={home}><ArrowLeft/> Ana sayfa</button><span className="pro-workspace-label">Oyun Merkezi</span><button onClick={()=>window.kasifPieceThemes?.open()} aria-label="Taş temasını seç"><Settings/> Taş teması</button>{logged?<span className={'play-connection '+(connected?'live':'')}>{connected?'● Canlı':'◌ Bağlanıyor'}</span>:<button onClick={exit}>Giriş yap</button>}</header><main className="play-content"><div className="play-heading"><h1>Satranç oyna</h1><p>Bir rakip seç ve öğrendiklerini tahtada göster.</p></div><nav className="play-tabs" aria-label="Oyun merkezi">{tabs.filter(([t])=>logged||['online','computer','local'].includes(t)).map(([t,label,Icon])=><button key={t} aria-pressed={tab===t&&!game} className={tab===t&&!game?'chosen':''} onClick={()=>navigate(t)}><Icon/>{label}</button>)}</nav>{error&&<p role="alert">{error} <button className="link" onClick={()=>{E('');refresh()}}>Yenile</button></p>}{notice&&<p role="status" className="play-active">{notice}</p>}
 {logged&&<><MatchMessageNotice games={snapshots} selectedId={game?.id} openGame={openGame}/><OtherMatchCall games={snapshots} selectedId={game?.id} openGame={openGame}/></>}
 {game&&ongoing.length>0&&<><ActiveGames lobby={lobby} selected={game.id} openGame={openGame} busy={busy}/><button className="link" disabled={busy} onClick={closeGame}>Oyun merkezine dön / yeni maç</button></>}
 {game?<Game key={game.id} game={game} act={act} busy={busy} onBack={closeGame}/>:tab==='computer'?<OfflineGame key="engine" engine/>:tab==='local'?<OfflineGame key="local"/>:logged?<OnlineLobby lobby={lobby} act={act} busy={busy} openGame={openGame} tab={tab} T={T}/>:<section><h2>Gerçek rakiplerle oyna</h2><p>Çevrimiçi maçlar için hesabınla giriş yap. Bilgisayara karşı veya aynı cihazda iki kişi üye olmadan oynayabilirsin.</p><button className="primary" onClick={exit}>Giriş yap veya hesap oluştur</button></section>}
 </main></div>
}
