const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/note.js'),'utf8');
function fixture(){
 const events={},nodes=new Map(),notice={style:{},setAttribute(){}},classes=new Set(),timers=new Map(),rejections=[];let timerId=0,focused=0,saves=0;
 const context={ready:true,exiting:false,locked:false,drag:null,draft:null,activeId:'c',quickNoteLastId:'quick',quickNoteActive:true,
  blocks:[],newTextEdits:new Map(),holders:new Map(),selected:new Set(),input:null,textSelection:null,past:[],future:[],lastEdit:'',historySelections:new Map(),
  document:{activeElement:null,createElement:()=>notice,body:{append(){},classList:{toggle:(name,value)=>value?classes.add(name):classes.delete(name)}},querySelector:selector=>nodes.get(selector),querySelectorAll:()=>[]},
  window:{noteApi:{onPassthroughPrepare:fn=>events.prepare=fn,onPassthrough:fn=>events.state=fn,onPassthroughFocus:fn=>events.focus=fn},NoteBookmark:{recovering:false}},
  console:{warn:message=>rejections.push(message)},canvas:{focus:()=>focused++},rich:{range:()=>({start:1,end:1}),select(){}},ShortcutModel:require('../src/shortcut-model'),shortcuts:require('../src/shortcut-model').defaults(),
  MindMapModel:{find:(_maps,id)=>id==='mind'},hasTextContent:require('../src/note-model').hasTextContent,
  active:()=>({mindMaps:[]}),syncActive(){},snapshot:()=>JSON.stringify({version:6,canvases:[{id:'c',blocks:context.blocks}]}),applyView(){},
  flush:async()=>saves++,NoteUI:{flush:async()=>{}},setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(source.slice(source.indexOf('function discardNewText('),source.indexOf('function finishNewText(')),context);
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/note-passthrough-ui.js'),'utf8'),context);
 function add(id,text='',fresh=true){const block={id,text,x:0,y:0,width:36},editor={isConnected:true,isContentEditable:true,closest:()=>({classList:{add(){}}}),focus:()=>focused++},holder={remove:()=>editor.isConnected=false,querySelector:()=>editor};context.blocks.push(block);context.holders.set(id,holder);context.selected.add(id);if(fresh)context.newTextEdits.set(id,'c');return editor;}
 return {context,events,nodes,notice,classes,timers,rejections,add,get focused(){return focused;},get saves(){return saves;}};
}
test('preparation discards only fresh empty ordinary text before saving and never resurrects it on exit',async()=>{
 const f=fixture(),c=f.context;c.document.activeElement=f.add('quick');c.input=c.document.activeElement;
 f.add('blank-whitespace',' \n\t');f.add('typed','保留内容');f.add('old-empty','',false);f.add('mind');
 c.lastEdit=c.snapshot();c.past=[c.snapshot()];c.future=[c.snapshot()];c.historySelections.set(c.snapshot(),{id:'quick'});
 await f.events.prepare();assert.deepEqual(c.blocks.map(b=>b.id),['typed','old-empty','mind']);assert(!c.holders.has('quick'));assert.equal(c.input,null);assert(!c.selected.has('quick'));assert(!c.newTextEdits.has('quick'));assert.equal(c.historySelections.size,0);assert.equal(c.quickNoteActive,false);
 assert(!c.lastEdit.includes('quick'));assert.equal(c.past.length,0);assert.equal(c.future.length,0);assert.equal(f.saves,1);
 f.events.state({active:true});f.events.state({active:false});f.events.focus();assert.equal(f.focused,1);assert(!c.holders.has('quick'));assert.equal(f.classes.size,0);
});
test('every preparation blocker names its actual condition and preserves the empty edit until safe',async()=>{
 for(const flag of ['ready','exiting','locked','drag','draft','composing','dialog','recovering']){
  const f=fixture();f.add('quick');const c=f.context;
  if(flag==='ready')c.ready=false;else if(flag==='recovering')c.window.NoteBookmark.recovering=true;
  else if(flag==='composing')f.nodes.set('[data-composing="true"]',{});else if(flag==='dialog')f.nodes.set('dialog[open]',{});else c[flag]=true;
  await assert.rejects(f.events.prepare(),/请先完成当前编辑或窗口操作/);assert.equal(f.rejections.at(-1),'穿透准备被拒绝：'+flag);assert.equal(c.blocks.length,1);assert.equal(f.saves,0);
 }
});
test('settings uses a separate document; completed recovery permits preparation with settings still open',async()=>{
 const f=fixture(),c=f.context;c.settingsDocument={querySelector:()=>({open:true})};
 c.window.NoteBookmark.recovering=true;await assert.rejects(f.events.prepare(),/请先完成/);assert.match(f.rejections.at(-1),/recovering/);
 c.window.NoteBookmark.recovering=false;c.document.activeElement=f.add('quick');await f.events.prepare();assert.equal(c.blocks.length,0);assert.equal(f.saves,1);
});
test('failed switch displays the existing nonmodal popover and later switching and editing still work',async()=>{
 const f=fixture();f.events.state({error:'test failure'});assert.equal(f.notice.className,'popover');assert.equal(f.notice.hidden,false);assert.match(f.notice.textContent,/穿透切换未完成：test failure/);assert.equal(f.classes.size,0);
 await f.events.prepare();f.events.state({active:true});assert(f.classes.has('note-passthrough'));assert.match(f.notice.textContent,/已穿透/);
 f.events.state({active:false});f.events.focus();assert.equal(f.notice.hidden,true);assert.equal(f.focused,1);
});
test('typed editor survives preparation and regains focus on leaving passthrough',async()=>{
 const f=fixture();const editor=f.add('quick','文字');f.context.document.activeElement=editor;
 await f.events.prepare();assert.equal(f.context.blocks[0].text,'文字');f.events.state({active:true});f.events.state({active:false});f.events.focus();assert.equal(f.focused,1);assert.equal(editor.contentEditable,'true');
});
test('save failure propagates and a later prepare can save normally',async()=>{
 const f=fixture();f.context.flush=async()=>{throw Error('disk full');};await assert.rejects(f.events.prepare(),/disk full/);
 f.context.flush=async()=>{};await f.events.prepare();
});
