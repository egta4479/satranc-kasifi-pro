// A single nickname column, UTF-8 CSV saved from Excel (comma/semicolon/tab).
// No student PII is required or sent to a third-party service.
export function rosterNames(raw) {
  if(typeof raw!=='string'||raw.length>150000)throw Error('Dosya çok büyük.')
  const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim())
  if(!lines.length)throw Error('Dosyada öğrenci bulunamadı.')
  let names=lines.map(line=>{
    const value=line.trim()
    if(value.startsWith('"')&&value.endsWith('"')&&!/[^"]"[^"]/u.test(value.slice(1,-1)))return value.slice(1,-1).replaceAll('""','"').trim()
    if(/[,;\t"]/.test(value))throw Error('CSV dosyası yalnızca bir takma ad sütunu içermelidir.')
    return value
  })
  if(/^(takma\s*ad|takmaadı|takma adlar|nickname|öğrenci)$/iu.test(names[0]))names.shift()
  if(!names.length||names.length>250)throw Error('Bir dosyada 1–250 öğrenci bulunmalıdır.')
  const seen=new Set()
  for(const name of names){
    if(name.length<2||name.length>54||/[\x00-\x1f]/.test(name))throw Error('Takma adlar 2–54 karakter olmalıdır.')
    const key=name.toLocaleLowerCase('tr')
    if(seen.has(key))throw Error('Tekrarlanan takma ad: '+name)
    seen.add(key)
  }
  return names
}
