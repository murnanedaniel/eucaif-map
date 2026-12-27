import config from './config.js'
import {accessToken,unavailable} from './auth.js'
export const colours = {particle:'#2a78d6', astroparticle:'#eb6834', gravitational:'#4a3aa7',
  cosmology:'#1baf7a', nuclear:'#eda100', theory:'#e87ba4', accelerator:'#008300', general:'#8a9499'}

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
export const input = (placeholder,maxLength,required=true) => el('input',{placeholder,maxLength,required})
export const area = (placeholder,maxLength,required=true) => el('textarea',{placeholder,maxLength,required})
export const field = (label,control) => el('label',{className:'field'},label,control)
export const select = (name,options,value='') => el('select',{'aria-label':name},
  options.map(([id,label]) => el('option',{value:id,selected:id===value},label)))
export const dot = id => el('span',{className:'dot',style:'background:'+colours[id]})
export const date = ts => ts ? new Date(ts).toLocaleDateString('en-GB',{dateStyle:'medium'}) : 'Never'
export const badge = item => item.example && el('span',{className:'badge'},'Example')
export const examples = () => document.querySelector('#examples').checked
export const visible = item => examples() || !item.example
export const token = () => localStorage.getItem('eucaif.key')
export const refresh = () => window.dispatchEvent(new Event('hashchange'))
export const go = path => location.hash === path ? refresh() : location.hash = path

export async function api(path,method='GET',body,key=token()) {
  const headers = {}
  if (key) headers.Authorization = 'Bearer '+key
  if (body) headers['Content-Type']='application/json'
  async function request(rejected){
    if(config.supabaseUrl) headers['X-Access-Token']=await accessToken(rejected)
    try {
      return await fetch(config.api+path,{method,headers,body:JSON.stringify(body),cache:'no-store',
        signal:AbortSignal.timeout(30000)})
    } catch {throw new Error(unavailable)}
  }
  let response=await request()
  if(config.supabaseUrl && response.status===401) response=await request(headers['X-Access-Token'])
  if(response.status>=500 || response.status===408) throw new Error(unavailable)
  const result = response.status===204 ? null : await response.json().catch(()=>null)
  if (!response.ok) {
    const detail = result?.detail
    const error=new Error(typeof detail==='string' ? detail : detail?.[0]?.msg || 'Request failed. Please try again.')
    error.status=response.status
    throw error
  }
  if(result===null) throw new Error(unavailable)
  return result
}
let starting
export async function ensureMember() {
  if (!token()) {
    starting ??= api('/me','POST').then(m=>localStorage.setItem('eucaif.key',m.token)).finally(()=>starting=null)
    await starting
  }
}
export async function write(path,body,method='POST') {
  await ensureMember()
  return api(path,method,body)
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
export function download(filename,data) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  el('a',{href:url,download:filename}).click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export const fields = {name:'Name',affiliation:'Affiliation',career_stage:'Career stage',about:'What I work on',
  learn:'I want to learn',offer:'I can help with',ideas:'Ideas',convictions:'Convictions',worries:'Worries'}
export const qlink = q => link('#/q/'+q.id,q.title)
export const qselect = (qs,label,value) => select('Questions',[['',label],...qs.map(q=>[q.id,q.title])],value)
export const authors = w => w.authors.join(', ')+(w.n_authors>w.authors.length?' et al.':'')
export function work(w,a) {
  return h('article',box('meta',dot(w.domain),a.domain[w.domain],' · ',w.year,' · ',w.kind),
    h('h3',link('#/?work='+w.id,w.title)),h('p',w.gist),box('meta',authors(w),' ',source(w.url,'Source')))
}
export function member(m) {
  const rest=Object.entries(fields).filter(([k])=>!['career_stage','about'].includes(k) && m[k])
  return h('article',h('h3',m.handle,' ',badge(m)),m.career_stage && box('meta',m.career_stage),
    m.about && h('p',m.about),rest.length>0 && h('details',h('summary','More'),
      rest.map(([k,label])=>h('p',h('strong',label),' · ',m[k]))))
}
export const empty = text => box('quiet',text)
export const notice = () => token() ? '' : empty('Posting or following starts an anonymous profile on this device.')
export function onExamples(signal,fn) {
  window.addEventListener('examples',fn,{signal})
  fn()
}
