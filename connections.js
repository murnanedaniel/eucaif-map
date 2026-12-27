import {h,box,el,route,plink,empty,section} from './ui.js'
import {add,compare} from './library.js'

export const surname=p=>p.name.trim().split(/\s+/).at(-1)
export function counts(total,small){
  return total?total.toLocaleString('en-GB')+' INSPIRE record'+(total===1?'':'s')+', '+small+' on the map':'No records matched'
}
const topic=u=>u.topic.join(' · ')
function pair(p,other,v,a){
  const row=(person,w)=>box('citation',h('strong',surname(person)+' '+w.y),a?route('paper',w.i,w.t):w.t.replaceAll(" -- "," – "))
  const x=a?a.papers[v.a]:v.a,y=a?a.papers[v.b]:v.b
  const node=box('pair',row(p,x),row(other,y),v.terms?.length>0&&empty(v.terms.join(' · ')),
    a&&box('links',compare(x.i,y.i),add('paper:'+x.id,'paper:'+y.id)))
  if(a){
    const light=()=>a.highlight(other.id,[x.i,y.i])
    node.onmouseenter=light
    node.addEventListener('focusin',light)
    node.onmouseleave=()=>a.highlight()
    node.addEventListener('focusout',node.onmouseleave)
  }
  return node
}
export function connection(p,u,a){
  const other=a?a.person[u.id]:u
  const node=box('connection',h('strong',a?plink(other):other.name),other.aff&&empty(other.aff),
    topic(u)&&h('p',topic(u)),u.pairs.map(v=>pair(p,other,v,a)))
  if(a){
    const light=e=>{
      if(!e.target.closest('.pair')) a.highlight(other.id,[u.pairs[0].a,u.pairs[0].b])
    }
    node.onmouseover=light
    node.addEventListener('focusin',light)
    node.onmouseleave=()=>a.highlight()
    node.addEventListener('focusout',node.onmouseleave)
  }
  return node
}
export function connections(a,p){
  const out=[]
  if(p.unexplored.length) out.push(section('People to talk to',
    empty('No recorded shared paper with 30 authors or fewer.'),
    h('details',h('summary','How this is worked out'),h('p','We compare title and abstract embeddings for work since 2018. We average up to five best-matching pairs without reusing a paper, correcting for people who match everyone. Distance on the map isn’t used. Dashed lines show these connections.')),
    p.unexplored.map((u,i)=>{
      const other=a.person[u.id],body=connection(p,u,a)
      if(!i) return body
      const summary=el('summary',{className:'compact'},[other.name,other.aff,topic(u)].filter(Boolean).join(' · '))
      summary.onmouseenter=summary.onfocus=()=>a.highlight(u.id,[u.pairs[0].a,u.pairs[0].b])
      summary.onmouseleave=summary.onblur=()=>a.highlight()
      return h('details',summary,body)
    })))
  if(p.far){
    const {mine,theirs}=p.far,other=a.person[a.papers[theirs].c[0]]
    out.push(section('From another field',plink(other),pair(p,other,{a:mine,b:theirs},a)))
  }
  return out
}
