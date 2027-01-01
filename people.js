export function mainFields(person,fields){
  if(person.main?.length) return person.main
  const ranked=Object.keys(person.fields||{}).map(Number).filter(i=>person.fields[i]>0)
    .sort((i,j)=>person.fields[j]-person.fields[i]||i-j)
  const physics=ranked.filter(i=>!['general','ml'].includes(fields[i].id)&&
    !/^(machine learning|other or mixed|ml)$/i.test(fields[i].label))
  return (physics.length?physics:ranked).slice(0,2)
}
export const inField=(p,field)=>field==null||p.main.includes(field)

// Project overlapping pairs apart. Release the spring for the last sweeps
// so it doesn't pull tight groups back through the minimum separation.
// Far enough apart to read most names.
export const GAP=.17
export function relax(starts){
  const points=starts.map(p=>p.slice())
  function separate(spring){
    let worst=0
    for(let i=0;i<points.length;i++){
      const a=points[i]
      if(spring) for(let k=0;k<3;k++) a[k]+=.02*(starts[i][k]-a[k])
      for(let j=0;j<i;j++){
        const b=points[j]
        let x=a[0]-b[0]
        if(Math.abs(x)>=GAP) continue
        let y=a[1]-b[1],z=a[2]-b[2]
        const d2=x*x+y*y+z*z
        if(d2>=GAP*GAP) continue
        const d=Math.sqrt(d2)
        if(!d){
          const angle=(i*83+j)*2.4
          z=Math.sin(angle*.37)
          const r=Math.sqrt(1-z*z)
          x=Math.cos(angle)*r;y=Math.sin(angle)*r
        }
        worst=Math.max(worst,GAP-d)
        const step=(GAP-d)/(2*(d||1))
        a[0]+=step*x;a[1]+=step*y;a[2]+=step*z
        b[0]-=step*x;b[1]-=step*y;b[2]-=step*z
      }
    }
    return worst
  }
  for(let pass=0;pass<160;pass++){
    if(separate(pass<50)<.00001) break
  }
  return points
}
