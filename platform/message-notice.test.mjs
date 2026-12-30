import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMessageCursor,incomingMessages,messageNoticeTitle,showMessageNotice} from './message-notice.mjs'
const msg=(id,at,kind='text',side='theirs')=>({id,at,kind,side,text:'private'})
const game=(now,messages=[],allowed={basic:true,text:true,preset:true,voice:true},id='g')=>({id,now,result:'',messages:[],communication:{allowed,messages}})
test('New messages only, including identical time snapshots; no replay or self-alert',()=>{
 const cursor=createMessageCursor()
 assert.deepEqual(cursor(game(10,[msg('old',9)])),[])
 assert.deepEqual(cursor(game(20,[msg('old',9),msg('a',15),msg('mine',16,'voice','mine')])),[{id:'a',at:15,kind:'text'}])
 assert.deepEqual(cursor(game(20,[msg('old',9),msg('a',15),msg('b',20,'voice')])),[{id:'b',at:20,kind:'voice'}])
 assert.deepEqual(cursor(game(19,[msg('b',19)])),[])
 assert.deepEqual(cursor(game(22,[msg('a',15),msg('b',20,'voice')])),[])
 assert.deepEqual(cursor(game(23,[msg('existing',22)],undefined,'other')),[])
})
test('Permission changes do not replay hidden historical messages',()=>{
 const cursor=createMessageCursor()
 cursor(game(10))
 assert.deepEqual(cursor(game(20,[msg('x',15)],{basic:false,text:false})),[])
 assert.deepEqual(cursor(game(30,[msg('x',15)])),[])
 assert.equal(cursor(game(40,[msg('x',15),msg('y',35,'emoji')])).length,1)
})
test('All permitted incoming message kinds and presets, no text in alert payload',async()=>{
 const g=game(100,[msg('text',99),msg('voice',99,'voice'),msg('emoji',99,'emoji'),msg('self',99,'text','mine')])
 g.messages=[{at:99,side:'theirs',text:'İyi oyunlar!'},{at:99,side:'mine',text:'Güzel hamle!'}]
 const items=incomingMessages(g)
 assert.deepEqual(items.map(x=>x.kind),['text','voice','emoji','preset'])
 assert.equal(messageNoticeTitle(items),'4 yeni maç mesajı')
 const shown=[]
 const serviceWorker={getRegistration:async()=>({showNotification:async(...args)=>shown.push(args)})}
 assert.equal(await showMessageNotice('g',items,{doc:{hidden:true},notification:{permission:'granted'},serviceWorker}),true)
 assert.equal(shown[0][1].tag,'kasif-message-g')
 assert.ok(!JSON.stringify(shown).includes('private'))
 assert.ok(!JSON.stringify(shown).includes('İyi oyunlar!'))
 assert.equal(await showMessageNotice('g',items,{doc:{hidden:false},notification:{permission:'granted'},serviceWorker}),false)
 assert.equal(await showMessageNotice('g',items,{doc:{hidden:true},notification:{permission:'denied'},serviceWorker}),false)
 assert.equal(shown.length,1)
})
