import config from './config.js'
import {h,box,el,form,input,area,submit,field,write,go,select,qlink,api,action,date,empty,download,visible,onExamples,refresh,token,ensureMember,fields,member,work} from './ui.js'
import {intent} from './intents.js'

const options={private:'Only me',matching:'Use for matching',public:'Public'}
const stages=['Student','PhD student','Postdoc','Staff or faculty','Engineer','Other']
const examples={
  name:'Alex Rossi',affiliation:'University of Amsterdam',about:'I reconstruct particle tracks with graph networks.',
  learn:'How do I check the coverage of simulation-based inference?',offer:'I can help benchmark jet taggers on public data.',
  ideas:'Compare the same tracking model across two detectors.',convictions:'Every benchmark should include a simple baseline.',
  worries:'Simulated noise may hide failures on real data.'
}
const reasons={same_question:'You both follow',they_can_help:'They can help',you_can_help:'You can help',similar_work:'Similar work'}
function restore(){
  const key=el('input',{type:'password',required:true,autocomplete:'off'})
  return h('details',h('summary','I have a key'),form(async()=>{
    const value=key.value.trim()
    await api('/me','GET',undefined,value)
    localStorage.setItem('eucaif.key',value);refresh()
  },field('Profile key',key),submit('Use this key')))
}
export default async function profile(root,a,{signal}){
  root.append(h('h1','My profile'))
  if(!token()){
    root.append(h('p','Follow questions, find collaborators and declare an intent. You choose what to share.',config.supabaseUrl?'':' No email needed.'),
      action('Start an anonymous profile',async()=>{await ensureMember();refresh()},'primary'),restore())
    return
  }
  const [me,matches]=await Promise.all([api('/me'),api('/me/matches')])
  const preview=box('preview'),values={},controls={}
  function draw(){
    const publicView={handle:me.handle}
    for(const [k,v] of Object.entries(values)) if(v.visibility==='public') publicView[k]=v.value
    preview.replaceChildren(h('h2','What others see'),member(publicView),
      empty(values.about.value&&values.about.visibility!=='private'?'Your position is visible on the map.':'Your position is hidden.'))
  }
  for(const [k,label] of Object.entries(fields)){
    const pair=values[k]={...me[k]}
    const matchable=['about','learn','offer'].includes(k)
    if(!matchable && pair.visibility==='matching') pair.visibility='private'
    const choices=[...stages]
    if(pair.value && k==='career_stage' && !choices.includes(pair.value)) choices.push(pair.value)
    const control=k==='career_stage'?select(label,[['','Choose a stage'],...choices.map(v=>[v,v])],pair.value):
      ['name','affiliation'].includes(k)?input(examples[k],300,false):area(examples[k],2000,false)
    control.id='profile-'+k
    control.value=pair.value
    control.oninput=()=>{pair.value=control.value;draw()}
    const segments=box('segments',Object.entries(options).filter(([v])=>matchable||v!=='matching').map(([v,title])=>{
      const radio=el('input',{type:'radio',name:k,value:v,checked:v===pair.visibility})
      radio.onchange=()=>{pair.visibility=v;draw()}
      return h('label',radio,title)
    }))
    segments.setAttribute('role','group')
    segments.setAttribute('aria-label',label+' visibility')
    controls[k]=box('edit',box('row',el('label',{htmlFor:control.id},label),segments),control)
  }
  draw()
  const recommendations=box('')
  onExamples(signal,()=>{
    const people=matches.people.filter(p=>visible(p.member)),ideas=matches.intents.filter(visible)
    const cards=[
      ...people.map(p=>box('',member(p.member),p.reasons.map(r=>h('p',h('strong',reasons[r.type]),' · ',r.because)))),
      ...ideas.map(i=>box('',empty(me.questions.includes(i.question_id)?'On a question you follow.':'Matches your work.'),intent(i,a)))]
    recommendations.replaceChildren(h('h2','Matches'),...cards.slice(0,3))
    if(cards.length>3) recommendations.append(h('details',h('summary','Show more'),cards.slice(3)))
    if(!cards.length) recommendations.append(empty('No people or intents match yet.'))
    recommendations.append(h('h3','New near you'),empty('When the corpus updates, new work near you shows up here.'),
      ...matches.works.map(r=>work(a.work[r.id],a)))
  })
  const confirmed=empty('Last confirmed '+(me.confirmed_at?date(me.confirmed_at):'never'))
  const del=input('',6)
  del.pattern='DELETE'
  const save=async confirm=>{
    await write('/me',{...values,...(confirm?{confirm:true}:{})},'PUT')
    refresh()
  }
  const rest=h('details',h('summary','Followed questions'),me.questions.length?box('',me.questions.map(id=>h('p',qlink(a.question[id])))):empty('You have not followed any questions yet.'))
  const history=h('details',h('summary','How my views changed'),me.history.length?box('',me.history.map(v=>
      h('details',h('summary',date(v.updated_at)),Object.entries(fields).map(([k,label])=>h('p',h('strong',label),' · ',v[k].value||'Blank',' · ',options[v[k].visibility])),
        v.questions.map(id=>h('p',a.question[id]?.title||id))))):empty('Previous versions will appear here.'))
  const account=h('details',h('summary','Your key and data'),h('p','Keep your key safe. Anyone with it can access your profile. Copy it before switching accounts.'),
    action('Copy my key',async()=>{
      try {await navigator.clipboard.writeText(token());return 'Copied.'}
      catch {prompt('Copy your key',token())}
    }),restore(),action('Export',async()=>{download('eucaif-profile.json',await api('/me/export'))}),
    h('details',h('summary','Delete profile'),form(async()=>{
      if(del.value!=='DELETE') throw new Error('Type DELETE to confirm.')
      const owned=(await api('/intents')).filter(i=>i.mine&&i.commitment)
      await api('/me','DELETE')
      for(const i of owned) localStorage.removeItem('eucaif.sealed.'+i.commitment)
      localStorage.removeItem('eucaif.key');go('#/me')
    },h('p','Your profile and contributions will be removed. Ledger entries remain under Deleted member.'),
      field('Type DELETE to confirm',del),submit('Delete'))))
  const sidebar=box('sidebar',box('saveRow',action('Save',()=>save(false),'primary'),action('Still true',()=>save(true)),confirmed),preview)
  root.append(box('columns',box('editor',h('h2','About my work'),controls.about,controls.learn,controls.offer,
    recommendations,h('h2','What I think'),controls.ideas,controls.convictions,controls.worries,
    h('h2','Who I am'),controls.name,controls.affiliation,controls.career_stage,rest,history,account),sidebar))
}
