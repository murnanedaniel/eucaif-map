import {tool} from './ui.js'
import {relax,inField} from './people.js'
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
    return (dpr,clear)=>{
      ctx.setTransform(dpr,0,0,dpr,0,0)
      ctx.clearRect(0,0,canvas.width,canvas.height)
      if(clear) return
      for(const o of points){
        ctx.fillStyle=colours[o.tint]
        ctx.globalAlpha=o.alpha
        ctx.beginPath();ctx.arc(o.x,o.y,o.r*.6,0,2*Math.PI);ctx.fill()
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
  return (dpr,clear)=>{
    gl.clear(gl.COLOR_BUFFER_BIT)
    if(clear) return
    const sx=2*dpr/canvas.width,sy=2*dpr/canvas.height
    let j=0
    for(const o of points){
      data[j++]=o.x*sx-1
      data[j++]=1-o.y*sy
      data[j++]=o.r*dpr*1.35
      const c=palette[o.tint]
      data[j++]=c[0];data[j++]=c[1];data[j++]=c[2];data[j++]=o.alpha
    }
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW)
    gl.drawArrays(gl.POINTS,0,points.length)
  }
}

export function scene(a,go,backdrop=false){
  const $=s=>document.querySelector(s)
  const canvas=$('#cloud'),overlay=$('#overlay'),ctx=overlay.getContext('2d'),card=$('#card')
  const css=getComputedStyle(document.documentElement),colour=k=>css.getPropertyValue('--'+k).trim()
  const ink=colour('bg'),text=colour('text'),strong=text,quiet=colour('secondary')
  const points=a.papers.map(w=>({p:w.p,f:w.f,i:w.i,title:w.t}))
  const palette=backdrop?[quiet]:a.fields.map((_,i)=>colour('f'+i))
  const people=a.people.filter(p=>p.pos).map(person=>({person,p:person.pos,id:person.id,title:person.name,
    neighbours:new Set(),colour:palette[person.main?.[0]]||quiet}))
  const relaxed=relax(people.map(o=>o.p))
  const byId=new Map(),edges=[]
  people.forEach((o,i)=>{o.end={p:relaxed[i]};byId.set(o.id,o)})
  // Community white papers would join everybody to everybody. Count papers with at most five of us.
  const joint=new Map()
  for(const w of a.papers) if(w.c?.length>1&&w.c.length<6) for(const x of w.c) for(const y of w.c)
    if(x<y) joint.set(x+'|'+y,(joint.get(x+'|'+y)||0)+1)
  for(const [key,n] of joint){
    const [one,other]=key.split('|').map(id=>byId.get(id))
    if(!one||!other) continue
    one.neighbours.add(other);other.neighbours.add(one)
    edges.push({a:one,b:other,alpha:.18+Math.min(.3,.07*Math.log2(n))})
  }
  const ranked=people.slice().sort((a,b)=>!!b.person.entries?.length-!!a.person.entries?.length||(b.person.papers?.length||0)-(a.person.papers?.length||0))
  const regions=a.regions.map(r=>({p:r.p,title:r.label,region:true,n:r.n}))
  const paint=painter(canvas,points,[...palette,'#9AA5AB'])
  let peopleView=false,mix=0,over=false,matches,field,keyboard
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),mobile=matchMedia('(max-width: 760px)')
  let cam={m:identity(),t:0,x:0,y:0,z:1,paused:reduced.matches}
  cam.t=advance(cam.m,0,reduced.matches?1:2/3)
  if(innerWidth<innerHeight){
    cam.m=[...cam.m.slice(3,6),...cam.m.slice(0,3).map(x=>-x),...cam.m.slice(6)]
    cam.t++
  }
  const firstEnd=Math.ceil(cam.t),initial=cam.m.slice(),initialTime=cam.t
  let growth=reduced.matches?1:0,bright,endpoint,targets=[]
  let width,height,dpr,scale,hover,focus,related,members,links,anim,busy=false,pausedUntil=0,dirty=true
  let last=performance.now(),start=last,previous=new Set(),boxes=[],obstacles=[]
  const pointers=new Map()
  let room,fit=[]
  function resize(){
    width=innerWidth;height=innerHeight;dpr=Math.min(devicePixelRatio,2)
    for(const c of [canvas,overlay]){
      const w=width*dpr,h=height*dpr
      if(c.width!==Math.floor(w)) c.width=w
      if(c.height!==Math.floor(h)) c.height=h
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    scale=Math.min(width*(mobile.matches ? .64 : .5),height*.52)
    if(!backdrop){
      const mode=$('#mode')
      mode.style.top=mobile.matches?($('#search').getBoundingClientRect().bottom+8)+'px':''
    }
    const next=viewport(width,height,mobile.matches,s=>$(s).getBoundingClientRect())
    if(fit.length&&room&&(room.left!==next.left||room.right!==next.right||room.bottom!==next.bottom||room.top!==next.top)){
      anim=null
      Object.assign(cam,framing(fit,cam.m,scale,width,height,next))
    }
    room=next
    obstacles=['#search','#account','footer','#tools','#mode','aside'].map(s=>$(s).getBoundingClientRect())
      .filter(r=>r.width).map(r=>[r.left,r.top,r.right,r.bottom])
    dirty=true
  }
  const observer=new ResizeObserver(resize)
  for(const s of ['body','#gate','#search','footer','aside','#account','#mode']) observer.observe($(s))
  resize()
  function measureEntry(o){
    const first=o.person.entries?.[0]?.text
    const chars=Array.from(first?.split(/\r?\n/,1)[0]||'')
    o.snippet=chars.slice(0,42).join('')+(chars.length>42?'…':'')
    ctx.font=o.font
    o.snippetWidth=o.snippet?ctx.measureText(o.snippet).width:0
  }
  function measure(){
    for(const o of [...people,...regions]){
      o.font='500 14px "IBM Plex Sans",sans-serif'
      ctx.font=o.font
      o.w=ctx.measureText(o.title).width
      if(o.person) measureEntry(o)
    }
    dirty=true
  }
  measure()
  document.fonts?.ready.then(measure)
  function project(o){
    const m=cam.m,k=scale*cam.z
    let x=o.p[0],y=o.p[1],z=o.p[2]
    if(o.end){
      const p=o.end.p
      x+=mix*(p[0]-x);y+=mix*(p[1]-y);z+=mix*(p[2]-z)
    }
    const d=z*growth
    o.x=width*.5+cam.x+k*(m[0]*x+m[1]*y+m[2]*d)
    o.y=height*.48+cam.y-k*(m[3]*x+m[4]*y+m[5]*d)
    o.depth=m[6]*x+m[7]*y+m[8]*d
  }
  const solid=[],dashed=[3,5],dotted=[1,4],offsets=[0,-20,20,-38,38]
  let used=0,boxCount=0
  const taken=[]
  function reserve(l,t,r,b){
    const rect=taken[used]??={}
    rect.l=l;rect.t=t;rect.r=r;rect.b=b;used++
  }
  function free(x,y,w,pad){
    for(let i=0;i<used;i++){
      const b=taken[i]
      if(x<b.r+pad&&x+w>b.l-pad&&y<b.b+10+pad&&y>b.t-10-pad) return false
    }
    return true
  }
  function drawOverlay(){
    ctx.clearRect(0,0,width,height)
    used=boxCount=0
    for(const rect of obstacles) reserve(...rect)
    const next=new Set(),active=keyboard||hover
    ctx.textBaseline='middle'
    ctx.lineJoin='round'
    for(const r of regions) project(r)
    function ring(o,r,alpha){
      ctx.globalAlpha=alpha
      ctx.beginPath();ctx.arc(o.x,o.y,r,0,2*Math.PI)
      ctx.lineWidth=3.5;ctx.strokeStyle=ink;ctx.stroke()
      ctx.lineWidth=o===focus?2.5:1.45;ctx.strokeStyle=strong;ctx.stroke()
      ctx.globalAlpha=1
    }
    for(const p of people) project(p)
    function line(a,b,style,alpha,width,colour,bend=.08){
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+b.x)/2-(b.y-a.y)*bend,(a.y+b.y)/2+(b.x-a.x)*bend,b.x,b.y)
      ctx.setLineDash(style);ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.globalAlpha=alpha
      ctx.stroke()
    }
    for(const o of people){
      const neighbour=active&&(active===o||active.neighbours?.has(o))
      o.match=matches?.has(o.id)
      o.filtered=peopleView&&!inField(o.person,field)
      if(!peopleView) o.dim=members&&!members.has(o.id)&&o!==focus&&!links?.has(o.id)
      else if(o.filtered) o.dim=true
      else if(matches) o.dim=!o.match&&!neighbour
      else if(active) o.dim=!neighbour
      else o.dim=focus&&o!==focus&&!links?.has(o.id)
    }
    if(peopleView&&(!focus||active)) for(const e of edges){
      const lit=active===e.a||active===e.b
      line(e.a,e.b,solid,mix*(lit ? .8 : e.a.dim||e.b.dim ? .045 : e.alpha),lit?1.6:1,text)
    }
    if(links&&focus) for(const [id,shared] of links){
      const p=byId.get(id)
      if(!p) continue
      const highlight=id===endpoint||p===active
      if(shared===false&&baseLinks?.get(id)){
        const known=baseLinks.get(id)==='known'
        line(focus,p,known?dotted:solid,.55,1,quiet,-.08)
      }
      line(focus,p,shared==='known'?dotted:shared?solid:dashed,
        highlight?1:peopleView&&active&&active!==focus ? .16 : shared===true ? .55 : .9,
        highlight?2.5:shared===true?1:1.5,highlight||shared!==true?strong:quiet)
    }
    ctx.setLineDash(solid);ctx.globalAlpha=1
    for(const p of people){
      const radius=3.5+mix*(mobile.matches?3.5:2.5)+(p.id===endpoint?2:0)
      if(mix){
        ctx.beginPath();ctx.arc(p.x,p.y,radius,0,2*Math.PI)
        ctx.globalAlpha=mix*(p.dim ? .22 : 1)
        ctx.fillStyle=p.filtered?ink:p.colour;ctx.fill()
        ctx.strokeStyle=p.filtered?p.colour:ink;ctx.lineWidth=1.2;ctx.stroke()
        ctx.globalAlpha=1
      }
      if(mix<1){
        ctx.globalAlpha=(1-mix)*(p.dim ? .22 : 1)
        ctx.beginPath();ctx.arc(p.x,p.y,radius,0,2*Math.PI)
        ctx.fillStyle=text;ctx.fill()
        ctx.lineWidth=1.5;ctx.strokeStyle='#fff';ctx.stroke()
        ctx.globalAlpha=1
      }
      const outer=p.person.entries?.length?radius+2.5:radius
      if(outer>radius){
        ctx.beginPath();ctx.arc(p.x,p.y,outer,0,2*Math.PI)
        ctx.globalAlpha=p.dim ? .22 : 1
        ctx.strokeStyle=text;ctx.lineWidth=1;ctx.stroke()
        ctx.globalAlpha=1
      }
      if(!p.dim) reserve(p.x-outer,p.y-outer,p.x+outer,p.y+outer)
    }
    if(!peopleView&&bright) for(const i of bright) ring(points[i],7,1)
    if(focus) ring(focus,focus.person?.entries?.length?13:9,1)
    if(active&&active!==focus) ring(active,active.person?.entries?.length?13:9,1)
    function label(o,force=false){
      if(!o||next.has(o)||o.x<0||o.x>width||o.y<0||o.y>height) return false
      ctx.font=o.font
      const w=o.w,pad=previous.has(o)?2:4
      const count=o.region?5:force?12:peopleView?4:2
      for(let i=0;i<count+(force?1:0);i++){
        const fallback=i===count
        const offset=o.snippet?16:12
        let x=i===0?o.x+offset:i===1?o.x-w-offset:o.x-w/2
        let y=o.y
        if(o.region){x=clamp(o.x-w/2,10,width-w-10);y+=offsets[i]}
        else if(i>=2){
          y+=(i%2?-1:1)*(21+Math.floor((i-2)/2)*12)
          if(force) x=clamp(x,room.left-8,room.right-w)
        }
        if(fallback){
          x=clamp(o.x+12,room.left-8,room.right-w);y=clamp(o.y,room.top,room.bottom)
        }else if(x<room.left-8||x+w>width-8||y<14||y>height-14||!free(x,y,w,pad)) continue
        reserve(x,y-10,x+w,y+10)
        next.add(o)
        ctx.lineWidth=4;ctx.strokeStyle=ink;ctx.strokeText(o.title,x,y)
        ctx.fillStyle=o.region?quiet:o===focus?strong:text
        ctx.fillText(o.title,x,y)
        if(!o.region){
          const box=boxes[boxCount]??={}
          box.x=x;box.y=y;box.w=w;box.o=o;boxCount++
        }
        return true
      }
      return false
    }
    if(peopleView){
      label(active,true);label(focus,true)
      for(const o of ranked) if(o.match) label(o,true)
      let left=6
      for(const o of ranked) if(!o.dim) label(o,!!o.person.entries?.length&&left-->0)
      ctx.globalAlpha=mix
      for(const r of regions) label(r)
      ctx.globalAlpha=1
      for(let i=0;i<boxCount;i++){
        const {x,y,o}=boxes[i],w=o.snippetWidth,baseline=y+24
        if(!w||x+w>room.right||baseline>room.bottom-10||!free(x,baseline,w,2)) continue
        reserve(x,baseline-10,x+w,baseline+10)
        ctx.font=o.font;ctx.lineWidth=4;ctx.strokeStyle=ink
        ctx.strokeText(o.snippet,x,baseline)
        ctx.fillStyle=quiet;ctx.fillText(o.snippet,x,baseline)
      }
      previous=next
      return
    }
    if(focus?.id&&focus!==hover) label(focus)
    if(hover&&(!hover.id||!label(hover))){
      ctx.font='500 14px "IBM Plex Sans",sans-serif'
      const lines=[''],limit=Math.min(410,Math.max(120,room.right-room.left-24))
      for(const word of hover.title.split(/\s+/)){
        if(ctx.measureText(lines.at(-1)+word).width>limit) lines.push('')
        lines[lines.length-1]+=word+' '
      }
      const w=Math.min(limit,Math.max(...lines.map(s=>ctx.measureText(s).width)))
      const edge=room.right
      const x=clamp(hover.x+14,room.left,(edge||width)-w-12)
      const y=clamp(hover.y-20*lines.length-12,12,height-lines.length*20-12)
      reserve(x-6,y-4,x+w+6,y+20*lines.length+4)
      ctx.fillStyle=ink;ctx.fillRect(x-6,y-4,w+12,20*lines.length+8)
      ctx.fillStyle=strong;lines.forEach((s,i)=>ctx.fillText(s,x,y+i*20+10,limit))
      next.add(hover)
    }
    const priority=o=>o.depth+(previous.has(o) ? .55 : 0)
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
    const goal=peopleView?1:0,oldMix=mix
    if(goal!==mix){
      mix=reduced.matches?goal:clamp(mix+(peopleView?1:-1)*dt/500,0,1)
      dirty=true
    }
    const depth=reduced.matches||related||mix||growth===1?1:clamp((now-start)/1400,0,1)
    growth=depth*(2-depth)
    if(!cam.paused&&!(peopleView&&(over||keyboard))&&!busy&&!related&&!pointers.size&&now>pausedUntil){
      cam.t=advance(cam.m,cam.t,dt/(peopleView?75000:cam.t<firstEnd?15000:30000))
      dirty=true
    }
    if(anim){
      const u=clamp((now-anim.start)/500,0,1),k=u*u*(3-2*u)
      cam.x=anim.x+k*(anim.toX-anim.x);cam.y=anim.y+k*(anim.toY-anim.y);cam.z=anim.z+k*(anim.toZ-anim.z)
      if(u===1) anim=null
      dirty=true
    }
    if(dirty||depth<1){
      if(mix<1) for(const o of points){
        project(o)
        const z=clamp(o.depth,-1,1)*depth*(2-depth)
        const lit=bright?.has(o.i),selected=related&&!o.dim
        o.tint=!lit&&(o.dim||bright&&!related)?palette.length:o.f
        o.r=lit?10:selected?6:(3.6+2.1*z)*Math.min(1.7,cam.z**.3)
        o.r*=1-mix
        o.alpha=(1-mix)*(lit||selected?1:o.tint===palette.length ? .22 : .68+.32*z)
      }
      if(mix<1||oldMix<1) paint(dpr,mix===1)
      if(!backdrop) drawOverlay()
      dirty=depth<1
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  reduced.addEventListener?.('change',()=>{
    if(reduced.matches){
      cam.paused=true;dirty=true
      if(anim) Object.assign(cam,{x:anim.toX,y:anim.toY,z:anim.toZ})
      anim=null
      if(!backdrop) pause()
    }
  })
  if(backdrop){
    fit=points
    Object.assign(cam,framing(fit,cam.m,scale,width,height,room))
    return
  }
  function pick(x,y,touch){
    let best,d=touch?22:peopleView?12:9
    for(const o of people){
      if(o.filtered||(!peopleView&&o.dim)) continue
      const dist=Math.hypot(o.x-x,o.y-y)
      if(dist<=d){best=o;d=dist}
    }
    if(best) return best
    for(let i=0;i<boxCount;i++){
      const b=boxes[i]
      if(x>=b.x&&x<=b.x+b.w&&Math.abs(y-b.y)<10) return b.o
    }
    if(peopleView) return
    d=touch?16:5
    for(const o of points){
      if(o.dim) continue
      const dist=Math.hypot(o.x-x,o.y-y)
      if(dist<d){best=o;d=dist}
    }
    return best
  }
  let shown
  function showCard(o,x=o?.x,y=o?.y){
    dirty=true
    card.hidden=!peopleView||!o
    if(card.hidden) return
    if(shown!==o){
      const {name,aff,topics,entries=[]}=o.person
      card.replaceChildren()
      for(const value of [name,aff,topics?.slice(0,3).join(', ')]) if(value){
        const line=document.createElement('div')
        line.textContent=value;card.append(line)
      }
      for(const entry of entries){
        const line=document.createElement('div')
        line.textContent=(entry.kind==='working'?'Working on':'Thinking about')+'\n'+entry.text
        card.append(line)
      }
      card.scrollTop=0
      shown=o
    }
    const w=card.offsetWidth||Math.min(264,width-24)
    card.style.left=clamp(x+16+w>room.right?x-w-16:x+16,Math.min(room.left,width-w-12),width-w-12)+'px'
    card.style.top=clamp(y-16,12,Math.max(12,room.bottom-(card.offsetHeight||140)))+'px'
  }
  window.addEventListener('pointerdown',()=>{pausedUntil=Infinity})
  for(const name of ['pointerup','pointercancel','blur']) window.addEventListener(name,()=>{
    pausedUntil=performance.now()+12000
  })
  function interrupt(){
    pausedUntil=performance.now()+12000
    keepCamera=true
    anim=null;hover=null;showCard()
  }
  function zoom(x,y,ratio){
    interrupt()
    const z=clamp(cam.z*ratio,.45,30)
    cam.x+=(x-width/2-cam.x)*(1-z/cam.z)
    cam.y+=(y-height*.48-cam.y)*(1-z/cam.z)
    cam.z=z
  }
  overlay.onwheel=e=>{
    e.preventDefault()
    if(!card.hidden&&card.scrollHeight>card.clientHeight){
      card.scrollTop+=e.deltaY
      return
    }
    zoom(e.clientX,e.clientY,Math.exp(-e.deltaY*.0015))
  }
  let dragged,tap,pressed
  overlay.onpointerdown=e=>{
    overlay.setPointerCapture(e.pointerId)
    pressed=pick(e.clientX,e.clientY,e.pointerType!=='mouse')
    pointers.set(e.pointerId,e);dragged=pointers.size>1
    interrupt()
  }
  overlay.onpointerenter=e=>{over=e.pointerType==='mouse'}
  overlay.onpointermove=e=>{
    const x=e.clientX,y=e.clientY,old=pointers.get(e.pointerId)
    if(!old){
      if(e.pointerType==='mouse'){
        over=true;hover=pick(x,y,false);showCard(hover,x,y)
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
  overlay.onpointerleave=()=>{over=false;hover=null;showCard(keyboard)}
  overlay.onpointerup=overlay.onpointercancel=e=>{
    pointers.delete(e.pointerId);interrupt()
    if(dragged||e.type==='pointercancel') return
    const x=e.clientX,y=e.clientY,o=pressed
    if(peopleView&&o) return go('people',o.id)
    if(tap&&Math.hypot(x-tap.x,y-tap.y)<20){
      clearTimeout(tap.timer);tap=null;zoom(x,y,1.8)
    }else{
      clearTimeout(tap?.timer)
      tap={x,y,timer:setTimeout(()=>{tap=null;if(o) go(o.id?'person':'paper',o.id??o.i)},240)}
    }
  }
  function pause(){
    tool($('#pause'),cam.paused?'play':'pause',cam.paused?'Play':'Pause')
  }
  for(const [id,name,label,ratio] of [['zoom-in','plus','Zoom in',1.25],['zoom-out','minus','Zoom out',.8]]){
    tool($('#'+id),name,label).onclick=()=>zoom((room.left+room.right)/2,(room.top+room.bottom)/2,ratio)
  }
  tool($('#reset'),'maximize','Reset view').onclick=()=>{
    interrupt()
    cam.m=initial.slice()
    cam.t=initialTime
    Object.assign(cam,framing(fit,cam.m,scale,width,height,room))
    dirty=true
  }
  $('#pause').onclick=()=>{cam.paused=!cam.paused;pausedUntil=0;pause()}
  pause()
  function frameSelection(){
    const target=framing(fit,cam.m,scale,width,height,room)
    if(reduced.matches||!growth&&!peopleView) Object.assign(cam,target)
    else anim={x:cam.x,y:cam.y,z:cam.z,toX:target.x,toY:target.y,toZ:target.z,start:performance.now()}
  }
  let baseLinks,keepCamera
  return {
    entryLinks(person,rows){
      const o=byId.get(person.id)
      if(!o) return
      measureEntry(o)
      shown=null
      dirty=true
      if(focus!==o) return
      links=new Map(baseLinks)
      for(const row of rows) links.set(row.id,false)
      const connected=people.filter(p=>p===focus||links.has(p.id))
      fit=peopleView?connected.map(p=>p.end):targets.concat(connected)
      if(rows.length&&!keepCamera) frameSelection()
    },
    matches(ids){
      matches=ids&&new Set(ids)
      dirty=true
    },
    preview(id){
      keyboard=byId.get(id)
      showCard(keyboard)
    },
    busy(value){
      if(busy&&!value) pausedUntil=0
      busy=value
    },
    highlight(id,indices){
      endpoint=id;bright=indices&&new Set(indices);dirty=true
    },
    snapshot(){
      const saved={...cam,m:cam.m.slice(),width,height}
      if(anim) Object.assign(saved,{x:anim.toX,y:anim.toY,z:anim.toZ})
      return saved
    },
    select(kind,id,indices,scope,restore,ties,view){
      keepCamera=!!restore
      field=scope
      const entering=!peopleView&&view==='people'
      peopleView=view==='people'
      if(entering) pausedUntil=0
      clearTimeout(tap?.timer);tap=null
      keyboard=matches=null;showCard()

      fit=[]
      resize()
      related=indices&&new Set(indices)
      members=related||field!=null?new Set():null
      focus=kind==='person'?byId.get(id):kind==='paper'?points[id]:null
      baseLinks=links=ties&&new Map(ties)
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
      fit=peopleView?people.filter(p=>!focus||p===focus||links?.has(p.id)).map(o=>o.end):targets.concat(people.filter(p=>p===focus||links?.has(p.id)))
      if(!fit.length) fit=points
      if(restore){
        cam={...structuredClone(restore),paused:cam.paused}
        if(restore.width&&(width!==restore.width||height!==restore.height))
          Object.assign(cam,framing(fit,cam.m,scale,width,height,room))
        pause()
      }
      else frameSelection()
      dirty=true
    }
  }
}
