import config from './config.js'
import {accessToken,unavailable} from './auth.js'
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k,v] of Object.entries(props)) {
    if (k.startsWith('aria-') || k === 'role') node.setAttribute(k,v)
    else node[k] = v
  }
  node.append(...children.flat(Infinity).filter(x => x != null && x !== false))
  return node
}
export const h = (tag,...children) => el(tag,{},...children)
export const box = (className,...children) => el('div',{className},...children)
export const link = (href,label) => el('a',{href},label)
export const source = (href,label) => /^https?:\/\//i.test(href) ?
  el('a',{href,target:'_blank',rel:'noopener noreferrer'},label,' ↗') : label
export const button = (label,onclick,className='') => el('button',{type:'button',onclick,className},label)
export const submit = label => el('button',{type:'submit',className:'primary'},label)
export const area = (placeholder,maxLength,required=true) => el('textarea',{placeholder,maxLength,required})
export const field = (label,control) => el('label',{className:'field'},label,control)
export async function api(path,method='GET',body) {
  const publicRoute=path.startsWith('/invite/') || path==='/login-link'
  const gated=config.supabaseUrl && !publicRoute
  const headers = {}
  if (body) headers['Content-Type']='application/json'
  async function request(rejected){
    if(gated) headers['X-Access-Token']=await accessToken(rejected)
    try {
      return await fetch(config.api+path,{method,headers,body:JSON.stringify(body),cache:'no-store',
        signal:AbortSignal.timeout(30000)})
    } catch {throw new Error(unavailable)}
  }
  let response=await request()
  if(gated && response.status===401) response=await request(headers['X-Access-Token'])
  if(response.status>=500 || response.status===408) throw new Error(unavailable)
  const result = response.status===204 ? null : await response.json().catch(()=>null)
  if (!response.ok) {
    const detail = result?.detail
    const error=new Error(typeof detail==='string' ? detail : detail?.[0]?.msg || 'Request failed. Please try again.')
    error.status=response.status
    throw error
  }
  if(result===null && path!=='/me/person') throw new Error(unavailable)
  return result
}
export function form(action,...children) {
  const status = el('div',{role:'status'})
  const node = h('form',children,status)
  node.onsubmit = async event => {
    event.preventDefault()
    if (node.inert) return
    node.inert=true
    const primary=node.querySelector('button[type=submit]')
    const label=primary?.textContent
    if(primary) primary.textContent='Working…'
    status.className='quiet'
    status.textContent=primary?'':'Working…'
    try { status.textContent=(await action()) || '' }
    catch (error) {
      status.className='error'
      status.textContent=error.message
      if(error.message===unavailable) status.append(' ',button('Retry',()=>node.requestSubmit()))
    }
    finally {
      if(primary?.textContent==='Working…') primary.textContent=label
      node.inert=false
    }
  }
  return node
}
export function action(label,fn,cls='') {
  const control=submit(label)
  control.className=cls
  const wrapper=form(fn,control)
  wrapper.className='action'
  return wrapper
}
export const empty = text => box('quiet',text)
export const route=(kind,id,label)=>link('#/'+kind+'/'+encodeURIComponent(id),label)
export const plink=(p,view,label=p.name)=>route(view==='people'?'people':'person',p.id,label)
export const section=(title,...content)=>h('section',h('h2',title),content)
export const fieldName=(a,f)=>el('span',{className:'f'+f},a.fields[f].label)
export function paged(rows,render,n=50){
  const list=box('list')
  let start=0
  const more=button('Show '+n+' more',()=>{
    more.remove()
    list.append(...rows.slice(start,start+n).map(render))
    start+=n
    if(start<rows.length) list.append(more)
  })
  more.click()
  return list
}
function authorParts(name){
  const parts=name.trim().split(/\s+/)
  if(name.includes(',')) return name.split(',')
  // Some records store surname first followed by initials only.
  if(parts.length>1&&/^(?:\p{Lu}\.?){1,4}$/u.test(parts.at(-1))) return [parts.slice(0,-1).join(' '),parts.at(-1)]
  return [parts.pop(),parts.join(' ')]
}
export function author(name){
  const [family,given]=authorParts(name)
  const initials=given?.match(/(?:^|[\s.-])\p{L}/gu)?.map(x=>x.trim().replace(/[.-]/g,'').toUpperCase()).join('')
  return [family,initials].filter(Boolean).join(' ')
}
export function byline(w,names=w.a,render=author){
  const shown=names.slice(0,6),more=Math.max(w.n,names.length)-shown.length
  return [...shown.flatMap((name,i)=>[i?', ':'',render(name)]),more>0?' + '+more+' more':'']
}

export const tokens=text=>text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
  .replaceAll('ø','o').replaceAll('ß','ss').replaceAll('æ','ae').replaceAll('ł','l').match(/[\p{L}\p{N}]+/gu)||[]

export function linkedAuthors(a,w,names=w.a){
  const identity=name=>{
    const [family,given]=authorParts(name)
    return tokens(family).join(' ')+'|'+(tokens(given||'')[0]?.[0]||'')
  }
  const match=name=>w.c.find(id=>a.person[id]&&identity(a.person[id].name)===identity(name))
  const shown=new Set()
  const result=byline(w,names,name=>{
    const id=match(name)
    if(id) shown.add(id)
    return id?plink(a.person[id],a.view,author(name)):author(name)
  })
  // Scene rows contain only the first six authors; remaining fellows belong
  // to the collapsed author list. Full paper records use the same cutoff.
  const hasMore=Math.max(w.n,names.length)>6
  for(const id of new Set(w.c)) if(hasMore&&!shown.has(id)&&a.person[id]){
    shown.add(id)
    result.push(' · ',plink(a.person[id],a.view,author(a.person[id].name)))
  }
  return result
}
export const paperMeta=(a,w)=>box('meta',w.y,' · ',fieldName(a,w.f),' · ',linkedAuthors(a,w))
export const papers=(a,indices,extra,pageSize)=>paged(indices,i=>{
  const w=a.papers[i]
  return h('article',route('paper',i,w.t),paperMeta(a,w),extra?.(w))
},pageSize)
