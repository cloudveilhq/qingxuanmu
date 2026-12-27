const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createComposer}=require('../src/desktop-tag-composer');
function setup(){let win;class Window extends EventEmitter{constructor(options){super();win=this;this.options=options;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=()=>{};}async loadFile(){}setBounds(bounds){this.bounds=bounds;}setAlwaysOnTop(){}show(){this.visible=true;}focus(){this.focused=true;}isDestroyed(){return !!this.destroyed;}destroy(){this.destroyed=true;}}const handlers=new Map();return {BrowserWindow:Window,screen:{getCursorScreenPoint:()=>({x:990,y:690}),getDisplayNearestPoint:()=>({workArea:{x:0,y:0,width:1000,height:700}})},ipcMain:{handle:(key,fn)=>handlers.set(key,fn),removeHandler:key=>handlers.delete(key)},handlers,get win(){return win;}};}
test('composer bounds, trusted IPC, commit errors and cancel preserve a usable input session',async()=>{
 const f=setup();let closes=0,fail=true,calls=[];const composer=await createComposer({...f,onCommit:async text=>{calls.push(text);if(fail)throw Error('limit reached');},onClose:()=>closes++}),run=f.handlers.get('desktop-tag-compose');
 assert(f.win.options.x+f.win.options.width<=1000);assert(f.win.options.y+f.win.options.height<=700);
 await assert.rejects(run({sender:{}},'commit','text'),/输入框已关闭/);await assert.rejects(run({sender:f.win.webContents},'commit','  '),/请输入/);
 await assert.rejects(run({sender:f.win.webContents},'commit','first\nsecond'),/limit reached/);assert(!f.win.destroyed);assert.equal(closes,0);
 fail=false;await run({sender:f.win.webContents},'commit','first\nsecond');assert(f.win.destroyed);assert.equal(closes,1);assert.equal(f.handlers.size,0);assert.deepEqual(calls,['first\nsecond','first\nsecond']);await composer.close();assert.equal(closes,1);
});
test('cancel calls no save and restoring focus waits until the input window is destroyed',async()=>{
 const f=setup();let restored=false;await createComposer({...f,onCommit:async()=>assert.fail('cancel cannot create'),onClose:()=>{assert(f.win.destroyed);restored=true;}});await f.handlers.get('desktop-tag-compose')({sender:f.win.webContents},'cancel');assert(restored);
});
test('a pending commit blocks duplicate submit and close until durable creation completes',async()=>{
 const f=setup();let finish,calls=0;const composer=await createComposer({...f,onCommit:()=>{calls++;return new Promise(r=>finish=r);},onClose(){}}),run=f.handlers.get('desktop-tag-compose'),event={sender:f.win.webContents};const pending=run(event,'commit','text');await assert.rejects(run(event,'commit','again'),/正在保存/);await assert.rejects(composer.close(),/正在保存/);assert.equal(calls,1);finish();await pending;assert(f.win.destroyed);
});
test('renderer keeps Shift+Enter and IME, submits Enter and cancels Escape',async()=>{
 const handlers={},calls=[],nodes={};for(const id of ['tag-text','skin-error','skin-confirm','skin-close'])nodes[id]={value:'text',focus(){},addEventListener:(key,fn)=>handlers[key]=fn};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/desktop-tag-composer-ui.js'),'utf8'),{document:{getElementById:id=>nodes[id],addEventListener:(key,fn)=>handlers[key]=fn},window:{tagComposer:{run:async(op,text)=>calls.push({op,text})}}});
 const key=(key,extra={})=>handlers.keydown({key,preventDefault(){},...extra});key('Enter',{shiftKey:true});key('Enter',{isComposing:true});assert.equal(calls.length,0);handlers.compositionstart();key('Enter');assert.equal(calls.length,0);handlers.compositionend();key('Enter');await Promise.resolve();assert.deepEqual(calls,[{op:'commit',text:'text'}]);
});


test('preloading never shows or focuses; opening uses the current cursor and original placement rule',async()=>{
 const f=setup();let captures=0;const input=await createComposer({...f,show:false,onCommit:async()=>{},onClose:()=>captures++});
 assert(!f.win.visible);assert(!f.win.focused);
 f.screen.getCursorScreenPoint=()=>({x:20,y:30});input.open();assert(f.win.visible);assert(f.win.focused);assert.deepEqual(f.win.bounds,{x:24,y:34,width:340,height:230});
 await input.close();assert.equal(captures,1);
});
