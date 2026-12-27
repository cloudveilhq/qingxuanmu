/* Geometry shared by rendering, hit bounds and persistent object transforms. Positive angles are clockwise in screen coordinates. */
(function(root){
  const PIVOTS={center:[.5,.5],n:[.5,0],s:[.5,1],w:[0,.5],e:[1,.5],nw:[0,0],sw:[0,1],ne:[1,0],se:[1,1]};
  function angle(value){const result=((value+180)%360+360)%360-180;return Math.abs(result)<1e-10?0:result;}
  function rotate(point,degrees,origin={x:0,y:0}){const radians=degrees*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians),x=point.x-origin.x,y=point.y-origin.y;return {x:origin.x+x*c-y*s,y:origin.y+x*s+y*c};}
  function aabb(points){const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));return {x,y,width:Math.max(...points.map(p=>p.x))-x,height:Math.max(...points.map(p=>p.y))-y};}
  function corners(box){return [{x:box.x,y:box.y},{x:box.x+box.width,y:box.y},{x:box.x+box.width,y:box.y+box.height},{x:box.x,y:box.y+box.height}];}
  function metadata(item){const result={};for(const key of ['rotation','groupRotation'])if(item[key]!==undefined){if(!Number.isFinite(item[key])||item[key]<-180||item[key]>180)throw Error('旋转角度格式不正确');result[key]=item[key];}if(item.rotationPivot!==undefined){if(!Object.hasOwn(PIVOTS,item.rotationPivot))throw Error('旋转原点不正确');result.rotationPivot=item.rotationPivot;}return result;}
  function frame(items,degrees,getOutline){const points=items.flatMap(item=>getOutline(item)).map(p=>rotate(p,-degrees)),box=aabb(points);return {...box,angle:degrees,origin:rotate({x:box.x,y:box.y},degrees),corners:corners(box).map(p=>rotate(p,degrees))};}
  function pivot(frame,key='center'){const [x,y]=PIVOTS[key]||PIVOTS.center;return rotate({x:frame.x+x*frame.width,y:frame.y+y*frame.height},frame.angle);}
  function turn(items,degrees,origin,grouped=false){return items.map(item=>{const copy=JSON.parse(JSON.stringify(item));if(copy.points){copy.points=copy.points.map(p=>rotate(p,degrees,origin));copy.rotation=angle((item.rotation||0)+degrees);}else{Object.assign(copy,rotate({x:item.x,y:item.y},degrees,origin));copy.rotation=angle((item.rotation||0)+degrees);}if(grouped)copy.groupRotation=angle((item.groupRotation||0)+degrees);return copy;});}
  function widthResize(item,start,current,left,alt=false){const local=rotate({x:current.x-start.x,y:current.y-start.y},-(item.rotation||0)),width=Math.max(18,Math.min(4000,item.width+(left?-local.x:local.x)*(alt?2:1))),shift=rotate({x:alt?(item.width-width)/2:left?item.width-width:0,y:0},item.rotation||0);return {width,x:item.x+shift.x,y:item.y+shift.y};}
  // Keep raw pointer motion independent of Shift, so release immediately restores the free angle.
  function gesture(state,pointerAngle,shift){state.raw=(state.raw||0)+angle(pointerAngle-state.pointer);state.pointer=pointerAngle;const base=state.base||0;state.delta=shift?Math.round((base+state.raw)/45)*45-base:state.raw;return state.delta;}
  // An outer L-shaped hit area leaves the inner corner and the middle side edges unobstructed.
  function rotationZone(frame,index,zoom=1,gap=4){const corner=frame.corners[index],sx=index===1||index===2?1:-1,sy=index>=2?1:-1;
    const at=(x,y)=>{const p=rotate({x:sx*x/zoom,y:sy*y/zoom},frame.angle);return {x:corner.x+p.x,y:corner.y+p.y};};
    return {points:[[gap,-8],[22,-8],[22,22],[-8,22],[-8,gap],[gap,gap]].map(([x,y])=>at(x,y)),hover:at(12,12)};
  }
  const api={rotationZone,PIVOTS,angle,rotate,aabb,corners,metadata,frame,pivot,turn,widthResize,gesture};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NoteTransform=api;
})(typeof window!=='undefined'?window:globalThis);
