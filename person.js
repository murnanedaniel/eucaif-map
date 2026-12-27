import {h,box,el,form,area,submit,field,action,button,api,source,empty,section,plink,papers} from './ui.js'

import {connections,counts} from './connections.js'
import {add,signOut} from './library.js'

export function timeline(counts,a,p,filter){
  const years=Object.keys(counts).filter(Number).map(Number)
  if(!years.length) return ''
  const first=Math.min(...years),last=Math.max(...years),peak=Math.max(...Object.values(counts))
  const bars=box('bars')
  const fields=new Map()
  if(p) for(const j of p.papers){
    const w=a.papers[j],key=w.y+'-'+w.f
    fields.set(key,(fields.get(key)||0)+1)
  }
  const table=el('table',{className:'sr'},h('caption','Mapped works by year'),
    h('tr',h('th','Year'),h('th','Works'),a?.fields.map(f=>h('th',f.label))))
  for(let y=first;y<=last;y++){
    const n=counts[y]||0,label=y+' · '+n
    table.append(h('tr',h('th',y),h('td',n),a?.fields.map((_,i)=>h('td',fields.get(y+'-'+i)||0))))
    const bar=el(filter?'button':'div',{title:label,'aria-label':label})
    if(filter){
      bar.onclick=()=>filter.year(y)
      bar.setAttribute('aria-pressed',filter.state.year===y)
      a.fields.forEach((f,i)=>{
        const k=fields.get(y+'-'+i)
        if(k) bar.append(segment(k,i))
      })
    }else bar.append(segment(n))
    function segment(k,i){
      const s=el('span',{className:i==null?'':'f'+i})
      s.style.height=100*k/peak+'%'
      return s
    }
    bars.append(bar)
  }
  return box('timeline',table,bars,box('row',h('span',String(first)),filter?.state.year?button('Clear '+filter.state.year,()=>filter.year(null)):'',h('span',String(last))))
}

const path='/me/person',justClaimed='eucaif.claimed'
function edit(me){
  const controls=[['note','Note',400],['looking_for','Looking for',200],['offers','Offers',200]].map(([key,label,max])=>{
    const control=area('',max,false)
    control.name=key;control.value=me[key]||''
    return field(label,control)
  })
  const links=Array.from({length:3},(_,i)=>el('input',{type:'url',pattern:'https://.+',placeholder:'https://',value:me.links[i]||'','aria-label':'Link '+(i+1)}))
  const details=h('details',h('summary','Edit my profile'),form(async()=>{
    const values=Object.fromEntries(controls.map(l=>[l.lastChild.name,l.lastChild.value.trim()]))
    await api(path,'PUT',{...values,links:links.map(l=>l.value.trim()).filter(Boolean),hidden_papers:me.hidden_papers})
    location.reload()
  },controls,h('p','Public links'),links,submit('Save changes')),
  removeProfile())
  details.open=sessionStorage.getItem(justClaimed)!==null
  sessionStorage.removeItem(justClaimed)
  return details
}
export async function claim(id){
  await api(path+'/claim','POST')
  sessionStorage.setItem(justClaimed,'')
  history.replaceState(null,'','#/person/'+encodeURIComponent(id))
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
const roles={'EuCAIF Fellows':'EuCAIF fellow','EuCAIF Junior Fellows':'EuCAIF junior fellow',
  'EuCAIF Management board':'EuCAIF management board member'}
export function person(a,p,filter){
  const own=p.id===a.me?.id,me=a.me
  const root=box('',h('h1',p.name),p.aff&&h('p',p.aff),
    empty([...p.roles.map(r=>roles[r]||r),...p.themes].filter(Boolean).join(' · ')),
    ...profile(),
    p.total?h('details',h('summary',counts(p.total,p.small)),empty('The map excludes records with more than 30 authors and merges duplicate proceedings. Owners can hide incorrect matches.')):empty('No records matched'),
    timeline(p.by_year,a,p,filter),...connections(a,p),box('links',add('person:'+p.id)))
  function profile(){
    if(!p.claimed) return [empty('Built from public INSPIRE and eucaif.org records. Not yet claimed.'),
      ...(own?[action('Claim my profile',()=>claim(p.id),'primary'),signOut()]:[])]
    return [empty(own?'You have claimed this profile.':'Claimed profile'),
      p.note&&h('p',p.note),
      p.looking_for&&h('p',h('strong','Looking for '),p.looking_for),
      p.offers&&h('p',h('strong','Offers '),p.offers),
      ...(p.links||[]).map(url=>h('p',source(url,url))),
      ...(own?[edit(me),signOut()]:[])]
  }
  root.append(h('details',h('summary','Report a mistake'),empty('If this is your profile, sign in and claim it. Use Hide paper under Publications to remove an incorrect match.')))
  const list=box(''),search=el('input',{type:'search',placeholder:'Filter publications','aria-label':'Filter publications'})
  function draw(){
    const matches=filter.indices.filter(i=>a.papers[i].t.toLowerCase().includes(search.value.trim().toLowerCase()))
    const hide=w=>action('Hide paper',async()=>{
      if(!confirm('Hide this paper from your profile?')) return
      const {note,looking_for,offers,links,hidden_papers}=me
      await api(path,'PUT',{note,looking_for,offers,links,hidden_papers:[...hidden_papers,w.id]})
      location.reload()
    })
    const rows=papers(a,matches,own&&me.claimed?hide:undefined)
    list.replaceChildren(empty(matches.length+' publications'),rows)
  }
  search.oninput=draw
  if(p.coauthors.length) root.append(section('Co-authors in EuCAIF',empty('Solid on the map.'),p.coauthors.map(c=>
    h('details',h('summary',a.person[c.id].name,' · ',c.n),plink(a.person[c.id]),papers(a,c.papers)))))
  if(p.papers.length){
    draw()
    root.append(section('Publications',search,list))
  }
  if(p.recid||p.orcid) root.append(h('p',p.recid&&source('https://inspirehep.net/authors/'+p.recid,'INSPIRE'),' ',
    p.orcid&&source('https://orcid.org/'+p.orcid,'ORCID')))
  return root
}
