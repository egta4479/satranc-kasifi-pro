import {DatabaseSync,backup} from 'node:sqlite'
import {mkdir,chmod,rm} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
// Dedicated private directory; no overwriting an earlier snapshot.
export async function snapshot(source,directory){
 const dest=resolve(directory,'kasif.sqlite')
 const dir=dirname(dest)
 await mkdir(dir,{mode:0o700}) // fails if the destination already exists
 let db,check
 try{
  db=new DatabaseSync(resolve(source),{readOnly:true})
  await backup(db,dest)
  await chmod(dest,0o600)
  check=new DatabaseSync(dest,{readOnly:true})
  if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Yedek bütünlüğü doğrulanamadı.')
  return dest
 }catch(e){check?.close();check=null;db?.close();db=null;await rm(dir,{recursive:true,force:true});throw e}
 finally{check?.close();db?.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 const source=process.env.DATABASE_URL||'school-data/kasif.sqlite',dest=process.argv[2]
 if(/^postgres(ql)?:/.test(source)||!dest)throw Error('SQLite için yeni ve özel bir yedek klasörü belirtin. PostgreSQL için pg_dump kullanın.')
 console.log('Doğrulanmış yedek:',await snapshot(source,dest))
}
