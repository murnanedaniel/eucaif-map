import {sha256} from './sha256.js'
import {h,box,el,form,input,area,submit,field,write,go,select,qlink,api,action,date,empty,badge,button,download,qselect,visible,onExamples,refresh,notice} from './ui.js'

const statuses=[['idea','Idea'],['started','Started'],['results','Has results'],['parked','Parked']]
const statusLabels=Object.fromEntries(statuses)
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
async function fingerprint({salt,title,body}){
  const bytes=new TextEncoder().encode([salt,title,body].join('\n'))
  return hex(crypto.subtle===undefined?sha256(bytes):new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
}
const key=hash=>'eucaif.sealed.'+hash
function ownerTools(i){
  const path='/intents/'+i.id
  const status=select('Status',statuses,i.status)
  const tools=box('',form(async()=>{
    await write(path,{status:status.value},'PATCH');refresh()
  },box('row',status,submit('Update status'))),
  i.joins?.map(j=>h('p',h('strong',j.author),' · ',j.note||'Asked to join')))
  if(i.mode==='sealed'){
    const saved=localStorage.getItem(key(i.commitment))
    const file=el('input',{type:'file',accept:'.json',required:!saved})
    tools.append(empty('We cannot recover your text. Keep a copy to reveal it later.'))
    if(saved) tools.append(button('Download my sealed text',()=>download(i.id+'.json',JSON.parse(saved))))
    tools.append(h('details',h('summary','Reveal intent'),form(async()=>{
      const data=JSON.parse(file.files[0]?await file.files[0].text():saved)
      const {salt,title,body}=data
      if(await fingerprint(data)!==i.commitment) throw new Error('This file does not match the fingerprint.')
      await write(path+'/reveal',{salt,title,body})
      localStorage.removeItem(key(i.commitment))
      refresh()
    },field(saved?'Use the saved text or choose a backup':'Choose your sealed text file',file),submit('Publish my text'))))
  }
  tools.append(action('Delete intent',async()=>{
    if(!confirm('Delete this intent and its joins?')) return
    await write(path,undefined,'DELETE')
    if(i.commitment) localStorage.removeItem(key(i.commitment))
    refresh()
  }))
  return tools
}
export function intent(i,a,currentQuestion){
  const sealed=i.mode==='sealed'
  const note=area('A note for the owner',1000,false)
  const join=el('details',{className:'join'},h('summary',i.joined?'Update my note':sealed?'Ask to talk':'Join'),
    form(async()=>{await write('/intents/'+i.id+'/join',{note:note.value.trim()});refresh()},
      field('Only the owner sees your note',note),notice(),submit('Send note')))
  return h('article',box('meta',badge(i),sealed?'Sealed':i.owner,' · ',statusLabels[i.status],' · ',date(i.created_at),
    i.commitment && [' · ',el('code',{title:i.commitment},i.commitment.slice(0,10))],i.mine?' · Yours':''),
    h('h3',sealed?'Somebody is working on something near this question':i.title),
    i.body && h('p',i.body),i.looking_for && h('p',h('strong','Looking for '),i.looking_for),
    currentQuestion!==i.question_id && a.question[i.question_id] && qlink(a.question[i.question_id]),
    !i.example && box('meta',i.join_count+' joined'),i.mine?ownerTools(i):join)
}
function declare(a,id){
  const question=qselect(a.questions,'Choose a question',id)
  question.required=true
  const title=input('A short title',160),body=area('What are you planning?',4000)
  for(const control of [title,body]){
    control.autocomplete='off'
    control.spellcheck=false
  }
  const looking=input('Skills, data or collaborators',500,false),show=el('input',{type:'checkbox'})
  const open=el('input',{type:'radio',name:'mode',checked:true}),sealed=el('input',{type:'radio',name:'mode'})
  const extra=box('',field('Looking for',looking),h('label',show,' Show my public name'))
  const warning=empty('We also show a rough position near this question. Your text stays in this browser. Download a copy after sealing. We cannot recover it.')
  warning.hidden=true
  open.onchange=sealed.onchange=()=>{extra.hidden=sealed.checked;warning.hidden=open.checked}
  // Never send a sealed draft to the placement or search endpoints.
  return form(async()=>{
    const question_id=question.value
    const text={title:title.value.trim(),body:body.value.trim()}
    if(!text.title||!text.body) throw new Error('Enter a title and a description.')
    if(sealed.checked){
      const secret={...text,salt:hex(crypto.getRandomValues(new Uint8Array(32)))}
      const commitment=await fingerprint(secret)
      const works=a.works.filter(w=>w.questions.includes(question_id))
      const mean=k=>works.length?Math.round(10*works.reduce((sum,w)=>sum+w[k],0)/works.length)/10:.5
      localStorage.setItem(key(commitment),JSON.stringify(secret))
      await write('/intents',{mode:'sealed',question_id,x:mean('x'),y:mean('y'),commitment})
    }else{
      await write('/intents',{mode:'open',question_id,...text,looking_for:looking.value.trim(),show_name:show.checked})
    }
    go('#/intents?question='+question_id)
  },box('modes',h('label',open,' Open: others can read it and join.'),h('label',sealed,' Sealed: only a fingerprint and the question are published. You can prove later that you had it today.')),
    warning,field('Question',question),field('Title',title),field('Description',body),extra,notice(),submit('Declare an intent'))
}
export default async function intents(root,a,{params,signal}){
  const [items,ledger]=await Promise.all([api('/intents'),api('/ledger')])
  const id=params.get('declare')
  const question=qselect(a.questions,'All questions',id||params.get('question'))
  const status=select('Status',[['','All statuses'],...statuses])
  const list=box('')
  function draw(){
    const rows=items.filter(visible).filter(i=>(!question.value||i.question_id===question.value)&&(!status.value||i.status===status.value))
    list.replaceChildren(...rows.map(i=>intent(i,a)))
    if(!rows.length) list.append(empty('No intents match these filters.'))
  }
  question.onchange=status.onchange=draw
  onExamples(signal,draw)
  const editor=declare(a,id)
  editor.hidden=!id
  const toggle=button('Declare an intent',()=>{
    editor.hidden=!editor.hidden
    toggle.setAttribute('aria-expanded',!editor.hidden)
    if(!editor.hidden) editor.querySelector('input').focus()
  },'primary')
  toggle.setAttribute('aria-expanded',!editor.hidden)
  root.append(h('h1','Who is about to do what?'),
    h('p',"Say what you plan to work on before you've done it. Others can join, or tell you they've tried."),toggle,editor,
    box('tools',question,status),list,h('h2','The ledger'),
    h('p',ledger.verified?'The hash chain verifies. ':'Verification failed.'),
    action('View full ledger',async()=>{download('eucaif-ledger.json',await api('/ledger'))}),
    ledger.entries.length?h('table',h('thead',h('tr',...['Entry','Date','Member','Action'].map(t=>h('th',t)))),
      h('tbody',ledger.entries.slice(0,20).map(e=>h('tr',h('td',e.seq),h('td',date(e.ts)),h('td',e.member_handle??'Sealed'),h('td',e.type.replaceAll('_',' '),' · ',e.ref))))):empty('Nothing yet. Every question, intent and comment gets a dated entry here, so there is a record of who suggested what, and when.'))
}
