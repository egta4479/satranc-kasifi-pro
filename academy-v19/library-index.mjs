// One catalogue for the original activities, animated lessons and questions.
// Keep each leaf reachable, without rendering the entire catalogue at once.
import {films} from './lessons12.mjs'
import {lessons} from './mastery-lessons.mjs'
import {FOUNDATION} from './roadmap.mjs'
import {normalize19} from './ease19.mjs'
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>i+a)
const activity=(title,description,to,icon='learn')=>({title,description,to,icon,type:'activity'})
const folder=(id,title,description,icon,children)=>({id,title,description,icon,children})
const filmList=ids=>ids.map(i=>({title:films[i][0],description:'Animasyonlu ders',to:'film:'+i,icon:'play',type:'film',film:i}))
const questions=group=>lessons.filter(l=>l.group===group).map(l=>({title:l.name,description:'Sesli soru',to:'listen:'+l.id,icon:'learn',type:'question',question:l.id}))
const foundation=exact=>FOUNDATION.filter(x=>x.exact===exact).map(t=>({title:t.label,description:t.concept,to:t.href+'&free=1',icon:'learn',type:'basic'}))
const questionFolder=(id,title,group)=>folder(id,title,'Soruyu dinle ve yanıtla','learn',questions(group))
const filmFolder=(id,title,description,ids)=>folder(id,title,description,'play',filmList(ids))

export const LIBRARY=[
 folder('temel','Temel kurallar','Taşlar, hareketler ve satrancın kuralları','learn',[
  folder('taslar','Taşların hareketleri','At, fil, kale, vezir, piyon ve şah','learn',foundation(true)),
  folder('kurallar','Özel kurallar ve mat','Rok, terfi, geçerken alma, şah, mat ve pat','flag',foundation(false)),
  filmFolder('sesli','Temel kuralları izle','Taşları hareket ederken gör',[1,3,5,6,8,10]),
  folder('ek','Ek temel alıştırmalar','Daha fazla çalışma seç','target',[
   activity('Temel kuralları tekrar et','Tüm temel konumlar','basics.html','target'),
   activity('Konu alıştırmaları','Ek konular ve uygulamalar','academy.html','learn')
  ])
 ]),
 folder('taktik','Taktik ve mat','Çatal, açmaz, mat ve hamle hesabı','target',[
  filmFolder('mat','Mat kombinasyonları','Tek, iki ve üç hamlede mat',[11,...range(37,46),...range(92,96)]),
  folder('saldiri','Taş kazanma ve saldırı','Taktik fikrini seç','bolt',[
   filmFolder('catal','Çatal, açmaz ve şiş','Aynı anda birden fazla tehdit oluştur',[0,2,9,...range(47,56)]),
   filmFolder('acilan','Açılan saldırı ve çifte şah','Taşın yolunu aç',[7,...range(57,61)]),
   filmFolder('saptirma','Saptırma ve savunucuyu alma','Rakibin savunmasını boz',range(62,71))
  ]),
  folder('savunma','Savunma','Rakibin tehdidine karşı doğru hamleyi bul','flag',[
   filmFolder('dersler','Savunma örnekleri','Tahtadaki örnekleri izle',range(77,81)),
   questionFolder('sorular','Savunma soruları','savunma')
  ]),
  folder('hesap','İleri hamle hesabı','Zihinde hesapla ve karar ver','eye',[
   filmFolder('fedalar','Sessiz hamleler ve fedalar','İleri taktik örnekleri',range(82,91)),
   questionFolder('sorular','Hesaplama soruları','hesap'),
   activity('Zihin tahtası','Taşları oynatmadan hesapla','depth','eye'),
   activity('Hamleden önce','Dört soru, bir hamle','think','eye')
  ]),
  activity('Taktik bulmacaları','Konu ve zorluk seç','real','target'),
  activity('Seviyeme uygun bulmaca','Sistem bir konum seçsin','adaptive','bolt')
 ]),
 folder('acilis','Açılışlar','Maça doğru başla ve repertuvar oluştur','map',[
  filmFolder('ilk','Açılış ilkeleri','Merkezi ele geçir',[4]),
  folder('dersler','Açılış dersleri','Açılış ailesine göre öğren','play',[
   filmFolder('acik','Açık oyunlar','İtalyan, İspanyol, İskoç ve diğerleri',[...range(12,17),34]),
   filmFolder('yariacik','Yarı açık oyunlar','Sicilya, Fransız, Caro-Kann ve diğerleri',range(18,23)),
   filmFolder('vezir','Vezir piyonu açılışları','Vezir Gambiti, Slav ve Yarı Slav',[24,25,27,35]),
   filmFolder('hint','Hint savunmaları','Şah Hint, Nimzo-Hint, Grünfeld ve Benoni',[26,30,31,36]),
   filmFolder('diger','Diğer açılışlar','İngiliz, Réti, Katalan ve Hollanda',[28,29,32,33])
  ]),
  activity('Açılış repertuvarım','Bir açılış dizisini öğren','repertoire','learn'),
  activity('Beklenmedik hamleler','Rakibin farklı cevabına hazırlan','deviation','bolt')
 ]),
 folder('final','Oyun sonları','Az taşla nasıl kazanacağını öğren','flag',[
  activity('Oyun sonu konumları','Tahtada final çöz','finals','play'),
  filmFolder('piyon','Geçer piyon dersleri','Piyonun son sıraya ilerleyişi',range(72,76)),
  questionFolder('sorular','Oyun sonu soruları','final')
 ]),
 folder('strateji','Strateji ve maç analizi','Plan kur, usta oyunlarını ve hatalarını incele','map',[
  folder('plan','Plan kurma','Taş etkinliği ve konum değerlendirme','flag',[
   activity('Plan atölyesi','Bir planı birkaç hamle izle','strategy','flag'),
   activity('Rakibe göre plan kur','12 plan, dört veya sekiz hamle','plans16','target'),
   questionFolder('sorular','Strateji soruları','strateji'),
   activity('Ustalık çalışmaları','Strateji, hesaplama ve dersler','mastery.html','learn')
  ]),
  folder('usta','Usta oyunları','Gerçek oyunlardan kararlar','cup',[
   filmFolder('mat','Ustalardan mat dersleri','Altı tarihi oyun',range(97,102)),
   activity('Ustalardan öğren','200 karar anı','room','cup')
  ]),
  folder('analiz','Maçlarımı incele','Neyi iyi yaptığını ve nerede hata yaptığını gör','map',[
   activity('Maç analizi','Bir maçı adım adım incele','review','map'),
   activity('Maçımdan dersler','Kaçırdığın fırsatı iki yoldan incele','mylesson','target'),
   activity('Rakip ne oynadı?','Kendi maçından veya ustalardan tahmin yap','predict','eye'),
   activity('Oyun tarzım ve açılışlarım','Maçlarından öneriler','insights','map')
  ]),
  folder('turnuva','Turnuva hazırlığı','Süre yönetimi ve gerçek maç hazırlığı','cup',[
   activity('Turnuva kampı','Süreli maç ve kamp','camp','cup'),
   questionFolder('sorular','Turnuva soruları','turnuva')
  ])
 ]),
 folder('antrenman','Oyunlar ve tekrar','Maceralar, günlük çalışmalar ve hatırlama','star',[
  folder('gunluk','Günlük çalışmalar','Hedeflerine göre antrenman yap','clock',[
   activity('Günlük antrenman','Günlük hedefler ve öneriler','daily','star'),
   activity('Antrenman araçları','Detaylı antrenman seçenekleri','tools','target')
  ]),
  folder('macera','Satranç maceraları','Hikâyelerle satranç öğren','flag',[
   activity('Satranç macerası','36 ada ve bölüm sonu rakipleri','adventure','flag'),
   activity('Kıvılcım ve altı deniz','Altı animasyonlu öykü','stories','flag')
  ]),
  activity('Hafıza oyunu','Taşları aklında tut','vision','eye'),
  folder('tekrar','Tekrarlarım','Öğrendiklerini hatırla, hatalarını düzelt','clock',[
   activity('Tekrar zamanı','Hatırlama kartlarını çalış','progress','clock'),
   activity('Hata kartları','Kendi oyunlarından tekrar','errors','target')
  ])
 ])
]

