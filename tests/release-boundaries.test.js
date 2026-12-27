const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
test('development, packaged and explicit data paths stay separate',t=>{
 const code=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
 const project=fs.mkdtempSync(path.join(os.tmpdir(),'release-paths-'));t.after(()=>fs.rmSync(project,{recursive:true,force:true}));
 const appData=path.join(project,'appdata');
 for(const [packaged,explicit,expected] of [[false,undefined,path.join(project,'qingxuanmu-data')],[true,undefined,path.join(appData,'QingXuanMu')],[true,path.join(project,'explicit'),path.join(project,'explicit')]]){
  let userData;const app={isPackaged:packaged,setName(){},setPath(name,value){if(name==='userData'){assert(fs.existsSync(value));userData=value;}},getPath(name){assert.equal(name,'appData');return appData;},disableHardwareAcceleration(){},requestSingleInstanceLock:()=>false,exit(){}};
  vm.runInNewContext(code,{require:name=>name==='electron'?{app}:name==='./data-directory'?require('../src/data-directory'):require(name),process:{env:{CANVAS_DATA_DIR:explicit}},__dirname:path.join(project,'src')});assert.equal(userData,expected);
 }
});
test('damaged UI settings preserve evidence before explicit fallback; I/O errors propagate',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'release-ui-')),file=path.join(dir,'note-ui.json'),store=require('../src/note-ui-store');let recovery;
 assert.equal(store.load(file),null);fs.writeFileSync(file,'{"broken":');const result=store.load(file,value=>recovery=value);assert.equal(result.version,1);assert.equal(fs.readFileSync(file,'utf8'),'{"broken":');assert.equal(fs.readFileSync(recovery.backup,'utf8'),'{"broken":');assert(recovery.error instanceof SyntaxError);
 assert.throws(()=>store.load(dir),{code:'EISDIR'});
});
