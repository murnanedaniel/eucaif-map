import config from './config.js'
import {session,sessionKey} from './auth.js'
import {api,action,button,empty,link,h,plink,icon,tool} from './ui.js'
import {gate} from './gate.js'
import {scene} from './scene.js'
import {library,updateList} from './library.js'
import {mainFields,inField} from './people.js'
import {person,suppressed,claim} from './person.js'
import {paper,about,comparison} from './evidence.js'
import {lately} from './entries.js'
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
  Object.assign(a,{me,person:index(a.people)})
  for(const p of a.people) p.main=mainFields(p,a.fields)
  root.hidden=true
  $('main').hidden=false
  const map=scene(a,(k,i)=>navigate('#/'+k+'/'+encodeURIComponent(i)))
  const landing=$('#landing')
  landing.textContent=a.people.length+' people and '+a.papers.length.toLocaleString('en-GB')+' papers in AI for fundamental physics.'
  const recent=lately(a.people)
  if(recent) landing.append(recent)
  landing.hidden=!!path()[0]||!!history.state?.query
  const dismiss=()=>{landing.hidden=true}
  $('#overlay').addEventListener('pointerdown',dismiss,{once:true})
  for(const event of ['click','input']) document.addEventListener(event,dismiss,{once:true})
  $('#overlay').addEventListener('wheel',dismiss,{once:true})
  document.addEventListener('keydown',e=>{if(e.key==='Escape') dismiss()})
  $('#query').prepend(icon('search'))
  $('#back').prepend(icon('back'))
  tool($('#close'),'close','Close')
  let panel=false
  const menu=search(a,()=>filterBy('field',null),open=>{
    content.hidden=open
    aside.hidden=!open&&!panel
    aside.classList.toggle('wide',!open&&path()[0]==='compare')
    if(open&&aside.dataset.sheet==='collapsed') resizeSheet('half')
    map.busy(!aside.hidden)
  })
  a.entryLinks=map.entryLinks
  a.highlight=map.highlight
  a.matches=map.matches
  const directory=[]
  function personLink(p){
    const anchor=plink(p)
    directory.push({anchor,id:encodeURIComponent(p.id)})
    return anchor
  }
  for(const p of a.people.slice().sort((x,y)=>x.name.localeCompare(y.name)))
    $('#people-links').append(h('li',personLink(p)))
  updateList()
  const owner=me&&a.person[me.id]
  $('#owner').append(me?.hidden?link('#/hidden','My hidden profile'):owner?me.claimed?personLink(owner):action('Claim your profile',()=>claim(me.id)):'')
  if(owner&&me.claimed&&!me.hidden) directory.at(-1).anchor.textContent=owner.name.split(' ')[0]
  document.addEventListener('focusin',e=>{
    if(e.target.hash?.startsWith('#/people/')) map.preview(decodeURIComponent(e.target.hash.slice(9)))
  })
  document.addEventListener('focusout',e=>{
    if(e.target.hash?.startsWith('#/people/')) map.preview()
  })
  let version=0,state={},current,selection
  for(const view of ['people','papers']) $('#'+view+'-mode').onclick=()=>{
    if(view!==state.view||!aside.hidden) navigate(view==='people'?'#/people':'#/')
  }
  const close=()=>navigate(state.view==='people'?'#/people':'#/')
  function save(){
    history.replaceState({...state,query:menu.query(),cam:map.snapshot(),sheet:aside.dataset.sheet,scroll:content.scrollTop},'')
  }
  function navigate(hash,topic){
    save()
    const previous=history.state
    const paper=hash.startsWith('#/paper/')
    const people=hash==='#/people'||hash.startsWith('#/people/')
    const home=people&&state.view==='people'?(!panel?previous.cam:state.home):undefined
    const next={topic,back:true,field:paper||people&&state.view==='people'?state.field:null}
    if(home) next[hash==='#/people'?'cam':'home']=home
    if(paper&&aside.dataset.sheet==='full') next.sheet='full'
    history.pushState(next,'',hash)
    render(history.state)
  }
  function filterBy(key,value){
    save()
    const next={...history.state,back:true,[key]:value===state[key]?null:value,scroll:0}
    if(state.view!=='people') next.cam=null
    history.pushState(next,'',location.hash)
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
  const showAll=button('Show all',()=>filterBy('field',null))
  $('#fields').append(showAll)
  async function render(saved={}){
    const v=++version,[page,id]=path()
    if(['intent','questions','question','conference','fact'].includes(page)){
      history.replaceState(null,'','#/')
      return render()
    }
    if(publicPage(page)) return reload()
    current=location.hash
    const people=page==='people',kind=people?(id?'person':''):page
    a.view=people?'people':'papers'
    state={view:a.view,back:saved.back,tab:saved.tab,topic:saved.topic,field:saved.field??null,year:saved.year,home:saved.home}
    if(saved.view!==a.view) history.replaceState({...saved,view:a.view},'')
    $('#people-mode').setAttribute('aria-pressed',people)
    $('#papers-mode').setAttribute('aria-pressed',!people)
    for(const {anchor,id} of directory) anchor.href='#/'+(people?'people':'person')+'/'+id
    const count=a.people.filter(p=>inField(p,state.field)).length
    $('#counts').textContent=people&&state.field!=null?count+(count===1?' person':' people')+(state.field==null?'':' in '+a.fields[state.field].label):
      ''
    openFields(false)
    showAll.hidden=state.field==null
    toggle.textContent=state.field==null?'Fields':'Fields (1)'
    fields.forEach((b,i)=>{
      b.setAttribute('aria-pressed',state.field===i)
      b.hidden=people&&state.field!==i&&!a.people.some(p=>inField(p,i))
    })
    panel=!!kind
    aside.classList.toggle('wide',kind==='compare'&&!saved.query)
    aside.hidden=!panel
    $('#map-legend').hidden=!people||!a.person[id]
    if(kind||people) dismiss()
    aside.dataset.sheet=saved.sheet||'half'
    syncSheet()
    content.replaceChildren()
    const filter={state,year:y=>filterBy('year',y)}
    try{
      const item=({person:a.person,paper:a.papers})[kind]?.[id]
      const pages={about,list:library}
      if(me?.hidden) pages.hidden=suppressed
      let indices=item?.papers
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
      const ties=kind==='person'&&item?[...item.coauthors.filter(c=>c.papers.some(i=>a.papers[i].c.length<6)).map(c=>[c.id,true]),
        ...item.unexplored.map(u=>[u.id,people&&u.known?.length?'known':false])]:undefined
      selection=cam=>map.select(kind,id,filter.indices,state.field,cam,ties,a.view)
      selection(saved.cam)
      menu.restore(saved.query,state.field,a.view)
      if(!kind) return
      if(!item&&!Object.hasOwn(pages,kind)&&kind!=='compare') throw Error('This selection is unavailable.')
      content.append(empty('Loading…'))
      const view=kind==='person'?person(a,item,filter):kind==='paper'?await paper(a,item):
        kind==='compare'?await comparison(a,indices):pages[kind](a)
      if(v!==version) return
      content.replaceChildren(view)
      content.scrollTop=saved.scroll||0
      if(!menu.visible()&&!content.inert) content.focus({preventScroll:true})
    }catch(error){
      if(v===version) content.replaceChildren(empty(error.message),button('Retry',()=>render(saved)))
    }
  }
  $('#back').onclick=()=>menu.visible()?menu.close():state.back?history.back():close()
  $('#close').onclick=()=>{
    if(menu.visible()) menu.close()
    if(panel) close()
  }
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#/"]')
    if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return
    e.preventDefault();navigate(link.hash,link.topic)
  })
  document.onkeydown=e=>{
    if(e.key==='Escape'){
      if(toggle.getAttribute('aria-expanded')==='true') openFields(false)
      else if(menu.visible()) {e.preventDefault();menu.close()}
      else if(!aside.hidden) close()
      else if($('#people-links').contains(e.target)) $('#'+state.view+'-mode').focus()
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
  function syncSheet(){
    content.inert=$('#results').inert=phone.matches&&aside.dataset.sheet==='collapsed'
  }
  phone.addEventListener('change',syncSheet)
  function resizeSheet(size){
    aside.dataset.sheet=size
    syncSheet()
    if(size==='collapsed') content.scrollTop=0
    selection?.()
  }
  if(me?.hidden&&!path()[0]) history.replaceState(null,'','#/hidden')
  render(history.state||{})
}
start().catch(e=>{root.hidden=false;root.replaceChildren(empty(e.message),button('Retry',reload))})
