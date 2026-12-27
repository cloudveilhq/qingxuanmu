require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const data=fs.mkdtempSync(path.join(os.tmpdir(),'canvas-hit-offset-'));app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
class QuietWindow extends BrowserWindow{constructor(o){super({...o,show:false,webPreferences:{...o.webPreferences,offscreen:true}});}show(){}focus(){}}
require('../src/note-store').saveNote(path.join(data,'sticky-note.json'),{version:6,activeId:'c',canvases:[{id:'c',title:'点击定位检查',blocks:[{id:'far',x:5000,y:5000,width:500,text:'远处编辑检查',fontSize:68}],shapes:[],view:{x:0,y:0,zoom:.25}}]});
const delay=ms=>new Promise(r=>setTimeout(r,ms));const timer=setTimeout(()=>app.exit(1),30000);
app.whenReady().then(async()=>{try{const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow:QuietWindow,ipcMain,screen,fontProvider:async()=>[]});const win=service.show();win.setSize(1153,980);const run=s=>win.webContents.executeJavaScript(s);let ready=false;for(let i=0;i<300;i++){if(await run("typeof ready!=='undefined'&&ready&&!locked")){ready=true;break;}await delay(20);}assert(ready);
 const probe="(()=>{const c=canvas.getBoundingClientRect(),w=world.getBoundingClientRect(),p=worldPoint({clientX:500,clientY:600});return {scrollLeft:canvas.scrollLeft,scrollTop:canvas.scrollTop,worldLeft:w.left,worldTop:w.top,canvasLeft:c.left,canvasTop:c.top,view:{...view},hit:p,visibleHit:{x:(500-w.left)/view.zoom,y:(600-w.top)/view.zoom}}})()";
 const before=await run(probe);await run("tool='text';const node=holders.get('far').querySelector('.rich-text');node.contentEditable='true';node.focus();rich.select(node,blocks[0].text.length);applyView()");await delay(100);const after=await run(probe);
 assert.equal(after.scrollLeft,0);assert.equal(after.scrollTop,0);assert.deepEqual(after.view,before.view);assert.deepEqual(after.hit,after.visibleHit);assert.deepEqual(after.hit,before.hit);
 // Also cover an existing scroll offset: all hit calculations follow actual DOM.
 await run("canvas.style.overflow='hidden';canvas.scrollLeft=200;canvas.scrollTop=100");const legacy=await run(probe);assert(legacy.scrollLeft||legacy.scrollTop);assert.deepEqual(legacy.hit,legacy.visibleHit);
 await run("canvas.style.removeProperty('overflow');canvas.scrollLeft=canvas.scrollTop=0;input.contentEditable='false';holders.get('far').classList.remove('editing');canvas.focus()");
 const hit={x:500,y:600};for(const clickCount of [1,2])for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,button:'left',clickCount,...hit});await delay(80);
 const placed=await run("(()=>{const b=blocks.find(b=>b.id!=='far');if(!b)return null;const r=holders.get(b.id).getBoundingClientRect();return {x:r.x,y:r.y};})()");assert(placed);assert(Math.abs(placed.x-hit.x)<1&&Math.abs(placed.y-hit.y)<1,'actual double click places text under cursor');
 console.log('PASS: far text focus at 25% causes no hidden scroll; legacy offsets use actual world origin; real double click stays under cursor.');
 await service.prepareExit();clearTimeout(timer);win.destroy();app.exit(0);
 }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}});
