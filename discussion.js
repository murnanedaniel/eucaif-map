import {h,box,el,form,area,submit,field,action,api,empty,section,plink,route,source,notice,write,refresh,ilink,token,download,select,fieldName} from './ui.js'
import {declare} from './intents.js'
import {limits} from './evidence.js'
import {add,author,signOut} from './library.js'
import config from './config.js'

export function question(a,q,filter){
  const counts=a.fields.map((_,f)=>q.papers.filter(i=>a.papers[i].f===f).length)
  const people=new Set(filter.indices.flatMap(i=>a.papers[i].c))
  const kind=select('Comment type',[['refine','Propose a change'],['evidence','Add evidence'],['missing','What is missing?']])
  const body=area('Comment',2000)
  const works=a.fields.flatMap((_,f)=>{
    const indices=filter.indices.filter(i=>a.papers[i].f===f)
    if(!indices.length) return []
    return section(fieldName(a,f),indices.map(i=>{
      const w=a.papers[i]
      return h('article',route('paper',i,w.t),box('meta',w.y,w.a.length?' · '+author(w.a[0])+(w.n>1?' et al.':''):''),
        w.g&&empty(w.g))
    }))
  })
  const intents=a.intents.filter(i=>i.question_id===q.id)
  return box('',h('h1',q.title),q.url?source(q.url,q.source):empty(q.source||'Member proposal'),
    q.papers.length?box('breakdown',counts.map((n,f)=>n?el('button',{
      onclick:()=>filter.field(f),'aria-pressed':filter.state.field===f
    },fieldName(a,f),h('code',String(n))):'')):'',
    works,people.size?section('People',box('links',[...people].map(id=>plink(a.person[id])))):'',
    box('links',add('question:'+q.id),action('Copy link',async()=>{await navigator.clipboard.writeText(location.href);return 'Copied'})),
    h('details',h('summary','Discuss or declare an intent'),q.why&&h('p',q.why),
      intents.map(i=>h('p',ilink(i))),h('details',h('summary','Declare an intent'),declare(a,q.id)),
      q.comments.map(c=>h('article',empty(c.author+' · '+c.kind),h('p',c.body))),
      form(async()=>{await write('/questions/'+q.id+'/comments',{kind:kind.value,body:body.value.trim()});refresh()},
        kind,field('Comment',body),notice(),submit('Post comment'))))
}

export function about(a){
  const c=a.meta.counts
  return box('',h('h1','About this data'),
    h('p',source('https://eucaif.org','EuCAIF'),' membership and ',source('https://inspirehep.net','INSPIRE'),' publication records.'),
    h('p',c.history+' publication records · '+c.conference+' conference works · '+c.labelled+' labelled works.'),
    h('p','Positions show a 3D projection of title and abstract similarity. Nearest papers use the original embeddings.'),
    limits(a),section('Storage',
      h('p','Profile edits are public. Your sign-in session, separate anonymous member key and sealed drafts stay in this browser.'),
      h('p','Comments, open intents and commitments are public. Join notes go to the owner. Dated ledger entries remain after deletion.'),
      action('Download ledger',async()=>download('eucaif-ledger.json',await api('/ledger'))),
      token()&&action('Export member data',async()=>download('eucaif-member.json',await api('/me/export'))),
      token()&&action('Delete anonymous member',async()=>{
        if(!confirm('Permanently delete your anonymous member and contributions?')) return
        const data=await api('/me/export')
        await api('/me','DELETE')
        for(const i of data.intents) if(i.commitment) localStorage.removeItem('eucaif.sealed.'+i.commitment)
        localStorage.removeItem('eucaif.key')
        location.reload()
      }),config.supabaseUrl&&signOut()))
}
