import config from './config.js'

export const sessionKey='eucaif.session'
export const unavailable="The server isn't answering. Try again in a minute."
export function session(){
  try {
    const value=JSON.parse(localStorage.getItem(sessionKey))
    return value?.access_token && value.refresh_token ? value : null
  } catch {return null}
}

async function post(path,body,access){
  const headers={apikey:config.anonKey,'Content-Type':'application/json'}
  if(access) headers.Authorization='Bearer '+access
  let response
  try {
    response=await fetch(config.supabaseUrl+'/auth/v1/'+path,{
      method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000)
    })
  } catch {throw new Error(unavailable)}
  const data=await response.json().catch(()=>null)
  if(response.ok) return data
  if(path==='otp' && response.status===422 &&
      (data?.error_code==='otp_disabled'||data?.code==='otp_disabled'||/signups not allowed/i.test(data?.msg||data?.message||''))) return
  const message=response.status===429?'Too many attempts. Wait a minute and try again.':
    response.status>=500?unavailable:path==='verify'?'Check the code or request a new one.':
      path==='token?grant_type=password'?'Wrong email or password.':'Login failed. Please try again.'
  throw Object.assign(new Error(message),{status:response.status})
}

function save(data){
  if(!data?.access_token || !data.refresh_token) throw new Error(unavailable)
  const {access_token,refresh_token,expires_at=Math.floor(Date.now()/1000)+data.expires_in}=data
  localStorage.setItem(sessionKey,JSON.stringify({access_token,refresh_token,expires_at}))
  return access_token
}
function clear(){
  localStorage.removeItem(sessionKey)
  window.dispatchEvent(new Event('signedout'))
}
export const sendCode=email=>post('otp',{email,create_user:false})
export async function verify(email,token){
  save(await post('verify',{type:'email',email,token}))
}

export async function loginWithPassword(email,password){
  save(await post('token?grant_type=password',{email,password}))
}

const locked=fn=>navigator.locks?navigator.locks.request(sessionKey,fn):fn()
let refreshing
export async function accessToken(rejected){
  const current=session()
  if(!current) throw new Error('Login required')
  if(!rejected && current.expires_at>Date.now()/1000+60) return current.access_token
  refreshing ??= locked(async()=>{
    // Another tab may already have rotated the token while we waited.
    const latest=session()
    if(!latest) throw new Error('Login required')
    if(latest.access_token!==(rejected||current.access_token) || latest.refresh_token!==current.refresh_token)
      return latest.access_token
    try {
      const data=await post('token?grant_type=refresh_token',{refresh_token:latest.refresh_token})
      if(session()?.refresh_token!==latest.refresh_token) throw new Error('Session changed')
      return save(data)
    } catch(error) {
      if([400,401,403].includes(error.status) && session()?.refresh_token===latest.refresh_token) clear()
      throw error
    }
  }).finally(()=>refreshing=null)
  return refreshing
}

export function logout(){
  return locked(async()=>{
    const current=session()
    try {
      if(current) await post('logout?scope=local',undefined,current.access_token)
    } catch {
      // Local logout must also work offline.
    } finally {clear()}
  })
}
