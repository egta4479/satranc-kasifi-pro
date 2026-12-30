import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalizeChatText} from './communication.mjs'
test('Multiline chat accepts LF and CRLF and preserves interior blank lines',()=>{
 assert.equal(normalizeChatText('  Merhaba!\n\nGüzel oyun.  '),'Merhaba!\n\nGüzel oyun.')
 assert.equal(normalizeChatText('Merhaba!\r\nGüzel oyun.'),'Merhaba!\nGüzel oyun.')
 assert.equal(normalizeChatText('Merhaba!\u2028Güzel oyun.'),'Merhaba!\nGüzel oyun.')
 assert.equal(normalizeChatText('a'.repeat(238)+'\r\nb'),'a'.repeat(238)+'\nb')
})
test('Multiline personal data, invalid control characters and excess text remain blocked',()=>{
 for(const value of [null,{},'\n\n ','a'.repeat(241),'a\rb','a\tb','a\u0000b','a\u202eb','123\n4567','123\r\n4567','test@\n example.com','test@\u2028example.com','ht\ntps://example.com','www.\nexample.com','example.\ncom','test@\n\nexample.com'])assert.equal(normalizeChatText(value),null,JSON.stringify(value))
})
