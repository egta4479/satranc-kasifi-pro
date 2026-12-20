// Original licensed artwork, never transformed. File names match upstream.
export const PIECE_THEMES=Object.freeze([
 {id:'classic',name:'Klasik',description:'Mevcut satranç sembolleri.'},
 {id:'shahi-ivory-brown',name:'Şahî · Fildişi ve kahverengi',description:'Haçsız, tarihî motifler. Fil gerçek fil figürü.',author:'Tamer Karatekin · DeepSeaChess LLC',license:'Orijinal Şahî lisansı',licenseFile:'LICENSE.txt'},
 {id:'shahi-white-gray',name:'Şahî · Beyaz ve gri',description:'Haçsız, sade beyaz ve gri tonlar.',author:'Tamer Karatekin · DeepSeaChess LLC',license:'Orijinal Şahî lisansı',licenseFile:'LICENSE.txt'},
 {id:'chessnut',name:'Chessnut',description:'Modern, kalın hatlı klasik taşlar. Haç içerebilir.',author:'Alexis Luengas',license:'Apache 2.0',licenseFile:'LICENSE.txt'},
 {id:'sahne',name:'Sahne',description:'Yumuşak hatlı, gölgeli klasik taşlar. Haç içerebilir.',author:'BarioIsCoding',license:'MIT No Attribution',licenseFile:'LICENSE'}
])
export const PIECE_CODES=Object.freeze(['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'])
export const CLASSIC_GLYPHS=Object.freeze(Object.fromEntries(PIECE_CODES.map((p,i)=>[p,'♔♕♖♗♘♙♚♛♜♝♞♟'[i]])))
const shahiNames={K:'Shah',Q:'Vizier',R:'Rook',B:'Elephant',N:'Horse',P:'Pawn'}
export const validTheme=id=>typeof id==='string'&&PIECE_THEMES.some(t=>t.id===id)
export function pieceCode(color,type){const code=color+String(type).toUpperCase();return PIECE_CODES.includes(code)?code:''}
export function pieceFilename(theme,code){
 if(!PIECE_CODES.includes(code)||!validTheme(theme)||theme==='classic')return null
 if(theme.startsWith('shahi-'))return shahiNames[code[1]]+' '+(code[0]==='w'?'White':'Black')+'.svg'
 return (theme==='sahne'?code.toLowerCase():code)+'.svg'
}
export function pieceUrl(theme,code){
 const file=pieceFilename(theme,code)
 return file?'/piece-assets/'+theme+'/'+encodeURIComponent(file):null
}
export function licensedFile(theme,file){
 const item=PIECE_THEMES.find(t=>t.id===theme)
 return !!item&&item.id!=='classic'&&(file===item.licenseFile||PIECE_CODES.some(c=>pieceFilename(theme,c)===file))
}
