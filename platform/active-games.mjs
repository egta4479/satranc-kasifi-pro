export function activeGames(lobby){
 return Array.isArray(lobby?.activeGames)?lobby.activeGames:lobby?.active?[lobby.active]:[]
}
export function canStart(lobby,control,rated=false,opponent=null){
 const games=activeGames(lobby)
 if(opponent&&games.some(g=>(g.side==='w'?g.black:g.white)?.id===opponent))return false
 return control==='free'&&!rated?games.length<(lobby?.maxFreeGames||8)&&games.every(g=>g.control==='free'&&!g.rated):games.length===0
}
export function ownTurn(g){return !g.result&&g.moves.length%2===(g.side==='w'?0:1)}
