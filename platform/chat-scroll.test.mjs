import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chatScrollKey,scrollLatest} from './chat-scroll.mjs'

test('Chat scroll key stays stable on polling and changes for new messages even at history limit',()=>{
 const old=[{id:'a',at:1,side:'mine',kind:'text',text:'Merhaba'},{id:'b',at:2,side:'theirs',kind:'preset',text:'İyi oyunlar!'}]
 assert.equal(chatScrollKey(old),chatScrollKey(structuredClone(old)))
 assert.notEqual(chatScrollKey(old),chatScrollKey([...old,{id:'c',at:3,side:'theirs',kind:'text',text:'Teşekkürler'}]))
 assert.notEqual(chatScrollKey(old),chatScrollKey([old[1],{id:'c',at:3,side:'mine',kind:'voice'}]))
})
test('Scroll to the latest message moves only the chat container and tolerates unmount',()=>{
 const board={scrollTop:50},page={scrollTop:120},chat={scrollTop:14,scrollHeight:850}
 scrollLatest(chat)
 assert.equal(chat.scrollTop,850)
 assert.equal(page.scrollTop,120)
 assert.equal(board.scrollTop,50)
 chat.scrollHeight=970
 scrollLatest(chat)
 assert.equal(chat.scrollTop,970)
 assert.doesNotThrow(()=>scrollLatest(null))
})
