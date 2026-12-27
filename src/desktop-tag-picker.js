const path=require('node:path');
async function createPicker({id,BrowserWindow,screen,getTag,onPreview,onCommit,onCancel,onClose}){
 const {ipcMain,nativeTheme}=require('electron'),channel='desktop-tag-picker';
 const point=screen.getCursorScreenPoint(),area=screen.getDisplayNearestPoint(point).workArea;
 const width=Math.min(340,area.width-16),height=Math.min(700,area.height-16);
 const x=Math.max(area.x+8,Math.min(point.x+4,area.x+area.width-width-8)),y=Math.max(area.y+8,Math.min(point.y+4,area.y+area.height-height-8));
 const win=new BrowserWindow({x,y,width,height,show:false,frame:false,transparent:true,resizable:false,skipTaskbar:true,alwaysOnTop:true,backgroundColor:'#00000000',webPreferences:{preload:path.join(__dirname,'desktop-tag-picker-preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 let previewVersion=0;let queue=Promise.resolve(),closing=false,committed=false,finished;
 async function close(){if(finished)return finished;closing=true;finished=(async()=>{try{await queue.catch(()=>{});if(!committed)await onCancel();}finally{ipcMain.removeHandler(channel);if(!win.isDestroyed())win.destroy();onClose();}})();return finished;}
 ipcMain.handle(channel,(event,op,value)=>{
  if(event.sender!==win.webContents||closing)throw Error('皮肤选框已关闭');
  const version=['preview','commit','cancel'].includes(op)?++previewVersion:previewVersion;
  const task=async()=>{if(op==='preview'&&version!==previewVersion)return;const tag=getTag();if(!tag){setImmediate(()=>close().catch(error=>console.error(error.message)));throw Error('目标便签已关闭');}if(op==='state')return {id,skin:tag.skin,dark:nativeTheme.shouldUseDarkColors};if(op==='preview'){if(!require('./desktop-tag-actions').validSkin(value))throw Error('无效的皮肤');await onPreview(value);return;}if(op==='commit'){if(typeof value?.all!=='boolean'||!require('./desktop-tag-actions').validSkin(value.skin))throw Error('无效的皮肤选择');await onCommit(value.skin,value.all);committed=true;setImmediate(()=>close().catch(error=>console.error('皮肤选框关闭失败：',error.message)));return;}if(op==='cancel'){setImmediate(()=>close().catch(error=>console.error('皮肤预览恢复失败：',error.message)));return;}throw Error('无效的皮肤操作');};
  const result=queue.catch(()=>{}).then(task);queue=result;return result;
 });
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());
 win.on('blur',()=>close().catch(error=>console.error('皮肤预览恢复失败：',error.message)));win.on('close',event=>{if(!closing){event.preventDefault();void close().catch(error=>console.error('皮肤预览恢复失败：',error.message));}});
 try{await win.loadFile(path.join(__dirname,'desktop-tag-picker.html'));win.setAlwaysOnTop(true,'screen-saver');win.show();win.focus();}catch(error){await close();throw error;}
 return {id,close,window:win};
}
module.exports={createPicker};
