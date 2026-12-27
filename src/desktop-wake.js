const path=require('node:path');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
function installDesktopWake({app,onWake,enabled=process.platform==='win32',spawnHelper=spawn}){
  let child,stopped=false,retries=0,restart;const state={ready:false,error:''};
  function start(){
    const executable=path.join(__dirname,'../native/DesktopWake.exe');
    if(!enabled)return;
    if(!fs.existsSync(executable)){state.error='桌面双击组件不存在，快捷键仍可使用。';return;}
    let pending='';
    child=spawnHelper(executable,[String(process.pid)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    child.stdout.on('data',chunk=>{
      if(stopped)return;
      pending+=chunk.toString();const lines=pending.split(/\r?\n/);pending=lines.pop();
      for(const line of lines){
        if(line==='READY'){state.ready=true;state.error='';console.info('ACHE_DESKTOP_WAKE_READY');}
        if(line==='DESKTOP_DOUBLE_CLICK')onWake();
      }
    });
    child.stderr.resume();
    child.stdin?.on('error',()=>{});
    child.on('error',()=>{state.ready=false;state.error='桌面双击组件启动失败，快捷键仍可使用。';});
    child.on('exit',()=>{state.ready=false;if(!stopped&&retries++<3)restart=setTimeout(start,2000);});
  }
  start();
  app.on('before-quit',event=>{if(event?.defaultPrevented)return;stopped=true;clearTimeout(restart);child?.kill();});
  return state;
}
module.exports={installDesktopWake};
