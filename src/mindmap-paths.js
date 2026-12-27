// Fixed exits and a shared trunk, calculated from current measured text rectangles.
(function(root){
 const graph=typeof module!=='undefined'&&module.exports?require('./mindmap-model'):root.MindMapModel;
 const vectors={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}};
 const add=(a,v,d)=>({x:a.x+v.x*d,y:a.y+v.y*d});
 function anchor(box,direction){const v=vectors[direction],p={x:box.x+box.width*(v.x+1)/2,y:box.y+box.height*(v.y+1)/2};if(!box.rotation)return {point:p,vector:v};const angle=box.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),x=p.x-box.x,y=p.y-box.y;return {point:{x:box.x+x*c-y*s,y:box.y+x*s+y*c},vector:{x:v.x*c-v.y*s,y:v.x*s+v.y*c}};}
 const stem=18;
 const opposite={up:'down',down:'up',left:'right',right:'left'};
 const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1e-6;
 function box(rect){const points=[[0,0],[rect.width,0],[rect.width,rect.height],[0,rect.height]].map(([x,y])=>{const angle=(rect.rotation||0)*Math.PI/180;return {x:rect.x+x*Math.cos(angle)-y*Math.sin(angle),y:rect.y+x*Math.sin(angle)+y*Math.cos(angle)};});return {x:Math.min(...points.map(p=>p.x)),y:Math.min(...points.map(p=>p.y)),right:Math.max(...points.map(p=>p.x)),bottom:Math.max(...points.map(p=>p.y))};}
 const grow=(b,pad)=>({x:b.x-pad,y:b.y-pad,right:b.right+pad,bottom:b.bottom+pad});
 function rayInterval(p,v,b){let near=-Infinity,far=Infinity;for(const [axis,low,high]of [['x',b.x,b.right],['y',b.y,b.bottom]]){if(Math.abs(v[axis])<1e-9){if(p[axis]<low||p[axis]>high)return null;}else{const a=(low-p[axis])/v[axis],c=(high-p[axis])/v[axis];near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c));}}return far>=Math.max(0,near)?{near,far}:null;}
 function gateway(port,own,other,minimum=stem){const ownRay=rayInterval(port.point,port.vector,own),otherRay=rayInterval(port.point,port.vector,other);let length=Math.max(minimum,(ownRay?.far||0)+.1);if(otherRay&&otherRay.near>0)length=Math.min(length,Math.max(.1,otherRay.near-.1));return add(port.point,port.vector,length);}
 function inside(p,b){return p.x>b.x+1e-6&&p.x<b.right-1e-6&&p.y>b.y+1e-6&&p.y<b.bottom-1e-6;}
 function clear(a,b,obstacles){const v={x:b.x-a.x,y:b.y-a.y};return obstacles.every(r=>{const i=rayInterval(a,v,r);return !i||i.far<=1e-6||i.near>=1-1e-6||i.far-i.near<1e-6||Math.abs(v.x)<1e-8&&(a.x<=r.x+1e-6||a.x>=r.right-1e-6)||Math.abs(v.y)<1e-8&&(a.y<=r.y+1e-6||a.y>=r.bottom-1e-6);});}
 function compact(points){const result=[];for(const p of points){if(result.length&&same(result.at(-1),p))continue;while(result.length>1){const a=result.at(-2),b=result.at(-1),u={x:b.x-a.x,y:b.y-a.y},v={x:p.x-b.x,y:p.y-b.y};if(Math.abs(u.x*v.y-u.y*v.x)>1e-6||u.x*v.x+u.y*v.y<0)break;result.pop();}result.push(p);}return result;}
 // A small visibility grid surrounds only this edge's two rectangles. Direction is
 // never inferred here. Positive bend costs prefer a simple corridor over zigzags.
 function corridor(start,end,obstacles,startVector,endVector){
  const xs=[...new Set([start.x,end.x,...obstacles.flatMap(b=>[b.x,b.right])])].sort((a,b)=>a-b),ys=[...new Set([start.y,end.y,...obstacles.flatMap(b=>[b.y,b.bottom])])].sort((a,b)=>a-b),points=[];
  for(const x of xs)for(const y of ys){const p={x,y};if(same(p,start)||same(p,end)||!obstacles.some(b=>inside(p,b)))points.push(p);}
  const first=points.findIndex(p=>same(p,start)),last=points.findIndex(p=>same(p,end)),links=points.map(()=>[]);
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){const a=points[i],b=points[j];if(Math.abs(a.x-b.x)>1e-6&&Math.abs(a.y-b.y)>1e-6||!clear(a,b,obstacles))continue;const length=Math.hypot(a.x-b.x,a.y-b.y),axis=Math.abs(a.x-b.x)<1e-6?2:1;links[i].push({id:j,length,axis});links[j].push({id:i,length,axis});}
  const costs=new Map([[first*3,0]]),previous=new Map(),open=[{key:first*3,cost:0}];let finish;
  while(open.length){open.sort((a,b)=>b.cost-a.cost);const current=open.pop();if(current.cost!==costs.get(current.key))continue;const id=Math.floor(current.key/3),axis=current.key%3;if(id===last){finish=current.key;break;}
   for(const link of links[id]){const a=points[id],b=points[link.id],v={x:(b.x-a.x)/link.length,y:(b.y-a.y)/link.length};if(id===first&&v.x*startVector.x+v.y*startVector.y<-.01||link.id===last&&v.x*endVector.x+v.y*endVector.y>.01)continue;const key=link.id*3+link.axis,cost=current.cost+link.length+(axis&&axis!==link.axis?22:0);if(cost>=(costs.get(key)??Infinity))continue;costs.set(key,cost);previous.set(key,current.key);open.push({key,cost});}
  }
  if(finish===undefined)return null;const result=[];for(let key=finish;key!==undefined;key=previous.get(key))result.push(points[Math.floor(key/3)]);return compact(result.reverse());
 }
 function rounded(points,style,padding=12){let d=`M ${points[0].x} ${points[0].y}`;for(let i=1;i<points.length-1;i++){const a=points[i-1],p=points[i],b=points[i+1],la=Math.hypot(p.x-a.x,p.y-a.y),lb=Math.hypot(b.x-p.x,b.y-p.y),radius=style==='curve'?Math.min(40,padding*2,la*.5,lb*.5):0;if(!radius){d+=` L ${p.x} ${p.y}`;continue;}const before={x:p.x+(a.x-p.x)*radius/la,y:p.y+(a.y-p.y)*radius/la},after={x:p.x+(b.x-p.x)*radius/lb,y:p.y+(b.y-p.y)*radius/lb};d+=` L ${before.x} ${before.y} Q ${p.x} ${p.y} ${after.x} ${after.y}`;}const end=points.at(-1);return d+` L ${end.x} ${end.y}`;}
 // Three cubic spans form a C2-continuous S curve: both tangent and
 // curvature match at the joins, with zero curvature at the straight stubs.
 function smoothForward(a,b,v){
  const n={x:-v.y,y:v.x},dx=b.x-a.x,dy=b.y-a.y,along=dx*v.x+dy*v.y,across=dx*n.x+dy*n.y;
  const at=t=>{const f=32/6*(t**3-2*Math.max(0,t-.25)**3+2*Math.max(0,t-.75)**3),df=16*(t*t-2*Math.max(0,t-.25)**2+2*Math.max(0,t-.75)**2);return{p:{x:a.x+v.x*along*t+n.x*across*f,y:a.y+v.y*along*t+n.y*across*f},d:{x:v.x*along+n.x*across*df,y:v.y*along+n.y*across*df}};};
  const controls=[];let d='',previous=at(0),last=0;
  for(const t of [.25,.75,1]){const current=at(t),dt=(t-last)/3,c1=add(previous.p,previous.d,dt),c2=add(current.p,current.d,-dt);d+=` C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${current.p.x} ${current.p.y}`;controls.push(c1,c2,current.p);previous=current;last=t;}
  return{d,controls};
 }
 function path(a,b,style,direction='right'){
  const from=anchor(a,direction),entryDirection=opposite[direction],to=anchor(b,entryDirection),ab=box(a),bb=box(b);
  const separation=Math.max(0,ab.x-bb.right,bb.x-ab.right,ab.y-bb.bottom,bb.y-ab.bottom),padding=Math.min(12,separation>0?separation/(style==='curve'?12:4):12),obstacles=[grow(ab,padding),grow(bb,padding)];
  const forward=(to.point.x-from.point.x)*from.vector.x+(to.point.y-from.point.y)*from.vector.y,minimum=forward>0?Math.min(stem,forward*(style==='curve'?.1:1/3)):stem;
  const gate=gateway(from,obstacles[0],obstacles[1],minimum),approach=gateway(to,obstacles[1],obstacles[0],minimum),start=from.point,end=to.point;
  const stemLength=Math.min(stem,Math.hypot(gate.x-start.x,gate.y-start.y)),trunk=add(start,from.vector,stemLength);
  let middle;
  // Straight and cubic paths are used only when their whole corridor clears both
  // nodes. A fixed opposite entry removes the old position-dependent port switch.
  if((approach.x-gate.x)*from.vector.x+(approach.y-gate.y)*from.vector.y>=-.001&&(approach.x-gate.x)*to.vector.x+(approach.y-gate.y)*to.vector.y<=.001&&clear(gate,approach,obstacles))middle=[gate,approach];
  else middle=corridor(gate,approach,obstacles,from.vector,to.vector);
  // Overlapping node bounds can make a clear route impossible; keep ports and
  // relationships intact and take an outer corridor rather than changing sides.
  if(!middle){const outer=Math.min(ab.y,bb.y)-padding-40;middle=[gate,{x:gate.x,y:outer},{x:approach.x,y:outer},approach];}
  const route=compact([start,trunk,gate,...middle,approach,end]);
  let d=rounded(route,style,padding);
  if(style==='curve'&&middle.length===2){
   const distance=Math.min(240,Math.hypot(approach.x-gate.x,approach.y-gate.y)*.65,Math.max(0,(approach.x-gate.x)*from.vector.x+(approach.y-gate.y)*from.vector.y)/2,Math.max(0,-(approach.x-gate.x)*to.vector.x-(approach.y-gate.y)*to.vector.y)/2),c1=add(gate,from.vector,distance),c2=add(approach,to.vector,distance),smooth=Math.hypot(from.vector.x+to.vector.x,from.vector.y+to.vector.y)<1e-6?smoothForward(gate,approach,from.vector):null,controls=smooth?.controls||[c1,c2],points=[gate,approach,...controls],hull={x:Math.min(...points.map(p=>p.x)),y:Math.min(...points.map(p=>p.y)),right:Math.max(...points.map(p=>p.x)),bottom:Math.max(...points.map(p=>p.y))};
   if(!obstacles.some(r=>hull.x<r.right&&hull.right>r.x&&hull.y<r.bottom&&hull.bottom>r.y)){
    if(smooth){d=`M ${start.x} ${start.y} L ${gate.x} ${gate.y}${smooth.d} L ${end.x} ${end.y}`;route.push(...smooth.controls);}
    else{d=`M ${start.x} ${start.y} L ${gate.x} ${gate.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${approach.x} ${approach.y} L ${end.x} ${end.y}`;route.push(c1,c2);}
   }
  }
  // Orthogonal lines always use axis-aligned corridors between the fixed stubs.
  if(style==='orthogonal'&&middle.length===2&&Math.abs(gate.x-approach.x)>1e-6&&Math.abs(gate.y-approach.y)>1e-6){middle=corridor(gate,approach,obstacles,from.vector,to.vector)||middle;const points=compact([start,gate,...middle,approach,end]);d=rounded(points,style);route.push(...points);}
  return {d,start,end,trunk,direction,entryDirection,route,extent:{x:Math.min(...route.map(p=>p.x)),y:Math.min(...route.map(p=>p.y)),right:Math.max(...route.map(p=>p.x)),bottom:Math.max(...route.map(p=>p.y))}};
 }
 function branchColor(map,node,byId=new Map(map.nodes.map(n=>[n.id,n]))){let current=node;while(current){if(current.lineColor)return current.lineColor;current=byId.get(current.parentId);}return '#7acfe6';}
 function edges(maps,measure,visibleOnly=true){const hidden=visibleOnly?graph.hidden(maps):new Set(),result=[];for(const map of maps||[]){const byId=new Map(map.nodes.map(n=>[n.id,n]));for(const n of map.nodes)for(const e of graph.parents(n)){if(hidden.has(n.id)||hidden.has(e.id)||visibleOnly&&!(n.visibilityMode==='summary'&&graph.parents(n).length>1)&&(byId.get(e.id).closedChildren?.includes(n.id)||byId.get(e.id).collapsed||(byId.get(e.id).folded||[]).includes(graph.edgeDirection(map,n,e.id))))continue;const a=measure(e.id),b=measure(n.id);if(!a||!b)continue;result.push({mapId:map.id,parentId:e.id,nodeId:n.id,id:encodeURIComponent(e.id)+'::'+encodeURIComponent(n.id),color:branchColor(map,n,byId),...path(a,b,n.lineStyle||map.lineStyle,graph.edgeDirection(map,n,e.id))});}}return result;}
 function draw(svg,edges){svg.replaceChildren();for(const edge of edges){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',edge.d);p.setAttribute('fill','none');p.setAttribute('stroke',edge.color);p.setAttribute('stroke-width','2');p.dataset.node=edge.id;svg.append(p);}}
 const api={path,anchor,stem,vectors,edges,draw,branchColor};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MindMapPaths=api;
})(typeof window!=='undefined'?window:globalThis);
