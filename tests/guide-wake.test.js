const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {createGuideStore}=require('../src/note-guide-store'),{createWakeMethods}=require('../src/wake-methods');
function folder(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-guide-wake-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('guide appears only on first run, completion and legacy seen records survive restart',t=>{
 const file=path.join(folder(t),'guide.json'),store=createGuideStore(file);assert.deepEqual(store.load(),{started:false,completed:false});
 store.save({started:true,completed:false});assert.equal(createGuideStore(file).load().started,true);store.save({started:true,completed:true});assert.equal(createGuideStore(file).load().completed,true);
 for(const raw of [{skipAll:true},{seen:{s1:true}},{seen:{t2:true}}]){fs.writeFileSync(file,JSON.stringify(raw));assert.equal(store.load().started,true);}
 fs.writeFileSync(file,'broken');assert.throws(()=>store.load());assert.equal(fs.readFileSync(file,'utf8'),'broken');
});
test('wake methods default on, persist, and reject disabling the final entry from either side',t=>{
 const file=path.join(folder(t),'wake.json');let key='Alt+`',updates=0;const store=createWakeMethods({file,hasShortcut:()=>key,onChange:()=>updates++});
 assert.deepEqual(store.get(),{desktopDoubleClick:true,bookmarkClick:true,trayClick:true});store.set({desktopDoubleClick:false,bookmarkClick:false,trayClick:false});assert.equal(updates,1);
 assert.throws(()=>store.ensureShortcut(''),/至少保留/);store.ensureShortcut('Control+Alt+F5');store.set({desktopDoubleClick:true});key='';store.ensureShortcut(key);
 const before=fs.readFileSync(file);assert.throws(()=>store.set({desktopDoubleClick:false}),/至少保留/);assert.deepEqual(fs.readFileSync(file),before);assert.equal(store.get().desktopDoubleClick,true);
 assert.deepEqual(createWakeMethods({file,hasShortcut:()=>key}).get(),store.get());assert.throws(()=>store.set({desktopDoubleClick:'false'}),/不正确/);
 fs.mkdirSync(file+'.tmp');assert.throws(()=>store.set({bookmarkClick:true}));assert.equal(store.get().bookmarkClick,false);assert.deepEqual(fs.readFileSync(file),before);
});
test('legacy bookmark and tray values survive reads and desktop-only writes without migration',t=>{
 const file=path.join(folder(t),'wake.json');
 for(const bookmarkClick of [true,false])for(const trayClick of [true,false]){
  const raw=JSON.stringify({desktopDoubleClick:false,bookmarkClick,trayClick});fs.writeFileSync(file,raw);
  const store=createWakeMethods({file,hasShortcut:()=>''});assert.deepEqual(store.get(),JSON.parse(raw));assert.equal(fs.readFileSync(file,'utf8'),raw);
  assert.throws(()=>store.ensureShortcut(''),/至少保留/);
  store.set({desktopDoubleClick:true});assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),{desktopDoubleClick:true,bookmarkClick,trayClick});
  const before=fs.readFileSync(file);assert.throws(()=>store.set({desktopDoubleClick:false}),/至少保留/);assert.deepEqual(fs.readFileSync(file),before);
 }
 fs.writeFileSync(file,JSON.stringify({bookmarkClick:false,trayClick:false}));assert.deepEqual(createWakeMethods({file,hasShortcut:()=>''}).get(),{desktopDoubleClick:true,bookmarkClick:false,trayClick:false});
});
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.hidden=false;this.textContent='';}
 append(...nodes){this.children.push(...nodes);}replaceChildren(){this.children=[];}setAttribute(){}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('three-step guide reads custom keys, shares startup, skips and replays without old tool/close tips',async t=>{
 const store=createGuideStore(path.join(folder(t),'guide.json'));let enabled=true,startupWrites=0,config={global:{note:'Control+Alt+F7'}};
 function render(){const body=new Element('body'),window={noteApi:{guideLoad:async()=>store.load(),guideSave:async value=>store.save(value),shortcuts:async()=>config,guideStartup:async(action,value)=>{if(action==='set'){enabled=value;startupWrites++;}return {enabled,supported:true};}}},status={textContent:''};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/note-guide.js'),'utf8'),{window,document:{body,createElement:tag=>new Element(tag),createTextNode:text=>({textContent:text})},ShortcutModel:require('../src/shortcut-model'),status});return {card:body.children[0],window,status};}
 const f=render();await settle();assert(!f.card.hidden);assert.match(f.card.children[1].textContent,/Ctrl\+Alt\+F7/);assert(f.card.children[2].children[0].checked);
 const option=f.card.children[2].children[0];option.checked=false;await option.onchange();assert.equal(enabled,false);assert.equal(startupWrites,1);
 f.card.children.at(-1).children[1].onclick();assert.equal(f.card.children[1].textContent,'鼠标党：双击桌面空白处也能叫我');f.card.children.at(-1).children[1].onclick();assert.equal(f.card.children[1].textContent,'顶部这个书签点一下就能展开');
 f.card.children.at(-1).children[0].onclick();await settle();assert(f.card.hidden);const restarted=render();await settle();assert(restarted.card.hidden);
 config={global:{note:''}};restarted.window.NoteGuide.replay();await settle();assert(!restarted.card.hidden);assert.match(restarted.card.children[1].textContent,/已停用.*设置的「快捷键」/);assert.equal(restarted.card.children[2].children[0].checked,false);
 restarted.card.hidden=true;restarted.window.NoteGuide.onTool('polygon');assert.equal(restarted.window.NoteGuide.interceptClose(()=>assert.fail()),false);assert(restarted.card.hidden);
});
test('guide read/write failures surface and never overwrite damaged existing records',async t=>{
 const file=path.join(folder(t),'guide.json'),store=createGuideStore(file);fs.writeFileSync(file,'invalid');const body=new Element('body'),status={textContent:''},window={noteApi:{guideLoad:async()=>store.load(),guideSave:async value=>store.save(value),shortcuts:async()=>({global:{note:'Alt+`'}}),guideStartup:async()=>({enabled:true,supported:true})}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/note-guide.js'),'utf8'),{window,document:{body,createElement:tag=>new Element(tag)},status,ShortcutModel:require('../src/shortcut-model')});await settle();assert(body.children[0].hidden);assert.match(status.textContent,/引导未完成/);assert.equal(fs.readFileSync(file,'utf8'),'invalid');
});
