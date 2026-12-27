import {h,box,el,button,action,link,route,plink,qlink,field,area,empty,download,token} from './ui.js'
import {logout,sealedKeys} from './auth.js'

const key='eucaif.list'
function read(){
  try{return JSON.parse(localStorage.getItem(key))||{items:[],draft:''}}
  catch{return {items:[],draft:''}}
}
function save(list){
  if(list.items.length||list.draft) localStorage.setItem(key,JSON.stringify(list))
  else localStorage.removeItem(key)
  updateList()
}
export function updateList(){
  const {items,draft}=read(),n=items.length+Number(!!draft.trim())
  document.querySelector('#list').replaceChildren(...(n?[link('#/list','My list · '+n)]:[]))
}
export function add(...ids){
  const has=()=>ids.every(id=>read().items.includes(id))
  const b=button('Add to list',()=>{
    const list=read()
    list.items=[...new Set([...list.items,...ids])]
    save(list)
    b.textContent='In my list'
  })
  if(has()) b.textContent='In my list'
  return b
}
export const compare=(i,j)=>route('compare',i+'-'+j,'Compare abstracts')

export function author(name){
  const parts=name.trim().split(/\s+/)
  const [family,given]=name.includes(',')?name.split(','):[parts.pop(),parts.join(' ')]
  const initials=given?.match(/(?:^|[\s.-])\p{L}/gu)?.map(x=>x.trim().replace(/[.-]/g,'').toUpperCase()).join('')
  return [family,initials].filter(Boolean).join(' ')
}
export function byline(w,names=w.a,render=author){
  const shown=names.slice(0,6),more=Math.max(w.n,names.length)-shown.length
  return [...shown.flatMap((name,i)=>[i?', ':'',render(name)]),more>0?' + '+more+' more':'']
}
export function citation(w){
  const record=String(w.id).match(/^(?:inspire[:_-]?|i)?(\d+)$/i)
  return [w.t,byline(w).join('')+' ('+w.y+')',w.arx&&'https://arxiv.org/abs/'+w.arx,
    record&&'https://inspirehep.net/literature/'+record[1]].filter(Boolean).join('\n')
}
export function library(a){
  const root=box(''),draft=area('What would you like to ask?',4000,false)
  draft.value=read().draft
  draft.oninput=()=>save({...read(),draft:draft.value})
  const works=new Map(a.papers.map(w=>[String(w.id),w]))
  function draw(){
    const lines=[],selected=new Set(),controls=box('links')
    const rows=read().items.map(key=>{
      const [kind,id]=key.split(/:(.*)/),w=works.get(id),p=a.person[id],q=a.question[id]
      let label,check
      if(kind==='paper'&&w){
        label=route('paper',w.i,w.t)
        lines.push(citation(w))
        check=el('input',{type:'checkbox','aria-label':'Compare '+w.t,onchange:()=>{
          if(check.checked) selected.add(w.i)
          else selected.delete(w.i)
          controls.replaceChildren(...(selected.size===2?[compare(...selected)]:[]))
          for(const node of root.querySelectorAll('input')) node.disabled=selected.size===2&&!node.checked
        }})
      }else if(kind==='person'&&p){
        label=plink(p);lines.push([p.name,p.aff].filter(Boolean).join(' · '))
      }else if(kind==='question'&&q){
        label=qlink(q);lines.push([q.title,q.url].filter(Boolean).join('\n'))
      }
      return h('article',check,label||'Unavailable',box('links',button('Remove',()=>{
        const list=read();list.items=list.items.filter(x=>x!==key);save(list);draw()
      })))
    })
    root.replaceChildren(h('h1','My list'),empty('Saved only in this browser. Select two papers to compare abstracts.'),
      ...rows,controls,field('Draft question',draft),action('Copy as text',async()=>{
        await navigator.clipboard.writeText([...lines,draft.value.trim()].filter(Boolean).join('\n\n'))
        return 'Copied'
      },'primary'))
  }
  draw()
  return root
}

export function signOut(){
  return button('Log out',()=>{
    const sealed=sealedKeys()
    if(!token()&&!sealed.length&&!localStorage.getItem(key)) return logout()
    const dialog=h('dialog',h('h2','Log out of this browser?'),
      h('p','This clears your member key, sealed texts and discussion list. Without a backup you may lose access to your contributions.'),
      button('Download my key and sealed texts',()=>download('eucaif-backup.json',{
        key:token(),sealed:Object.fromEntries(sealed.map(k=>[k,JSON.parse(localStorage.getItem(k))])),list:read()
      })),box('links',button('Cancel',()=>dialog.close()),action('Log out',logout,'primary')))
    document.body.append(dialog)
    dialog.onclose=()=>dialog.remove()
    dialog.showModal()
  })
}
