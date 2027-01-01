import config from './config.js'
import {h,box,api,button,empty,source,section,route,papers,fieldName,linkedAuthors,paperMeta} from './ui.js'

import {add,compare,signOut} from './library.js'

let pinned
const terms=s=>s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[]
export function shared(a,b){
  const words=new Set(terms(b))
  return new Set(terms(a).filter(w=>words.has(w)&&!['this','that','with','from','have','which','their','these','using','also','than','were','been','they','more','into','being','most','well','some','such','both','only','over','when','where','while','other','between','through','each','many','very','much','used','uses','show','shows','present','here','there','then','them','approach','approaches','different','future','high','however','based','methods','method','results','paper','study','work','achieving','orders','order'].includes(w)))
}
const detail=i=>api('/papers/'+i)
function abstract(s,common){
  if(!s) return empty('No abstract available.')
  return h('p',common?s.split(/([\p{L}\p{N}]+)/gu).map(w=>common.has(w.toLowerCase())?h('mark',w):w):s)
}
function sources(links){
  return box('links',links.map(url=>source(url,url.includes('arxiv.org')?'arXiv':url.includes('inspirehep.net')?'INSPIRE':'Conference')))
}
export async function comparison(a,indices){
  const data=await Promise.all(indices.map(detail))
  const common=shared(...data.map(d=>d.abstract||''))
  return box('',h('h1','Compare abstracts'),box('columns',indices.map((i,k)=>{
    const w=a.papers[i],d=data[k]
    return box('',h('strong',route('paper',i,w.t)),paperMeta(a,w),
      abstract(d.abstract,common),sources(d.links),box('links',add('paper:'+w.id)))
  })),button('End comparison',()=>history.back()))
}
export async function paper(a,w){
  const d=await detail(w.i)
  const authors=d.authors.length?d.authors:w.a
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
    h('p',linkedAuthors(a,w,authors)),d.affiliation&&empty(d.affiliation),sources(d.links),pin,abstract(d.abstract),
    w.near.length?section('Nearest papers',papers(a,w.near)):'')
}

function limits(a){
  return a.meta.caveats.length?section('Limits',a.meta.caveats.map(s=>h('p',s))):''
}

export function about(a){
  const c=a.meta.counts
  return box('',h('h1','About this data'),
    h('p',source('https://eucaif.org','EuCAIF'),' membership and ',source('https://inspirehep.net','INSPIRE'),' publication records.'),
    h('p',c.papers+' total works: '+c.history+' publication records and '+c.conference+' conference works, with '+c.labelled+' labelled works. These sets overlap; their counts should not be added together.'),
    h('p','Positions show a 3D projection of title and abstract similarity. Nearest papers use the original embeddings.'),
    limits(a),section('Storage',
      h('p','Profile edits are public. Your sign-in session and My list stay in this browser.'),
      config.supabaseUrl&&signOut()))
}
