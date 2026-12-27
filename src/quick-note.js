(function(root){
 function plan({blocks,items,lastId,area,bounds,hasText}){
  const last=blocks.find(b=>b.id===lastId);
  if(last&&!hasText(last.text))return {reuse:last};
  const width=Math.min(180,area.width),height=Math.min(64,area.height),step=height+20;
  const points=[];
  if(last){const box=bounds(last);points.push({x:box.x,y:box.y+box.height+20});}
  points.push({x:area.x+(area.width-width)/2,y:area.y+(area.height-height)/2});
  for(let y=area.y+16;y+height<=area.y+area.height;y+=step)for(let x=area.x+16;x+width<=area.x+area.width;x+=width+20)points.push({x,y});
  const point=points.find(p=>p.x>=area.x&&p.y>=area.y&&p.x+width<=area.x+area.width&&p.y+height<=area.y+area.height&&!items.some(item=>{const b=bounds(item);return p.x<b.x+b.width+8&&p.x+width+8>b.x&&p.y<b.y+b.height+8&&p.y+height+8>b.y;}));
  return point?{point}:{point:{x:area.x+16,y:Math.max(area.y,...items.map(item=>{const b=bounds(item);return b.y+b.height;}))+20},pan:true};
 }
 const api={plan};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NoteQuick=api;
})(typeof window!=='undefined'?window:globalThis);
