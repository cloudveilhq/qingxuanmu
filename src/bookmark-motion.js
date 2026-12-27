// Shared hanging-chain geometry and bounded, finite damped motion (degrees/seconds).
(function(root){
 const defaults={enabled:true,maxDegrees:1.25,frequency:.70,decay:.60,bodyRatio:.10,pendantRatio:.40,lag:.14,duration:8,attack:.55,retrigger:.18};
 function config(value={}){const result={...defaults};if(value.enabled!==undefined){if(typeof value.enabled!=='boolean')throw Error('书签动画开关不正确');result.enabled=value.enabled;}for(const [key,min,max]of [['maxDegrees',0,2],['frequency',.3,1.5],['decay',.35,3],['bodyRatio',0,.2],['pendantRatio',0,.5],['lag',.08,.3],['duration',7,12],['attack',.06,1],['retrigger',.1,1]])if(value[key]!==undefined){if(!Number.isFinite(value[key])||value[key]<min||value[key]>max)throw Error('书签动画参数不正确：'+key);result[key]=value[key];}return result;}
 function rig(layers){const joints=[],byId=new Map();for(const layer of layers){const parentId=layer.parent===undefined?(joints.at(-1)?.id||null):layer.parent,parent=parentId===null?null:byId.get(parentId);if(parentId!==null&&!parent)throw Error('书签部件父级必须先登记');const x=layer.offsetX+layer.pivot.x,y=layer.offsetY+layer.pivot.y,joint={id:layer.id,parent:parentId,depth:parent?parent.depth+1:0,x,y,dx:x-(parent?.x||0),dy:y-(parent?.y||0)};joints.push(joint);byId.set(layer.id,joint);}return joints;}
 const limit=(depth,c)=>c.maxDegrees*(depth===0?1:depth===1?c.bodyRatio:c.pendantRatio/(depth-1));
 // A short raised-cosine force pulse has zero force and slope at both
 // ends. Integrate the pendulum response rather than multiplying a sine by
 // a fast attack envelope, which made the first movement feel like a tug.
 const peakCache=new WeakMap();
 function response(time,omega,decay,attack){
  if(time<=0)return 0;const span=Math.min(time,attack),steps=12,h=span/steps;let total=0;
  for(let i=0;i<=steps;i++){const s=i*h,age=time-s,force=(1-Math.cos(2*Math.PI*s/attack))/attack,weight=i===0||i===steps?1:i%2?4:2;total+=weight*force*Math.exp(-decay*age)*Math.sin(omega*age);}
  return total*h/3;
 }
 function peak(c,tail,omega,decay){let values=peakCache.get(c);if(!values){values=[];peakCache.set(c,values);}const index=tail?1:0;if(values[index])return values[index];let maximum=0;const end=c.attack+Math.PI/omega;for(let i=1;i<=160;i++)maximum=Math.max(maximum,response(end*i/160,omega,decay,c.attack));return values[index]=Math.max(maximum,1e-9);}
 function pose(time,joints,c,direction=1){return joints.map(j=>{const t=time-j.depth*c.lag;if(t<=0||time>=c.duration||!c.enabled)return 0;const tail=j.depth>=2,decay=c.decay*(tail?.65:1),omega=2*Math.PI*c.frequency*(tail?.82:1);return direction*limit(j.depth,c)*response(t,omega,decay,c.attack)/peak(c,tail,omega,decay);});}
 // New pushes start with zero displacement/velocity and add to the current
 // motion. A smooth cap bounds energy without clipping or resetting its phase.
 function blend(time,impulses,joints,c){const sum=joints.map(()=>0);for(const impulse of impulses){const age=time-impulse.start;if(age<0||age>=c.duration)continue;pose(age,joints,c,impulse.direction).forEach((angle,i)=>sum[i]+=angle);}return sum.map((angle,i)=>{const bound=limit(joints[i].depth,c);return bound?bound*Math.tanh(angle/bound):0;});}
 function fringe(x,y,joints,scale,c){if(!c.enabled)return 1;return 1+Math.ceil(joints.reduce((sum,j)=>sum+Math.hypot(x-j.x*scale,y-j.y*scale)*limit(j.depth,c)*Math.PI/180,0));}
 const api={defaults,config,rig,pose,blend,fringe};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BookmarkMotion=api;
})(typeof window!=='undefined'?window:globalThis);
