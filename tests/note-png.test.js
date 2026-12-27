const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {plan,MAX_PIXELS}=require('../src/note-png-plan'),{filename,writePNG}=require('../src/note-png');
const board=shapes=>({title:'PNG 测试',blocks:[],shapes,view:{x:30,y:-20,zoom:.5}});
const rect=(id,x=0,y=0,extra={})=>({id,type:'rect',x,y,width:100,height:60,...extra});
test('all content bounds include offscreen strokes and rotation, independent of view zoom',()=>{
 const data={canvas:board([rect('a'),rect('b',2000,-500,{rotation:90,strokeWidth:10})])},p=plan(data,{scale:1});
 assert.deepEqual(p.box,{x:-25,y:-529,width:2054,height:614});assert.equal(p.zoom,1);assert.equal(p.width,p.box.width);
 data.canvas.view.zoom=3;assert.deepEqual(plan(data,{scale:1}).box,p.box);
});
test('selection expands groups and excludes unrelated objects',()=>{
 const p=plan({canvas:board([rect('a',0,0,{groupId:'g'}),rect('b',150,0,{groupId:'g'}),rect('c',900)]),selected:['a']},{range:'selected',scale:1});assert.deepEqual(p.ids,['a','b']);assert.equal(p.width,300);
});
test('viewport uses exact canvas extent and current zoom, including empty view',()=>{
 const p=plan({canvas:board([]),viewport:{width:347,height:285}},{range:'viewport',scale:2});assert.equal(p.width,694);assert.equal(p.height,570);assert.equal(p.zoom,.5);
});
test('empty, invalid options, huge allocation and invalid dimensions fail before rendering',()=>{
 assert.throws(()=>plan({canvas:board([])}),/为空/);assert.throws(()=>plan({canvas:board([rect('a')])},{range:'selected'}),/先选择/);
 for(const options of [{scale:9},{range:'bad'},{color:'url(x)'},{background:'bad'}])assert.throws(()=>plan({canvas:board([rect('a')])},options));
 assert.throws(()=>plan({canvas:board([rect('a'),rect('b',1e8)])}),/安全上限/);
 assert.throws(()=>plan({canvas:board([]),viewport:{width:5000,height:5000}},{range:'viewport',scale:1}),/安全上限/);
 assert.equal(MAX_PIXELS,16777216);
});
test('text height and tapered/open arrow geometry participate in bounds',()=>{
 const canvas=board([{id:'a',type:'arrow',points:[{x:-200,y:0},{x:0,y:0}],arrowStyle:'tapered',arrowSize:70}]);canvas.blocks=[{id:'t',x:10,y:20,width:100,text:'中文',rotation:-90}];
 const p=plan({canvas,text:{t:{height:180}}},{scale:1});assert(p.box.x<=-225);assert(p.box.x+p.box.width>=218);assert(p.box.y<=-108);
});
test('rotated ellipses use their true extent; thick open arrow miter tips stay inside margin',()=>{
 const p=plan({canvas:board([{id:'e',type:'ellipse',x:0,y:0,width:200,height:100,rotation:45}])},{scale:1});assert.equal(p.width,209);assert.equal(p.height,209);
 const arrow=plan({canvas:board([{id:'a',type:'arrow',points:[{x:0,y:0},{x:100,y:0}],strokeWidth:100}])},{scale:1});assert(arrow.box.x+arrow.box.width>=100+100/(2*Math.sin(.5))+24);
});
test('filename is safe and timestamped; atomic PNG write refuses JSON paths',()=>{
 const name=filename('A:/B',new Date(2026,9,22,12,30,40,1));assert.equal(name,'A__B-20261022-123040-001.png');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'png-unit-'));try{
 const json=path.join(dir,'sticky-note.json');fs.writeFileSync(json,'original');assert.throws(()=>writePNG(json,Buffer.from('PNG')),/不能覆盖/);assert.equal(fs.readFileSync(json,'utf8'),'original');
 const png=path.join(dir,'x.png');writePNG(png,Buffer.from('image'));assert.equal(fs.readFileSync(png,'utf8'),'image');assert.deepEqual(fs.readdirSync(dir).sort(),['sticky-note.json','x.png']);
 const blocked=path.join(dir,'blocked.png');fs.mkdirSync(blocked);assert.throws(()=>writePNG(blocked,Buffer.from('image')));assert(!fs.readdirSync(dir).some(n=>n.endsWith('.tmp')),'failed write cleans its temporary file');assert(fs.statSync(blocked).isDirectory());
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
