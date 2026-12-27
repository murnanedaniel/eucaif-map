import config from './config.js'
import {session,sessionKey,logout} from './auth.js'
import login from './login.js'
import {api,box,h,button,refresh} from './ui.js'
import home from './home.js'
import questions from './questions.js'
import question from './question.js'
import intents from './intents.js'
import profile from './profile.js'
import pulse from './pulse.js'
import how from './how.js'

const routes={'':home,questions,q:question,intents,me:profile,us:pulse,how}
const menu=document.querySelector('#menu'),nav=document.querySelector('#nav')
function toggle(open){
  menu.setAttribute('aria-expanded',open)
  nav.classList.toggle('open',open)
}
menu.onclick=()=>toggle(!nav.classList.contains('open'))
nav.onclick=()=>toggle(false)
const examples=document.querySelector('#examples')
examples.checked=localStorage.getItem('eucaif.examples')!=='off'
examples.onchange=()=>{
  localStorage.setItem('eucaif.examples',examples.checked?'on':'off')
  window.dispatchEvent(new Event('examples'))
}
const header=document.querySelector('header')
if(config.supabaseUrl){
  nav.append(button('Log out',async event=>{
    event.currentTarget.disabled=true
    try {await logout()} finally {nav.lastElementChild.disabled=false}
  },'plain'))
  window.addEventListener('signedout',render)
  window.addEventListener('storage',event=>{
    if((event.key===sessionKey || event.key===null) && (!session() || header.hidden)) render()
  })
}
let controller
async function render(){
  controller?.abort()
  controller=new AbortController()
  const {signal}=controller
  toggle(false)
  const main=document.querySelector('main')
  header.hidden=Boolean(config.supabaseUrl && !session())
  if(header.hidden){
    main.removeAttribute('aria-busy')
    document.title='EuCAIF community map'
    login(main,signal)
    return
  }
  const [path,query]=(location.hash||'#/').slice(2).split('?')
  const [route,id]=path.split('/')
  for(const item of document.querySelectorAll('nav a,.profile')){
    if(item.hash==='#/'+(route==='q'?'questions':route)) item.setAttribute('aria-current','page')
    else item.removeAttribute('aria-current')
  }
  const root=box(route?'page':'map')
  main.replaceChildren(box('loading','Loading '+(route?'page':'map')+'…'))
  main.setAttribute('aria-busy','true')
  try {
    const a=await api('/atlas')
    if(signal.aborted) return
    a.work=Object.fromEntries(a.works.map(w=>[w.id,w]))
    a.question=Object.fromEntries(a.questions.map(q=>[q.id,q]))
    a.domain=Object.fromEntries(a.domains.map(d=>[d.id,d.label]))
    if(!Object.hasOwn(routes,route)) throw new Error('Page not found.')
    await routes[route](root,a,{id,params:new URLSearchParams(query),signal})
    if(signal.aborted) return
    main.replaceChildren(root)
    document.title=(root.querySelector('h1')?.textContent||'Map')+' | EuCAIF community map'
    window.scrollTo(0,0)
  } catch(error) {
    if(signal.aborted) return
    const recovery=error.status===401 && error.message==='Invalid key' && button('Continue signed out',()=>{
      localStorage.removeItem('eucaif.key')
      refresh()
    })
    main.replaceChildren(box('page',h('h1','Could not load this page'),h('p',error.message),
      box('row',button('Retry',refresh),recovery)))
  } finally {if(!signal.aborted) main.removeAttribute('aria-busy')}
}
window.onhashchange=render
render()
