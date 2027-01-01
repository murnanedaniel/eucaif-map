import config from './config.js'
import {h,box,api,empty,source,section,route,papers,linkedAuthors,paperMeta} from './ui.js'

import {add,signOut} from './library.js'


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
  const rank=url=>url.includes('arxiv.org')?0:url.includes('inspirehep.net')?1:2
  const labels=['arXiv','INSPIRE','Conference']
  return box('links',links.slice().sort((x,y)=>rank(x)-rank(y)).map(url=>source(url,labels[rank(url)])))
}
export async function comparison(a,indices){
  const data=await Promise.all(indices.map(detail))
  const common=shared(...data.map(d=>d.abstract||''))
  return box('',h('h1','Compare abstracts'),box('columns',indices.map((i,k)=>{
    const w=a.papers[i],d=data[k]
    return box('',h('strong',route('paper',i,w.t)),paperMeta(a,w),
      abstract(d.abstract,common),sources(d.links),box('links',add('paper:'+w.id)))
  })))
}
export async function paper(a,w){
  const d=await detail(w.i)
  const authors=d.authors.length?d.authors:w.a
  const venue=w.j||d.conference||(w.k==='talk'?'EuCAIFCon talk':w.k==='proceedings'?'EuCAIFCon proceedings':'')
  return box('paper',h('h1',w.t),box('byline',linkedAuthors(a,w,authors)),d.affiliation&&empty(d.affiliation),
    empty([w.y,venue].filter(Boolean).join(', ')),box('row',sources(d.links),add('paper:'+w.id)),abstract(d.abstract),
    w.near.length?section('Related papers',papers(a,w.near)):'')
}
function limits(a){
  return a.meta.caveats.length?section('Limits',a.meta.caveats.map(s=>h('p',s))):''
}

export function about(a){
  const c=a.meta.counts
  return box('',h('h1','About EuCAIF map'),
    h('p',source('https://eucaif.org','EuCAIF'),' membership and ',source('https://inspirehep.net','INSPIRE'),' publication records.'),
    h('p','The map includes '+c.papers+' works. The '+c.history+' publication records and '+c.conference+' conference works overlap. '+c.labelled+' works have labels.'),
    h('p','Positions show a 3D projection of title and abstract similarity. Nearest papers use the original embeddings.'),
    section('Connections',h('p','Suggestions pair people whose recent papers cover similar ground. Two language models assess the titles and abstracts. Both must recommend the match. Shared co-authors and large collaborations can indicate an existing connection.')),limits(a),section('Storage',
      h('p','Profile edits are public. Your sign-in session and My list stay in this browser.'),
      config.supabaseUrl&&signOut()))
}
