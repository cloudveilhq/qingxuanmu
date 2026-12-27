const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const ui=require('../src/note-ui-state'),store=require('../src/note-ui-store'),rich=require('../src/note-rich-text'),model=require('../src/note-model');
test('disclosure defaults and explicit status/selection preferences survive normalization',()=>{
  assert.equal(ui.defaults().selectionMode,'touch');assert.equal(ui.defaults().showStatusBar,false);
  const old={...ui.defaults(),selectionMode:'contain'};delete old.showStatusBar;
  assert.equal(ui.normalize(old).selectionMode,'contain');assert.equal(ui.normalize(old).showStatusBar,false);
  assert.equal(ui.normalize({...old,showStatusBar:true}).showStatusBar,true);
});
test('opacity default is centralized and saved legacy values are not clamped on upgrade',()=>{
  assert.deepEqual(ui.CANVAS_OPACITY,{default:.22,min:.12,max:.55});assert.equal(ui.defaults().canvasOpacity,.22);
  for(const canvasOpacity of [.1,.12,.22,.35,.55,.83,.9])assert.equal(ui.normalize({...ui.defaults(),canvasOpacity}).canvasOpacity,canvasOpacity);
  for(const canvasOpacity of [undefined,null,NaN,Infinity,-1,1])assert.equal(ui.normalize({...ui.defaults(),canvasOpacity}).canvasOpacity,.22);
});
test('UI state retains both text configurations and closed tabs separately from canvas data',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'canvas-ui-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'note-ui.json');
  assert.equal(store.load(file),null);const value=ui.defaults();value.openIds=[];value.unified.fontSize=25;value.split.en.color='#123456';store.save(file,value);assert.deepEqual(store.load(file),value);
  value.textMode='split';store.save(file,value);assert.deepEqual(JSON.parse(fs.readFileSync(file+'.before-ui.bak')),ui.normalize({...value,textMode:'unified'}));
  const saved=fs.readFileSync(file,'utf8');assert.throws(()=>store.save(file,{...value,openIds:['duplicate','duplicate']}));assert.equal(fs.readFileSync(file,'utf8'),saved);assert.throws(()=>ui.normalize({...value,split:{zh:value.split.zh,en:{font:'Arial',fontSize:0,color:'#ffffff'}}}));
});
test('script-specific formatting preserves partial selection, inherited marks and surrogate pairs',()=>{
  const block={text:'甲A🙂乙BC',fontSize:16,runs:[{text:'甲A',bold:true,color:'#ff0000'},{text:'🙂乙BC',underline:true}]};
  let runs=rich.formatLanguage(block,0,block.text.length,'zh',{fontSize:24});assert.equal(rich.slice(runs,0,1)[0].fontSize,24);assert.equal(rich.slice(runs,1,2)[0].fontSize,undefined);assert.equal(rich.slice(runs,2,4)[0].text,'🙂');assert.equal(rich.slice(runs,2,4)[0].fontSize,undefined);assert.equal(runs.map(r=>r.text).join(''),block.text);
  runs=rich.formatLanguage({...block,runs},4,6,'en',{color:'#00ff00'});assert.equal(rich.slice(runs,5,6)[0].color,'#00ff00');assert.equal(rich.slice(runs,6,7)[0].color,undefined);assert.equal(rich.slice(runs,0,1)[0].bold,true);assert.equal(rich.slice(runs,4,5)[0].underline,true);
});
test('small window geometry survives restart and rejects invalid replacement',t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'canvas-window-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'note-window.json'),bounds={x:2054,y:30,width:465,height:432};store.saveWindow(file,bounds);assert.deepEqual(store.loadWindow(file),bounds);assert.throws(()=>store.saveWindow(file,{...bounds,height:0}));assert.deepEqual(store.loadWindow(file),bounds);});
test('center alignment uses rotated group bounds and leaves key units stationary',()=>{
  const objects=[{id:'a',type:'rect',x:0,y:0,width:40,height:60,rotation:30,groupId:'g'},{id:'b',x:70,y:30,width:100,text:'group',groupId:'g'},{id:'key',type:'ellipse',x:300,y:200,width:80,height:40}];
  const before=structuredClone(objects[2]);for(const edge of ['centerX','centerY']){model.align(objects,edge,'i:key');const units=model.units(objects),axis=edge==='centerX'?'x':'y',size=axis==='x'?'width':'height';assert(Math.abs(units[0].bounds[axis]+units[0].bounds[size]/2-units[1].bounds[axis]-units[1].bounds[size]/2)<1e-8);assert.deepEqual(objects[2],before);assert.equal(objects[0].rotation,30);}
});

test('current tool is optional for old preferences and survives all supported tool values',()=>{const old=ui.defaults();delete old.activeTool;assert.equal(ui.normalize(old).activeTool,'select');for(const tool of ['select','text','rect','ellipse','arrow','polygon','polyline'])assert.equal(ui.normalize({...old,activeTool:tool}).activeTool,tool);assert.throws(()=>ui.normalize({...old,activeTool:'unknown'}));delete old.theme;assert.equal(ui.normalize(old).theme,'system');assert.throws(()=>ui.normalize({...ui.defaults(),theme:'sepia'}));});

test('close choice defaults to bookmark and persists independently of canvas data',t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'close-choice-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'note-ui.json'),old=ui.defaults();delete old.closeAction;assert.equal(ui.normalize(old).closeAction,'bookmark');for(const closeAction of ['bookmark','quit',null]){store.save(file,{...old,closeAction});assert.equal(store.load(file).closeAction,closeAction);}assert.throws(()=>store.save(file,{...old,closeAction:'destroy'}));assert.equal(store.load(file).closeAction,null);});
