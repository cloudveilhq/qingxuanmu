const test=require('node:test'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const JSZip=createRequire(require.resolve('docx'))('jszip'),planner=require('../src/note-document-plan'),documents=require('../src/note-documents'),containers=require('../src/note-document-containers'),transform=require('../src/note-transform');
const block=(id,x,y,width,text=id)=>({id,x,y,width,text});
const frame=(id,x,y,width,height)=>({id,type:'rect',x,y,width,height,color:'#236677',fill:'none',strokeWidth:2});
const data=(blocks,shapes,heights={})=>({canvas:{title:'外框包正文',blocks,shapes,view:{x:10,y:20,zoom:.5}},selected:[],text:Object.fromEntries(blocks.map(b=>[b.id,{height:heights[b.id]??44}]))});
const xml=async p=>(await JSZip.loadAsync(await documents.docx(p))).file('word/document.xml').async('string');
test('fully enclosed text becomes editable paragraphs inside its styled frame, with no empty rectangle above it',async()=>{
 const source=data([block('inside',30,40,250,'框内正文'),block('beside',380,30,180,'旁边文字'),block('overlap',300,30,180,'部分重叠')],[frame('frame',0,0,330,800)],{inside:600}),before=JSON.stringify(source),p=planner.prepare(source),tree=containers.build(p),root=tree.find(n=>n.item?.id==='frame');
 assert.deepEqual(root.children.map(n=>n.item.id),['inside']);const text=await xml(p),table=text.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)[0];assert.match(table,/框内正文/);assert.doesNotMatch(table,/旁边文字|部分重叠/);assert.match(table,/w:color="236677"/);assert.doesNotMatch(text,/a:prstGeom prst="rect"/);assert.equal(text.match(/框内正文/g).length,1);assert.doesNotMatch(table,/w:trHeight/,'content must grow or paginate rather than clip');assert.equal(JSON.stringify(source),before);
});
test('nested frames choose the nearest enclosing frame and retain text exactly once',async()=>{
 const p=planner.prepare(data([block('text',50,60,200,'嵌套正文')],[frame('outer',0,0,500,500),frame('inner',30,30,300,300)]));const nodes=containers.build(p);assert.equal(nodes.length,1);assert.equal(nodes[0].children[0].item.id,'inner');assert.equal(nodes[0].children[0].children[0].item.id,'text');const text=await xml(p);assert.equal(text.match(/<w:tbl>/g).length,2);assert.equal(text.match(/嵌套正文/g).length,1);
});
test('actual groups stay atomic: a complete group can be enclosed, a partially overlapping group cannot be split',()=>{
 const one={...block('one',30,40,100),groupId:'g'},two={...block('two',30,120,100),groupId:'g'},source=data([one,two],[frame('f',0,0,300,300)]);let nodes=containers.build(planner.prepare(source));assert.equal(nodes[0].children[0].kind,'group');assert.equal(nodes[0].children[0].children.length,2);source.canvas.blocks[1].x=280;nodes=containers.build(planner.prepare(source));assert.equal(nodes.find(n=>n.item?.id==='f').children.length,0);assert.equal(nodes.find(n=>n.kind==='group').children.length,2);
});
test('frame and text in the same explicit group retain both the group and the inner enclosure',async()=>{
 const p=planner.prepare(data([{...block('text',20,20,160,'组内正文'),groupId:'g'}],[{...frame('frame',0,0,240,240),groupId:'g'}])),text=await xml(p);assert.equal(text.match(/<w:tbl>/g).length,2);assert.match(text,/分组 1/);assert.equal(text.match(/组内正文/g).length,1);assert.doesNotMatch(text,/a:prstGeom prst="rect"/);
});
test('rotated containment uses actual corners rather than a misleading axis-aligned bounding box',()=>{
 const f={...frame('f',100,100,200,200),rotation:45},p=transform.rotate({x:120,y:130},45,{x:100,y:100}),inside={...block('inside',p.x,p.y,100),rotation:45},outside=block('outside',-30,110,18),nodes=containers.build(planner.prepare(data([inside,outside],[f],{inside:80,outside:18})));assert.deepEqual(nodes.find(n=>n.item?.id==='f').children.map(n=>n.item.id),['inside']);assert(nodes.some(n=>n.item?.id==='outside'));
});
test('selected export does not pull in unselected content; empty decorative rectangles remain editable shapes',async()=>{
 const source=data([block('text',20,20,100)],[frame('f',0,0,200,200)]);source.selected=['f'];let p=planner.prepare(source,{range:'selected'});assert.equal(p.items.length,1);assert.match(await xml(p),/a:prstGeom prst="rect"/);source.selected=['text'];p=planner.prepare(source,{range:'selected'});assert.doesNotMatch(await xml(p),/w:tbl>|a:prstGeom/);
});
test('dark filled frames retain their fill and legible light text',async()=>{const f={...frame('f',0,0,240,240),fill:'#123456'},p=planner.prepare(data([{...block('text',20,20,160,'浅色正文'),color:'#e4f8ff'}],[f])),text=await xml(p);assert.match(text,/w:fill="123456"/);assert.match(text,/w:color w:val="e4f8ff"/i);});
