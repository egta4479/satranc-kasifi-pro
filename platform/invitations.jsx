import {useState,useEffect,useRef} from 'react'
import {Copy,Download,QrCode} from 'lucide-react'
import QRCode from '../vendor/qr/index.js'
import {invitationLink} from '../lib/onboarding.mjs'
export function InviteCard({invite,name,test,onCancel}){
 const ref=useRef(null),[open,O]=useState(false),[status,S]=useState('')
 const link=invitationLink(location.origin,invite)
 useEffect(()=>{
  if(!open||!ref.current)return
  try{
   const qr=new QRCode(-1,0);qr.addData(link);qr.make()
   const size=qr.getModuleCount(),scale=6,canvas=ref.current
   canvas.width=canvas.height=(size+8)*scale
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000'
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)
  }catch{S('QR kod üretilemedi. Davet bağlantısını kullanın.')}
 },[open,link])
 async function copy(value){try{await navigator.clipboard.writeText(value);S('Kopyalandı.')}catch{S('Alanı seçip elle kopyalayabilirsiniz.')}}
 return <article className="invite-card"><div className="line"><b className="grow">{name||'Topluluk üyeliği'} · {invite.role==='Oyuncu'?'Oyuncu':'Topluluk yöneticisi'}</b><button onClick={onCancel}>İptal et</button></div><small>Son kullanım: {new Date(invite.until).toLocaleDateString('tr-TR')}</small><label>Davet kodu<input readOnly value={invite.code} onFocus={e=>e.target.select()}/></label>{!test&&<><div className="roster-actions"><button onClick={()=>copy(invite.code)}><Copy/> Kodu kopyala</button><button onClick={()=>copy(link)}><Copy/> Bağlantıyı kopyala</button><button onClick={()=>O(!open)} aria-expanded={open}><QrCode/> QR kod {open?'gizle':'göster'}</button></div>{open&&<div><label>Katılım bağlantısı<input readOnly value={link} onFocus={e=>e.target.select()}/></label><canvas ref={ref} aria-label="Okula katılım QR kodu"/><button onClick={()=>{if(!ref.current)return;const a=document.createElement('a');a.href=ref.current.toDataURL('image/png');a.download='satranc-daveti.png';a.click()}}><Download/> QR kodu indir</button><small>Bağlantıyı veya QR kodunu yalnızca davet edilen kişiyle ya da velisiyle paylaşın. Telefonun erişebildiği bir sunucu adresi kullanın.</small></div>}</>}{status&&<p role="status">{status}</p>}</article>
}
export function exportInvitations(invites,kids){
 const safe=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const rows=[['Takma ad','Yetki','Davet kodu','Katılım bağlantısı','Son kullanım'],...invites.map(i=>[kids.find(k=>k.id===i.kid)?.name||'',i.role==='Oyuncu'?'Oyuncu':'Topluluk yöneticisi',i.code,invitationLink(location.origin,i),new Date(i.until).toLocaleDateString('tr-TR')])]
 const blob=new Blob(['\uFEFF',rows.map(r=>r.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='satranc-davetleri.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
