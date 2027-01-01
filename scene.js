import {framing,viewport} from './framing.js'

// Rows of an orthonormal camera basis. Alternating the two screen axes
// with depth visits XY, XZ, YZ, YX, ZX, ZY without resetting orientation.
export const identity=()=>[1,0,0,0,1,0,0,0,1]
export function turn(m,row,angle){
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let i=0;i<3;i++){
    const a=m[row+i],b=m[6+i]
    m[row+i]=a*c+b*s
    m[6+i]=b*c-a*s
  }
}
export function advance(m,t,dt){
  const ease=x=>x-.82*Math.sin(x*2*Math.PI)/(2*Math.PI)
  while(dt>0){
    const leg=Math.floor(t),end=Math.min(t+dt,leg+1)
    turn(m,leg%2?0:3,(ease(end-leg)-ease(t-leg))*Math.PI/2)
    dt-=end-t
    if(end===t) break
    t=end
  }
  return t
}
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)

// Share the projected coordinates with picking and the fallback renderer.
function painter(canvas,points,colours){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false})
  if(!gl){
    const ctx=canvas.getContext('2d')
    return dpr=>{
      ctx.setTransform(dpr,0,0,dpr,0,0)
      ctx.clearRect(0,0,canvas.width,canvas.height)
      for(const o of points){
        ctx.fillStyle=colours[o.f]
        ctx.globalAlpha=o.alpha
        ctx.fillRect(o.x-o.r/2,o.y-o.r/2,o.r,o.r)
      }
    }
  }
  const program=gl.createProgram()
  function shader(type,source){
    const sh=gl.createShader(type)
    gl.shaderSource(sh,'#version 300 es\n'+source)
    gl.compileShader(sh)
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program,sh)
  }
  shader(gl.VERTEX_SHADER,`
    layout(location=0) in vec3 point;
    layout(location=1) in vec4 colour;
    out vec4 tint;
    void main(){ gl_Position=vec4(point.xy,0.,1.); gl_PointSize=point.z; tint=colour; }`)
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    in vec4 tint;
    out vec4 pixel;
    void main(){
      float a=tint.a*(1.-smoothstep(.26,.5,length(gl_PointCoord-.5)));
      pixel=vec4(tint.rgb*a,a);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0)
  gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  const data=new Float32Array(points.length*7),palette=colours.map(rgb)
  return dpr=>{
    const sx=2*dpr/canvas.width,sy=2*dpr/canvas.height
    let j=0
    for(const o of points){
      data[j++]=o.x*sx-1
      data[j++]=1-o.y*sy
      data[j++]=o.r*dpr*1.35
      const c=palette[o.f]
      data[j++]=c[0];data[j++]=c[1];data[j++]=c[2];data[j++]=o.alpha
    }
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW)
    gl.drawArrays(gl.POINTS,0,points.length)
  }
}

