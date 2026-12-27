// Coordinate only this window's compositor layers. No desktop capture/window.
const {randomUUID}=require('node:crypto');
function createTransition({win,ipcMain}){
  let pending=null;
  function cancel(){pending?.();if(!win.isDestroyed())win.webContents.send('note-bookmark-transition',{phase:'cancel'});}
  function run(phase,bounds){
    pending?.();if(win.isDestroyed()||!win.isVisible())return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const token=randomUUID(),web=win.webContents;let timer;
      const done=(event,value)=>{if(event.sender===web&&value?.token===token)finish(value.error);};
      function finish(error){clearTimeout(timer);ipcMain.removeListener('note-bookmark-transition-done',done);web.removeListener('destroyed',gone);if(pending===finish)pending=null;if(typeof error==='string')reject(Error(error));else resolve();}
      const gone=()=>finish();
      pending=finish;ipcMain.on('note-bookmark-transition-done',done);web.once('destroyed',gone);
      timer=setTimeout(()=>{finish('书签转换超时');cancel();},1800);
      try{web.send('note-bookmark-transition',{phase,token,...bounds});}catch{finish();cancel();}
    });
  }
  async function blank(){
    let timer;
    try{
      const frame=await Promise.race([win.webContents.capturePage(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('透明交接帧未就绪')),1000);})]);
      if(frame.isEmpty())throw Error('透明交接帧为空，已取消窗口切换');
      const pixels=frame.toBitmap();for(let i=3;i<pixels.length;i+=4)if(pixels[i]!==0)throw Error('画面未完全淡出，已取消窗口切换');
    }finally{clearTimeout(timer);}
  }
  win.once('closed',()=>pending?.());
  return {run,cancel,blank,finish:()=>run('finish')};
}
module.exports={createTransition};
