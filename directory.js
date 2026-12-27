import {h,box,el,route,qlink,plink,empty,form,field,area,input,submit,write,notice,go} from './ui.js'
import {surname} from './connections.js'

export function people(a){
  const sorted=a.people.slice().sort((x,y)=>surname(x).localeCompare(surname(y))||x.name.localeCompare(y.name))
  const filter=el('input',{type:'search',placeholder:'Name or affiliation','aria-label':'Filter people'}),list=box('')
  function draw(){
    const matches=sorted.filter(p=>[p.name,p.aff].join(' ').toLowerCase().includes(filter.value.trim().toLowerCase()))
    list.replaceChildren(...matches.map(p=>h('article',plink(p),p.aff&&empty(p.aff))))
    if(!matches.length) list.append(empty('No matches'))
  }
  filter.oninput=draw
  draw()
  return box('',h('h1','People'),filter,list)
}

export function questions(a){
  const title=input('Question',160),why=area('Why does it matter?',2000)
  const matrix=el('table',{className:'matrix'},h('thead',h('tr',h('th','Question'),
    a.fields.map((f,i)=>el('th',{className:'f'+i},f.label)))))
  for(const q of a.questions.filter(q=>q.status==='draft')){
    const counts=a.fields.map((_,f)=>q.papers.filter(i=>a.papers[i].f===f).length)
    matrix.append(h('tr',h('th',qlink(q)),counts.map((n,f)=>h('td',n?el('a',{
      href:'#/question/'+q.id+'/'+f,'aria-label':q.title+' · '+a.fields[f].label+' · '+n
    },n):''))))
  }
  return box('',h('h1','Questions'),h('details',h('summary','Propose a question'),form(async()=>{
    const q=await write('/questions',{title:title.value.trim(),why:why.value.trim()})
    a.questions.push(q);a.question[q.id]=q
    go('#/question/'+q.id)
  },field('Question',title),field('Why',why),notice(),submit('Propose a question'))),
  h('h2','Questions by field'),empty('A blank means no labelled work, not that nobody works on it'),
  box('matrix-scroll',matrix),a.questions.filter(q=>q.status==='proposed').map(q=>h('article',qlink(q))))
}
export function conference(a){
  return box('',h('h1','Community facts'),a.facts.map(f=>h('article',route('fact',f.id,f.text))))
}
