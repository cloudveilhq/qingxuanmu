const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{EventEmitter}=require('node:events');
test('main process applies wake switches immediately, protects the last entry, and shares guide startup',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-main-wake-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const app=new EventEmitter(),theme=new EventEmitter(),ipcMain=new EventEmitter(),handlers=new Map(),keys=new Map(),windows=[],calls={toggle:0,shortcut:0};let wake,login=true,tray;
 Object.assign(app,{setName(){},getPath:()=>dir,setPath(){},disableHardwareAcceleration(){},requestSingleInstanceLock:()=>true,whenReady:()=>Promise.resolve(),quit(){},isPackaged:false});ipcMain.handle=(key,fn)=>handlers.set(key,fn);
 class Window extends EventEmitter{constructor(){super();windows.push(this);this.webContents=new EventEmitter();Object.assign(this.webContents,{executeJavaScript:async()=>({unit:'px',closeAction:'bookmark'}),send(){},setWindowOpenHandler(){}});}isDestroyed(){return false;}setMenu(){}setAlwaysOnTop(){}loadFile(){}isFocused(){return true;}isMinimized(){return false;}show(){}moveTop(){}focus(){}}
 Window.getAllWindows=()=>windows;
 class Tray{constructor(){tray=this;this.events={};}setToolTip(){}setContextMenu(menu){this.menu=menu;}on(key,fn){this.events[key]=fn;}destroy(){}}
 const notices=[];let switchFails=true;
 const owner=new Window(),canvas={show(){},autostart(){},noteWindow:()=>owner,updateShortcuts(){},toggle:()=>calls.toggle++,shortcutToggle:()=>calls.shortcut++,async togglePassthrough(){if(switchFails)throw Error('test prepare rejected');},reportPassthroughError:error=>notices.push(error.message),desktopTags:async()=>({enabled:true}),get passthroughActive(){return false;}};
 const electron={app,BrowserWindow:Window,ipcMain,screen:{},Menu:{setApplicationMenu(){},buildFromTemplate:items=>items},Tray,nativeImage:{createFromPath:()=>({addRepresentation(){}})},globalShortcut:{register:(key,fn)=>{keys.set(key,fn);return true;},unregister:key=>keys.delete(key)},dialog:{showErrorBox:(...args)=>assert.fail(args.join(':'))},nativeTheme:theme};
 const overrides={'electron':electron,'./data-directory':{dataPaths:()=>({target:dir}),migrateDataDirectory(){}},'./quit-guard':{installQuitGuard(){}},'./sticky-note':{installStickyNote:()=>canvas},'./startup':{createStartup:()=>({initialize(){},get:()=>({supported:true,enabled:login}),set:value=>({supported:true,enabled:login=value})})},'./desktop-wake':{installDesktopWake:options=>{wake=options.onWake;return {ready:true};}}};
 const source=fs.readFileSync(path.join(__dirname,'../src/main.js'),'utf8');vm.runInNewContext(source,{require:name=>overrides[name]||(name.startsWith('.')?require('../src/'+name.slice(2)):require(name)),__dirname:path.join(__dirname,'../src'),process:{env:{CANVAS_DATA_DIR:dir},argv:[]},console:{info(){},warn(){}},setTimeout,clearTimeout});
 await new Promise(resolve=>setImmediate(resolve));tray.menu.find(item=>item.label==='设置').click();const settings=windows.at(-1),event={sender:settings.webContents},preferences=handlers.get('preferences-control'),shortcuts=handlers.get('shortcuts-control');
 // Settings stays open: failures use the canvas notice and subsequent shortcuts run.
 await keys.get('Control+Alt+`')();assert.deepEqual(notices,['test prepare rejected']);
 keys.get('Alt+`')();assert.equal(calls.shortcut,1);switchFails=false;await keys.get('Control+Alt+`')();assert.equal(notices.length,1);
 assert.equal(tray.menu.find(item=>item.label==='退出穿透').enabled,false);
 wake();tray.events.click();assert.equal(calls.toggle,2);
 await preferences(event,'set',{wakeMethods:{desktopDoubleClick:false,trayClick:false,bookmarkClick:false}});wake();tray.events.click();assert.equal(calls.toggle,2);
 let config=shortcuts(event,'state').config;config.global.note='';assert.throws(()=>shortcuts(event,'save',config),/至少保留/);assert(keys.has('Alt+`'));
 await preferences(event,'set',{wakeMethods:{desktopDoubleClick:true}});shortcuts(event,'save',config);assert(!keys.has('Alt+`'));
 const wakeBefore=fs.readFileSync(path.join(dir,'wake-methods.json')),shortcutBefore=fs.readFileSync(path.join(dir,'shortcuts.json'));
 await assert.rejects(preferences(event,'set',{wakeMethods:{desktopDoubleClick:false}}),/至少保留/);assert.deepEqual(fs.readFileSync(path.join(dir,'wake-methods.json')),wakeBefore);assert.deepEqual(fs.readFileSync(path.join(dir,'shortcuts.json')),shortcutBefore);
 wake();assert.equal(calls.toggle,3);assert.deepEqual(JSON.parse(wakeBefore),{desktopDoubleClick:true,bookmarkClick:false,trayClick:false});
 await preferences(event,'set',{wakeMethods:{trayClick:true}});tray.events.click();assert.equal(calls.toggle,4);
 const guideStartup=handlers.get('note-guide-startup');assert.throws(()=>guideStartup({sender:{}},'set',false),/无效/);guideStartup({sender:owner.webContents},'set',false);assert.equal((await preferences(event,'state')).startup,false);await preferences(event,'set',{startup:true});assert.equal(guideStartup({sender:owner.webContents},'get').enabled,true);
 assert.throws(()=>handlers.get('note-guide')({sender:{}},'save',{started:true,completed:true}),/无效/);
});
