const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {installQuitGuard,requestRendererFlush}=require('../src/quit-guard');
const {createStartup}=require('../src/startup');
const settle=()=>new Promise(r=>setImmediate(r));
function event(){return {defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};}
test('quit waits for all saves and repeated quit requests do not start duplicate flushes',async()=>{
  const app=new EventEmitter();let quit=0,flush=0,finish;
  app.quit=()=>{quit++;const next=event();app.emit('before-quit',next);assert.equal(next.defaultPrevented,false);};
  installQuitGuard({app,flushAll(){flush++;return new Promise(r=>finish=r);},onFailure(){assert.fail('unexpected failure');}});
  const first=event();app.emit('before-quit',first);app.emit('before-quit',event());await settle();assert.equal(first.defaultPrevented,true);assert.equal(flush,1);assert.equal(quit,0);
  finish();await settle();assert.equal(quit,1);
});
test('a failed save keeps the app open and a later quit retries',async()=>{
  const app=new EventEmitter();let failed=0,quit=0,attempt=0;app.quit=()=>quit++;
  installQuitGuard({app,flushAll(){if(attempt++===0)throw new Error('disk full');},onFailure(){failed++;}});
  app.emit('before-quit',event());await settle();assert.equal(failed,1);assert.equal(quit,0);
  app.emit('before-quit',event());await settle();assert.equal(quit,1);
});
test('exit acknowledgments must match both the owning renderer and request token',async()=>{
  const ipcMain=new EventEmitter(),web=new EventEmitter();let payload;
  web.send=(_channel,data)=>payload=data;
  let done=false;const pending=requestRendererFlush({win:{isDestroyed:()=>false,webContents:web},ipcMain,channel:'save-test'}).then(()=>done=true);
  ipcMain.emit('save-test-done',{sender:{}},{token:payload.token,ok:true});
  ipcMain.emit('save-test-done',{sender:web},{token:'wrong',ok:true});await settle();assert.equal(done,false);
  ipcMain.emit('save-test-done',{sender:web},{token:payload.token,ok:true});await pending;assert.equal(done,true);assert.equal(ipcMain.listenerCount('save-test-done'),0);
});

test('flush timeout, destroyed window and failed acknowledgment use the caller purpose and clean listeners',async()=>{
 for(const purpose of [undefined,'穿透切换'])for(const failure of ['timeout','destroyed','ack']){
  const ipcMain=new EventEmitter(),web=new EventEmitter();let payload;web.send=(_channel,data)=>payload=data;
  const pending=requestRendererFlush({win:{isDestroyed:()=>false,webContents:web},ipcMain,channel:'save-test',timeout:5,purpose});
  const expected=purpose||'退出',check=assert.rejects(pending,error=>{assert.match(error.message,new RegExp('已取消'+expected));if(purpose)assert(!error.message.includes('退出'));return true;});
  if(failure==='destroyed')web.emit('destroyed');if(failure==='ack')ipcMain.emit('save-test-done',{sender:web},{token:payload.token,ok:false});
  await check;assert.equal(ipcMain.listenerCount('save-test-done'),0);assert.equal(web.listenerCount('destroyed'),0);
 }
});
