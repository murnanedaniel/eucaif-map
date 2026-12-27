// Coordinates in CSS pixels. Leave space for the whole inspector, including
// the mobile sheet, and keep a margin around the outermost rings.
export function viewport(width,height,mobile,rect){
  const aside=rect('aside'),footer=rect('footer'),motion=rect('#motion')
  const right=width-(mobile?0:aside.width)-16
  const top=(rect('#search').bottom||0)+14
  const bottom=Math.min(footer.top||height,motion.top||height,height-(mobile?aside.height:0))-14
  return {left:16,right,top,bottom:Math.max(top+1,bottom)}
}

export function framing(points,m,scale,width,height,{left,right,top,bottom}){
  if(!points.length) return {x:0,y:0,z:1}
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  for(const {p:[a,b,c]} of points){
    const x=m[0]*a+m[1]*b+m[2]*c,y=m[3]*a+m[4]*b+m[5]*c
    x0=Math.min(x0,x);x1=Math.max(x1,x)
    y0=Math.min(y0,y);y1=Math.max(y1,y)
  }
  const z=Math.min(2.2,(right-left)/(scale*Math.max(.01,x1-x0)),(bottom-top)/(scale*Math.max(.01,y1-y0)))
  return {x:(left+right-width)/2-scale*z*(x0+x1)/2,y:(top+bottom)/2-height*.48+scale*z*(y0+y1)/2,z}
}
