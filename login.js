import config from './config.js'
import {sendCode,verify,loginWithPassword} from './auth.js'
import {box,h,el,field,form,submit,button,refresh} from './ui.js'

export default function login(main,signal){
  const email=el('input',{type:'email',autocomplete:'email',required:true})
  const root=box('login',h('h1','EuCAIF community map'))
  const step=box('')
  root.append(step)
  main.replaceChildren(root)
  let timer
  signal.addEventListener('abort',()=>clearInterval(timer))

  const password=el('input',{type:'password',autocomplete:'current-password',required:true})
  function start(){
    clearInterval(timer)
    step.replaceChildren(h('p','This is an early prototype, open to invited people.'),
      form(async()=>{await loginWithPassword(email.value.trim(),password.value);refresh()},
        field('Email address',email),field('Password',password),submit('Log in')),
      ...(config.codes?[button('Email me a code instead',askCode,'plain')]:[]))
    email.focus()
  }
  function askCode(){
    clearInterval(timer)
    step.replaceChildren(h('p',"Enter your email and we'll send you a code."),
      form(async()=>{
        const address=email.value.trim()
        await sendCode(address)
        if(!signal.aborted) confirmCode(address)
      },field('Email address',email),submit('Send me a code')),button('Use a password',start,'plain'))
    email.focus()
  }
  function confirmCode(address){
    const code=el('input',{inputMode:'numeric',autocomplete:'one-time-code',pattern:'[0-9]{6,10}',required:true})
    const resend=submit('Send a new code')
    resend.className='plain'
    function countdown(){
      const until=Date.now()+60000
      function tick(){
        const seconds=Math.ceil((until-Date.now())/1000)
        resend.disabled=seconds>0
        resend.textContent='Send a new code'+(seconds>0?' ('+seconds+'s)':'')
        if(seconds<=0) clearInterval(timer)
      }
      tick()
      timer=setInterval(tick,1000)
    }
    step.replaceChildren(h('p','If this address has been invited, a code is on its way. It can take a few minutes.'),
      form(async()=>{await verify(address,code.value);refresh()},field('Code',code),submit('Log in')),
      form(async()=>{
        await sendCode(address)
        if(resend.isConnected){countdown();code.focus()}
      },resend),button('Use a different email',askCode,'plain'))
    countdown()
    code.focus()
  }
  start()
}
