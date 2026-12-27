const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const guard=require('./smoke-timeout.cjs');
test('smoke timeout is finite, configurable and rejects invalid values',()=>{
 assert.equal(guard.timeoutMs('1234'),1234);for(const value of ['0','-1','NaN','Infinity','1.5','2147483648',''])assert.throws(()=>guard.timeoutMs(value),/SMOKE_TIMEOUT_MS/);
});
test('every smoke installs the independent watchdog before startup',()=>{
 const files=fs.readdirSync(__dirname).filter(name=>name.endsWith('-smoke.cjs'));
 for(const file of files)assert.match(fs.readFileSync(path.join(__dirname,file),'utf8').split('\n')[0],/smoke-timeout\.cjs.*install\(\)/,file);
});
test('independent watchdog times out blocked Node startup and terminates its child process tree', {timeout:15000}, async t=>{
 const root=path.resolve(__dirname,'../tmp');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,'watchdog-test-'));
 const file=path.join(dir,'blocked.cjs'),helper=path.join(__dirname,'smoke-timeout.cjs');
 fs.writeFileSync(file,`require(${JSON.stringify(helper)}).install();const fs=require('node:fs');const child=require('node:child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{windowsHide:true,stdio:'ignore'});fs.writeFileSync(${JSON.stringify(path.join(dir,'child.pid'))},String(child.pid));while(true){}`);
 const child=spawn(process.execPath,[file],{env:{...process.env,SMOKE_TIMEOUT_MS:'300',CANVAS_DATA_DIR:path.join(dir,'data'),ACHE_TEST_OUTPUT:dir},windowsHide:true,stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
 t.after(()=>{if(child.exitCode===null&&child.signalCode===null)guard.killTree(child.pid);const pidFile=path.join(dir,'child.pid');if(fs.existsSync(pidFile)){const pid=Number(fs.readFileSync(pidFile));try{process.kill(pid,0);guard.killTree(pid);}catch(error){if(error.code!=='ESRCH')throw error;}}fs.rmSync(dir,{recursive:true,force:true});});
 const result=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>resolve({code,signal}));});
 assert.notEqual(result.code,0);assert.match(log,/SMOKE TOTAL TIMEOUT/);assert.match(log,/Evidence:/);assert(fs.readdirSync(dir).some(name=>name.startsWith('timeout-')));
 if(process.platform==='win32'){const pid=Number(fs.readFileSync(path.join(dir,'child.pid')));assert.throws(()=>process.kill(pid,0));}
});
test('normal smoke completion disconnects the watchdog without waiting for its deadline', {timeout:10000},async t=>{
 const root=path.resolve(__dirname,'../tmp');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,'watchdog-success-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'success.cjs');fs.writeFileSync(file,`require(${JSON.stringify(path.join(__dirname,'smoke-timeout.cjs'))}).install();setTimeout(()=>{},20);`);
 const child=spawn(process.execPath,[file],{env:{...process.env,SMOKE_TIMEOUT_MS:'1000',CANVAS_DATA_DIR:path.join(dir,'data'),ACHE_TEST_OUTPUT:dir},windowsHide:true,stdio:['ignore','pipe','pipe']});
 let log='';child.stderr.on('data',b=>log+=b);child.stdout.resume();
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});assert.equal(code,0,log);assert(!log.includes('TIMEOUT'));
});
