import {h,box,el,button,action,link,route,plink,field,area,empty,byline,paperMeta} from './ui.js'
import {logout} from './auth.js'

export {author,byline} from './ui.js'

const key='eucaif.list'
function read(){
  try{
    const list=JSON.parse(localStorage.getItem(key))
    return {items:list.items.filter(id=>!id.startsWith('question:')),draft:list.draft||''}
  }
  catch{return {items:[],draft:''}}
}
function save(list){
  localStorage.setItem(key,JSON.stringify(list))
  updateList()
}
export function updateList(){
  const {items,draft}=read(),n=items.length+Number(!!draft.trim())
  document.querySelector('#list').replaceChildren(...(n?[link('#/list','My list · '+n)]:[]))
}
export function add(...ids){
  return listButton('Add to list',ids)
}
export function listButton(label,ids){
  const has=()=>ids.every(id=>read().items.includes(id))
  const b=button(label,()=>{
    if(has()) return document.querySelector('#list a').click()
    const list=read()
    list.items=[...new Set([...list.items,...ids])]
    save(list)
    b.textContent='In my list · open'
  })
  if(has()) b.textContent='In my list · open'
  return b
}
export const compare=(i,j)=>route('compare',i+'-'+j,'Compare abstracts')

export function citation(w){
  const record=String(w.id).match(/^(?:inspire[:_-]?|i)?(\d+)$/i)
  return [w.t,byline(w).join('')+' ('+w.y+')',w.arx&&'https://arxiv.org/abs/'+w.arx,
    record&&'https://inspirehep.net/literature/'+record[1]].filter(Boolean).join('\n')
}
export function library(a){
  const root=box(''),draft=area('Notes for your list',4000,false)
  draft.value=read().draft
  draft.oninput=()=>save({...read(),draft:draft.value})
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
        label=plink(p);lines.push([p.name,p.aff].filter(Boolean).join(' · '))
      }
      return h('article',check,label||'Unavailable',box('links',button('Remove',()=>{
        const list=read();list.items=list.items.filter(x=>x!==key);save(list);draw()
      })))
    })
    root.replaceChildren(h('h1','My list'),empty('Saved only in this browser. Select two papers to compare abstracts.'),
      ...rows,controls,field('Notes',draft),action('Copy as text',async()=>{
        await navigator.clipboard.writeText([...lines,draft.value.trim()].filter(Boolean).join('\n\n'))
        return 'Copied'
      },'primary'))
  }
  draw()
  return root
}

export const signOut=()=>button('Log out',logout)
