require('./smoke-timeout.cjs').install();
const electron=require('electron'),{app,ipcMain,screen}=electron;
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'canvas-property-anchor-'));app.setPath('userData',dir);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
class QuietWindow extends electron.BrowserWindow{constructor(options){super({...options,show:false,webPreferences:{...options.webPreferences,offscreen:true}});}show(){}focus(){}}
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:6,activeId:'a',canvases:[{id:'a',title:'定位检查',blocks:[{id:'text',text:'定位检查',x:80,y:200,width:180}],shapes:[{id:'rect',type:'rect',x:320,y:250,width:100,height:80}],view:{x:20,y:30,zoom:.67}},{id:'b',title:'第二画布',blocks:[{id:'other',text:'第二画布',x:80,y:100,width:180}],shapes:[],view:{x:70,y:90,zoom:1.2}}]}));
let win;const delay=ms=>new Promise(r=>setTimeout(r,ms));const run=s=>win.webContents.executeJavaScript(s);const timer=setTimeout(()=>app.exit(1),30000);
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow:QuietWindow,ipcMain,screen,fontProvider:async()=>[]});win=service.show();win.setSize(1134,740);
 for(let i=0;i<300;i++){if(await run("typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteMindProperties"))break;await delay(20);}
 await run("document.fonts.ready");await run("document.querySelector('[data-text-mode=split]').click();tool='text';selected.clear();applyView()");
 const probe=`(()=>{const r=holders.get('text').getBoundingClientRect(),p=worldPoint({clientX:600,clientY:400});return {x:r.x,y:r.y,px:p.x,py:p.y,zoom:view.zoom,past:past.length,objects:JSON.stringify({blocks,shapes})};})()`;
 const before=await run(probe);assert.equal(await run('NoteUI.mode'),'split');
 assert.equal(await run("el('properties').getBoundingClientRect().height"),0,'unselected properties take no height');
 await run("selected=new Set(['text']);applyView()");
 const selectedTop=await run('canvas.getBoundingClientRect().top'),selectedProbe=await run(probe);
 await run("selected=new Set(['rect']);applyView()");
 assert(Math.abs(await run('canvas.getBoundingClientRect().top')-selectedTop)<=1,'selected text to shape must not add a property row');
 await run("selected=new Set(['text']);applyView()");
 assert(Math.abs(await run('canvas.getBoundingClientRect().top')-selectedTop)<=1,'selected shape to text must not add a property row');
 assert.deepEqual(await run(probe),selectedProbe,'stable selected row must preserve screen position, hit coordinates, zoom, objects and edit history');
 for(let i=0;i<6;i++)await run("selected=new Set(['rect']);applyView();selected=new Set(['text']);applyView()");
 assert(Math.abs(await run('canvas.getBoundingClientRect().top')-selectedTop)<=1,'repeated selected switches must not add a property row');
 assert.deepEqual(await run(probe),selectedProbe,'switching must not accumulate drift');
 await run('selected.clear();applyView()');assert.equal(await run("el('properties').getBoundingClientRect().height"),0,'collapse removes the property row');assert.deepEqual(await run(probe),before,'collapse must restore anchor');
 const hit={x:600,y:400},expected=await run(`worldPoint({clientX:${hit.x},clientY:${hit.y}})`);
 for(const clickCount of [1,2])for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,button:'left',clickCount,...hit});
 await delay(80);const created=await run("blocks.find(b=>b.id!=='text')");assert(created,'double click creates editable text');assert(Math.abs(created.x-expected.x)<.01&&Math.abs(created.y-expected.y)<.01,'new text uses the pre-expansion mouse location');
 const placed=await run(`(()=>{const r=holders.get(${JSON.stringify(created.id)}).getBoundingClientRect();return {x:r.x,y:r.y};})()`);assert(Math.abs(placed.x-hit.x)<1&&Math.abs(placed.y-hit.y)<1,'new text stays under double click');
 await run("canvas.focus();useCanvas('b')");assert.deepEqual(await run('view'),{x:70,y:90,zoom:1.2},'switching boards must not compensate another board');
 await run("selected=new Set(['other']);applyView();selected.clear();applyView()");assert.deepEqual(await run('view'),{x:70,y:90,zoom:1.2});
 console.log('PASS property anchor: stable row height, repeated text/shape switches, hit coordinates, native double click, unchanged object/history/zoom and independent board views.');clearTimeout(timer);win.destroy();app.exit(0);
 }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}});
