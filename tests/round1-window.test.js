const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t){
 const root=path.resolve(__dirname,'../tmp');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,'round1-window-'));
 const app=new EventEmitter(),ipcMain=new EventEmitter(),theme=new EventEmitter(),screen=new EventEmitter(),handlers=new Map(),calls=[],sent=[];let win,emptyFrame=false,captureGate=null;
 const display={bounds:{x:0,y:0,width:1920,height:1080},workArea:{x:0,y:0,width:1920,height:1040}};
 Object.assign(screen,{getPrimaryDisplay:()=>display,getDisplayMatching:()=>display,getDisplayNearestPoint:()=>display,getCursorScreenPoint:()=>({x:100,y:0})});
 app.getPath=()=>dir;ipcMain.handle=(name,fn)=>handlers.set(name,fn);
 class Window extends EventEmitter{
  constructor(options){super();win=this;this.bounds={x:options.x,y:options.y,width:options.width,height:options.height};this.visible=false;this.focused=false;this.focusable=options.focusable;this.minimizable=true;this.webContents=new EventEmitter();Object.assign(this.webContents,{setWindowOpenHandler(){},send:(name,value)=>{sent.push([name,value]);if(['note-bookmark-prepare','note-passthrough-prepare'].includes(name))queueMicrotask(()=>ipcMain.emit(name+'-done',{sender:this.webContents},{token:value.token,ok:true}));},capturePage:async()=>{calls.push('capture');if(captureGate)await captureGate;return {isEmpty:()=>emptyFrame};}});}
  isDestroyed(){return !!this.dead;}isVisible(){return this.visible;}isFocused(){return this.focused;}isMinimized(){return false;}isMaximized(){return false;}getBounds(){return {...this.bounds};}
  setBounds(b){this.bounds={...b};}setMinimumSize(){}setResizable(){}setShape(){}setMinimizable(value){this.minimizable=value;}setFocusable(value){this.focusable=value;}setSkipTaskbar(value){this.skipTaskbar=value;}
  setAlwaysOnTop(){calls.push('top');}setVisibleOnAllWorkspaces(){}setIgnoreMouseEvents(){}loadFile(){queueMicrotask(()=>this.emit('ready-to-show'));}
  show(){this.visible=true;calls.push('show');}showInactive(){this.visible=true;calls.push('showInactive');this.emit('show');}moveTop(){calls.push('raise');}focus(){this.focused=true;calls.push('focus');}blur(){this.focused=false;this.emit('blur');}destroy(){this.dead=true;this.emit('closed');}
 }
 const skin={id:'fixture',size:{width:73,height:140},layers:[{}],regions:[{x:0,y:0,width:73,height:140}]};
 const overrides={'electron':{nativeImage:{},nativeTheme:theme},'./bookmark-skins':{createSkinManager:()=>({current:skin,audio:{}})},'./desktop-tags':{installDesktopTags:()=>({stop(){}})},'./bookmark-transition':{createTransition:()=>null}};
 for(const name of ['note-document-export','mindmap-export','note-png'])overrides['./'+name]={createExporter:()=>()=>{}};
 const errors=[],context={module:{exports:{}},require:name=>overrides[name]||(name.startsWith('.')?require('../src/'+name.slice(2)):require(name)),__dirname:path.resolve(__dirname,'../src'),setTimeout,clearTimeout,console:{error:(...value)=>errors.push(value),warn(){}}};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../src/sticky-note.js'),'utf8'),context);
 const service=context.module.exports.installStickyNote({app,BrowserWindow:Window,ipcMain,screen,dialog:{showErrorBox:()=>assert.fail('unexpected focus error')},clipboard:{},focusReturn:{capture:()=>null,restore(){calls.push('restoreFocus');}}});
 t.after(()=>{win?.destroy();fs.rmSync(dir,{recursive:true,force:true});});
 const acknowledge=ok=>{const [,value]=sent.find(([name])=>name==='note-bookmark-ready');ipcMain.emit('note-bookmark-ready-done',{sender:win.webContents},{token:value.token,ok,error:ok?undefined:'skin decode failed'});};
 return {service,calls,sent,errors,handlers,acknowledge,screen,get win(){return win;},set emptyFrame(value){emptyFrame=value;},set captureGate(value){captureGate=value;}};
}
test('autostart waits for renderer skin readiness and a nonempty surface before nonactivating display',async t=>{
 const f=fixture(t);f.service.autostart();await settle();assert(!f.win.isVisible());assert.equal(f.win.focusable,false);assert.equal(f.win.minimizable,false);assert.equal(f.win.skipTaskbar,true);assert.deepEqual(f.calls, ['top']);
 f.acknowledge(true);await f.service.whenRevealed;assert.deepEqual(f.calls,['top','capture','showInactive','top']);assert(!f.win.isFocused());assert.equal(f.win.getBounds().width,73);
 // Ordinary desktop typing/idle polling must not repeatedly raise the ornament.
 const before=f.calls.length;for(let i=0;i<20;i++)f.win.emit('blur');assert.equal(f.calls.length,before);
});
test('autostart decode failure is reported, retains its compact window, and never exposes a bad surface',async t=>{
 const f=fixture(t);f.service.autostart();await settle();f.acknowledge(false);await assert.rejects(f.service.whenRevealed,/skin decode failed/);assert(!f.win.isVisible());assert(!f.calls.includes('capture'));assert.equal(f.errors.length,1);assert(f.sent.some(([,value])=>value.error==='skin decode failed'));
});
test('empty initial capture fails explicitly and a later wake can recover the retained window',async t=>{
 const f=fixture(t);f.emptyFrame=true;f.service.autostart();await settle();f.acknowledge(true);await assert.rejects(f.service.whenRevealed,/首次绘制为空/);assert(!f.win.isVisible());
 f.service.show();await f.service.whenRevealed;assert(f.win.isVisible());assert(f.win.isFocused());assert.equal(f.win.skipTaskbar,true);assert.equal(f.win.getBounds().width,440);
});
test('a stalled first surface has a bounded timeout and never later shows a stale bookmark',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const f=fixture(t);let release;f.captureGate=new Promise(resolve=>release=resolve);f.service.autostart();await settle();f.acknowledge(true);await settle();t.mock.timers.tick(6000);await assert.rejects(f.service.whenRevealed,/首次绘制超时/);release();await settle();assert(!f.win.isVisible());assert(!f.calls.includes('showInactive'));
});
test('a newer wake supersedes a delayed startup paint without re-exposing the old compact surface',async t=>{
 const f=fixture(t);let release;f.captureGate=new Promise(resolve=>release=resolve);f.service.autostart();await settle();f.acknowledge(true);await settle();const initial=f.service.whenRevealed;f.service.show();await f.service.whenRevealed;assert(f.win.isFocused());release();await initial;assert.equal(f.calls.filter(call=>call==='showInactive').length,0);assert.equal(f.win.getBounds().width,440);
});
test('bookmark pointer click expands before desktop activation; passthrough wake never activates first',async t=>{
 const f=fixture(t);f.service.autostart();await settle();f.acknowledge(true);await f.service.whenRevealed;
 const owner={sender:f.win.webContents},drag=f.handlers.get('note-window-drag');f.screen.getCursorScreenPoint=()=>({x:f.win.getBounds().x+30,y:20});assert((await drag(owner,'start','bookmark',{x:30,y:20})).accepted);await drag(owner,'end');assert(f.win.isFocused());assert(f.win.focusable);assert.equal(f.win.skipTaskbar,true);
 await drag(owner,'collapse');f.win.focused=false;f.calls.length=0;await f.service.togglePassthrough();assert(f.service.passthroughActive);assert(!f.calls.includes('focus'));assert(!f.calls.includes('show'));assert(f.calls.includes('showInactive'));
});
