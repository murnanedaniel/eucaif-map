import {api,h,box,el,qlink,source,dot} from './ui.js'

const community={fellows:66,juniors:14,countries:15,url:'https://eucaif.org/people/',date:'December 2026'}
const labels={
  generative:'Generative models',sbi:'Simulation-based inference',foundation:'Foundation models',
  graphs:'Graph networks',transformers:'Transformers',anomaly:'Anomaly detection',agents:'AI agents',
  realtime:'Real-time ML',symmetry:'Symmetry-aware networks',explainability:'Explainability',
  surrogates:'Surrogates',optimisation:'Optimisation and design',classification:'Classification',
  quantum:'Quantum computing and ML',infrastructure:'Software and infrastructure'
}
const sourceLabels={
  'EuCAIFCon 2024':'EuCAIFCon 2024 abstracts',
  'EuCAIFCon 2025':'EuCAIFCon 2025 proceedings',
  'EuCAIFCon 2026':'EuCAIFCon 2026 abstracts',
  'Fellow paper':'Papers by EuCAIF fellows'
}
const percent=n=>Math.round(n*100)+'%'
function slopes(shares){
  const years=[2024,2026]
  const methods=Object.entries(shares).filter(([id])=>id!=='uncertainty').map(([id,v])=>({
    label:labels[id],values:years.map(y=>v[y]||0),change:Math.abs(v[2026]-v[2024])
  })).sort((a,b)=>b.change-a.change)
  const max=Math.max(...methods.flatMap(m=>m.values))
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 960 560')
  svg.setAttribute('aria-hidden','true')
  function shape(tag,attrs,text=''){
    const node=document.createElementNS(svg.namespaceURI,tag)
    for(const k in attrs) node.setAttribute(k,attrs[k])
    node.textContent=text
    svg.append(node)
    return node
  }
  const x=[270,690],y=v=>530-470*v/max
  years.forEach((year,i)=>shape('text',{x:x[i],y:25,'text-anchor':'middle','font-weight':600},year))
  // Separate nearby labels without changing the plotted shares.
  const highlights=methods.slice(0,4)
  const positions=years.map((_,i)=>{
    const ordered=highlights.slice().sort((a,b)=>b.values[i]-a.values[i])
    let previous=30
    return new Map(ordered.map(m=>{
      previous=Math.max(previous+22,y(m.values[i]))
      return [m,previous]
    }))
  })
  for(const m of methods.slice().reverse()){
    const bold=highlights.includes(m)
    const [left,right]=m.values
    const line=shape('line',{x1:x[0],x2:x[1],y1:y(left),y2:y(right),
      stroke:bold?'#333a3e':'#c3c9cc','stroke-width':bold?2.5:1})
    const title=document.createElementNS(svg.namespaceURI,'title')
    title.textContent=m.label+' · '+percent(left)+' to '+percent(right)
    line.append(title)
    if(bold) m.values.forEach((v,i)=>{
      shape('circle',{cx:x[i],cy:y(v),r:4})
      const labelY=positions[i].get(m)
      const direction=i?1:-1
      if(labelY!==y(v)) shape('path',{d:`M${x[i]},${y(v)} L${x[i]+direction*14},${labelY}`,stroke:'#333a3e'})
      shape('text',{x:x[i]+direction*19,y:labelY+5,'text-anchor':i?'start':'end'},m.label+' '+percent(v))
    })
  }
  const table=el('table',{className:'methodList'},h('thead',h('tr',h('th','Method'),years.map(v=>h('th',v)))),
    h('tbody',methods.map((m,i)=>el('tr',{className:i<4?'largest':''},h('td',m.label),m.values.map(v=>h('td',percent(v)))))))
  return box('comparison',svg,table)
}
function heatTable(a,coverage){
  const peak=Math.max(1,...Object.values(coverage).flatMap(Object.values))
  const rows=Object.entries(coverage).map(([id,counts])=>({
    q:a.question[id],counts,total:Object.values(counts).reduce((sum,n)=>sum+n,0)
  })).sort((a,b)=>b.total-a.total)
  const least=rows.at(-1)
  const head=h('tr',h('th','Question'),a.domains.map(d=>h('th',h('span',d.label),dot(d.id))),h('th','Total'))
  const body=rows.map(({q,counts,total})=>h('tr',h('th',qlink(q)),a.domains.map(d=>{
    const n=counts[d.id]
    return el('td',{title:d.label+' · '+n,'aria-label':d.label+' '+n,
      style:n?'background:rgba(42,120,214,'+(.08+.36*Math.sqrt(n/peak))+')':''},n||'')
  }),h('td',h('strong',total))))
  return box('',box('heatWrap',el('table',{className:'heat'},h('thead',head),h('tbody',body))),
    least && h('p','“',qlink(least.q),'” has the fewest works in the corpus (',least.total,').'))
}
export default async function pulse(root,a){
  const p=await api('/pulse')
  const fact=(n,label)=>box('',h('strong',n),label)
  const conferences=Object.keys(p.sources).filter(k=>k.startsWith('EuCAIFCon')).length
  function agents(year){
    const talks=a.works.filter(w=>w.kind==='talk'&&w.year===year)
    return talks.filter(w=>w.methods.includes('agents')).length+' of '+talks.length
  }
  root.append(h('h1','Who we are'),box('intro',"EuCAIF brings together people who use and develop AI across fundamental physics. This page is drawn from what they've presented and published: ",a.works.length,' works.'),
    box('facts',fact(community.fellows,'fellows and '+community.juniors+' junior fellows'),fact(community.countries,'countries'),
      fact(a.domains.length,'fields'),fact(conferences,'conferences')),
    box('meta',source(community.url,'as listed on eucaif.org, '+community.date)),
    h('h2','What changed between Amsterdam 2024 and Heidelberg 2026'),
    h('p','Share of conference abstracts by method. The four largest changes are labelled.'),
    slopes(p.talk_methods_by_year),h('p','AI agents went from '+agents(2024)+' abstracts to '+agents(2026)+'.'),
    h('h2','Where are the gaps?'),heatTable(a,p.question_coverage),
    h('h2','Sources and limits'),...p.caveats.map(c=>h('p',c)),
    h('table',h('thead',h('tr',h('th','Source'),h('th','Works'))),h('tbody',Object.entries(sourceLabels).filter(([name])=>name in p.sources).map(([name,label])=>
      h('tr',h('td',label),h('td',p.sources[name]))))))
}
