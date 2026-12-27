// Export-only visual enclosure. Does not add canvas groups or mind-map parents.
const model=require('./note-model'),transform=require('./note-transform');
function localPoints(frame,points){return points.map(p=>transform.rotate(p,-(frame.rotation||0),{x:frame.x,y:frame.y}));}
function contains(frame,points){const epsilon=.01;return points.length>0&&localPoints(frame,points).every(p=>p.x>=frame.x-epsilon&&p.x<=frame.x+frame.width+epsilon&&p.y>=frame.y-epsilon&&p.y<=frame.y+frame.height+epsilon);}
function build(prepared){
 const points=item=>model.outline(item,prepared.textHeights?.[item.id]??44);
 function scope(nodes){
  const frames=nodes.filter(n=>n.kind==='item'&&n.item.type==='rect'),parents=new Map();
  for(const child of nodes){
   const candidates=frames.filter(frame=>frame!==child&&(!(child.kind==='item'&&child.item.type==='rect')||frame.item.width*frame.item.height>child.item.width*child.item.height+.01)&&contains(frame.item,child.points)).sort((a,b)=>a.item.width*a.item.height-b.item.width*b.item.height);
   if(candidates.length&&!(candidates.length>1&&Math.abs(candidates[0].item.width*candidates[0].item.height-candidates[1].item.width*candidates[1].item.height)<.01))parents.set(child,candidates[0]);
  }
  for(const child of nodes){const parent=parents.get(child);if(parent)parent.children.push(child);}
  return nodes.filter(n=>!parents.has(n));
 }
 const itemNode=item=>({kind:'item',item,points:points(item),children:[]});
 const nodes=prepared.units.map(unit=>unit.grouped?{kind:'group',label:unit.label,points:unit.items.flatMap(points),children:scope(unit.items.map(itemNode))}:itemNode(unit.items[0]));
 return scope(nodes);
}
function hasText(node){return node.kind==='item'&&!node.item.type&&model.hasTextContent(node.item.text)||node.children.some(hasText);}
function margins(node,width){
 const frame=node.item,points=localPoints(frame,node.children.flatMap(n=>n.points)),scale=width/(frame.width*15),limit=value=>Math.round(Math.max(120,Math.min(360,value*15*scale)));
 return {left:limit(Math.min(...points.map(p=>p.x))-frame.x),right:limit(frame.x+frame.width-Math.max(...points.map(p=>p.x))),top:limit(Math.min(...points.map(p=>p.y))-frame.y),bottom:160};
}
module.exports={build,contains,hasText,margins};
