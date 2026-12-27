const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {createWakeMethods}=require('../src/wake-methods'),{createShortcuts}=require('../src/shortcuts'),model=require('../src/shortcut-model');
const read=file=>fs.readFileSync(path.join(__dirname,'../src',file),'utf8');

test('brand stays visible on one flex row and mini hides only its wordmark',()=>{
 const html=read('note.html'),css=read('note-disclosure.css');
 assert.match(html,/<header class="titlebar"><span class="brand"><img[^>]+assets\/branding\/logo.svg[^>]*> <span class="brand-name">轻悬幕<\/span><\/span><nav class="tabs-row"/);
 const hidden=css.match(/([^{}]+)\{ display: none !important; \}/)[1];
 assert(!hidden.includes('.brand'));for(const id of ['tabs','board-new','maximize','close','mini-controls'])assert(hidden.includes('#'+id));
 assert.match(css,/header\.titlebar \{ flex-wrap: nowrap; \}/);
 assert.match(css,/header\.titlebar \.brand \{ display: flex !important; flex: 0 0 auto; min-width: 0; flex-wrap: nowrap; \}/);
 assert.match(css,/@media \(max-width: 420px\)\s*\{\s*header\.titlebar \.brand-name \{ display: none; \}/);
 for(const selector of ['.tabs-row','#canvas-menu']){
  const rule=css.split('header.titlebar '+selector+' {')[1].split('}')[0];
  for(const declaration of ['flex: 0 1 auto','min-width: 0','max-width: 100%','overflow: hidden'])assert(rule.includes(declaration),selector+' '+declaration);
 }
 assert.match(read('note-round2.css'),/\.titlebar \.window-actions\{[^}]*flex:none/);
});

test('shortcut settings contain one desktop toggle without the old group or descriptions',()=>{
 const html=read('settings.html'),panel=html.match(/<section id="shortcut-settings"[^>]*>(.*?)<\/section>/s)[1];
 assert.match(html,/id="shortcuts-tab"[^>]*>快捷键<\/button>/);assert.match(panel,/<h2>快捷键<\/h2>/);
 assert.match(panel,/<label><input id="wake-desktopDoubleClick" type="checkbox" checked>双击桌面唤出<\/label>/);
 assert.equal((panel.match(/type="checkbox"/g)||[]).length,1);
 for(const removed of ['唤出方式','wake-methods','wake-status','wake-bookmarkClick','wake-trayClick','至少保留','其他开关立即生效','双击桌面空白唤出'])assert(!html.includes(removed),removed);
 assert(!read('settings-general.js').includes('bookmarkClick'));assert(!read('settings-general.js').includes('trayClick'));
 for(const file of ['note-guide.js','help-copy.js'])assert(!read(file).includes('「唤出方式」'));
});

class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.textContent='';this.disabled=false;}
 append(...nodes){this.children.push(...nodes);}replaceChildren(){this.children=[];}setAttribute(){}
 querySelectorAll(){return this.children.flatMap(node=>[...(['input','button'].includes(node.tagName)?[node]:[]),...node.querySelectorAll()]);}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function settings(t,legacy){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-settings-wake-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'wake-methods.json'),shortcutFile=path.join(dir,'shortcuts.json');fs.writeFileSync(file,JSON.stringify(legacy));
 const ids=new Map([...read('settings.html').matchAll(/id="([^"]+)"/g)].map(([,id])=>[id,new Element()])),writes=[];
 let preferencesUpdated,shortcutsUpdated;
 const shortcuts=createShortcuts({file:shortcutFile,globalShortcut:{register:()=>true,unregister(){}},actions:{},onChange:state=>shortcutsUpdated?.(state)});
 const wake=createWakeMethods({file,hasShortcut:()=>shortcuts.state().config.global.note,onChange:()=>preferencesUpdated?.()});
 const state=()=>({wakeMethods:wake.get(),startup:true,startupSupported:true});
 const window={ShortcutModel:model,addEventListener(){},canvasSettings:{
  async preferences(action,patch){if(action==='state')return state();writes.push(structuredClone(patch));wake.set(patch.wakeMethods);return state();},
  async shortcuts(action,value){if(action==='save'){wake.ensureShortcut(model.normalize(value).global.note);return shortcuts.save(value);}return shortcuts.state();},
  onPreferencesUpdated:fn=>preferencesUpdated=fn,onShortcutsUpdated:fn=>shortcutsUpdated=fn
 }};
 const document={getElementById:id=>ids.get(id)||null,querySelectorAll:()=>[],createElement:tag=>new Element(tag)};
 const context={window,document,structuredClone};vm.runInNewContext(read('shortcuts-ui.js'),context);vm.runInNewContext(read('settings-general.js'),context);
 return {ids,wake,shortcuts,file,shortcutFile,writes,window};
}

