const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStartup}=require('../src/startup'),{legacyName}=require('../src/data-directory');
function fixture(t,{enabled=true,current,kind='script',failCreate=false,failDelete=false,wrongArgs=false}={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-startup-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const executable=path.join(root,'Program Files','QingXuanMu.exe'),windowsDirectory=path.join(root,'windows'),scriptHost=path.join(windowsDirectory,'System32',kind==='powershell'?'WindowsPowerShell/v1.0/powershell.exe':'wscript.exe');
 let entries=[{name:legacyName,path:kind==='executable'?path.join(path.dirname(executable),'轻悬幕.exe'):scriptHost,args:['old-launcher'],enabled,scope:'user'},{name:'Unrelated',path:scriptHost,args:['other.vbs'],enabled:true,scope:'user'}];
 const writes=[];
 const app={isPackaged:true,getPath:()=>root,getLoginItemSettings:target=>{
  const executable=target.path.match(/^"([^"]+)"|^(\S+)/);
  return {launchItems:entries.filter(entry=>entry.path===(executable[1]||executable[2]))
    .map(entry=>({...entry,args:entry.args.filter(arg=>!arg.startsWith('--'))}))};
 },setLoginItemSettings(value){writes.push(value);if(value.name==='QingXuanMu'&&failCreate)throw Error('create failed');if(value.name===legacyName&&failDelete)return;entries=entries.filter(entry=>entry.name!==value.name);if(value.openAtLogin)entries.push({...value,args:wrongArgs?['another-project']:value.args,enabled:value.enabled,scope:'user'});}};
 const startup=createStartup({app,platform:'win32',executable,windowsDirectory});
 if(current!==undefined)entries.push({name:'QingXuanMu',...startup.options,enabled:current,scope:'user'});
 return {startup,root,app,writes,entries:()=>entries,removeLegacy(){entries=entries.filter(entry=>entry.name!==legacyName);},currentScript(){entries=entries.map(e=>e.name===legacyName?{...e,name:'QingXuanMu'}:e);}};
}
for(const kind of ['script','powershell','executable'])for(const enabled of [true,false])test('migrates '+kind+' preserving enabled='+enabled,t=>{
 const f=fixture(t,{kind,enabled});f.startup.initialize();assert.equal(f.startup.get().enabled,enabled);assert(!f.entries().some(e=>e.name===legacyName));assert(f.entries().some(e=>e.name==='Unrelated'));if(enabled){const e=f.entries().find(e=>e.name==='QingXuanMu');assert.deepEqual(e.args,['--autostart']);assert.equal(e.path,f.startup.options.path);}
});
test('existing disabled current item wins',t=>{const f=fixture(t,{current:false});f.startup.initialize();assert.equal(f.startup.get().enabled,false);});
test('an already disabled direct registration is left alone',t=>{const f=fixture(t,{current:false});f.removeLegacy();f.startup.initialize();assert.deepEqual(f.writes,[]);assert.equal(f.startup.get().enabled,false);});
test('an entry with the wrong positional arguments is not reported as saved',t=>{const f=fixture(t,{wrongArgs:true});f.removeLegacy();assert.throws(()=>f.startup.set(true),/设置未生效/);assert(!fs.existsSync(path.join(f.root,'startup','settings.json')));});
test('first run enables direct startup and an explicit off survives restart',t=>{const f=fixture(t);f.removeLegacy();f.startup.initialize();assert.equal(f.startup.get().enabled,true);f.startup.set(false);f.startup.initialize();assert.equal(f.startup.get().enabled,false);});
test('current named script migrates and old launcher files are removed',t=>{const f=fixture(t);f.currentScript();const folder=path.join(f.root,'startup');fs.mkdirSync(folder);for(const ext of ['ps1','vbs'])fs.writeFileSync(path.join(folder,'QingXuanMu.'+ext),'legacy');f.startup.initialize();assert.equal(f.startup.get().enabled,true);assert(!fs.existsSync(path.join(folder,'QingXuanMu.vbs')));});
test('old removed disabled item stays off using launcher evidence',t=>{const f=fixture(t);f.removeLegacy();fs.mkdirSync(path.join(f.root,'startup'));fs.writeFileSync(path.join(f.root,'startup','QingXuanMu.ps1'),'legacy');f.startup.initialize();assert.equal(f.startup.get().enabled,false);});
test('development directly registers electron plus project and supports clearing',t=>{const f=fixture(t);f.removeLegacy();f.app.isPackaged=false;const startup=createStartup({app:f.app,platform:'win32',project:f.root});assert.deepEqual(startup.options.args,[f.root,'--autostart']);startup.set(true);startup.set(false);assert.equal(startup.get().enabled,false);});
test('creation failure preserves legacy entry and reports error',t=>{const f=fixture(t,{failCreate:true});assert.throws(()=>f.startup.initialize(),/create failed/);assert(f.entries().some(e=>e.name===legacyName));});
test('deletion failure leaves replacement and reports error',t=>{const f=fixture(t,{failDelete:true});assert.throws(()=>f.startup.initialize(),/旧开机启动项删除失败/);assert.equal(f.startup.get().enabled,true);});
