import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const script=readFileSync(new URL('../academy-v19/profiles14.js',import.meta.url),'utf8')
function browser(boot,cache=new Map(),server=async()=>({ok:true,status:200,json:async()=>({revision:1})})){
 const callbacks={},storage={getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)}
 const window={__PRO_BOOT__:boot,addEventListener:(k,f)=>callbacks[k]=f}
 const document={addEventListener:(k,f)=>callbacks[k]=f,hidden:false}
 const sent=[]
 const sandbox={window,document,sessionStorage:storage,fetch:async(url,init)=>{sent.push({url,body:JSON.parse(init.body)});return server()},Blob,
  setTimeout:()=>1,clearTimeout:()=>{},location:{replace:()=>{},reload:()=>{}},console}
 vm.runInNewContext(script,sandbox)
 return {window,sent,cache,callbacks}
}
test('V19 persistence bridge scopes state, queues and acknowledges writes',async()=>{
 const client=browser({scope:'personal',key:'aaa',name:'learner',revision:0,data:{}})
 client.window.skLocal14.setItem('sk-coach6-v1','{"version":1}')
 client.window.skLocal14.setItem('sk-sync7','on')
 assert.equal(client.window.skLocal14.getItem('sk-sync7'),null)
 assert.ok(client.cache.has('kasif-pro:pending:aaa'))
 await client.window.proTraining.sync()
 assert.equal(client.sent[0].url,'/api/pro/save')
 assert.equal(client.sent[0].body.scope,'personal')
 assert.equal(client.sent[0].body.revision,0)
 assert.equal(client.cache.has('kasif-pro:pending:aaa'),false)
 client.window.skLocal14.setItem('sk-goal8','4')
 await client.window.proTraining.sync()
 assert.equal(client.sent[1].body.revision,1)
})
test('Unsynced state survives navigation, another member sees no cache, conflicts do not overwrite',async()=>{
 const initial={scope:'personal',key:'u1',name:'A',revision:0,data:{}}
 const one=browser(initial)
 one.window.skLocal14.setItem('sk-goal8','6')
 const again=browser(initial,one.cache,async()=>({ok:false,status:409,json:async()=>({error:'Çakışma'})}))
 assert.equal(again.window.skLocal14.getItem('sk-goal8'),'6')
 await again.window.proTraining.sync()
 await again.window.proTraining.sync()
 assert.equal(again.sent.length,1)
 assert.ok(one.cache.has('kasif-pro:pending:u1'))
 const other=browser({...initial,key:'u2'},one.cache)
 assert.equal(other.window.skLocal14.getItem('sk-goal8'),null)
 const guest=browser({...initial,scope:'guest',key:'guest'},one.cache)
 guest.window.skLocal14.setItem('sk-goal8','1')
 await guest.window.proTraining.sync()
 assert.equal(guest.sent.length,0)
})
