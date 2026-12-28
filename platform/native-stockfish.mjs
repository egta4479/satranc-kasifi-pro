import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {Chess} from '../lib/chess.mjs'
import {ProError} from './progress-pro.mjs'
const engine=fileURLToPath(new URL('../academy-v19/vendor/stockfish/stockfish-17.1-lite-single-03e3232.js',import.meta.url))
let active=0
export async function stockfishMove(fen,skill=10,ms=250){
 const chess=new Chess(fen),legal=chess.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||''))
 if(!legal.length)return null
 if(active>=2)throw new ProError('Satranç motoru meşgul. Biraz sonra tekrar deneyin.',503)
 active++
 try{return await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[engine],{stdio:['pipe','pipe','ignore'],windowsHide:true})
  let finished=false,buffer='',timer
  function finish(error,move){if(finished)return;finished=true;clearTimeout(timer);child.kill();error?reject(error):resolve(move)}
  function send(text){if(!finished)child.stdin.write(text+'\n')}
  child.on('error',()=>finish(new ProError('Stockfish başlatılamadı.',503)))
  child.stdin.on('error',()=>finish(new ProError('Stockfish bağlantısı kesildi.',503)))
  child.on('exit',()=>finish(new ProError('Stockfish yanıt vermedi.',503)))
  timer=setTimeout(()=>finish(new ProError('Stockfish zaman aşımı.',503)),8000)
  child.stdout.on('data',chunk=>{
   buffer+=chunk.toString();let i
   while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1)
    if(line==='uciok'){send('setoption name Hash value 16');send('setoption name Skill Level value '+Math.max(0,Math.min(20,Math.floor(skill))));send('isready')}
    else if(line==='readyok'){send('position fen '+chess.fen());send('go movetime '+Math.max(80,Math.min(1000,Math.floor(ms))))}
    else if(line.startsWith('bestmove ')){const m=line.split(' ')[1];finish(legal.includes(m)?null:new ProError('Motor geçersiz hamle döndürdü.',503),m)}
   }
  });send('uci')
 })}finally{active--}
}
