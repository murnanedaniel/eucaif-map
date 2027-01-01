import {h,box,el,qlink,plink,empty} from './ui.js'
import {localPeople} from './search.js'
import {fact} from './evidence.js'
import {surname} from './connections.js'

export function people(a){
  const sorted=a.people.slice().sort((x,y)=>surname(x).localeCompare(surname(y))||x.name.localeCompare(y.name))
  const filter=el('input',{type:'search',placeholder:'Name or affiliation','aria-label':'Filter people'}),list=box('')
  function draw(){
    const matches=filter.value.trim()?localPeople(sorted,filter.value):sorted
    list.replaceChildren(...matches.map(p=>h('article',plink(p),p.aff&&empty(p.aff))))
    if(!matches.length) list.append(empty('No matches'))
  }
  filter.oninput=draw
  draw()
  return box('',h('h1','People'),filter,list)
}

export function questions(a){
  const fields=a.fields.map((_,f)=>f).filter(f=>a.questions.some(q=>q.papers.some(i=>a.papers[i].f===f)))
  const matrix=el('table',{className:'matrix'},h('thead',h('tr',h('th','Question'),
    fields.map(i=>el('th',{className:'f'+i},a.fields[i].label)))))
  for(const q of a.questions){
    const counts=a.fields.map((_,f)=>q.papers.filter(i=>a.papers[i].f===f).length)
    matrix.append(h('tr',h('th',qlink(q)),fields.map(f=>h('td',counts[f]?el('a',{
      href:'#/question/'+q.id+'/'+f,'aria-label':q.title+' · '+a.fields[f].label+' · '+counts[f]
    },counts[f]):''))))
  }
  return box('',h('h1','Questions'),h('h2','Questions by field'),empty('A blank means no labelled work, not that nobody works on it'),
  box('matrix-scroll',matrix))
}
export function conference(a){
  return box('',h('h1','Community facts'),a.facts.map(f=>{
    const details=h('details'),filter={state:{},indices:f.papers||[],bar:i=>{
      filter.state.bar=filter.state.bar===i?null:i
      filter.indices=filter.state.bar==null?f.papers||[]:f.bars[i].papers||[]
      draw()
    }}
    function draw(){details.replaceChildren(h('summary',f.text),fact(a,f,filter,false))}
    draw()
    return details
  }))
}
