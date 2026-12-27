const test=require('node:test'),assert=require('node:assert/strict'),paths=require('../src/mindmap-paths'),geometry=require('../src/note-shape-geometry');
const opposite={up:'down',down:'up',left:'right',right:'left'};
test('both ports stay fixed across front/behind, above/below and rotated node movement',()=>{const a={x:100,y:100,width:100,height:50};for(const direction of Object.keys(opposite))for(const style of ['curve','orthogonal','straight']){const expected=paths.anchor(a,direction).point;for(const [x,y]of [[400,120],[-400,120],[100,-250],[100,500],[-350,-250],[450,450]])for(const rotation of [0,31]){const b={x,y,width:90,height:50,rotation},edge=paths.path(a,b,style,direction);assert.deepEqual(edge.start,expected);assert.deepEqual(edge.end,paths.anchor(b,opposite[direction]).point);assert.equal(edge.entryDirection,opposite[direction]);assert.ok(!/NaN|Infinity/.test(edge.d));assert.ok(edge.extent.x<=edge.start.x&&edge.extent.right>=edge.end.x);}}});
test('selected rectangle and ellipse corners share local edge-resize behavior; interiors are not edges',()=>{for(const type of ['rect','ellipse']){const s={type,x:10,y:20,width:120,height:70};assert.equal(geometry.edgeHit(s,{x:70,y:55},1,true),null);assert.equal(geometry.edgeHit(s,{x:130,y:20},1,true),'ne');assert.equal(geometry.edgeHit(s,{x:10,y:90},1,true),'sw');assert.equal(geometry.edgeHit(s,{x:130,y:55},1,true),'e');}assert.equal(geometry.edgeHit({type:'ellipse',x:10,y:20,width:120,height:70},{x:130,y:20},1,false),null);});


test('short forward gaps keep compact stubs and monotone curves without a return bend',()=>{
 for(const direction of Object.keys(opposite))for(const style of ['curve','orthogonal','straight'])for(const gap of [18,36,54,70]){
  const a={x:200,y:200,width:220,height:68},b={x:249,y:211,width:122,height:46},v=paths.vectors[direction];
  if(direction==='down')b.y=a.y+a.height+gap;if(direction==='up')b.y=a.y-b.height-gap;
  if(direction==='right')b.x=a.x+a.width+gap;if(direction==='left')b.x=a.x-b.width-gap;
  const edge=paths.path(a,b,style,direction),forward=p=>(p.x-edge.start.x)*v.x+(p.y-edge.start.y)*v.y;
  assert.ok(forward(edge.trunk)<=18.01);assert.ok(forward(edge.trunk)>0);
  for(const p of edge.route)assert.ok(forward(p)>=-.001&&forward(p)<=gap+.001,`${direction}/${style}/${gap}: ${edge.d}`);
  assert.ok(!edge.d.includes(' Q '),edge.d);
 }
});
