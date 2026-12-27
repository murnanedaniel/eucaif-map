import {h,box,el,api,button,empty,source,section,route,qlink,papers,fieldName} from './ui.js'

import {add,author,byline,compare} from './library.js'

let pinned
const terms=s=>s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[]
export function shared(a,b){
  const words=new Set(terms(b))
  return new Set(terms(a).filter(w=>words.has(w)&&!['this','that','with','from','have','which','their','these','using','also','than','were','been','they','more','into','being','most','well','some','such','both','only','over','when','where','while','other','between','through','each','many','very','much','used','uses','show','shows','present','here','there','then','them','approach','approaches','different','future','high','however','based','methods','method','results','paper','study','work','achieving','orders','order'].includes(w)))
}
const detail=i=>api('/papers/'+i)
function abstract(s,common){
  if(!s) return empty('No abstract available.')
  return h('p',common?s.split(/([\p{L}\p{N}]+)/gu).map(w=>common.has(w.toLowerCase())?h('u',w):w):s)
}
function sources(links){
  return box('links',links.map(url=>source(url,url.includes('arxiv.org')?'arXiv':url.includes('inspirehep.net')?'INSPIRE':'Conference')))
}
export async function comparison(a,indices){
  const data=await Promise.all(indices.map(detail))
  const common=shared(...data.map(d=>d.abstract||''))
  return box('',h('h1','Compare abstracts'),box('columns',indices.map((i,k)=>{
    const w=a.papers[i],d=data[k]
    return box('',h('strong',route('paper',i,w.t)),empty(w.y+' · '+byline(w).join('')),
      abstract(d.abstract,common),sources(d.links),box('links',add('paper:'+w.id)))
  })),button('End comparison',()=>history.back()))
}
export async function paper(a,w){
  const d=await detail(w.i)
  const authors=d.authors.length?d.authors:w.a
  const normal=name=>name.split(/,\s*/).reverse().join(' ').toLowerCase()
  const remaining=new Set(w.c)
  const names=byline(w,authors,name=>{
    const pid=w.c.find(id=>normal(a.person[id].name)===normal(name))
    remaining.delete(pid)
    return pid?route('person',pid,author(name)):author(name)
  })
  const pin=box('links')
  function update(){
    pin.replaceChildren(add('paper:'+w.id))
    if(pinned!=null&&pinned!==w.i) pin.append(compare(pinned,w.i),empty('Pinned · '+a.papers[pinned].t))
    pin.append(button(pinned==null?'Pin to compare':'Unpin',()=>{
      pinned=pinned==null?w.i:undefined
      update()
    }))
  }
  update()
  return box('',h('h1',w.t),box('meta',w.y,' · ',fieldName(a,w.f),' · ',w.k),
    h('p',names),remaining.size?box('links',[...remaining].map(id=>route('person',id,author(a.person[id].name)))):'',
    pin,abstract(d.abstract),sources(d.links),
    w.q?.length?section('Questions',w.q.map(id=>h('p',qlink(a.question[id])))):'',
    w.near.length?section('Nearest papers',papers(a,w.near)):'')
}

export function limits(a){
  return a.meta.caveats.length?section('Limits',a.meta.caveats.map(s=>h('p',s))):''
}
export function fact(a,f,filter){
  const chart=box('chart'),max=Math.max(1,...f.bars.map(b=>b.n))
  const table=el('table',{className:'sr'},h('caption','Linked works'),h('tr',h('th','Group'),h('th','Count')))
  f.bars.forEach(({label,n,of},i)=>{
    const bar=el('span'),count=of==null?String(n):n+' of '+of
    bar.style.width=100*n/max+'%'
    const b=button([h('span',label),box('track',bar),h('span',count)],()=>filter.bar(i))
    b.setAttribute('aria-pressed',filter.state.bar===i)
    chart.append(b)
    table.append(h('tr',h('th',label),h('td',count)))
  })
  return box('',h('h1',f.text),h('p',f.detail),f.bars.length?[chart,table]:'',
    filter.state.bar!=null&&button('Clear filter',()=>filter.bar(null)),
    filter.indices.length?section('Linked works · '+filter.indices.length,papers(a,filter.indices)):empty('No linked works in this selection.'),limits(a))
}
