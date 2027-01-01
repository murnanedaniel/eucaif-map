import config from './config.js'
import {verify,loginWithPassword} from './auth.js'
import {h,el,form,submit,field,action,button,api,empty} from './ui.js'
import {counts,connection} from './connections.js'
import {timeline} from './person.js'
import {scene} from './scene.js'

async function backdrop(){
  const response=await fetch('./backdrop.bin')
  if(!response.ok) return
  const bytes=new Int16Array(await response.arrayBuffer()),papers=[]
  for(let i=0;i<bytes.length;i+=3) papers.push({p:Array.from(bytes.subarray(i,i+3),x=>x/25000),f:0})
  scene({papers,people:[],regions:[]},null,true)
}
export async function gate(root,kind,id){
  document.body.classList.add('gated')
  backdrop().catch(()=>{})
  if(kind==='enter'){
    // Links work once. A mail scanner may have opened this one first, so failure leads to a new link.
    root.replaceChildren(empty('Signing in…'))
    try{await verify(id)}
    catch(error){
      if(!(error.status<500)) return root.replaceChildren(empty(error.message),button('Try again',()=>location.reload()))
      history.replaceState(null,'','#/')
      signIn(root)
      return root.prepend(h('p','This link has already been used or has expired. Ask for a new one.'))
    }
    history.replaceState(null,'','#/')
    location.reload()
  }else if(kind==='i'){
    const path='/invite/'+encodeURIComponent(id)
    const p=await api(path)
    root.replaceChildren(h('h1',p.name),empty(p.aff),h('p',counts(p.papers,p.small)),
      ...(p.unexplored.length?[h('section',empty('Close to your recent work, and no sign that you know each other.'),connection(p,p.unexplored[0]))]:[]),
      action('Claim my profile',async()=>{
        await api(path+'/claim','POST')
        root.textContent='If the address is still valid, a link is on its way. It can take a few minutes.'
      },'primary'),
      button("This isn't me",()=>{location.replace('#/')}),
      action('Hide this profile',async()=>{
        if(!confirm('Hide this profile and revoke its invitations? The owner can sign in to restore it. Your name stays in the author lists of public papers.')) return
        await api(path+'/remove','POST')
        root.textContent='Profile hidden. Sign in by email to show it again or remove it permanently.'
      }),
      ...(p.recent.length?[h('section',h('h2','Recent papers'),p.recent.map(t=>h('article',t.replaceAll(' -- ',' – ')))),
        h('section',h('h2','Mapped works by year'),timeline(p.by_year))]:[]))
  }else signIn(root)
}
function signIn(root){
  const email=el('input',{type:'email',required:true,autocomplete:'email'})
  const password=el('input',{type:'password',required:true,autocomplete:'current-password'})
  function login(link){
    root.replaceChildren(form(async()=>{
      if(link){
        await api('/login-link','POST',{email:email.value.trim()})
        return 'If we know this address, a link is on its way.'
      }
      await loginWithPassword(email.value.trim(),password.value)
      location.reload()
    },field('Email',email),!link&&field('Password',password),submit(link?'Email me a link':'Sign in')))
    if(config.links) root.append(button(link?'Use a password':'Use an email link',()=>login(!link)))
  }
  login(config.links)
}
