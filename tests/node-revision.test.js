const test=require('node:test'),assert=require('node:assert/strict'),graph=require('../src/mindmap-model'),geometry=require('../src/note-shape-geometry'),transform=require('../src/note-transform'),model=require('../src/note-model'),units=require('../src/note-units'),ui=require('../src/note-ui-state');
function board(){return {blocks:['root','a','b','c','new'].map((id,i)=>({id,x:i*150,y:0,width:100,text:id})),shapes:[],mindMaps:[]};}let serial=0;const id=()=>String(++serial);
test('an independent source joins an existing center; cycles are rejected and a node accepts multiple parents',()=>{
 const b=board();graph.center(b,'root',id);
 const edge=graph.connection(b,'new','root','left');
 assert.deepEqual(edge,{parentId:'root',childId:'new',exit:'right'});
 graph.attach(b,edge.parentId,edge.childId,id,edge.exit);
 assert.equal(graph.find(b.mindMaps,'new').node.parentId,'root');
 graph.attach(b,'root','a',id);
 assert.throws(()=>graph.attach(b,'new','root',id),/循环/);
 graph.attach(b,'a','new',id);
 const {map,node}=graph.find(b.mindMaps,'new');
 assert.deepEqual(graph.parents(node).map(parent=>parent.id),['root','a']);
 assert.equal(node.visibilityMode,'shared');
 assert.equal(map.nodes.filter(item=>item.id==='new').length,1);
 assert.throws(()=>graph.attach(b,'a','new',id),/重复连接/);
});
test('a child can reconnect toward its own parent to change the existing port',()=>{const b=board();graph.attach(b,'root','a',id,'right');const edge=graph.connection(b,'a','root','up');assert.deepEqual(edge,{parentId:'root',childId:'a',exit:'down'});graph.attach(b,edge.parentId,edge.childId,id,edge.exit);assert.equal(b.mindMaps[0].nodes.length,2);assert.equal(graph.find(b.mindMaps,'a').node.direction,'down');});
test('changing the same parent port propagates following directions and preserves a separately directed branch',()=>{const b=board();graph.attach(b,'root','a',id,'right');graph.attach(b,'a','b',id,'right');graph.attach(b,'b','c',id,'up');const order=graph.find(b.mindMaps,'a').node.order;graph.attach(b,'root','a',id,'down');assert.equal(graph.find(b.mindMaps,'b').node.direction,'down');assert.equal(graph.find(b.mindMaps,'c').node.direction,'up');assert.equal(graph.find(b.mindMaps,'a').node.order,order);assert.equal(b.mindMaps[0].nodes.length,4);});
test('Alt resize holds the center for rotated shapes and text widths; Shift keeps aspect ratio',()=>{
 const s={id:'r',type:'rect',x:100,y:90,width:120,height:60,rotation:30},center=item=>{const v=transform.rotate({x:item.width/2,y:item.height/2},item.rotation||0);return {x:item.x+v.x,y:item.y+v.y};},p=transform.rotate({x:20,y:10},30),next=geometry.edgeResize(s,{x:0,y:0},p,'se',true,true),a=center(s),b=center(next);assert(Math.hypot(a.x-b.x,a.y-b.y)<1e-8);assert.equal(next.width/next.height,2);
 const resized=transform.widthResize(s,{x:0,y:0},p,false,true),c=center({...s,...resized});assert(Math.hypot(a.x-c.x,a.y-c.y)<1e-8);
 const poly={id:'p',type:'regular',x:0,y:0,radius:50,count:5,startAngle:0,scaleX:1,scaleY:1},box=geometry.dimensions(poly,model.outline);assert(box.width>0);const original=model.bounds(poly),point={x:original.x+original.width+20,y:original.y+original.height+20},result=geometry.resize(poly,point,{x:0,y:0},false,model.outline,true),after=model.bounds(result);assert(Math.abs(original.x+original.width/2-after.x-after.width/2)<1e-8);assert(Math.abs(original.y+original.height/2-after.y-after.height/2)<1e-8);
});
test('design units round trip without changing canonical pixel geometry or old preferences',()=>{assert.equal(units.toPixels(25.4,'mm'),96);assert.equal(units.toPixels(2.54,'cm'),96);assert.equal(units.fromPixels(96,'mm'),25.4);assert.equal(geometry.parsePrecision('[25.4,90]',units.factor('mm')).length,96);const old=ui.defaults();delete old.unit;assert.equal(ui.normalize(old).unit,'px');assert.equal(ui.normalize({...old,unit:'cm'}).unit,'cm');});
