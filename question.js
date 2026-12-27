import {h,box,el,form,area,submit,field,write,link,dot,api,token,action,work,source,date,empty,colours,onExamples,visible,notice} from './ui.js'
import {intent} from './intents.js'

export default async function question(root,a,{id,signal}){
  const q=Object.hasOwn(a.question,id)&&a.question[id]
  if(!q) throw new Error('Question not found.')
  const [items,me]=await Promise.all([api('/intents?question='+id),token()?api('/me'):null])
  const works=a.works.filter(w=>w.questions.includes(id))
  const follows=me?.questions.includes(id)
  const follow=action(follows?'Unfollow':'Follow',async()=>{
    const result=await write('/questions/'+id+'/follow')
    follow.querySelector('button').textContent=result.following?'Unfollow':'Follow'
    return result.following?'Following':'No longer following'
  })
  const list=box('')
  onExamples(signal,()=>{
    const shown=items.filter(visible)
    list.replaceChildren(...shown.map(i=>intent(i,a,id)))
    if(!shown.length) list.append(empty('No intents here yet.'))
  })
  const groups=[['refine','Refine the question'],['evidence','Evidence'],['missing',"What's missing"]]
  const body=area('Add a comment',2000)
  const kind=el('div',{className:'segments',role:'group','aria-label':'Comment type'},
    groups.map(([value,label],i)=>h('label',el('input',{type:'radio',name:'kind',value,checked:!i}),label)))
  const comments=box('')
  const labels=Object.fromEntries(groups)
  function draw(){
    comments.replaceChildren(...q.comments.map(c=>h('article',el('span',{className:'badge'},labels[c.kind]),
      c.body,box('meta',c.author,' · ',date(c.created_at)))))
  }
  draw()
  const counts=a.domains.map(d=>works.filter(w=>w.domain===d.id).length)
  const absent=a.domains.filter((d,i)=>!counts[i]).map(d=>d.label.toLowerCase())
  const years=[...new Set(works.map(w=>w.year))].sort((a,b)=>b-a)
  root.append(h('section',h('h1',q.title),box('intro',q.why),
    h('p',q.source?source(q.url,'Drafted from '+q.source):'Proposed by a member',q.wg?' · '+q.wg:''),
    box('tools actions',el('a',{className:'primary',href:'#/intents?declare='+id},"I'm working on this"),
      follow,link('#/?question='+id,'See on the map')),notice(),
    h('h2','Which fields are on it'),box('',a.domains.map((d,i)=>counts[i]>0 && box('bar',h('span',dot(d.id),d.label),
      box('row',el('i',{style:'background:'+colours[d.id]+';width:'+90*counts[i]/Math.max(...counts)+'%'}),counts[i])))),
    absent.length>0 && h('p','No work in our corpus yet from: '+absent.join(', ')+'.'),
    h('h2','Works by year'),...years.map((year,index)=>{
      const rows=works.filter(w=>w.year===year)
      return el('details',{open:index===0},h('summary',year+' ('+rows.length+')'),rows.map(w=>work(w,a)))
    }),!years.length && empty('No works yet.'),
    h('h2','Intents'),list,h('h2','Discussion'),comments,form(async()=>{
      q.comments.push(await write('/questions/'+id+'/comments',{body:body.value.trim(),kind:kind.querySelector(':checked').value}))
      body.value='';draw();return 'Comment added.'
    },kind,field('Public comment',body),submit('Post comment')),link('#/questions','All questions')))
}
