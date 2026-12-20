import {films} from '../academy-v19/lessons12.mjs'
import {realPuzzles} from '../academy-v19/real-puzzles.mjs'
export const library = [
  ...films.map(([title,fen,line,...steps],i)=>({id:'film-'+i,title,fen,line:line.split(' '),steps})),
  ...realPuzzles.map((p,i)=>({...p,id:'p-'+p.id,title:'Bulmaca '+(i+1)+' · '+p.rating})),
]
export const tasks = new Map(library.map(t=>[t.id,t]))
