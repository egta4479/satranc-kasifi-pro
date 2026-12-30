// Sahne uses SVG 2 <use href> references that older Inkscape/SVG renderers may
// ignore, leaving only the separately drawn highlights visible. Expand the
// known local, geometry-only references at rasterization time (not in the
// licensed original artwork). Clip paths are expanded in exactly the same way.
import {inflateSync} from 'node:zlib'

export function flattenSahne(svg){
 const geometry=new Map()
 for(const match of svg.matchAll(/<path\s+id="([\w-]+)"\s+d="([^"]+)"\s*\/>/g)){
  if(geometry.has(match[1]))throw Error('Sahne: yinelenen yol kimliği')
  geometry.set(match[1],match[2])
 }
 let count=0
 const output=svg.replace(/<use\s+href="#([\w-]+)"([^<>]*?)\s*\/>/g,(_,id,attributes)=>{
  if(!geometry.has(id))throw Error('Sahne: bilinmeyen geometri '+id)
  // The licensed Sahne references use only fill/stroke/stroke-width or no attributes.
  // Reject new semantics rather than silently rendering them incorrectly.
  if(attributes.replace(/\s+(?:fill|stroke|stroke-width)="[^"]*"/g,'').trim())throw Error('Sahne: desteklenmeyen referans özelliği')
  count++
  return `<path d="${geometry.get(id)}"${attributes}/>`
 })
 if(!count||/<use\b/.test(output))throw Error('Sahne: SVG referansları çözülemedi')
 return output
}

// Inkscape emits non-interlaced 8-bit RGBA PNGs. Inspect the actual decoded
// pixel data; file size and a valid PNG header cannot detect missing piece bodies.
const signature=Buffer.from([137,80,78,71,13,10,26,10])
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c}
export function pngCoverage(data,edge=384){
 if(data.length<33||!data.subarray(0,8).equals(signature)||data.toString('ascii',12,16)!=='IHDR'||data.readUInt32BE(8)!==13||data.readUInt32BE(16)!==edge||data.readUInt32BE(20)!==edge||data[24]!==8||data[25]!==6||data[26]||data[27]||data[28])throw Error('Beklenen RGBA PNG biçimi değil')
 const chunks=[]
 let ended=false
 for(let offset=8;offset+12<=data.length;){
  const length=data.readUInt32BE(offset),end=offset+12+length
  if(end>data.length)throw Error('Eksik PNG parçası')
  const type=data.toString('ascii',offset+4,offset+8)
  if(type==='IDAT')chunks.push(data.subarray(offset+8,end-4))
  if(type==='IEND'){ended=true;break}
  offset=end
 }
 if(!ended||!chunks.length)throw Error('Eksik PNG verisi')
 const stride=edge*4,expected=edge*(stride+1),raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:expected})
 if(raw.length!==expected)throw Error('Eksik PNG piksel verisi')
 let previous=Buffer.alloc(stride),row=Buffer.alloc(stride),opaque=0,dark=0,light=0,transparent=0
 for(let y=0;y<edge;y++){
  const base=y*(stride+1),filter=raw[base]
  if(filter>4)throw Error('Bilinmeyen PNG filtresi')
  for(let x=0;x<stride;x++){
   const a=x>=4?row[x-4]:0,b=previous[x],c=x>=4?previous[x-4]:0
   const predicted=filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c)
   row[x]=(raw[base+1+x]+predicted)&255
  }
  for(let x=0;x<stride;x+=4){
   const [r,g,b,a]=row.subarray(x,x+4)
   if(a<16)transparent++
   if(a>=224){opaque++;if(Math.max(r,g,b)<145)dark++;if(Math.min(r,g,b)>180)light++}
  }
  ;[row,previous]=[previous,row]
 }
 const n=edge*edge
 return {opaque:opaque/n,dark:dark/n,light:light/n,transparent:transparent/n}
}
export function validatePiecePng(data,theme,code){
 const c=pngCoverage(data)
 if(c.opaque<.14||c.transparent<.12|| (theme==='sahne'&&(code[0]==='w'?c.light:c.dark)<.10)){
  throw Error(`Taş gövdesi eksik veya saydamlık hatalı: ${theme}/${code} (${JSON.stringify(c)})`)
 }
 return c
}
