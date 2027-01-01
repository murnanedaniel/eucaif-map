import {api,h,button,qlink,plink,empty,box,section,papers,tokens,route,paperMeta} from './ui.js'

export function localPeople(people,text){
  const query=tokens(text)
  if(!query.length) return []
  const groups=[[],[],[]]
  const matches=words=>query.every(q=>words.some(w=>w.startsWith(q)))
  for(const p of people){
    const name=tokens(p.name)
    if(!matches([...name,...tokens(p.aff||'')])) continue
    groups[query.includes(name.at(-1))?0:matches(name)?1:2].push(p)
  }
  return groups.flat()
}

export function search(a,clearField,visibility=()=>{}){
  const root=document.querySelector('#search'),input=root.querySelector('input'),results=root.querySelector('#results')
  let timer,version=0,ready,field
  function close(){
    results.hidden=true
    visibility(false)
    input.value=''
    clearTimeout(timer);version++
    ready=null
    a.highlight()
    if(root.contains(document.activeElement)) document.activeElement.blur()
  }
  function show(...items){
    results.hidden=false
    visibility(true)
    results.replaceChildren(...items)
    results.scrollTop=0
  }
  function update(){
    clearTimeout(timer)
    ready=null
    a.highlight()
    const v=++version,q=input.value.trim()
    if(!q){
      results.hidden=true
      visibility(false)
      return
    }
    const label=a.fields[field]?.label
    const group=section(label?['People · '+label,' ',button('Clear',clearField)]:'People'),rows=new Map(),more=box('',empty('Searching…'))
    function add(p,attach=true){
      const name=plink(p),row=h('article',h('strong',name),p.aff&&empty(p.aff))
      row.className='search-person'
      rows.set(p.id,{row,name})
      if(attach) group.append(row)
    }
    localPeople(a.people,q).filter(p=>field==null||p.papers.some(i=>a.papers[i].f===field)).slice(0,6).forEach(p=>add(p))
    group.hidden=!label&&!rows.size
    show(group,more)
    timer=setTimeout(async()=>{
      try{
        const r=await api('/find?q='+encodeURIComponent(q)+(field==null?'':'&field='+field))
        if(v!==version) return
        group.hidden=!label&&!r.people.length
        group.replaceChildren(group.children[0])
        function renderHit(hit){
          const p=a.person[hit.id]
          if(!p) return
          if(!rows.has(hit.id)) add(p,false)
          const {row,name}=rows.get(hit.id),w=a.papers[hit.papers[0]]
          row.replaceChildren(h('strong',name),empty([p.aff,hit.n+(hit.n===1?' work':' works')+' on this'].filter(Boolean).join(' · ')))
          group.append(row)
          if(w){
            name.topic={q,indices:hit.papers}
            row.append(route('paper',w.i,w.t),paperMeta(a,w))
          }
        }
        r.people.slice(0,6).forEach(renderHit)
        if(r.people.length>6){
          const all=button('Show all '+r.people.length+' people',()=>{
            all.remove()
            r.people.slice(6).forEach(renderHit)
          })
          group.append(all)
        }
        const groups=[]
        if(r.papers.length) groups.push(section('Papers',papers(a,r.papers)))
        if(r.questions.length) groups.push(section('Questions',r.questions.map(id=>h('article',qlink(a.question[id])))))
        if(!groups.length&&!r.people.length) groups.push(label?
          box('',empty('Nothing in '+label),button('Search all fields',clearField)):
          empty('Nobody here matches. Try a broader word.'))
        more.replaceChildren(...groups)
        a.highlight(undefined,r.papers)
        ready={q,first:rows.get(r.people[0]?.id)?.name||more.querySelectorAll('a')[0]}
      }catch(e){if(v===version) more.replaceChildren(empty(e.message))}
    },220)
  }
  input.oninput=update
  input.onfocus=()=>{if(results.hidden) update()}
  root.onkeydown=e=>{
    const links=[...results.querySelectorAll('a,button')]
    if(e.key==='Enter'&&e.target===input&&ready?.q===input.value.trim()&&!e.isComposing) ready.first?.click()
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      const i=links.indexOf(e.target)
      const next=e.key==='ArrowDown'?i+1:i===-1?links.length-1:i-1
      const target=links[next]||input
      target.focus()
    }
  }
  const outside=node=>!root.contains(node)&&!node.closest('#fields,#field-toggle')
  document.addEventListener('pointerdown',e=>{if(outside(e.target)&&!results.hidden) close()})
  root.addEventListener('focusout',e=>{if(e.relatedTarget&&outside(e.relatedTarget)) close()})
  function restore(value,scope){
    field=scope
    if(value==null) return close()
    input.value=value
    update()
    input.focus({preventScroll:true})
  }
  return {close,restore,query:()=>results.hidden?null:input.value,open:()=>input.focus(),visible:()=>!results.hidden}
}
