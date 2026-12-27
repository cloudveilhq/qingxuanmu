const path=require('node:path'),{execFileSync,execFile}=require('node:child_process');
function createFocusReturn(app){
 const executable=path.join(__dirname,app.isPackaged?'../native/FocusReturn.exe':'../out/native-focus/QingXuanMu.FocusReturn.exe');
 return {
  capture(){const value=execFileSync(executable,['capture',String(process.pid)],{windowsHide:true,encoding:'utf8',timeout:3000}).trim();if(!/^\d+:\d+$/.test(value))throw Error('前台窗口信息无效');return value==='0:0'?null:value;},
  captureAsync(){return new Promise((resolve,reject)=>execFile(executable,['capture',String(process.pid)],{windowsHide:true,encoding:'utf8',timeout:3000},(error,stdout)=>{if(error)return reject(error);const value=stdout.trim();if(!/^\d+:\d+$/.test(value))return reject(Error('前台窗口信息无效'));resolve(value==='0:0'?null:value);}));},
  restore(value){if(!value)return;execFileSync(executable,['restore',...value.split(':')],{windowsHide:true,timeout:3000});}
 };
}
module.exports={createFocusReturn};
