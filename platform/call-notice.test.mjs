import {test} from 'node:test'
import assert from 'node:assert/strict'
import {incomingNotice,watchIncomingNotice} from './call-notice.mjs'
const game={id:'game-a',now:1000,result:'',communication:{allowed:{audio:true,video:true},call:{id:'call-a',caller:'theirs',status:'ringing',kind:'video',expires:46000}}}
test('Only eligible, incoming, unexpired call alerts; reject disallowed, ended, accepted and outgoing',()=>{
 assert.deepEqual(incomingNotice(game),{gameId:'game-a',id:'call-a',tag:'kasif-call-call-a',remaining:45000,title:'Gelen görüntülü arama'})
 for(const call of [{caller:'mine'},{status:'accepted'},{expires:1000},{kind:'other'}])assert.equal(incomingNotice({...game,communication:{...game.communication,call:{...game.communication.call,...call}}}),null)
 assert.equal(incomingNotice({...game,result:'1-0'}),null)
 assert.equal(incomingNotice({...game,communication:{...game.communication,allowed:{video:false}}}),null)
})
test('Background notification is posted once, cleared on foreground and disposed',async()=>{
 const notice=incomingNotice(game),posted=[],closed=[]
 let listen,tick
 const doc={hidden:false,addEventListener(_,fn){listen=fn},removeEventListener(){listen=null}}
 const registration={async showNotification(title,options){posted.push({title,options})},async getNotifications({tag}){return posted.filter(x=>x.options.tag===tag).map(x=>({close(){closed.push(x.options.tag)}}))}}
 const sw={async getRegistration(){return registration}}
 const stop=watchIncomingNotice(notice,{doc,notification:{permission:'granted'},serviceWorker:sw,now:()=>1000,schedule(fn){tick=fn;return 1},cancel(){tick=null}})
 await new Promise(r=>setImmediate(r))
 assert.equal(posted.length,0)
 doc.hidden=true;await listen();await listen();assert.equal(posted.length,1)
 doc.hidden=false;await listen();assert.ok(closed.length)
 stop();assert.equal(listen,null);assert.equal(tick,null)
})