// Older direct URLs still open the corresponding new folders.
const questionAliases=[
 ['final','Oyun sonu soruları','final:sorular'],
 ['strateji','Strateji soruları','strateji:plan:sorular'],
 ['savunma','Savunma soruları','taktik:savunma:sorular'],
 ['hesap','Hesaplama soruları','taktik:hesap:sorular'],
 ['turnuva','Turnuva soruları','strateji:turnuva:sorular']
]
const root={title:'Ders kütüphanesi',description:'Çalışmak istediğin konuyu seç.',children:LIBRARY,path:'',parent:null}
const nodes=new Map([['',root]]),leaves=[]
function index(node){
 for(const item of node.children||[]){
  if(item.children){
   const path=[node.path,item.id].filter(Boolean).join(':')
   const next={...item,path,parent:node.path,trail:[...(node.trail||[]),item.title]}
   nodes.set(path,next);index(next)
  }else leaves.push({...item,parent:node.path,trail:node.trail||[]})
 }
}
index(root)
nodes.set('sorular',{title:'Sesli sorular',description:'Bir soru konusu seç.',path:'sorular',parent:'',children:questionAliases.map(([,title,to])=>activity(title,'Soruyu dinle ve yanıtla','library:'+to,'learn'))})
export const pageSize=8
export function libraryPage(path=''){return nodes.get(path)||null}
export function libraryChildPath(parent,item){return [parent,item.id].filter(Boolean).join(':')}
export function libraryParentForRoute(to){return leaves.find(l=>l.to===to)?.parent||''}
export function filmLibraryPath(category=''){
 return ({temel:'temel:sesli',acilis:'acilis:dersler',taktik:'taktik',usta:'strateji:usta:mat',konu:'sorular'})[category]||''
}
export function searchLibrary(term){
 const q=normalize19(String(term||''))
 if(!q)return []
 const words=q.split(/\s+/)
 const results=leaves.map(l=>{
  const title=normalize19(l.title),haystack=normalize19([l.title,l.description,...l.trail].join(' '))
  if(!words.every(w=>haystack.includes(w)))return null
  return {...l,rank:title===q?0:title.startsWith(q)?1:title.includes(q)?2:3}
 }).filter(Boolean)
 return results.sort((a,b)=>a.rank-b.rank||a.title.localeCompare(b.title,'tr'))
}
export function libraryLeaves(){return leaves.slice()}
