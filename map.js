import {colours,el,box,h,button} from './ui.js'

const clamp=(x,low,high)=>Math.max(low,Math.min(x,high))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const ink='#333a3e', accent='#c8432f'
const serif='"STIX Two Text", Georgia, serif'
export function createMap(root,a,onPick,signal) {
  const canvas=el('canvas',{tabIndex:0,'aria-label':'Research map. Use arrows to pan, plus and minus to zoom, Home to fit.'})
  const ctx=canvas.getContext('2d')
  const tip=box('floating tooltip')
  tip.hidden=true
  const controls=box('floating zoom',button('+',()=>zoom(1.5)),button('−',()=>zoom(1/1.5)),button('Fit',()=>fly(null,1)))
  ;['Zoom in','Zoom out','Fit map'].forEach((label,i)=>controls.children[i].setAttribute('aria-label',label))
  root.append(canvas,controls,tip)
  let width,height,centre,span,bounds,dpr,frame,transition,hover,selected,you,points=[],screen=[]
  let view={x:.5,y:.5,z:1}
  const project=p=>({x:centre.x+(p.x-view.x)*span.x*view.z,y:centre.y+(p.y-view.y)*span.y*view.z})
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const request=()=>{if(!frame && !signal.aborted) frame=requestAnimationFrame(draw)}
  function resize(){
    width=canvas.clientWidth
    height=canvas.clientHeight
    dpr=window.devicePixelRatio || 1
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(height*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    const phone=width<=800
    const left=phone?14:418, right=width>=1240?264:18
    const folded=root.querySelector('.folded')
    const top=phone?68:82, bottom=phone&&!folded?Math.min(height*.49,410)+46:30
    bounds={left,right:width-right,top,bottom:height-bottom}
    centre={x:(left+width-right)/2,y:(top+height-bottom)/2}
    span={x:Math.max(260,width-left-right-24),y:Math.max(180,height-top-bottom-24)}
    request()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  window.addEventListener('resize',resize,{signal})
  signal.addEventListener('abort',()=>{observer.disconnect();cancelAnimationFrame(frame)})
  document.fonts.ready.then(request)
  resize()

  function hide(){hover=null;tip.hidden=true;canvas.style.cursor=''}
  function animate(target,duration){
    hide()
    transition={start:performance.now(),from:view,target,duration:reduced.matches?0:duration}
    request()
  }
  function fly(p,z=3){
    selected=p
    animate({x:p?.x??.5,y:p?.y??.5,z},650)
  }
  function zoom(factor,anchor=centre,immediate=false) {
    const base=immediate?view:transition?.target||view
    const z=clamp(base.z*factor,.65,22)
    const delta=1/base.z-1/z
    const target={z,x:base.x+(anchor.x-centre.x)*delta/span.x,y:base.y+(anchor.y-centre.y)*delta/span.y}
    if (!immediate) return animate(target,220)
    transition=null
    view=target
    hide()
    request()
  }
  function pan(dx,dy) {
    transition=null
    view={...view,x:clamp(view.x-dx/span.x/view.z,0,1),y:clamp(view.y-dy/span.y/view.z,0,1)}
    hide()
    request()
  }
  function mark({p,x,y}) {
    const r=p.domain?clamp(3.6+Math.log2(view.z)*.6,3.5,5)+(p.highlight?1:0):6
    ctx.beginPath()
    if(p.mode) {
      ctx.moveTo(x,y-7);ctx.lineTo(x+6,y);ctx.lineTo(x,y+7);ctx.lineTo(x-6,y);ctx.closePath()
    } else ctx.arc(x,y,r,0,2*Math.PI)
    const hollow=!p.domain && p.mode!=='open'
    ctx.fillStyle=hollow?'white':colours[p.domain]||ink
    ctx.fill()
    ctx.strokeStyle=hollow?ink:'white'
    ctx.lineWidth=hollow?1.8:.85
    if(p.mode==='sealed') ctx.setLineDash([3,2])
    ctx.stroke()
    ctx.setLineDash([])
    if(p===hover || p===selected) {
      ctx.beginPath();ctx.arc(x,y,r+3,0,2*Math.PI);ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke()
    }
  }
  function draw(){
    frame=null
    if(transition){
      const {start,duration,from,target}=transition
      const t=duration?clamp((performance.now()-start)/duration,0,1):1
      const u=t*t*(3-2*t)
      view={x:from.x+(target.x-from.x)*u,y:from.y+(target.y-from.y)*u,z:from.z*(target.z/from.z)**u}
      if(t<1) request()
      else transition=null
    }
    ctx.clearRect(0,0,width,height)
    screen=points.map(p=>({p,...project(p)})).filter(({x,y})=>x>=-8&&x<width+8&&y>=-8&&y<height+8)
    const here=you && project(you)
    if(you) {
      ctx.beginPath()
      for(const {id} of you.works){
        const {x,y}=project(a.work[id])
        ctx.moveTo(here.x,here.y);ctx.lineTo(x,y)
      }
      ctx.strokeStyle='rgba(224,82,63,.55)';ctx.lineWidth=1.25;ctx.stroke()
    }
    const occupied=screen.filter(b=>!b.p.domain).map(({x,y})=>({x,y,w:8}))
    if(width<1240 && bounds.bottom===height-30) occupied.push({x:width-84,y:height-44,w:78})
    ctx.textBaseline='middle'
    ctx.lineJoin='round'
    function label(text,pos,font,colour,offsets,region=false){
      ctx.font=font
      const w=ctx.measureText(text).width/2
      const limit=region?w:1
      const x=Math.round(clamp(pos.x,bounds.left+w,bounds.right-w))
      if(Math.abs(x-pos.x)>limit || x-w<bounds.left-1) return
      for(const dy of offsets){
        const y=Math.round(pos.y+dy)
        if(y<bounds.top+12 || y>bounds.bottom-12) continue
        if(occupied.some(b=>Math.abs(x-b.x)<b.w+w+12 && Math.abs(y-b.y)<(width<=800?19:24))) continue
        occupied.push({x,y,w})
        ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='white';ctx.strokeText(text,x,y)
        ctx.fillStyle=colour;ctx.fillText(text,x,y)
        return true
      }
    }
    for(const b of screen) {ctx.globalAlpha=b.p.dim ? .12 : 1;mark(b)}
    ctx.globalAlpha=1
    if(here){
      const {x,y}=here
      ctx.fillStyle=accent;ctx.beginPath();ctx.arc(x,y,7,0,2*Math.PI);ctx.fill()
      ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()
      ctx.font='600 15px "IBM Plex Sans"';ctx.textAlign='center';ctx.lineWidth=4
      ctx.strokeText('You',x,y-19);ctx.fillText('You',x,y-19)
      occupied.push({x,y:y-19,w:17},{x,y,w:8})
    }
    const regions=new Set(points.filter(p=>!p.dim).map(p=>p.region))
    const offsets=[0]
    const travel=view.z===1 && view.x===.5 && view.y===.5?bounds.bottom-bounds.top:72
    for(let d=4;d<=travel;d+=4) offsets.push(-d,d)
    const font=(width<=800?13:view.z<1.6?17:20)+'px '+serif
    for(const r of a.regions){
      if(!regions.has(r.id)) continue
      const pos=project(r)
      if(pos.y<bounds.top-40 || pos.y>bounds.bottom+40) continue
      label(r.label,pos,font,'#50595e',offsets,true)
    }
    const connected=new Set(you?.works.map(w=>w.id))
    for(const {p,x,y} of screen){
      if(!p.domain || p.dim) continue
      if(p!==hover && p!==selected && (you?!connected.has(p.id):view.z<=4.5)) continue
      const text=p.title.length>47?p.title.slice(0,45)+'…':p.title
      label(text,{x,y},'13px "IBM Plex Sans"','#4a5156',[-18,18])
    }
  }
  const coords=e=>({x:e.clientX-canvas.getBoundingClientRect().left,y:e.clientY-canvas.getBoundingClientRect().top})
  function hit(pos,radius){
    let best
    for(const b of screen){
      const d=distance(b,pos)
      if(!b.p.dim && d<radius){best=b.p;radius=d}
    }
    return best
  }
  const pointers=new Map()
  let origin,moved
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,coords(e))
    origin=coords(e);moved=pointers.size>1
    hide();request()
  }
  canvas.onpointermove=e=>{
    const pos=coords(e)
    if(pointers.has(e.pointerId)){
      const old=pointers.get(e.pointerId)
      if(!moved && distance(pos,origin)<4) return
      moved=true
      pointers.set(e.pointerId,pos)
      const other=[...pointers.values()].find(p=>p!==pos)
      if(other) zoom(distance(other,pos)/Math.max(1,distance(other,old)),other,true)
      else pan(pos.x-old.x,pos.y-old.y)
    } else if(!transition && !pointers.size && e.pointerType!=='touch'){
      const p=hit(pos,10)
      if(p===hover && p) return
      if(p!==hover) {hide();request()}
      if(!p) return
      hover=p
      canvas.style.cursor='pointer'
      tip.replaceChildren(h('strong',p.title||p.name||p.handle||'Somebody is working on something near this question'),
        box('meta',p.example?'Example · ':'',a.domain[p.domain]||p.mode||'Member'),p.gist||p.about||'')
      tip.hidden=false
      tip.style.left=clamp(pos.x+16,8,width-tip.offsetWidth-8)+'px'
      tip.style.top=Math.max(8,Math.min(pos.y+16,height-tip.offsetHeight-8))+'px'
    }
  }
  canvas.onpointerleave=()=>{hide();request()}
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);moved=true}
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId)
    const p=hit(coords(e),e.pointerType==='touch'?20:10)
    if(!moved && p) onPick(p)
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-180,180)*.0025),coords(e),true)
  },{passive:false})
  canvas.onkeydown=e=>{
    const move={ArrowRight:[-60,0],ArrowLeft:[60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key]
    if(move) pan(...move)
    else if(['+','='].includes(e.key)) zoom(1.5)
    else if(e.key==='-') zoom(1/1.5)
    else if(e.key==='Home') fly(null,1)
    else return
    e.preventDefault()
  }
  return {fly,resize,update(items,place){points=items;you=place;hide();request()}}
}
