import {h,box,el,button,action,link,route,plink,tool,empty,byline,paperMeta} from './ui.js'
import {logout} from './auth.js'

export {author,byline} from './ui.js'

const key='eucaif.list'
function read(){
  try{
    const list=JSON.parse(localStorage.getItem(key))
    return {items:list.items.filter(id=>!id.startsWith('question:'))}
  }
  catch{return {items:[]}}
}
function save(list){
  localStorage.setItem(key,JSON.stringify(list))
  updateList()
}
export function updateList(){
  const n=read().items.length
  document.querySelector('#list').replaceChildren(...(n?[link('#/list','Saved '+n)]:[]))
}
export function add(...ids){
  const b=button('',()=>{
    const list=read()
    list.items=has()?list.items.filter(id=>!ids.includes(id)):[...new Set([...list.items,...ids])]
    save(list)
    sync()
  },'bookmark')
  const has=()=>ids.every(id=>read().items.includes(id))
  function sync(){
    const saved=has()
    b.setAttribute('aria-pressed',saved)
    tool(b,'bookmark',saved?'Remove from my list':'Save to my list')
  }
  sync()
  return b
}
export const compare=(i,j)=>route('compare',i+'-'+j,'Compare abstracts')

export function citation(w){
  const record=String(w.id).match(/^(?:inspire[:_-]?|i)?(\d+)$/i)
  return [w.t,byline(w).join('')+' ('+w.y+')',w.arx&&'https://arxiv.org/abs/'+w.arx,
    record&&'https://inspirehep.net/literature/'+record[1]].filter(Boolean).join('\n')
}
export function library(a){
  const root=box('library')
  const works=new Map(a.papers.map(w=>[String(w.id),w]))
  function draw(){
    const lines=[],selected=new Set(),controls=box('links')
    const rows=read().items.map(key=>{
      const [kind,id]=key.split(/:(.*)/),w=works.get(id),p=a.person[id]
      let label,check
      if(kind==='paper'&&w){
        label=[route('paper',w.i,w.t),paperMeta(a,w)]
        lines.push(citation(w))
        check=el('input',{type:'checkbox','aria-label':'Compare '+w.t,onchange:()=>{
          if(check.checked) selected.add(w.i)
          else selected.delete(w.i)
          controls.replaceChildren(...(selected.size===2?[compare(...selected)]:[]))
          for(const node of root.querySelectorAll('input')) node.disabled=selected.size===2&&!node.checked
        }})
      }else if(kind==='person'&&p){
        label=plink(p);lines.push([p.name,p.aff].filter(Boolean).join(', '))
      }
      return h('article',check,box('',label||'Unavailable'),box('links',button('Remove',()=>{
        const list=read();list.items=list.items.filter(x=>x!==key);save(list);draw()
      })))
    })
    root.replaceChildren(h('h1','My list'),controls,
      ...rows,rows.length?action('Copy as text',async()=>{
        await navigator.clipboard.writeText(lines.join('\n\n'))
        return 'Copied'
      },'primary'):empty('Your list is empty.'))
  }
  draw()
  return root
}

export const signOut=()=>button('Log out',logout)