test('desktop checkbox saves immediately, keeps legacy false values and leaves shortcut drafts unapplied',async t=>{
 const f=settings(t,{desktopDoubleClick:false,bookmarkClick:false,trayClick:false});await settle();
 const input=f.ids.get('wake-desktopDoubleClick');assert.equal(input.checked,false);
 input.checked=true;await input.onchange();assert.deepEqual(f.writes,[{wakeMethods:{desktopDoubleClick:true}}]);assert.equal(input.disabled,false);
 assert.deepEqual(JSON.parse(fs.readFileSync(f.file)),{desktopDoubleClick:true,bookmarkClick:false,trayClick:false});
 const fields=f.ids.get('shortcut-fields'),row=id=>fields.children.find(node=>node.children.some(input=>input.id===id));
 await row('shortcut-global-note').children[2].onclick();assert.equal(f.shortcuts.state().config.global.note,'');
 input.checked=false;const before=fs.readFileSync(f.file);await input.onchange();assert.equal(input.checked,true);assert.equal(input.disabled,false);
 assert.match(f.ids.get('shortcuts-status').textContent,/保存未完成：至少保留/);assert.deepEqual(fs.readFileSync(f.file),before);
 f.ids.get('shortcuts-reset').onclick();assert(f.window.shortcutDraftDirty);await f.ids.get('shortcuts-save').onclick();assert.equal(f.shortcuts.state().config.global.note,'Alt+`');
 await row('shortcut-global-desktopTag').children[2].onclick();assert(f.window.shortcutDraftDirty);
 const saved=fs.readFileSync(f.shortcutFile);input.checked=false;await input.onchange();assert.match(f.ids.get('shortcuts-status').textContent,/尚未应用/);assert.equal(f.wake.get().desktopDoubleClick,false);assert.deepEqual(fs.readFileSync(f.shortcutFile),saved);assert.equal(row('shortcut-global-desktopTag').children[1].value,'已停用');
 await row('shortcut-global-note').children[2].onclick();assert.match(f.ids.get('shortcuts-status').textContent,/至少保留/);
 assert.equal(f.shortcuts.state().config.global.note,'Alt+`');assert.deepEqual(fs.readFileSync(f.shortcutFile),saved);
 assert.equal(f.ids.get('shortcut-fields').children.find(row=>row.children.some(node=>node.id==='shortcut-global-note')).children[1].value,'Alt+`');
});

test('desktop checkbox surfaces write failures and restores the saved value',async t=>{
 const f=settings(t,{desktopDoubleClick:true,bookmarkClick:false,trayClick:false});await settle();
 fs.mkdirSync(f.file+'.tmp');const before=fs.readFileSync(f.file),input=f.ids.get('wake-desktopDoubleClick');input.checked=false;await input.onchange();
 assert.equal(input.checked,true);assert.equal(input.disabled,false);assert.match(f.ids.get('shortcuts-status').textContent,/保存未完成/);assert.deepEqual(fs.readFileSync(f.file),before);
});
