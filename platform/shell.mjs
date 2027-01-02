import './piece-themes.mjs'
// Shared navigation model and web components used by both React and the original academy pages.
const schoolId=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'')?v:''
export function studyHref(scope='personal',route='learn'){
 const safe=scope==='guest'||scope==='personal'||schoolId(scope)?scope:'personal'
 return '/learn/'+encodeURIComponent(safe)+'/coach6.html#'+route
}
export function rootHref({guest=false,view='home',section='',school='',assignment='',returnScope=''}={}){
 const q=new URLSearchParams()
 if(guest)q.set('guest','1')
 if(view!=='home')q.set('view',view)
 if(section)q.set('section',section)
 if(view==='school'&&schoolId(school))q.set('school',school)
 if(view==='school'&&section==='assignments'&&schoolId(assignment))q.set('assignment',assignment)
 if(view==='school'&&section==='assignments'&&schoolId(returnScope))q.set('return',returnScope)
 return '/'+(q.size?'?'+q.toString():'')
}
export const assignmentHref=(school,assignment='',returnScope='personal')=>rootHref({view:'school',section:'assignments',school,assignment,returnScope})
export function shellLinks({logged=false,role='',scope='',school=''}={}){
 if(logged&&role==='parent')return [{id:'home',name:'Ana Sayfa',href:rootHref()}]
 const guest=!logged,staff=logged&&role==='staff'
 const context=staff?'personal':schoolId(scope)|| (scope==='guest'?'guest':'personal')
 const training=guest?'guest':context==='guest'?'personal':context
 const root=(view,section='')=>rootHref({guest,view,section,school:schoolId(scope)||school})
 const entries=[{id:'home',name:'Ana Sayfa',href:root('home')}]
 if(!staff){
  entries.push({id:'academy',name:'Eğitimim',href:studyHref(training)},
   {id:'play',name:'Maç Yap',href:root('play')},
   {id:'tournaments',name:'Turnuvalar',href:root('school','tournaments')},
   {id:'progress',name:'Gelişimim',href:studyHref(training,'skills')},
   {id:'settings',name:'Ayarlar',href:studyHref(training,'settings')})
 }else{
  if(staff)entries.push({id:'academy',name:'Eğitimim',href:studyHref(training)},{id:'play',name:'Maç Yap',href:root('play')})
  entries.push({id:'tournaments',name:'Turnuvalar',href:root('school','tournaments')},{id:'school',name:'Okul yönetimi',href:root('school')})
  if(staff)entries.push({id:'progress',name:'Gelişimim',href:studyHref(training,'skills')})
  entries.push({id:'settings',name:'Ayarlar',href:root('home','settings')})
 }
 return entries
}
export const academyLinks=[
 {id:'learn',name:'Eğitimim',route:'learn'},
 {id:'library',name:'Ders kütüphanesi',route:'library'}
]
export function academyActive(page){
 if(['home','learn','roadmap','curriculum','theory','test','exam','course','level','quiz','guided','step','next','placement20'].includes(page))return 'learn'
 if(['settings','parent','vault','device','profiles','studio','pace','offline','sync','tools'].includes(page))return 'settings'
 return 'library'
}
export const isProgress=page=>['skills','tracking','transfer','trends','insights','progress','badges','year','week','errors','weekly','report','measure','validate'].includes(page)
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
