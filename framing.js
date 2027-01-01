// Keep the map clear of the fixed panel and the phone sheet.
export function viewport(width,height,mobile,rect){
  const aside=rect('aside'),footer=rect('footer'),panel=rect('#search')
  const left=mobile?16:Math.min(width-32,(panel.right||rect('#gate').right||0)+24)
  const top=(mobile?Math.max(panel.bottom||0,rect('#mode').bottom||0):rect('#account').bottom||0)+16
  const bottom=Math.min(footer.top||height,height-(mobile?aside.height:0))-16
  return {left,right:width-16,top,bottom:Math.max(top+1,bottom)}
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
