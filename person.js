import {h,box,el,form,area,submit,field,action,button,api,source,empty,section,papers} from './ui.js'

import {entries} from './entries.js'
import {connections,counts} from './connections.js'
import {add,signOut} from './library.js'

export function timeline(counts,a,p,filter){
  const years=Object.keys(counts).filter(Number).map(Number)
  if(!years.length) return ''
  const first=Math.min(...years),last=Math.max(...years),peak=Math.max(...Object.values(counts))
  const bars=box('bars')
  const fields=new Map()
  for(const j of p.papers){
    const w=a.papers[j],key=w.y+'-'+w.f
    fields.set(key,(fields.get(key)||0)+1)
  }
  const table=h('table',h('caption','Mapped works by year'),
    h('tr',h('th','Year'),h('th','Works'),a.fields.map(f=>h('th',f.label))))
  for(let y=first;y<=last;y++){
    const n=counts[y]||0,label=y+', '+n+(n===1?' paper':' papers')
    table.append(h('tr',h('th',y),h('td',n),a.fields.map((_,i)=>h('td',fields.get(y+'-'+i)||0))))
    const bar=el('button',{title:label,'aria-label':label,'aria-pressed':filter.state.year===y,onclick:()=>filter.year(y)})
    a.fields.forEach((f,i)=>{
      const k=fields.get(y+'-'+i)
      if(!k) return
      const segment=el('span',{className:'f'+i})
      segment.style.height=100*k/peak+'%'
      bar.append(segment)
    })
    bars.append(bar)
  }
  return box('timeline',box('sr',table),bars,box('row',h('span',String(first)),filter.state.year?button('Clear '+filter.state.year,()=>filter.year(null)):'',h('span',String(last))))
}

const path='/me/person',justClaimed='eucaif.claimed'
const prompts=[
  ['looking_for','Wants to learn',200,'How to quantify uncertainty'],
  ['offers','Can help with',200,'Training graph neural networks']
]
function edit(me){
  const controls=prompts.map(([key,label,max,example])=>{
    const control=area(example,max,false)
    control.name=key;control.value=me[key]||''
    return field(label,control)
  })
  const links=Array.from({length:3},(_,i)=>el('input',{type:'url',pattern:'https://.+',placeholder:'https://',value:me.links?.[i]||'','aria-label':'Link '+(i+1)}))
  const details=h('details',h('summary','Edit my profile'),form(async()=>{
    const values=Object.fromEntries(controls.map(l=>[l.lastChild.name,l.lastChild.value.trim()]))
    await api(path,'PUT',{...values,links:links.map(l=>l.value.trim()).filter(Boolean),hidden_papers:me.hidden_papers})
    location.reload()
  },controls,h('p','Public links'),links,submit('Save changes')),
  removeProfile())
  return details
}
export async function claim(id){
  await api(path+'/claim','POST')
  sessionStorage.setItem(justClaimed,id)
  history.replaceState({sheet:'full'},'','#/'+(location.hash.startsWith('#/people')?'people':'person')+'/'+encodeURIComponent(id))
  location.reload()
}
function removeProfile(){
  return action('Remove profile permanently',async()=>{
    if(!confirm('Remove your profile permanently and revoke your invitations? Your name stays in the author lists of public papers.')) return
    await api(path+'/remove','POST')
    history.replaceState(null,'','#/')
    location.reload()
  })
}
export function suppressed(){
  return box('',h('h1','Your profile is hidden'),action('Show my profile again',async()=>{
    await api(path+'/restore','POST')
    history.replaceState(null,'','#/')
    location.reload()
  },'primary'),removeProfile(),signOut())
}
export function person(a,p,filter){
  const own=p.id===a.me?.id,me=a.me
  const topic=filter.state.topic,indices=topic?.indices.filter(i=>p.papers.includes(i))
  const inspire=p.recid?'https://inspirehep.net/authors/'+p.recid:
    'https://inspirehep.net/authors?q='+encodeURIComponent(p.bai||p.name)
  const root=box('profile',h('h1',p.name),p.aff&&h('p',p.aff),
    box('links',source(inspire,'INSPIRE'),p.orcid&&source('https://orcid.org/'+p.orcid,'ORCID'),add('person:'+p.id)))
  if(p.claimed){
    for(const url of p.links||[]) root.append(box('links',source(url,url)))
    if(own||p.entries?.length) root.append(entries(a,p))
    if(own&&sessionStorage.getItem(justClaimed)===p.id){
      sessionStorage.removeItem(justClaimed)
      queueMicrotask(()=>root.querySelector('.compose textarea')?.focus())
    }
    for(const [key,label] of prompts) if(p[key]) root.append(section(label,el('p',{className:'words'},p[key])))
    if(own) root.append(edit(me))
  }else if(own) root.append(action('Claim your profile',()=>claim(p.id),'primary'))
  if(p.topics?.length) root.append(el('ul',{className:'topics','aria-label':'Topics'},p.topics.slice(0,4).map(t=>h('li',t))))
  const body=box('tab-body')
  const tabs=['Connections','Papers '+p.papers.length].map((label,i)=>button(label,()=>select(i)))
  function select(index){
    filter.state.tab=index
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',i===index))
    body.replaceChildren()
    if(!index) return body.append(...connections(a,p))
    const matches=filter.indices.slice().sort((i,j)=>a.papers[j].y-a.papers[i].y)
    const onTopic=indices?.filter(i=>matches.includes(i))
    if(onTopic?.length) body.append(section('On '+topic.q,papers(a,onTopic)))
    body.append(timeline(p.by_year,a,p,filter))
    const list=box('')
    body.append(list)
    function draw(all=false){
      const rows=papers(a,all?matches:matches.slice(0,10),own&&me.claimed?hide:undefined)
      list.replaceChildren(matches.length?rows:empty('No papers found.'))
      if(!all&&matches.length>10) list.append(button('Show all '+matches.length,()=>draw(true)))
    }
    draw()
  }
  const publications=box('tabs',tabs)
  publications.id='publications'
  root.append(publications,body)
  select(filter.state.tab??(indices?.length?1:0))
  root.append(box('profile-end',h('details',h('summary','Something wrong?'),own?
    empty(me.claimed?'Use Hide paper in Papers to remove an incorrect match.':'Claim your profile, then use Hide paper in Papers to remove an incorrect match.'):
    source(inspire,'Check this author on INSPIRE')),
    h('details',h('summary','About this profile'),empty(counts(p.total,p.small)),
      p.excluded>0&&empty(p.excluded+(p.excluded===1?' paper by someone with a similar name was removed.':' papers by people with a similar name were removed.')),
      empty([...p.roles,...p.themes].join(', '))),own&&signOut()))
  return root
  function hide(w){
    return action('Hide paper',async()=>{
      if(!confirm('Hide this paper from your profile?')) return
      const {looking_for,offers,links,hidden_papers=[]}=me
      await api(path,'PUT',{looking_for,offers,links,hidden_papers:[...hidden_papers,w.id]})
      location.reload()
    })
  }
}
