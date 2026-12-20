// Shared navigation model and web components used by both React and the original academy pages.
const schoolId=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'')?v:''
export function studyHref(scope='personal',route='home'){
 const safe=scope==='guest'||scope==='personal'||schoolId(scope)?scope:'personal'
 return '/learn/'+encodeURIComponent(safe)+'/coach6.html#'+route
}
export function rootHref({guest=false,view='home',section='',school=''}={}){
 const q=new URLSearchParams()
 if(guest)q.set('guest','1')
 if(view!=='home')q.set('view',view)
 if(section)q.set('section',section)
 if(view==='school'&&schoolId(school))q.set('school',school)
 return '/'+(q.size?'?'+q.toString():'')
}
export function shellLinks({logged=false,role='',scope='',school=''}={}){
 const guest=!logged,staff=logged&&role==='staff',parent=logged&&role==='parent'
 const context=parent||staff?'personal':schoolId(scope)|| (scope==='guest'?'guest':'personal')
 const training=guest?'guest':context==='guest'?'personal':context
 const root=(view,section='')=>rootHref({guest,view,section,school:schoolId(scope)||school})
 const entries=[{id:'home',name:'Ana sayfa',href:root('home')}]
 if(!parent)entries.push({id:'academy',name:'Akademi',href:studyHref(training)},{id:'play',name:'Satranç oyna',href:root('play')})
 if(logged)entries.push({id:'tournaments',name:'Turnuvalar',href:root('school','tournaments')},{id:'school',name:staff?'Okul yönetimi':parent?'Çocuğum':'Sınıfım',href:root('school')})
 if(!parent)entries.push({id:'progress',name:'Gelişimim',href:studyHref(training,'skills')})
 if(logged)entries.push({id:'settings',name:'Hesabım',href:root('home','settings')})
 else entries.push({id:'signin',name:'Giriş yap',href:'/'})
 return entries
}
export const academyLinks=[
 {id:'roadmap',name:'Öğrenme yolum',route:'roadmap'},
 {id:'home',name:'Günlük antrenman',route:'home'},
 {id:'films',name:'Dersler',route:'films'},
 {id:'real',name:'Bulmacalar',route:'real'},
 {id:'repertoire',name:'Açılışlar',route:'repertoire'},
 {id:'finals',name:'Oyun sonları',route:'finals'},
 {id:'adventure',name:'Macera',route:'adventure'},
 {id:'camp',name:'Turnuva hazırlığı',route:'camp'},
 {id:'learn',name:'Tüm çalışmalar',route:'learn'},
 {id:'parent',name:'Çalışma ayarları',route:'parent'}
]
export function academyActive(page){
 if(academyLinks.some(x=>x.id===page))return page
 if(['film','tale','stories','mylesson','audit'].includes(page))return 'films'
 if(['adaptive','focus14','vision','continue19','depth','think','predict','plans16','strategy','recover'].includes(page))return 'real'
 if(['quest','boss','duel'].includes(page))return 'adventure'
 if(['curriculum','theory','test','exam','course','level','quiz','guided'].includes(page))return 'roadmap'
 if(['weekly','vault','device','profiles','studio','pace','measure','offline','validate','report','sync','tools'].includes(page))return 'parent'
 if(['mind','calm','tournament','review','games','analysis'].includes(page))return 'camp'
 return 'learn'
}
export const isProgress=page=>['skills','tracking','transfer','trends','insights','progress','badges','year','week','errors'].includes(page)
if(typeof window!=='undefined'&&typeof customElements!=='undefined'){
 const element=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el}
 const link=(item,active)=>{const a=element('a','kasif-nav-link',item.name);a.href=item.href;if(item.id===active)a.setAttribute('aria-current','page');return a}
 class KasifNavigation extends HTMLElement{
  static observedAttributes=['logged','account-mode','active','scope','school']
  connectedCallback(){this.render()}
  attributeChangedCallback(){if(this.isConnected)this.render()}
  render(){
   const logged=this.getAttribute('logged')==='true',role=this.getAttribute('account-mode')||'',active=this.getAttribute('active')||'home',scope=this.getAttribute('scope')||'',school=this.getAttribute('school')||''
   const nav=element('nav','kasif-top-nav');nav.setAttribute('aria-label','Ana menü')
   const brand=element('a','kasif-brand');brand.href=rootHref({guest:!logged});brand.setAttribute('aria-label','Satranç Kaşifi Pro ana sayfa')
   const img=element('img');img.src='/favicon.svg';img.alt='';img.width=36;img.height=36
   const title=element('span','kasif-brand-name','Satranç Kaşifi ');title.append(element('b','','Pro'));brand.append(img,title)
   const links=element('div','kasif-nav-links')
   for(const item of shellLinks({logged,role,scope,school}))links.append(link(item,active))
   nav.append(brand,links);this.replaceChildren(nav)
  }
 }
 class KasifAcademyNav extends HTMLElement{
  static observedAttributes=['active','scope']
  connectedCallback(){this.render()}
  attributeChangedCallback(){if(this.isConnected)this.render()}
  render(){
   const nav=element('nav','kasif-academy-links');nav.setAttribute('aria-label','Akademi bölümleri')
   const active=this.getAttribute('active')||'learn',scope=this.getAttribute('scope')||'personal'
   for(const item of academyLinks)nav.append(link({...item,href:studyHref(scope,item.route)},active))
   this.replaceChildren(nav)
  }
 }
 if(!customElements.get('kasif-navigation'))customElements.define('kasif-navigation',KasifNavigation)
 if(!customElements.get('kasif-academy-nav'))customElements.define('kasif-academy-nav',KasifAcademyNav)
}
