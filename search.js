import {api,h,link,qlink,plink,empty,box,section,papers} from './ui.js'

export function search(a){
  const root=document.querySelector('#search'),input=root.querySelector('input'),results=root.querySelector('#results')
  const people=a.people.slice().sort((x,y)=>x.name.localeCompare(y.name))
  const row=fn=>x=>h('article',fn(x))
  let timer,version=0
  function close(){
    results.hidden=true
    input.value=''
    clearTimeout(timer);version++
    if(root.contains(document.activeElement)) document.activeElement.blur()
  }
  function show(...items){
    results.hidden=false
    results.replaceChildren(...items)
    results.scrollTop=0
  }
  function update(){
    clearTimeout(timer)
    const v=++version,q=input.value.trim().toLowerCase()
    if(!q){
      show(...[['questions','Questions'],['people','People'],['conference','Community facts'],['about','About this data']]
        .map(([path,label])=>h('article',link('#/'+path,label))))
      return
    }
    const matches=people.filter(p=>[p.name,p.aff].join(' ').toLowerCase().includes(q))
    const questions=a.questions.filter(item=>item.title.toLowerCase().includes(q))
    const exact=a.papers.filter(p=>p.t.toLowerCase().includes(q)).slice(0,30).map(p=>p.i)
    const more=box('',empty('Searching…'))
    show(...matches.map(row(plink)),...questions.map(row(qlink)),...(exact.length?[papers(a,exact)]:[]),more)
    timer=setTimeout(async()=>{
      try{
        const r=await api('/find?q='+encodeURIComponent(q))
        if(v!==version) return
        const groups=[],related=r.papers.filter(i=>!exact.includes(i))
        groups.push(...r.people.map(id=>a.person[id]).filter(p=>p&&!matches.includes(p)).map(row(plink)),
          ...r.questions.map(id=>a.question[id]).filter(x=>x&&!questions.includes(x)).map(row(qlink)))
        if(related.length) groups.push(section('Related papers',papers(a,related)))
        if(!groups.length&&!matches.length&&!questions.length&&!exact.length) groups.push(empty('No matches'))
        more.replaceChildren(...groups)
      }catch(e){if(v===version) more.replaceChildren(empty(e.message))}
    },220)
  }
  input.oninput=update
  input.onfocus=()=>{if(results.hidden) update()}
  root.onkeydown=e=>{
    const links=[...results.querySelectorAll('a,button')]
    if(e.key==='Enter'&&e.target===input) links[0]?.click()
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      const i=links.indexOf(e.target)
      const next=e.key==='ArrowDown'?i+1:i===-1?links.length-1:i-1
      const target=links[next]||input
      target.focus()
    }
  }
  document.addEventListener('pointerdown',e=>{if(!root.contains(e.target)) close()})
  root.addEventListener('focusout',e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget)) close()})
  return {close,open:()=>input.focus(),visible:()=>!results.hidden}
}
