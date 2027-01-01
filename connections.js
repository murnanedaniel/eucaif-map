import {h,box,el,route,plink,empty,section,paperMeta} from './ui.js'
import {compare} from './library.js'

export const surname=p=>p.name.trim().split(/\s+/).at(-1)
export function counts(total,small){
  return total?total.toLocaleString('en-GB')+' INSPIRE record'+(total===1?'':'s')+', '+small+' on the map':'No records matched'
}
const topic=u=>u.why||u.topic?.join(' · ')
function pair(p,other,v,a,showTerms=true){
  const row=(person,w)=>box('citation',h('strong',surname(person)+' '+w.y),a?[route('paper',w.i,w.t),paperMeta(a,w)]:w.t.replaceAll(" -- "," – "))
  const x=a?a.papers[v.a]:v.a,y=a?a.papers[v.b]:v.b
  const node=box('pair',row(p,x),row(other,y),showTerms&&v.terms?.length>0&&empty(v.terms.join(' · ')),
    a&&box('links',compare(x.i,y.i)))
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
  const node=box('connection',h('strong',a?plink(other,a.view):other.name),
    topic(u)&&h('p',topic(u)),other.aff&&empty(other.aff),u.pairs.map(v=>pair(p,other,v,a,!u.why)))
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
  const out=[],fresh=p.unexplored.filter(u=>!u.known?.length),known=p.unexplored.filter(u=>u.known?.length)
  const row=(u,note,open)=>{
    const other=a.person[u.id],body=connection(p,u,a)
    if(open) return body
    const summary=el('summary',{className:'compact'},other.name,empty(note))
    summary.onmouseenter=summary.onfocus=()=>a.highlight(u.id,[u.pairs[0].a,u.pairs[0].b])
    summary.onmouseleave=summary.onblur=()=>a.highlight()
    return h('details',summary,body)
  }
  out.push(section('People to talk to',
    empty(fresh.length?'Close in recent work, and no sign that they know each other.':'No strong new match found yet.'),
    h('details',h('summary','How this is worked out'),h('p','We look for people whose recent papers are close to each other, and rank those with different backgrounds higher. Two language models rate each pair from titles and abstracts, and only pairs both find worthwhile are shown. We can’t see friendships, so you may still know someone here. Dashed lines show these connections.')),
    fresh.map((u,i)=>row(u,topic(u),!i))))
  if(known.length) out.push(section('You may already know',
    empty('Strong matches too, but there are signs of earlier contact.'),
    known.map(u=>row(u,u.known.join(' · ')))))
  if(p.far?.why){
    const {mine,theirs}=p.far,other=a.person[a.papers[theirs].c[0]]
    if(other) out.push(section('From another field',plink(other,a.view),h('p',p.far.why),pair(p,other,{a:mine,b:theirs},a)))
  }
  return out
}
