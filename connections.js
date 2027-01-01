import {h,box,el,route,plink,empty,section} from './ui.js'
import {compare} from './library.js'

export function counts(total,small){
  return total?total.toLocaleString('en-GB')+' INSPIRE publication'+(total===1?'':'s')+', '+small+' on the map':'No publications matched'
}
function reason(u){
  if(!u.known?.length) return u.why||u.topic?.join(', ')
  const short=u.known[0].replace(/co-author(s?) in common/,'shared co-author$1')
    .replace(/paper(s?) in common through large collaborations/,'shared collaboration paper$1')
  return short[0].toUpperCase()+short.slice(1)
}
export function connections(a,p){
  function row(u){
    const other=a.person[u.id],{a:i,b:j}=u.pairs[0]
    const name=plink(other,a.view)
    const summary=el('summary',{className:'hit'},h('strong',name),other.aff&&empty(other.aff),h('span',reason(u)))
    const node=el('details',{className:'connection f'+(other.main?.[0]??7)},summary,
      box('pair',route('paper',i,a.papers[i].t),route('paper',j,a.papers[j].t),compare(i,j)))
    node.onmouseenter=()=>a.highlight(other.id,[i,j])
    node.addEventListener('focusin',node.onmouseenter)
    node.onmouseleave=()=>a.highlight()
    node.addEventListener('focusout',node.onmouseleave)
    return node
  }
  const fresh=p.unexplored.filter(u=>!u.known?.length),known=p.unexplored.filter(u=>u.known?.length)
  const out=[section('People to talk to',fresh.length?fresh.map(row):empty('No strong new match found yet.'))]
  if(known.length) out.push(section('You may already know',known.map(row)))
  if(p.coauthors?.length) out.push(section('Has written with',p.coauthors.flatMap(({id},i)=>[i?', ':'',plink(a.person[id],a.view)])))
  return out
}
