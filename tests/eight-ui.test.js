const test=require('node:test'),assert=require('node:assert/strict');
const history=require('../src/note-edit-history'),graph=require('../src/mindmap-model'),model=require('../src/note-model');
const board=(id,text)=>({id,title:id,blocks:[{id:id+'t',x:0,y:0,width:180,text}],shapes:[],view:{x:0,y:0,zoom:1}});
test('edit signatures exclude navigation; undo restores only the active board and retains current views',()=>{
 const initial={version:6,activeId:'a',canvases:[board('a','before'),board('b','other')]},now=structuredClone(initial);now.canvases[0].view={x:120,y:-80,zoom:2};now.activeId='b';assert.equal(history.signature(initial,'a'),history.signature(now,'a'));
 now.canvases[0].blocks[0].text='after';now.canvases[1].blocks[0].text='independent';assert.notEqual(history.signature(initial,'a'),history.signature(now,'a'));const restored=history.restore(now,JSON.stringify(initial),'a');assert.equal(restored.canvases[0].blocks[0].text,'before');assert.deepEqual(restored.canvases[0].view,now.canvases[0].view);assert.equal(restored.canvases[1].blocks[0].text,'independent');assert.equal(restored.activeId,'b');
});
test('legacy node opacity is retained; only new relations default to 60% transparency; optional fields round trip',()=>{
 const c=board('a','root');c.blocks.push({id:'child',x:200,y:0,width:180,text:'child'});c.mindMaps=[{id:'m',rootId:'at',layout:'right',lineStyle:'curve',nodes:[{id:'at',parentId:null}]}];const normalized=model.normalizeCanvas(c);assert.equal(normalized.mindMaps[0].nodes[0].backgroundTransparency,undefined);assert.match(graph.paint(normalized.mindMaps[0].nodes[0]).backgroundColor,/,1\)$/);
 graph.attach(c,'at','child',()=> 'new');assert.equal(c.mindMaps[0].nodes[1].backgroundTransparency,60);assert.match(graph.paint(c.mindMaps[0].nodes[1]).borderColor,/,0.4\)$/);
 c.blocks[0].backgroundTransparency=75;c.blocks[0].borderTransparency=90;c.mindMaps[0].nodes[0].backgroundTransparency=80;const result=model.normalizeCanvas(c);assert.equal(result.blocks[0].backgroundTransparency,75);assert.equal(result.blocks[0].borderTransparency,90);assert.equal(result.mindMaps[0].nodes[0].backgroundTransparency,80);assert.throws(()=>graph.style({borderTransparency:101}),/透明度/);
});
