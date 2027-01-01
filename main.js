import config from './config.js'
import {session,sessionKey} from './auth.js'
import {api,action,button,route,empty,link} from './ui.js'
import {gate} from './gate.js'
import {scene} from './scene.js'
import {library,updateList} from './library.js'
import {people,questions,conference} from './directory.js'
import {person,suppressed,claim} from './person.js'
import {paper,fact,comparison} from './evidence.js'
import {question,about} from './discussion.js'
import {search} from './search.js'

const $=s=>document.querySelector(s),aside=$('aside'),content=$('#content'),root=$('#gate')
function path(){
  try{return location.hash.slice(2).split('/').map(decodeURIComponent)}
  catch{return ['invalid']}
}
const index=rows=>Object.fromEntries(rows.map(r=>[r.id,r]))
const publicPage=kind=>kind==='enter'||kind==='i'
const reload=()=>location.reload()
window.addEventListener('signedout',reload)
window.addEventListener('storage',e=>{if(e.key===sessionKey&&!e.newValue) reload()})

async function start(){
  const [kind,id]=path()
  if(publicPage(kind)||(config.supabaseUrl&&!session())){
    window.onhashchange=reload
    return gate(root,kind,id)
  }
  const [a,me]=await Promise.all([api('/scene'),api('/me/person')])
  for(const w of a.papers) w.t=w.t.replaceAll(' -- ',' – ')
  Object.assign(a,{me,person:index(a.people),question:index(a.questions)})
  root.hidden=true
  $('main').hidden=false
  const map=scene(a,(k,i)=>navigate('#/'+k+'/'+i))
  const menu=search(a,()=>filterBy('field',null),open=>{
    const busy=open||!aside.hidden
    $('#fact').hidden=busy
    map.busy(busy)
  })
  a.highlight=map.highlight
  updateList()
  const owner=me&&a.person[me.id]
  $('#owner').append(me?.hidden?link('#/hidden','My hidden profile'):owner?me.claimed?route('person',me.id,owner.name):action('Claim your profile',()=>claim(me.id)):'')
  $('#counts').textContent=a.people.length+' researchers · '+a.papers.length.toLocaleString('en-GB')+' works'
  let factIndex=0,version=0,state={},current,selection
  function next(){
    const f=a.facts[factIndex++%a.facts.length]
    if(f) $('#fact').replaceChildren(route('fact',f.id,f.text),button('Next',next))
  }
  next()
  function save(){
    history.replaceState({...state,query:menu.query(),cam:map.snapshot(),sheet:aside.dataset.sheet,scroll:content.scrollTop},'')
  }
  function navigate(hash,topic){
    save()
    const paper=hash.startsWith('#/paper/')
    history.pushState({topic,field:paper?state.field:null,sheet:paper&&aside.dataset.sheet==='full'?'full':'half'},'',hash)
    render(history.state)
  }
  function filterBy(key,value){
    save()
    const next={...history.state,[key]:value===state[key]?null:value,scroll:0,cam:null}
    const [kind,id]=path()
    const hash=kind==='question'?'#/question/'+id+(next.field==null?'':'/'+next.field):location.hash
    history.pushState(next,'',hash)
    render(history.state)
    if(key==='year') $('#publications')?.scrollIntoView({block:'start'})
  }
  const toggle=$('#field-toggle')
  function openFields(open){
    toggle.setAttribute('aria-expanded',open)
  }
  toggle.onclick=()=>openFields(toggle.getAttribute('aria-expanded')!=='true')
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('footer')) openFields(false)})
  const fields=a.fields.map((f,i)=>button(f.label,()=>filterBy('field',i),'f'+i))
  $('#fields').append(...fields)
  async function render(saved={}){
    const v=++version,[kind,id,fieldId]=path()
    if(kind==='intent'){
      history.replaceState(null,'','#/')
      return render()
    }
    if(publicPage(kind)) return reload()
    current=location.hash
    state={topic:saved.topic,field:saved.field??(kind==='question'&&a.fields[fieldId]?Number(fieldId):null),year:saved.year,bar:saved.bar}
    openFields(false)
    toggle.textContent=state.field==null?'Fields':'Fields · '+a.fields[state.field].label
    fields.forEach((b,i)=>b.setAttribute('aria-pressed',state.field===i))
    aside.hidden=!kind
    $('#map-legend').hidden=kind!=='person'
    menu.restore(saved.query,state.field)
    aside.classList.toggle('wide',kind==='compare'||kind==='questions')
    aside.dataset.sheet=saved.sheet||'half'
    syncSheet()
    content.replaceChildren()
    const filter={state,bar:i=>filterBy('bar',i),field:f=>filterBy('field',f),year:y=>filterBy('year',y)}
    try{
      const item=({person:a.person,paper:a.papers,question:a.question,fact:index(a.facts)})[kind]?.[id]
      const pages={about,questions,people,conference,list:library}
      if(me?.hidden) pages.hidden=suppressed
      let indices=item?.bars?.[state.bar]?.papers??item?.papers
      if(kind==='compare'){
        if(!/^\d+-\d+$/.test(id)) throw Error('Invalid comparison')
        indices=id.split('-').map(Number)
        if(indices.some(i=>!a.papers[i])) throw Error('Paper unavailable')
      }
      if(kind==='paper'&&item) indices=[item.i,...item.near]
      filter.indices=indices?.filter(i=>{
        const w=a.papers[i]
        return (state.field==null||w.f===state.field)&&(!state.year||w.y===state.year)
      })
      selection=[kind,id,filter.indices,state.field]
      const ties=kind==='person'&&item?[...item.coauthors.map(c=>[c.id,true]),...item.unexplored.map(u=>[u.id,false])]:undefined
      selection.push(undefined,ties)
      map.select(...selection.slice(0,4),saved.cam,ties)
      if(!kind) return
      if(!item&&!Object.hasOwn(pages,kind)&&kind!=='compare') throw Error('This selection is unavailable.')
      content.append(empty('Loading…'))
      const view=kind==='person'?person(a,item,filter):kind==='paper'?await paper(a,item):
        kind==='question'?question(a,item,filter):
        kind==='fact'?fact(a,item,filter):kind==='compare'?await comparison(a,indices):pages[kind](a)
      if(v!==version) return
      content.replaceChildren(view)
      content.scrollTop=saved.scroll||0
      if(!menu.visible()&&!content.inert) (kind==='people'?content.querySelector('input'):content).focus({preventScroll:true})
    }catch(error){
      if(v===version) content.replaceChildren(empty(error.message),button('Retry',()=>render(saved)))
    }
  }
  $('#close').onclick=()=>navigate('#/')
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#/"]')
    if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return
    e.preventDefault();navigate(link.hash,link.topic)
  })
  document.onkeydown=e=>{
    if(e.key==='Escape'){
      if(toggle.getAttribute('aria-expanded')==='true') openFields(false)
      else if(menu.visible()) menu.close()
      else if(!aside.hidden) navigate('#/')
    }
    if(e.key==='/'&&!e.target.matches('input,textarea,select')){
      e.preventDefault();menu.open()
    }
  }
  window.onpopstate=()=>render(history.state||{})
  window.onhashchange=e=>{if(!e.newURL||location.hash!==current) render()}
  const handle=$('#handle'),steps=['collapsed','half','full']
  let startY
  handle.onpointerdown=e=>{handle.setPointerCapture(e.pointerId);startY=e.clientY}
  handle.onpointerup=e=>{
    const dy=startY-e.clientY,i=steps.indexOf(aside.dataset.sheet)
    if(Math.abs(dy)>18) resizeSheet(steps[Math.max(0,Math.min(2,i+Math.sign(dy)))])
  }
  handle.onclick=e=>{if(!e.detail||Math.abs(startY-e.clientY)<=18) resizeSheet(steps[(steps.indexOf(aside.dataset.sheet)+1)%3])}
  const phone=matchMedia('(max-width: 760px)')
  function syncSheet(){content.inert=phone.matches&&aside.dataset.sheet==='collapsed'}
  phone.addEventListener('change',syncSheet)
  function resizeSheet(size){
    aside.dataset.sheet=size
    syncSheet()
    if(size==='collapsed') content.scrollTop=0
    if(selection) map.select(...selection)
  }
  if(me?.hidden&&!path()[0]) history.replaceState(null,'','#/hidden')
  render(history.state||{})
}
start().catch(e=>{root.hidden=false;root.replaceChildren(empty(e.message),button('Retry',reload))})
