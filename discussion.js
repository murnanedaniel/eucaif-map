import {h,box,el,action,empty,section,plink,source,fieldName,papers} from './ui.js'
import {limits} from './evidence.js'
import {add,signOut} from './library.js'
import config from './config.js'

export function question(a,q,filter){
  const counts=a.fields.map((_,f)=>q.papers.filter(i=>a.papers[i].f===f).length)
  const people=new Set(filter.indices.flatMap(i=>a.papers[i].c))
  const works=a.fields.flatMap((_,f)=>{
    const indices=filter.indices.filter(i=>a.papers[i].f===f)
    if(!indices.length) return []
    return section(fieldName(a,f),papers(a,indices,w=>w.g&&empty(w.g)))
  })
  return box('',h('h1',q.title),q.url?source(q.url,q.source):empty(q.source),q.why&&h('p',q.why),
    q.papers.length?box('breakdown',counts.map((n,f)=>n?el('button',{
      onclick:()=>filter.field(f),'aria-pressed':filter.state.field===f
    },fieldName(a,f),h('code',String(n))):'')):'',
    works,people.size?section('People',box('links',[...people].map(id=>plink(a.person[id])))):'',
    box('links',add('question:'+q.id),action('Copy link',async()=>{await navigator.clipboard.writeText(location.href);return 'Copied'})))
}

export function about(a){
  const c=a.meta.counts
  return box('',h('h1','About this data'),
    h('p',source('https://eucaif.org','EuCAIF'),' membership and ',source('https://inspirehep.net','INSPIRE'),' publication records.'),
    h('p',c.papers+' total works: '+c.history+' publication records and '+c.conference+' conference works, with '+c.labelled+' labelled works. These sets overlap; their counts should not be added together.'),
    h('p','Positions show a 3D projection of title and abstract similarity. Nearest papers use the original embeddings.'),
    limits(a),section('Storage',
      h('p','Profile edits are public. Your sign-in session and My list stay in this browser.'),
      config.supabaseUrl&&signOut()))
}
