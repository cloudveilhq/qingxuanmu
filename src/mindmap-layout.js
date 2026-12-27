// Explicit tidy-tree layout only. Repainting never calls this module.
(function(root){
 const graph=typeof module!=='undefined'&&module.exports?require('./mindmap-model'):root.MindMapModel;
 function arrange(map,blocks,measure,{horizontalGap=54,verticalGap=30}={}){
  if(map.layout==='free')return new Map();
  const byId=new Map(blocks.map(b=>[b.id,b])),tree=graph.children(map),rootBlock=byId.get(map.rootId);if(!rootBlock)return new Map();
  const sizes=new Map(map.nodes.map(n=>{const b=measure(byId.get(n.id));if(!b||![b.width,b.height].every(v=>Number.isFinite(v)&&v>0))throw Error('请等待节点尺寸加载完成');return [n.id,b];}));
  if(map.nodes.some(n=>n.parents?.length)){
   const hidden=graph.hidden([map]),rank=new Map(),byNode=new Map(map.nodes.map(n=>[n.id,n])),order=new Map(map.nodes.map((n,i)=>[n.id,i]));
   // A shared reference must not demote a main branch to the end of its other source.
   // Summary results still follow every source; ordinary shared text keeps its primary hierarchy.
   function depth(n){if(rank.has(n.id))return rank.get(n.id);const ps=n.visibilityMode==='summary'?graph.parents(n):n.parentId!==null?[{id:n.parentId}]:graph.parents(n).slice(0,1),d=ps.length?1+Math.max(...ps.map(e=>depth(byNode.get(e.id)))):0;rank.set(n.id,d);return d;}map.nodes.forEach(depth);
   const positions=new Map(),maxRank=Math.max(...rank.values());let x=rootBlock.x;
   const layoutParents=n=>graph.parents(n).filter(e=>rank.get(e.id)<rank.get(n.id));
   for(let d=0;d<=maxRank;d++){
    const list=map.nodes.filter(n=>rank.get(n.id)===d&&!hidden.has(n.id));
    const mean=n=>{const ps=layoutParents(n).map(e=>positions.get(e.id)?.y??sizes.get(e.id).y);return ps.length?ps.reduce((a,b)=>a+b,0)/ps.length:sizes.get(n.id).y;};
    const primaryRow=n=>n.parentId!==null?(positions.get(n.parentId)?.y??sizes.get(n.parentId).y):mean(n);
    list.sort((a,b)=>Number(b.id===map.rootId)-Number(a.id===map.rootId)||primaryRow(a)-primaryRow(b)||(a.order||0)-(b.order||0)||order.get(a.id)-order.get(b.id));
    let bottom=-Infinity,width=0,drift=0;
    for(const n of list){const size=sizes.get(n.id),ps=layoutParents(n).map(e=>{const p=positions.get(e.id)||sizes.get(e.id),s=sizes.get(e.id);return p.y+s.height/2;});const center=ps.length?ps.reduce((a,b)=>a+b,0)/ps.length:size.y+size.height/2,y=Math.max(center-size.height/2,bottom+verticalGap);positions.set(n.id,{x,y});drift+=center-(y+size.height/2);bottom=y+size.height;width=Math.max(width,size.width);}
    // Distribute collision displacement around the parent rows rather than pushing every sibling downward.
    if(d&&list.length){const shift=drift/list.length;for(const n of list)positions.get(n.id).y+=shift;}
    x+=width+horizontalGap;
   }
   for(const n of map.nodes)if(!positions.has(n.id)){const old=sizes.get(n.id),p=graph.parents(n).map(e=>e.id).find(id=>positions.has(id));const from=sizes.get(p),to=positions.get(p);positions.set(n.id,to?{x:old.x+to.x-from.x,y:old.y+to.y-from.y}:{x:old.x,y:old.y});}return positions;
  }
  const hidden=graph.hidden([map]);for(const [id,list]of tree)tree.set(id,list.filter(n=>!hidden.has(n.id)));
  const byNode=new Map(map.nodes.map(n=>[n.id,n])),parts=new Map(),directions=new Map();let left=0,right=0;
  // Legacy maps without stored directions retain their original both-side option.
  // Explicit exits always win, including when the map still says layout=right.
  for(const {node}of graph.walk(map)){if(node.parentId===null)continue;let direction=node.direction||node.side||directions.get(node.parentId);if(!direction&&node.parentId===map.rootId&&map.layout==='both'){direction=left<right?'left':'right';if(direction==='left')left++;else right++;}directions.set(node.id,direction||graph.direction(map,node,byNode));}
  // Pack whole subtrees in the direction stored on each edge, rather than
  // forcing every descendant into horizontal columns. Coordinates stay local.
  for(const {node}of graph.walk(map).reverse()){
   if(hidden.has(node.id))continue;
   const size=sizes.get(node.id),positions=new Map([[node.id,{x:0,y:0}]]),extent={x:0,y:0,right:size.width,bottom:size.height};
   const children=node.collapsed?[]:tree.get(node.id)||[],groups=new Map(graph.directions.map(d=>[d,[]]));
   for(const child of children)groups.get(directions.get(child.id)).push(child);
   for(const direction of graph.directions){
    const list=groups.get(direction);if(!list.length)continue;
    const vertical=direction==='up'||direction==='down',gap=verticalGap,packed=[];let cursor=0;
    for(const child of list){const part=parts.get(child.id),bounds=part.extent,childSize=sizes.get(child.id),cross=cursor-(vertical?bounds.x:bounds.y);packed.push({part,childSize,cross});parts.delete(child.id);cursor+=(vertical?bounds.right-bounds.x:bounds.bottom-bounds.y)+gap;}
    const center=p=>p.cross+(vertical?p.childSize.width:p.childSize.height)/2;
    const shift=(vertical?size.width:size.height)/2-(center(packed[0])+center(packed.at(-1)))/2;
    // Each directional group goes outside the accumulated envelope, so mixed
    // directions and wide multiline descendants cannot overlap earlier groups.
    const axis=direction==='down'?extent.bottom+horizontalGap:direction==='up'?extent.y-horizontalGap:direction==='right'?extent.right+horizontalGap:extent.x-horizontalGap;
    for(const {part,cross}of packed){const b=part.extent;
     const dx=vertical?cross+shift:direction==='right'?axis-b.x:axis-b.right;
     const dy=vertical?(direction==='down'?axis-b.y:axis-b.bottom):cross+shift;
     for(const [id,p]of part.positions)positions.set(id,{x:p.x+dx,y:p.y+dy});
     extent.x=Math.min(extent.x,b.x+dx);extent.y=Math.min(extent.y,b.y+dy);extent.right=Math.max(extent.right,b.right+dx);extent.bottom=Math.max(extent.bottom,b.bottom+dy);
    }
   }
   parts.set(node.id,{positions,extent});
  }
  const rootSize=sizes.get(map.rootId),position=new Map([...parts.get(map.rootId).positions].map(([id,p])=>[id,{x:p.x+rootSize.x,y:p.y+rootSize.y}]));
  // Hidden nodes move with the nearest visible ancestor, preserving their manual offsets.
  for(const n of map.nodes)if(!position.has(n.id)){let ancestor=byNode.get(n.parentId);while(ancestor&&!position.has(ancestor.id))ancestor=byNode.get(ancestor.parentId);if(ancestor){const from=sizes.get(ancestor.id),to=position.get(ancestor.id),current=sizes.get(n.id);position.set(n.id,{x:current.x+to.x-from.x,y:current.y+to.y-from.y});}}
  const result=new Map();for(const [id,p]of position){const old=sizes.get(id),b=byId.get(id);result.set(id,{x:b.x+p.x-old.x,y:b.y+p.y-old.y});}return result;
 }
 const api={arrange};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MindMapLayout=api;
})(typeof window!=='undefined'?window:globalThis);
