import {createMap} from './map.js'
import {h,box,el,form,input,area,submit,write,go,qlink,dot,link,api,action,empty,button,qselect,visible,onExamples,member,authors,source,token} from './ui.js'
import {intent} from './intents.js'

const samples=['I calibrate jets with normalising flows','I search for gravitational waves from binary mergers',"I'm a new PhD student who wants to learn simulation-based inference"]
export default async function home(root,a,{params,signal}){
  const [members,intents]=await Promise.all([api('/members'),api('/intents')])
  const panel=box('floating panel')
  const search=input('Search works',2000)
  search.type='search'
  search.setAttribute('aria-label','Search works')
  search.setAttribute('aria-keyshortcuts','/')
  const question=qselect(a.questions,'All questions',params.get('question'))
  const domains=box('domains'),years=box('years')
  let domain='',year='All',place=null,detail=null,base,version=0,showingResults=false
  const map=createMap(root,a,pick,signal)
  const list=box('srList')
  const count=el('div',{className:'meta',role:'status'})
  const filters=box('floating filters',years,question,domains,box('symbols','○ Member   ◆ Open   ◇ Sealed'),count)
  const toggle=button('Filters',()=>{filters.classList.toggle('expanded');toggle.setAttribute('aria-expanded',filters.classList.contains('expanded'))},'floating filterToggle')
  const collapse=button('Hide',()=>{
    panel.classList.toggle('folded')
    map.resize()
    collapse.textContent=panel.classList.contains('folded')?'Show panel':'Hide'
  },'fold')
  const content=box('panelBody')
  panel.append(collapse,content)
  function show(...nodes){
    content.replaceChildren(...nodes)
    panel.scrollTop=0
    if(panel.classList.contains('folded')) {panel.classList.remove('folded');map.resize()}
    collapse.textContent='Hide'
    filters.classList.remove('expanded')
    toggle.setAttribute('aria-expanded','false')
  }
  const text=area("Two sentences on what you work on, or what you'd like to work on",2000)
  text.autocomplete='off'
  text.minLength=20
  text.setAttribute('aria-label','Describe your work')
  const intro=form(async()=>{
    const value=text.value.trim()
    if(value.length<20) throw new Error('Write at least 20 characters.')
    const v=++version
    const response=await api('/place','POST',{text:value})
    if(v!==version||signal.aborted) return
    place=response
    detail=null
    domain='';year='All';question.value=''
    showingResults=true
    base=()=>results(value)
    update();base();map.fly(place)
  },h('h1','Where do you sit in EuCAIF?'),text,submit('Find my place'),empty('Nothing you type here is stored.'),
  box('samples',h('strong','Try an example'),samples.map(s=>button(s,()=>{text.value=s;text.focus()}))))
  function start(){
    version++;showingResults=false;place=null;detail=null;search.value=''
    base=()=>show(intro)
    base();update();map.fly(null,1)
  }
  const back=()=>button('← Back',()=>{
    version++
    if(detail){detail=null;base();map.fly(place,place?3:1)}
    else start()
  },'plain')
  function item(w){
    return h('article',box('meta',dot(w.domain),a.domain[w.domain],' · ',w.year,' · ',w.kind),
      button(w.title,()=>pick(w),'title'),h('p',w.gist),box('meta',authors(w),' ',source(w.url,'Source')))
  }
  function results(value){
    const people=place.members.filter(visible),ideas=place.intents.filter(visible)
    const bridge=place.bridge && a.work[place.bridge.work_id]
    function compact(w,withGist=false){
      const author=w.authors[0] ? w.authors[0]+(w.n_authors>1?' et al.':'') : ''
      const title=link('#/?work='+w.id,w.title)
      title.onclick=event=>{
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return
        event.preventDefault()
        pick(w)
      }
      return h('article',box('workTitle',dot(w.domain),title),
        withGist && h('p',w.gist),box('meta',[a.domain[w.domain],w.year,author].filter(Boolean).join(', ')))
    }
    const keep=action('Keep this place',async()=>{
      const visibility=token()?(await api('/me')).about.visibility:'matching'
      await write('/me',{about:{value,visibility}},'PUT');go('#/me')
    },'primary')
    show(box('results',back(),h('h2','Closest work'),place.works.slice(0,3).map(w=>compact(a.work[w.id])),
      h('h2','The same problem in another field'),bridge?compact(bridge,true):empty('No close work in another field.'),
      h('h2','People and ideas nearby'),people.length?people.map(member):empty("Nobody nearby has joined yet. You'd be the first."),
      ideas.map(i=>intent(i,a)),h('h2','Questions near you'),place.questions.length?place.questions.map(q=>
        h('article',qlink(a.question[q.id]),box('meta','via ',a.work[q.because].title))):empty('No linked questions yet.'),
      empty(token()?'This replaces your work description and keeps its visibility.':'Start an anonymous profile. Your text will be used for matching.'),
      box('keepFooter',keep)))
  }
  async function pick(p){
    version++
    detail=p
    if(p.domain && ((domain && p.domain!==domain) || (year!=='All' && String(p.year)!==year) ||
        (question.value&&!p.questions.includes(question.value)))){
      domain='';year='All';question.value='';update()
    }
    map.fly(p,place?4:3)
    if(p.mode) return show(back(),intent(p,a))
    if(!p.domain) return show(back(),member(p))
    const abstract=empty('Loading abstract…')
    show(back(),box('meta',dot(p.domain),a.domain[p.domain],' · ',p.year,' · ',p.kind),
      h('h2',p.title),h('p',authors(p)),source(p.url,'View source'),h('p',p.gist),
      box('',p.questions.map(id=>h('p',qlink(a.question[id])))),h('h3','Abstract'),abstract,
      h('h3','Similar work'),box('',p.near.map(id=>button(a.work[id].title,()=>pick(a.work[id]),'plain'))))
    try {abstract.textContent=(await api('/works/'+p.id)).abstract||'No abstract available.'}
    catch(error) {abstract.replaceChildren(error.message,' ',button('Retry',()=>pick(p)))}
  }
  const searchForm=form(async()=>{
    const v=++version
    if(!search.value.trim()) throw new Error('Enter a search term.')
    const refs=await api('/search?q='+encodeURIComponent(search.value.trim()))
    if(v!==version || signal.aborted) return
    detail=null
    showingResults=false
    base=()=>show(back(),h('h2','Search results'),refs.length?empty('Matches by text or topic.'):empty('No works found. Try a method or a field.'),...refs.map(r=>item(a.work[r.id])))
    base()
  },search,submit('Search'))
  searchForm.className='floating search'
  search.onsearch=()=>{if(!search.value) start()}
  root.append(panel,searchForm,toggle,filters,list)
  const domainButtons=a.domains.map(d=>button([dot(d.id),d.label],()=>{domain=domain===d.id?'':d.id;update()}))
  domains.append(...domainButtons)
  const yearButtons=['All','2024','2025','2026'].map(y=>button(y,()=>{year=y;update()}))
  years.append(...yearButtons)
  function update(){
    domainButtons.forEach((b,i)=>b.setAttribute('aria-pressed',domain===a.domains[i].id))
    yearButtons.forEach(b=>b.setAttribute('aria-pressed',year===b.textContent))
    const works=a.works.filter(w=>(!domain||w.domain===domain)&&(year==='All'||year===String(w.year)))
    const points=works.map(w=>question.value?{...w,dim:!w.questions.includes(question.value),highlight:w.questions.includes(question.value)}:w)
    if(question.value) points.sort((a,b)=>Number(b.dim)-Number(a.dim))
    const others=[...members,...intents].filter(p=>visible(p)&&Number.isFinite(p.x)&&Number.isFinite(p.y))
    const active=points.filter(p=>!p.dim)
    count.textContent=active.length?active.length+' works'+(question.value?' highlighted':''):'No works match these filters.'
    map.update([...points,...others],place)
    toggle.textContent=domain||year!=='All'||question.value?'Filtered':'Filters'
    const entries=[...active,...others]
    list.replaceChildren(h('details',h('summary','Browse map results'),entries.map(p=>
      button((p.example?'Example · ':'')+(p.domain?a.domain[p.domain]+' · ':'')+(p.title||p.name||p.handle||'Sealed intent'),()=>{pick(p);panel.tabIndex=-1;panel.focus()}))))
  }
  question.onchange=update
  base=()=>show(intro)
  base()
  onExamples(signal,()=>{
    update()
    if(detail?.example&&!visible(detail)) {detail=null;base();map.fly(place,place?3:1)}
    else if(!detail && showingResults) base()
  })
  if(Object.hasOwn(a.work,params.get('work'))) pick(a.work[params.get('work')])
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(filters.classList.contains('expanded')) toggle.click()
      else back().click()
    }else if(e.key==='/'&&!e.target.matches('input,textarea,select')){
      e.preventDefault();search.focus()
    }
  },{signal})
}
