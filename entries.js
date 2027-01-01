import {action,api,box,button,el,empty,form,h,plink,section,submit} from './ui.js'

const kinds=[
  ['working','Working on','Rerunning a published tracking result with agents'],
  ['thinking','Thinking about',"Can we trust a simulator we can't falsify?"]
]
const base='/me/entries'
const month=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})

export function lately(people){
  const rows=people.flatMap(p=>(p.entries||[]).map(e=>({p,e})))
    .sort((a,b)=>Date.parse(b.e.at)-Date.parse(a.e.at)||b.e.id-a.e.id).slice(0,4)
  if(!rows.length) return null
  return section('Lately',rows.map(({p,e})=>{
    const row=plink(p,'papers',[h('span',e.text),empty(p.name)])
    row.className='hit'
    return row
  }))
}

function composer([kind,label,example],save,entry,cancel){
  const input=el('textarea',{className:'words',rows:2,placeholder:label+'…','aria-label':label,
    value:entry?.text||'',required:true})
  const count=el('span',{'aria-live':'polite'}),send=submit('Save')
  const hint=empty(example)
  input.oninput=()=>{
    const left=240-Array.from(input.value).length
    count.textContent=left<=40?String(left):''
    send.disabled=left<0||!input.value.trim()
    hint.hidden=!!input.value
    send.hidden=!entry&&!input.value
  }
  input.oninput()
  const node=form(async()=>{
    const text=input.value.trim()
    const result=entry?await api(base+'/'+entry.id,'PUT',{text}):await api(base,'POST',{kind,text})
    input.value=''
    input.oninput()
    save(result)
  },input,hint,box('links',send,cancel&&button('Cancel',cancel),count))
  node.className='compose'
  return node
}

function responses(a,e,update){
  const me=a.me,joined=e.people.includes(me?.id)
  const ids=e.people.filter(id=>a.person[id]&&id!==me?.id)
  if(joined) ids.unshift(me.id)
  const names=ids.flatMap((id,i)=>[i?i===ids.length-1?' and ':', ':'',
    plink(a.person[id],a.view,id===me?.id?'You':a.person[id].name)])
  const said=!ids.length?'':e.kind==='working'?' would like to join':ids.length>1||joined?' think about this too':' thinks about this too'
  const row=box('responses'+(joined?' joined':''),h('span',names,said))
  if(update&&me?.claimed&&!me.hidden){
    const label=e.kind==='working'?"I'd like to join":'Me too'
    row.append(action(joined?'Undo':label,async()=>{
      // Say once, before the first time, who will see it.
      if(!joined&&!localStorage.getItem('eucaif.joined')){
        if(!confirm('Everyone signed in will see your name next to this. Go ahead?')) return
        localStorage.setItem('eucaif.joined','1')
      }
      update(await api('/entries/'+e.id+'/response',joined?'DELETE':'PUT'))
    }))
  }
  return row
}

export function entries(a,p){
  const own=a.me?.id===p.id&&a.me.claimed&&!a.me.hidden
  const root=box('entries'),list=box('entry-list')
  const composers=new Map()
  p.entries??=[]
  if(own) for(const spec of kinds){
    composers.set(spec[0],composer(spec,save))
  }
  root.append(list)
  let active,revision=0
  function save(item,removed){
    p.entries=p.entries.filter(e=>e.id!==(item?.id??removed))
    if(item) p.entries.unshift(item)
    draw()
    if(item) list.querySelector('#entry-'+item.id)?.parentElement?.scrollIntoView({block:'start'})
  }
  function draw(){
    revision++
    list.replaceChildren()
    active=p.entries[0]?.id
    a.entryLinks?.(p,[])
    for(const spec of kinds){
      const [kind,label]=spec,items=p.entries.filter(e=>e.kind===kind)
      const add=own&&items.length<3&&composers.get(kind)
      if(add){
        add.querySelector('textarea').placeholder=items.length?'Add another…':label+'…'
        add.className=items.length?'compose more':'compose'
      }
      if(items.length) list.append(section(label,items.map(e=>row(e,spec)),add))
      else if(add) list.append(add)
    }
  }
  function row(e,spec){
    const stamp=Date.parse(e.at),path=base+'/'+e.id
    const text=el('p',{className:'words',textContent:e.text})
    const meta=box('links',h('span','since '+month.format(stamp)))
    const body=box('',text,meta)
    const close=box('near')
    const node=box('entry',body,close)
    node.id='entry-'+e.id
    function show(){
      body.replaceChildren(text,meta,responses(a,e,own?null:item=>{
        Object.assign(e,item)
        show()
      }))
    }
    if(own){
      meta.append(button('Edit',()=>{
        const editor=composer(spec,save,e,show)
        body.replaceChildren(editor)
        editor.querySelector('textarea').focus()
      }),action('Remove',async()=>{
        if(!confirm('Remove this entry and its responses?')) return
        await api(path,'DELETE')
        save(null,e.id)
      }))
      if(Date.now()-stamp>=90*86400000) meta.append('Still true?',action('Yes',async()=>{
        save(await api(path+'/confirm','POST'))
      }))
    }
    show()
    let matches=[]
    function activate(){
      if(revision!==version) return
      active=e.id
      a.entryLinks?.(p,matches)
    }
    node.onmouseenter=node.onclick=()=>{if(active!==e.id) activate()}
    node.addEventListener('focusin',node.onmouseenter)
    const version=revision
    async function load(){
      try{
        const rows=await api('/entries/'+e.id+'/near')
        if(version!==revision||root.isConnected===false) return
        matches=rows.filter(r=>a.person[r.id]&&a.papers[r.papers[0]])
        close.replaceChildren()
        if(!matches.length) return
        close.append(h('h2','Close to this'),...matches.map(r=>{
          const other=a.person[r.id]
          const link=plink(other,a.view,[h('strong',other.name),h('span',a.papers[r.papers[0]].t)])
          link.className='hit f'+(other.main?.[0]??7)
          link.onmouseenter=link.onfocus=()=>a.highlight(r.id,r.papers)
          link.onmouseleave=link.onblur=()=>a.highlight()
          return link
        }))
        if(active===e.id) activate()
      }catch(error){
        close.replaceChildren(empty(error.message),button('Retry',load))
      }
    }
    load()
    return node
  }
  draw()
  return root
}
