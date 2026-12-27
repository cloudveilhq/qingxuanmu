// Shape geometry and validation only: no DOM, events, file access or editor state.
(function(root){
  const transform=typeof module!=='undefined'&&module.exports?require('./note-transform'):root.NoteTransform;
  const TYPES=['arrow','polyline','rect','ellipse','polygon','regular','star'];
  const finite=v=>Number.isFinite(v)&&Math.abs(v)<=1e9;
  const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const parametric=s=>['regular','star'].includes(s.type);
  const closed=s=>['rect','ellipse','polygon','regular','star'].includes(s.type)||s.type==='polyline'&&s.points?.length>=4&&s.points[0].x===s.points.at(-1).x&&s.points[0].y===s.points.at(-1).y;
  function point(p){if(!p||!finite(p.x)||!finite(p.y))throw Error('图形坐标不正确');return {x:p.x,y:p.y};}
  function normalize(s){
    if(!s||!TYPES.includes(s.type))throw Error('不支持的图形类型');
    const result={type:s.type};
    if(s.fill!==undefined){if(s.fill!=='none'&&!color(s.fill))throw Error('填充颜色不正确');result.fill=s.fill;}
    if(s.strokeWidth!==undefined){if(!Number.isFinite(s.strokeWidth)||s.strokeWidth<.25||s.strokeWidth>100)throw Error('线条粗细应为0.25至100');result.strokeWidth=s.strokeWidth;}
    if(parametric(s)){
      const min=s.type==='star'?2:3,max=s.type==='star'?100:200;
      if(!Number.isInteger(s.count)||s.count<min||s.count>max)throw Error('边角数量超出范围');
      if(![s.x,s.y].every(finite)||!Number.isFinite(s.radius)||s.radius<1||s.radius>1e6||!Number.isFinite(s.startAngle)||Math.abs(s.startAngle)>36000)throw Error('参数图形位置、半径或角度不正确');
      Object.assign(result,{x:s.x,y:s.y,count:s.count,radius:s.radius,startAngle:s.startAngle});
      for(const key of ['scaleX','scaleY']){const value=s[key]??1;if(!Number.isFinite(value)||value<.001||value>1000)throw Error('图形缩放超出范围');result[key]=value;}
      if(s.type==='star'){if(!Number.isFinite(s.innerRatio)||s.innerRatio<=0||s.innerRatio>=1)throw Error('星形内外半径比例应大于0且小于1');result.innerRatio=s.innerRatio;}
    }else if(['arrow','polygon','polyline'].includes(s.type)){
      const min=s.type==='polygon'?3:2,max=s.type==='polyline'?2000:s.type==='arrow'?2:200;
      if(!Array.isArray(s.points)||s.points.length<min||s.points.length>max)throw Error('图形顶点数量不正确');result.points=s.points.map(point);
      if(s.type==='arrow'){if(s.arrowStyle!==undefined&&!['line','tapered'].includes(s.arrowStyle))throw Error('箭头样式不正确');if(s.arrowSize!==undefined&&(!Number.isFinite(s.arrowSize)||s.arrowSize<4||s.arrowSize>200))throw Error('箭头大小应为4至200');for(const key of ['arrowStyle','arrowSize'])if(s[key]!==undefined)result[key]=s[key];}
    }else{
      if(![s.x,s.y,s.width,s.height].every(finite)||s.width<1||s.height<1||s.width>1e7||s.height>1e7)throw Error('图形大小不正确');Object.assign(result,{x:s.x,y:s.y,width:s.width,height:s.height});
    }
    return result;
  }
  function bottomEdgeAngle(count){if(!Number.isInteger(count)||count<3||count>200)throw Error('正多边形边数应为3至200');return 90-180/count;}
  function vertices(s){
    if(!parametric(s))return s.points;
    const total=s.count*(s.type==='star'?2:1),rotation=s.rotation||0;
    return Array.from({length:total},(_,i)=>{const angle=(s.startAngle+i*360/total)*Math.PI/180,r=s.radius*(s.type==='star'&&i%2?s.innerRatio:1),p=transform.rotate({x:r*Math.cos(angle)*(s.scaleX??1),y:r*Math.sin(angle)*(s.scaleY??1)},rotation);return {x:s.x+p.x,y:s.y+p.y};});
  }
  function path(s,arrowPoints){
    if(s.type==='arrow'&&s.arrowStyle==='tapered')return arrowPoints(s).map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ')+' Z';
    const points=s.type==='polyline'&&closed(s)?s.points.slice(0,-1):vertices(s);if(points)return points.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ')+(closed(s)?' Z':'');
    if(s.type==='rect')return `M${s.x},${s.y} h${s.width} v${s.height} h${-s.width} Z`;
    const rx=s.width/2,ry=s.height/2,cy=s.y+ry;return `M${s.x},${cy} a${rx},${ry} 0 1,0 ${s.width},0 a${rx},${ry} 0 1,0 ${-s.width},0`;
  }
  function segment(start,pointer,{length,angle,shift=false}={}){
    let dx=pointer.x-start.x,dy=pointer.y-start.y;
    if(angle!==undefined){if(!Number.isFinite(angle)||Math.abs(angle)>36000)throw Error('角度应为有限数值');const radians=angle*Math.PI/180,span=length??Math.hypot(dx,dy);dx=Math.cos(radians)*span;dy=Math.sin(radians)*span;}
    else{if(shift){if(Math.abs(dx)>=Math.abs(dy))dy=0;else dx=0;}if(length!==undefined){const span=Math.hypot(dx,dy);dx=span?dx/span*length:length;dy=span?dy/span*length:0;}}
    if(length!==undefined&&(!Number.isFinite(length)||length<=0||length>1e7))throw Error('长度应大于0且不超过10000000');
    return point({x:start.x+dx,y:start.y+dy});
  }
  function parsePrecision(value,lengthFactor=1){
    let text=value.trim().replace(/，/g,',');if(!text)return {};
    if(text.startsWith('[')&&text.endsWith(']'))text=text.slice(1,-1).trim();
    const parts=text.split(',').map(p=>p.trim()),numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
    if(parts.length>2||parts.some(p=>!numeric.test(p)))throw Error('输入长度，或[长度,角度]');
    const length=Number(parts[0])*lengthFactor,angle=parts.length===2?Number(parts[1]):undefined;
    if(!Number.isFinite(length)||length<=0||length>1e7)throw Error('长度应大于0且不超过10000000');
    if(angle!==undefined&&(!Number.isFinite(angle)||Math.abs(angle)>36000))throw Error('角度范围为-36000至36000');
    return {length,...(angle!==undefined?{angle}:{})};
  }
  function box(start,pointer,shift=false){let dx=pointer.x-start.x,dy=pointer.y-start.y;if(shift){const size=Math.max(Math.abs(dx),Math.abs(dy));dx=(dx<0?-1:1)*size;dy=(dy<0?-1:1)*size;}return {x:Math.min(start.x,start.x+dx),y:Math.min(start.y,start.y+dy),width:Math.max(1,Math.abs(dx)),height:Math.max(1,Math.abs(dy))};}
  function localBox(s,outline){return transform.aabb(outline(s).map(p=>transform.rotate(p,-(s.rotation||0))));}
  function remap(original,from,to){
    const s=JSON.parse(JSON.stringify(original)),angle=s.rotation||0,sx=from.width>1e-8?to.width/from.width:1,sy=from.height>1e-8?to.height/from.height:1;
    const map=p=>{const local=transform.rotate(p,-angle);return transform.rotate({x:to.x+(local.x-from.x)*sx,y:to.y+(local.y-from.y)*sy},angle);};
    if(s.points)s.points=s.points.map(map);
    else if(parametric(s)){Object.assign(s,map(s));s.scaleX=(s.scaleX??1)*sx;s.scaleY=(s.scaleY??1)*sy;}
    else{Object.assign(s,transform.rotate({x:to.x,y:to.y},angle));s.width=to.width;s.height=to.height;}
    normalize(s);return s;
  }
  function dimensions(s,outline){const b=localBox(s,outline);return {width:b.width,height:b.height};}
  function size(s,width,height,outline){const b=localBox(s,outline);if(![width,height].every(v=>Number.isFinite(v)&&v>=1&&v<=1e7))throw Error('宽高应为1至10000000');return remap(s,b,{x:b.x+(b.width-width)/2,y:b.y+(b.height-height)/2,width,height});}
  function resize(s,pointer,opposite,shift,outline,alt=false){const b=localBox(s,outline),a=alt?{x:b.x+b.width/2,y:b.y+b.height/2}:transform.rotate(opposite,-(s.rotation||0)),p=transform.rotate(pointer,-(s.rotation||0));let dx=p.x-a.x,dy=p.y-a.y;if(shift&&b.width&&b.height){const scale=Math.max(Math.abs(dx)/b.width,Math.abs(dy)/b.height);dx=(dx<0?-1:1)*b.width*scale;dy=(dy<0?-1:1)*b.height*scale;}return remap(s,b,{x:alt?a.x-Math.abs(dx):Math.min(a.x,a.x+dx),y:alt?a.y-Math.abs(dy):Math.min(a.y,a.y+dy),width:Math.max(1,Math.abs(dx)*(alt?2:1)),height:Math.max(1,Math.abs(dy)*(alt?2:1))});}
  function edgeHit(s,point,zoom=1,corners=false){
    if(!['rect','ellipse'].includes(s.type))return null;
    const p=transform.rotate(point,-(s.rotation||0),s),x=p.x-s.x,y=p.y-s.y,w=s.width,h=s.height,t=7/zoom;
    if(corners)for(const [edge,cx,cy]of [['nw',0,0],['ne',w,0],['se',w,h],['sw',0,h]])if(Math.abs(x-cx)<=t&&Math.abs(y-cy)<=t)return edge;
    if(s.type==='ellipse'){
      const a=Math.atan2((y-h/2)/(h/2),(x-w/2)/(w/2)),qx=w/2+w/2*Math.cos(a),qy=h/2+h/2*Math.sin(a);
      if(Math.hypot(x-qx,y-qy)>t)return null;
      const cx=Math.cos(a),cy=Math.sin(a);return Math.abs(cx)>.92?(cx>0?'e':'w'):Math.abs(cy)>.92?(cy>0?'s':'n'):(cy>0?'s':'n')+(cx>0?'e':'w');
    }
    if(x<-t||x>w+t||y<-t||y>h+t)return null;
    const horizontal=Math.abs(x)<=t?'w':Math.abs(x-w)<=t?'e':'',vertical=Math.abs(y)<=t?'n':Math.abs(y-h)<=t?'s':'';
    return vertical+horizontal||null;
  }
  function edgeResize(s,start,pointer,edge,shift,alt=false){
    const angle=s.rotation||0,d=transform.rotate({x:(pointer.x-start.x)*(alt?2:1),y:(pointer.y-start.y)*(alt?2:1)},-angle),b={x:0,y:0,width:s.width,height:s.height};
    const horizontal=/[we]/.test(edge),vertical=/[ns]/.test(edge);let w=Math.max(1,s.width+(horizontal?(edge.includes('e')?d.x:-d.x):0)),h=Math.max(1,s.height+(vertical?(edge.includes('s')?d.y:-d.y):0));
    if(shift){const scale=horizontal&&vertical?Math.max(w/s.width,h/s.height):horizontal?w/s.width:h/s.height;w=Math.max(1,s.width*scale);h=Math.max(1,s.height*scale);}
    b.x=alt?(s.width-w)/2:edge.includes('w')?s.width-w:horizontal?0:(s.width-w)/2;b.y=alt?(s.height-h)/2:edge.includes('n')?s.height-h:vertical?0:(s.height-h)/2;
    const origin=transform.rotate(b,angle);const result={...s,x:s.x+origin.x,y:s.y+origin.y,width:w,height:h};normalize(result);return result;
  }
  function centeredBox(type,center,width,height,rotation=0){
    if(!Number.isFinite(rotation)||Math.abs(rotation)>36000)throw Error('角度范围为-36000至36000');rotation=transform.angle(rotation);const offset=transform.rotate({x:width/2,y:height/2},rotation),s={type,x:center.x-offset.x,y:center.y-offset.y,width,height,rotation};normalize(s);return s;
  }
  function edgeCursor(edge,rotation=0){const angle=rotation+(edge.length===2?(edge==='nw'||edge==='se'?45:-45):/[we]/.test(edge)?0:90);return ['ew-resize','nwse-resize','ns-resize','nesw-resize'][((Math.round(angle/45)%4)+4)%4];}
  const api={edgeHit,edgeResize,edgeCursor,centeredBox,TYPES,parametric,closed,normalize,vertices,bottomEdgeAngle,path,segment,parsePrecision,box,dimensions,size,resize,localBox};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NoteShapeGeometry=api;
})(typeof window!=='undefined'?window:globalThis);
