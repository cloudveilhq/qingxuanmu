const {randomUUID}=require('node:crypto');
function requestRendererFlush({win,ipcMain,channel,timeout=6000,purpose='退出',payload={}}){
  if(!win||win.isDestroyed())return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const token=randomUUID(),web=win.webContents;let timer;
    function cleanup(){clearTimeout(timer);ipcMain.removeListener(channel+'-done',done);web.removeListener('destroyed',gone);}
    function gone(){cleanup();reject(new Error('保存时窗口关闭，已取消'+purpose+'。'));}
    function done(event,result){
      if(event.sender!==web||result?.token!==token)return;
      cleanup();if(result.ok)resolve();else reject(new Error(result.error||'保存失败，已取消'+purpose+'。'));
    }
    ipcMain.on(channel+'-done',done);web.once('destroyed',gone);
    timer=setTimeout(()=>{cleanup();reject(new Error('保存超时，已取消'+purpose+'。'));},timeout);
    try{web.send(channel,{...payload,token});}catch(e){cleanup();reject(e);}
  });
}
function installQuitGuard({app,flushAll,onFailure}){
  let approved=false,pending=false;
  app.on('before-quit',event=>{
    if(approved)return;
    event.preventDefault();if(pending)return;pending=true;
    Promise.resolve().then(flushAll).then(()=>{approved=true;app.quit();}).catch(error=>{pending=false;onFailure(error);});
  });
}
module.exports={requestRendererFlush,installQuitGuard};