export function scene(a,go,backdrop=false){
  const $=s=>document.querySelector(s)
  const canvas=$('#cloud'),overlay=$('#overlay'),ctx=overlay.getContext('2d'),axes=$('#axes')
  const css=getComputedStyle(document.documentElement),colour=k=>css.getPropertyValue('--'+k).trim()
  const ink=colour('bg'),text=colour('text'),strong=colour('strong'),quiet=colour('secondary')
  const points=a.papers.map(w=>({p:w.p,f:w.f,i:w.i,title:w.t}))
  const people=a.people.filter(p=>p.pos).map(p=>({p:p.pos,id:p.id,title:p.name}))
  const regions=a.regions.map(r=>({p:r.p,title:r.label,region:true,n:r.n}))
  const paint=painter(canvas,points,backdrop?[quiet]:a.fields.map((_,i)=>colour('f'+i)))
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),mobile=matchMedia('(max-width: 760px)')
  let cam={m:identity(),t:0,x:0,y:0,z:1,paused:reduced.matches}
  cam.t=advance(cam.m,0,reduced.matches?1:2/3)
  if(innerWidth<innerHeight){
    cam.m=[...cam.m.slice(3,6),...cam.m.slice(0,3).map(x=>-x),...cam.m.slice(6)]
    cam.t++
  }
  const firstEnd=Math.ceil(cam.t)
  let growth=reduced.matches?1:0,bright,endpoint,targets=[]
  let width,height,dpr,scale,hover,focus,related,members,links,anim,busy=false,pausedUntil=0,dirty=true
  let last=performance.now(),start=last,previous=new Set(),boxes=[],obstacles=[]
  const pointers=new Map()
  let room,fit=[]
  function resize(){
    width=innerWidth;height=backdrop&&mobile.matches?180:innerHeight;dpr=Math.min(devicePixelRatio,2)
    for(const c of [canvas,overlay,axes]){
      const w=(c===axes?76:width)*dpr,h=(c===axes?70:height)*dpr
      if(c.width!==Math.floor(w)) c.width=w
      if(c.height!==Math.floor(h)) c.height=h
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    scale=Math.min(width*(mobile.matches ? .64 : .5),height*.52)
    const next=viewport(width,height,mobile.matches,s=>$(s).getBoundingClientRect())
    if(fit.length&&room&&(room.right!==next.right||room.bottom!==next.bottom||room.top!==next.top)){
      anim=null
      Object.assign(cam,framing(fit,cam.m,scale,width,height,next))
    }
    room=next
    obstacles=['header','#search','#account','footer','#motion','aside'].map(s=>$(s).getBoundingClientRect())
      .filter(r=>r.width).map(r=>[r.left,r.top,r.right,r.bottom])
    dirty=true
  }
  const observer=new ResizeObserver(resize)
  for(const s of ['body','footer','aside','#account']) observer.observe($(s))
  resize()
  document.fonts?.ready.then(()=>{dirty=true})
  function project(o){
    const m=cam.m,[x,y,z]=o.p,d=z*growth,k=scale*cam.z
    o.x=width*(backdrop&&!mobile.matches ? .64 : .5)+cam.x+k*(m[0]*x+m[1]*y+m[2]*d)
    o.y=height*.48+cam.y-k*(m[3]*x+m[4]*y+m[5]*d)
    o.depth=m[6]*x+m[7]*y+m[8]*d
  }
  function drawAxes(){
    const c=axes.getContext('2d')
    c.setTransform(dpr,0,0,dpr,0,0)
    c.clearRect(0,0,76,70)
    c.font='12px "IBM Plex Mono",monospace'
    for(let i=0;i<3;i++){
      const x=cam.m[i],y=-cam.m[i+3]
      c.strokeStyle=c.fillStyle=cam.m[i+6]<-.1?quiet:text
      c.beginPath();c.moveTo(38,35);c.lineTo(38+21*x,35+21*y);c.stroke()
      c.fillText('xyz'[i],34+29*x,39+29*y)
    }
  }
  function drawOverlay(){
    ctx.clearRect(0,0,width,height)
    drawAxes()
    const taken=obstacles.slice(),next=new Set()
    boxes=[]
    function ring(o,r,alpha){
      ctx.globalAlpha=alpha
      ctx.beginPath();ctx.arc(o.x,o.y,r,0,2*Math.PI)
      ctx.lineWidth=3.5;ctx.strokeStyle=ink;ctx.stroke()
      ctx.lineWidth=o===focus?2.5:1.45;ctx.strokeStyle=strong;ctx.stroke()
      ctx.globalAlpha=1
    }
    for(const p of people) project(p)
    if(links) for(const [id,shared] of links){
      const p=people.find(o=>o.id===id)
      if(!p||!focus) continue
      ctx.beginPath();ctx.moveTo(focus.x,focus.y);ctx.lineTo(p.x,p.y)
      ctx.setLineDash(shared?[]:[3,5]);ctx.lineWidth=shared?1:1.4
      ctx.strokeStyle=shared?quiet:strong;ctx.globalAlpha=shared ? .55 : .9
      if(id===endpoint){ctx.globalAlpha=1;ctx.strokeStyle=strong;ctx.lineWidth=2.5}
      ctx.stroke()
    }
    ctx.setLineDash([]);ctx.globalAlpha=1
    for(const p of people){
      p.dim=members&&!members.has(p.id)&&p!==focus
      ring(p,p.id===endpoint?7:5,p.dim ? .22 : 1)
      if(!p.dim) taken.push([p.x-6,p.y-6,p.x+6,p.y+6])
    }
    if(bright) for(const i of bright) ring(points[i],7,1)
    if(focus) ring(focus,8,1)
    if(hover && hover!==focus) ring(hover,7,1)
    ctx.textBaseline='middle'
    ctx.lineJoin='round'
    function label(o){
      if(!o || next.has(o)||o.x<0||o.x>width||o.y<0||o.y>height) return false
      ctx.font=o.region?'500 15px "IBM Plex Sans",sans-serif':'500 13px "IBM Plex Sans",sans-serif'
      const w=ctx.measureText(o.title).width
      const candidates=o.region?[0,-20,20,-38,38].map(dy=>[clamp(o.x-w/2,10,width-w-10),o.y+dy]):
        [[o.x+12,o.y],[o.x-w-12,o.y]]
      for(const [x,y] of candidates){
        const pad=previous.has(o)?2:5
        if(x<8||x+w>width-8||y<14||y>height-14) continue
        if(taken.some(([l,t,r,b])=>x<r+pad&&x+w>l-pad&&y<b+10+pad&&y>t-10-pad)) continue
        taken.push([x,y-10,x+w,y+10])
        next.add(o)
        ctx.lineWidth=4;ctx.strokeStyle=ink;ctx.strokeText(o.title,x,y)
        ctx.fillStyle=o.region?quiet:o===focus?strong:text
        ctx.fillText(o.title,x,y)
        if(!o.region) boxes.push({x,y,w,o})
        return true
      }
      return false
    }
    if(focus?.id&&focus!==hover) label(focus)
    if(hover&&(!hover.id||!label(hover))){
      ctx.font='500 14px "IBM Plex Sans",sans-serif'
      const lines=[''],limit=Math.min(410,width-44)
      for(const word of hover.title.split(/\s+/)){
        if(ctx.measureText(lines.at(-1)+word).width>limit) lines.push('')
        lines[lines.length-1]+=word+' '
      }
      const w=Math.min(limit,Math.max(...lines.map(s=>ctx.measureText(s).width)))
      const edge=$('aside').hidden?width:$('aside').getBoundingClientRect().left
      const x=clamp(hover.x+14,12,(edge||width)-w-12)
      const y=clamp(hover.y-20*lines.length-12,12,height-lines.length*20-12)
      taken.push([x-6,y-4,x+w+6,y+20*lines.length+4])
      ctx.fillStyle=ink;ctx.fillRect(x-6,y-4,w+12,20*lines.length+8)
      ctx.fillStyle=strong;lines.forEach((s,i)=>ctx.fillText(s,x,y+i*20+10,limit))
      next.add(hover)
    }
    const priority=o=>o.depth+(previous.has(o) ? .55 : 0)
    for(const r of regions) project(r)
    function place(items,n){
      for(const o of items.sort((a,b)=>priority(b)-priority(a))) if(label(o)&&!--n) break
    }
    const names=people.filter(p=>!p.dim)
    if(related&&targets.length){
      for(const r of regions){
        r.distance=Infinity
        for(const p of targets) r.distance=Math.min(r.distance,(p.x-r.x)**2+(p.y-r.y)**2)
      }
      let left=mobile.matches?3:5
      for(const r of regions.sort((a,b)=>a.distance-b.distance)) if(label(r)&&!--left) break
    }
    if(links) place(names.filter(p=>links.get(p.id)===false),5)
    place(names,mobile.matches?3:7)
    if(!related) place(regions,mobile.matches?4:9)
    if(cam.z>1.3||related) place(names,Math.ceil(cam.z*6))
    previous=next
  }
  function frame(now){
    const dt=clamp(now-last,0,80);last=now
    const depth=reduced.matches||related?1:clamp((now-start)/1200,0,1)
    growth=depth*(2-depth)
    if(!cam.paused&&!busy&&!related&&!pointers.size&&now>pausedUntil){
      cam.t=advance(cam.m,cam.t,dt/(cam.t<firstEnd?15000:30000))
      dirty=true
    }
    if(anim){
      const u=Math.min(1,(now-anim.start)/600),k=u*u*(3-2*u)
      cam.x=anim.x+k*(anim.toX-anim.x);cam.y=anim.y+k*(anim.toY-anim.y);cam.z=anim.z+k*(anim.toZ-anim.z)
      if(u===1) anim=null
      dirty=true
    }
    if(dirty||depth<1){
      for(const o of points){
        project(o)
        const z=clamp(o.depth,-1,1)*depth*(2-depth)
        const lit=bright?.has(o.i),selected=related&&!o.dim
        o.r=lit?10:selected?6:(2.9+1.35*z)*Math.min(1.7,cam.z**.3)
        o.alpha=lit||selected?1:o.dim ? .22 : .74+.26*z
      }
      paint(dpr)
      if(!backdrop) drawOverlay()
      dirty=depth<1
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  reduced.addEventListener?.('change',()=>{
    if(reduced.matches){cam.paused=true;dirty=true;if(!backdrop) pause()}
  })
  if(backdrop) return
  function pick(x,y,touch){
    for(const b of boxes) if(x>=b.x&&x<=b.x+b.w&&Math.abs(y-b.y)<10) return b.o
    let best,d=touch?22:9
    for(const group of [people,points]){
      for(const o of group){
        if(o.dim) continue
        const dist=Math.hypot(o.x-x,o.y-y)
        if(dist<d){best=o;d=dist}
      }
      if(best) return best
      d=touch?16:5
    }
  }
  window.addEventListener('pointerdown',()=>{pausedUntil=Infinity})
  for(const name of ['pointerup','pointercancel','blur']) window.addEventListener(name,()=>{
    pausedUntil=performance.now()+12000
  })
  function interrupt(){
    pausedUntil=performance.now()+12000
    anim=null;dirty=true;hover=null
  }
  function zoom(x,y,ratio){
    interrupt()
    const z=clamp(cam.z*ratio,.45,30)
    cam.x+=(x-width/2-cam.x)*(1-z/cam.z)
    cam.y+=(y-height*.48-cam.y)*(1-z/cam.z)
    cam.z=z
  }
  overlay.onwheel=e=>{e.preventDefault();zoom(e.clientX,e.clientY,Math.exp(-e.deltaY*.0015))}
  let dragged,tap,pressed
  overlay.onpointerdown=e=>{
    overlay.setPointerCapture(e.pointerId)
    pressed=pick(e.clientX,e.clientY,e.pointerType!=='mouse')
    pointers.set(e.pointerId,e);dragged=pointers.size>1
    interrupt()
  }
  overlay.onpointermove=e=>{
    const x=e.clientX,y=e.clientY,old=pointers.get(e.pointerId)
    if(!old){
      if(e.pointerType==='mouse'){
        hover=pick(x,y,false);dirty=true
        overlay.style.cursor=hover?'pointer':'grab'
      }
      return
    }
    const dx=x-old.clientX,dy=y-old.clientY
    if(!dragged&&Math.hypot(dx,dy)<4) return
    dragged=true
    const other=[...pointers.values()].find(p=>p!==old)
    if(other){
      const distance=p=>Math.hypot(other.clientX-p.clientX,other.clientY-p.clientY)
      zoom((x+other.clientX)/2,(y+other.clientY)/2,distance(e)/Math.max(1,distance(old)))
    }else if(e.shiftKey){cam.x+=dx;cam.y+=dy}
    else {turn(cam.m,0,dx*.005);turn(cam.m,3,-dy*.005)}
    pointers.set(e.pointerId,e);dirty=true
  }
  overlay.onpointerleave=()=>{hover=null;dirty=true}
  overlay.onpointerup=overlay.onpointercancel=e=>{
    pointers.delete(e.pointerId);interrupt()
    if(dragged||e.type==='pointercancel') return
    const x=e.clientX,y=e.clientY,o=pressed
    if(tap&&Math.hypot(x-tap.x,y-tap.y)<20){
      clearTimeout(tap.timer);tap=null;zoom(x,y,1.8)
    }else{
      clearTimeout(tap?.timer)
      tap={x,y,timer:setTimeout(()=>{tap=null;if(o) go(o.id?'person':'paper',o.id??o.i)},240)}
    }
  }
  function pause(){
    $('#pause').textContent=cam.paused?'Play':'Pause'
  }
  $('#pause').onclick=()=>{cam.paused=!cam.paused;pausedUntil=0;pause()}
  pause()
  return {
    busy(value){
      if(busy&&!value) pausedUntil=0
      busy=value
    },
    highlight(id,indices){
      endpoint=id;bright=indices&&new Set(indices);dirty=true
    },
    snapshot:()=>anim?{...structuredClone(cam),x:anim.toX,y:anim.toY,z:anim.toZ}:structuredClone(cam),
    select(kind,id,indices,field,restore,ties){
      fit=[]
      resize()
      related=indices&&new Set(indices)
      members=related||field!=null?new Set():null
      focus=kind==='person'?people.find(o=>o.id===id):kind==='paper'?points[id]:null
      links=ties&&new Map(ties)
      hover=null;anim=null
      bright=endpoint=null
      targets=[]
      for(const o of points){
        o.dim=o!==focus&&((field!=null&&field!==o.f)||(related&&!related.has(o.i)))
        if(!o.dim&&members){
          for(const pid of a.papers[o.i].c) members.add(pid)
          if(related) targets.push(o)
        }
      }
      if(links) for(const [id] of links) members.add(id)
      fit=targets.concat(people.filter(p=>p===focus||links?.has(p.id)))
      if(restore){cam={...structuredClone(restore),paused:cam.paused};pause()}
      else {
        const target=framing(fit,cam.m,scale,width,height,room)
        if(reduced.matches) Object.assign(cam,target)
        else anim={x:cam.x,y:cam.y,z:cam.z,toX:target.x,toY:target.y,toZ:target.z,start:performance.now()}
      }
      dirty=true
    }
  }
}
