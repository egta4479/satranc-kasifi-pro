import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activeGames,canStart,ownTurn} from './active-games.mjs'
const g={id:'a',side:'w',white:{id:'me'},black:{id:'other'},control:'free',rated:false,moves:[],result:''}
test('Multi-match admission: untimed, distinct opponents; timed exclusive and bounded',()=>{
 const l={activeGames:[g],maxFreeGames:8}
 assert.equal(canStart(l,'free',false,'other'),false)
 assert.equal(canStart(l,'free',false,'new'),true)
 assert.equal(canStart(l,'rapid'),false)
 assert.equal(canStart({activeGames:Array(8).fill(g)},'free'),false)
 assert.equal(canStart({activeGames:[{...g,control:'rapid'}]},'free'),false)
 assert.equal(ownTurn(g),true)
 assert.deepEqual(activeGames({active:g}),[g])
})
