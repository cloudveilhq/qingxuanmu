const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createShortcuts}=require('../src/shortcuts'),{createPassthrough}=require('../src/note-passthrough');
function fixture(t,prepare=async()=>{}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-passthrough-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const calls=[],keys=new Map(),win={};for(const name of ['setIgnoreMouseEvents','setFocusable','setSkipTaskbar','setAlwaysOnTop','setVisibleOnAllWorkspaces','moveTop','blur','show','focus'])win[name]=(...args)=>calls.push([name,...args]);win.isFocused=()=>true;win.webContents={send:(...args)=>calls.push(['send',...args])};
 const mode=createPassthrough({win,prepare,restoreFocus:()=>calls.push(['restore'])}),shortcuts=createShortcuts({file:path.join(dir,'shortcuts.json'),globalShortcut:{register:(key,fn)=>{keys.set(key,fn);return true;},unregister:key=>keys.delete(key)},actions:{passthrough:()=>mode.toggle()}});t.after(()=>shortcuts.dispose());
 return {dir,calls,keys,win,mode,shortcuts};
}
test('global shortcut switches native input, restores foreground and returns to editing',async t=>{
 const f=fixture(t);assert.equal(f.mode.active,false);await f.keys.get('Control+Alt+`')();assert(f.mode.active);
 assert.deepEqual(f.calls.find(c=>c[0]==='setIgnoreMouseEvents'),['setIgnoreMouseEvents',true,{forward:true}]);assert(f.calls.find(c=>c[0]==='setFocusable'&&c[1]===false));assert(f.calls.find(c=>c[0]==='restore'));
 await f.keys.get('Control+Alt+`')();assert(!f.mode.active);assert(f.calls.find(c=>c[0]==='setIgnoreMouseEvents'&&c[1]===false));assert(f.calls.find(c=>c[0]==='focus'));assert(f.calls.find(c=>c[1]==='note-passthrough-focus'));
 const next=f.shortcuts.state().config;next.global.passthrough='Control+Alt+F18';f.shortcuts.save(next);assert(!f.keys.has('Control+Alt+`'));await f.keys.get('Control+Alt+F18')();assert(f.mode.active);next.global.passthrough='';f.shortcuts.save(next);assert(!f.keys.has('Control+Alt+F18'));assert(f.mode.exit());assert(!f.mode.active);
});
test('restarting with saved shortcuts always begins interactive and never saves input mode',async t=>{
 const f=fixture(t);f.shortcuts.save(f.shortcuts.state().config);await f.mode.toggle();assert(f.mode.active);
 const before=fs.readFileSync(path.join(f.dir,'shortcuts.json'),'utf8'),restarted=createPassthrough({win:f.win,prepare:async()=>{},restoreFocus:()=>{}});assert.equal(restarted.active,false);assert(!before.includes('"active"'));assert.deepEqual(fs.readdirSync(f.dir),['shortcuts.json']);
});
test('failed preparation keeps window interactive; duplicate pending switches do not enter twice',async t=>{
 const failed=fixture(t,async()=>{throw Error('save failed');});await assert.rejects(failed.mode.toggle(),/save failed/);assert(!failed.mode.active);assert.equal(failed.calls.length,0);
 let release;const pending=fixture(t,()=>new Promise(r=>release=r));const job=pending.mode.toggle();await pending.mode.toggle();assert(pending.mode.busy);release();await job;assert.equal(pending.calls.filter(c=>c[0]==='setIgnoreMouseEvents').length,1);
});
test('native focusability failure rolls mouse input back; focus restore failure remains recoverable',async t=>{
 const f=fixture(t);f.win.setFocusable=()=>{throw Error('native failed');};await assert.rejects(f.mode.toggle(),/native failed/);assert(!f.mode.active);assert.deepEqual(f.calls.at(-1),['setIgnoreMouseEvents',false]);
 const g=fixture(t),mode=createPassthrough({win:g.win,prepare:async()=>{},restoreFocus:()=>{throw Error('restore failed');}});await assert.rejects(mode.toggle(),/restore failed/);assert(mode.active);mode.exit();assert(!mode.active);
});
