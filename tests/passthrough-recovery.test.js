const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(t){
 const root=path.join(__dirname,'../tmp');fs.mkdirSync(root,{recursive:true});
 const dir=fs.mkdtempSync(path.join(root,'passthrough-recovery-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const app=new EventEmitter(),ipcMain=new EventEmitter(),ipcRenderer=new EventEmitter(),theme=new EventEmitter(),events=new EventEmitter(),sent=[],native=[],dialogs=[],warnings=[];
 let win,bookmark,api,saves=0;
 app.getPath=()=>dir;ipcMain.handle=()=>{};
 ipcRenderer.send=(channel,value)=>ipcMain.emit(channel,{sender:win.webContents},value);
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/note-preload.js'),'utf8'),{require:()=>({ipcRenderer,contextBridge:{exposeInMainWorld:(_name,value)=>api=value}})});
 const notice={style:{},setAttribute(){}},nodes=new Map(),window={noteApi:api,NoteBookmark:{recovering:false},addEventListener:(name,fn)=>events.on(name,fn),removeEventListener:(name,fn)=>events.removeListener(name,fn)};
 const renderer={window,ready:true,exiting:false,locked:false,drag:null,draft:null,newTextEdits:new Map(),
  document:{activeElement:null,createElement:()=>notice,body:{append(){},classList:{toggle(){}}},querySelector:name=>nodes.get(name),querySelectorAll:()=>[]},
  flush:async()=>saves++,NoteUI:{flush:async()=>{}},console:{warn:message=>warnings.push(message)},setTimeout,clearTimeout,
  ShortcutModel:require('../src/shortcut-model'),shortcuts:require('../src/shortcut-model').defaults()};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/note-passthrough-ui.js'),'utf8'),renderer);
 class Window extends EventEmitter{
  constructor(){super();win=this;this.visible=false;this.focused=false;this.webContents=new EventEmitter();Object.assign(this.webContents,{setWindowOpenHandler(){},send:(channel,value)=>{sent.push([channel,value]);ipcRenderer.emit(channel,{},value);}});}
  isDestroyed(){return false;}isFocused(){return this.focused;}isVisible(){return this.visible;}isMinimized(){return false;}getBounds(){return {x:0,y:0,width:440,height:540};}
  setSkipTaskbar(){}showInactive(){this.visible=true;}setAlwaysOnTop(){}setVisibleOnAllWorkspaces(){}loadFile(){queueMicrotask(()=>this.emit('ready-to-show'));}show(){this.visible=true;}moveTop(){}focus(){this.focused=true;}blur(){this.focused=false;}
  setIgnoreMouseEvents(value){native.push(['ignore',value]);}setFocusable(value){native.push(['focusable',value]);}
 }
 const overrides={'electron':{nativeTheme:theme,nativeImage:{}},'./bookmark-skins':{createSkinManager:()=>({current:{},audio:{}})},'./desktop-tags':{installDesktopTags:()=>({stop(){}})},
  './note-bookmark':{createBookmark:()=>bookmark={compact:false,busy:false,idle:Promise.resolve(),cancel(){},async expand(){const before=this.compact;this.compact=false;await this.expandGate;return before;},normalBounds:()=>win.getBounds()}},'./bookmark-transition':{createTransition:()=>({})}};
 for(const name of ['note-document-export','mindmap-export','note-png'])overrides['./'+name]={createExporter:()=>()=>{}};
 const context={module:{exports:{}},require:name=>overrides[name]||(name.startsWith('.')?require('../src/'+name.slice(2)):require(name)),__dirname:path.join(__dirname,'../src'),setTimeout,clearTimeout,console:{error(){},warn(){}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/sticky-note.js'),'utf8'),context);
 const service=context.module.exports.installStickyNote({app,BrowserWindow:Window,ipcMain,screen:{getPrimaryDisplay:()=>({workArea:{x:0,y:0,width:1920,height:1080}})},
  dialog:{showErrorBox:(...args)=>dialogs.push(args),showMessageBox:(...args)=>{dialogs.push(args);return Promise.resolve();}},clipboard:{},focusReturn:{capture:()=>null,restore(){}}});
 service.show();await settle();bookmark.compact=true;window.NoteBookmark.recovering=true;
 // Use the same rejection path as the registered global shortcut in main.js.
 const trigger=()=>service.togglePassthrough().catch(error=>service.reportPassthroughError(error));
 return {service,trigger,bookmark,renderer,nodes,notice,native,dialogs,sent,events,warnings,get saves(){return saves;},restore(){window.NoteBookmark.recovering=false;events.emit('note-focus-restored');}};
}

test('compact shortcut waits for real recovery and ignores repeats throughout reveal and preparation',async t=>{
 const f=await fixture(t);let reveal;f.bookmark.expandGate=new Promise(resolve=>reveal=resolve);
 const pending=f.trigger();await f.trigger();await settle();assert.equal(f.bookmark.compact,false);
 assert.equal(f.sent.filter(([name])=>name==='note-passthrough-prepare').length,0);
 reveal();await settle();await f.trigger();
 assert.equal(f.events.listenerCount('note-focus-restored'),1);assert.equal(f.saves,0);assert.equal(f.native.length,0);
 f.events.emit('note-focus-restored');await settle();assert(!f.service.passthroughActive,'an event while recovering is still true is insufficient');
 f.restore();await pending;
 assert(f.service.passthroughActive);assert.equal(f.saves,1);assert.equal(f.events.listenerCount('note-focus-restored'),0);
 assert.equal(f.sent.filter(([name])=>name==='note-passthrough-prepare').length,1);
 assert.equal(f.native.filter(([name,value])=>name==='ignore'&&value).length,1);assert.equal(f.dialogs.length,0);
 assert.equal(f.sent.filter(([,value])=>value?.error).length,0);
});

test('permanent recovery fails at three seconds, reports once without a modal, and releases busy',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const f=await fixture(t);
 const pending=f.trigger();await settle();await f.trigger();t.mock.timers.tick(2999);await settle();
 assert.equal(f.sent.filter(([,value])=>value?.error).length,0);assert.equal(f.native.length,0);
 t.mock.timers.tick(1);await pending;
 assert(!f.service.passthroughActive);assert.equal(f.saves,0);assert.equal(f.native.length,0);assert.equal(f.events.listenerCount('note-focus-restored'),0);
 assert.equal(f.sent.filter(([,value])=>value?.error).length,1);assert.match(f.notice.textContent,/穿透切换未完成：书签展开恢复超时/);assert.equal(f.dialogs.length,0);
 f.restore();t.mock.timers.tick(3000);await settle();assert.equal(f.sent.filter(([,value])=>value?.error).length,1);
 await f.trigger();assert(f.service.passthroughActive);assert.equal(f.saves,1);
});

test('real editing blockers reject immediately during reveal recovery with a single nonmodal notice',async t=>{
 for(const flag of ['exiting','locked','drag','draft','composing','dialog']){
  await t.test(flag,async t=>{
   const f=await fixture(t);
   if(flag==='composing')f.nodes.set('[data-composing="true"]',{});else if(flag==='dialog')f.nodes.set('dialog[open]',{});else f.renderer[flag]=true;
   await f.trigger();assert(!f.service.passthroughActive);assert.equal(f.native.length,0);assert.equal(f.saves,0);assert.equal(f.events.listenerCount('note-focus-restored'),0);
   assert.equal(f.sent.filter(([,value])=>value?.error).length,1);assert.match(f.notice.textContent,/请先完成当前编辑或窗口操作/);assert.equal(f.dialogs.length,0);assert(f.warnings[0].includes(flag));
  });
 }
});

test('preparation rechecks editing blockers after recovery settles',async t=>{
 const f=await fixture(t),pending=f.trigger();await settle();f.nodes.set('dialog[open]',{});f.restore();await pending;
 assert(!f.service.passthroughActive);assert.equal(f.saves,0);assert.equal(f.native.length,0);assert.equal(f.dialogs.length,0);assert.match(f.notice.textContent,/请先完成当前编辑或窗口操作/);
});
