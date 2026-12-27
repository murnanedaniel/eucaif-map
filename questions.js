import {h,box,el,form,input,area,submit,field,write,go,select,qlink,dot,notice,api,onExamples,examples} from './ui.js'

export default async function questions(root,a,{signal}){
  const sampleIntents=(await api('/intents')).filter(i=>i.example)
  const sort=select('Sort questions',[['most','Most work'],['least','Least work'],['follow','Most followed']])
  const list=box('rows')
  function row(q){
    const strip=box('strip')
    const works=a.works.filter(w=>w.questions.includes(q.id))
    const counts=[]
    for(const d of a.domains){
      const n=works.filter(w=>w.domain===d.id).length
      if(n) counts.push(d.label+' '+n)
      for(let i=0;i<n;i++) strip.append(dot(d.id))
    }
    strip.title=counts.join(', ')
    strip.setAttribute('aria-label',strip.title)
    strip.setAttribute('role','img')
    const n=examples()?sampleIntents.filter(i=>i.question_id===q.id).length:0
    const stats=[]
    if(q.n_works) stats.push(q.n_works+(q.n_works===1?' work':' works'))
    if(q.followers) stats.push(q.followers+' following')
    if(q.intents) stats.push(q.intents+(q.intents===1?' intent':' intents'))
    if(n) stats.push(n+(n===1?' example intent':' example intents'))
    return box('questionRow',box('',q.status==='proposed' && el('small',{},'Proposed'),h('h2',qlink(q))),
      box('',strip,box('meta',stats.join(', '))))
  }
  sort.onchange=()=>list.replaceChildren(...[...a.questions].sort((a,b)=>sort.value==='follow'?b.followers-a.followers:
    (sort.value==='most'?1:-1)*(b.n_works-a.n_works)).map(row))
  onExamples(signal,sort.onchange)
  const title=input('Your question',160),why=area('Why does it matter?',2000)
  root.append(h('h1','What is worth doing?'),box('intro',"Twelve draft questions, taken from EuCAIF's own documents and sessions. They're here to be argued with. The AIFORIA kickoff at CERN (2–4 March 2027) will ask participants for open questions beforehand. This page could collect them."),
    box('tools',box('keys',a.domains.map(d=>h('span',dot(d.id),d.label))),sort),list,
    h('h2',"What's missing?"),form(async()=>{
      const q=await write('/questions',{title:title.value.trim(),why:why.value.trim()})
      go('#/q/'+q.id)
    },field('Question',title),field('Why it matters',why),notice(),submit('Propose a question')))
}
