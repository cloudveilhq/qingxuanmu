const path=require('node:path');
async function createComposer({BrowserWindow,screen,onCommit,onClose,show=true,ipcMain=require('electron').ipcMain}){
 const channel='desktop-tag-compose',point=screen.getCursorScreenPoint(),area=screen.getDisplayNearestPoint(point).workArea;
 const width=Math.min(340,area.width-16),height=Math.min(230,area.height-16);
 const win=new BrowserWindow({x:Math.max(area.x+8,Math.min(point.x+4,area.x+area.width-width-8)),y:Math.max(area.y+8,Math.min(point.y+4,area.y+area.height-height-8)),width,height,show:false,frame:false,transparent:true,resizable:false,skipTaskbar:true,alwaysOnTop:true,webPreferences:{preload:path.join(__dirname,'desktop-tag-composer-preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 let busy=false,closed=false;
 function open(){const point=screen.getCursorScreenPoint(),area=screen.getDisplayNearestPoint(point).workArea,width=Math.min(340,area.width-16),height=Math.min(230,area.height-16);win.setBounds({x:Math.max(area.x+8,Math.min(point.x+4,area.x+area.width-width-8)),y:Math.max(area.y+8,Math.min(point.y+4,area.y+area.height-height-8)),width,height});win.setAlwaysOnTop(true,'screen-saver');win.show();win.focus();}
 async function close(){if(busy)throw Error('正在保存便签，请稍候');if(closed)return;closed=true;ipcMain.removeHandler(channel);if(!win.isDestroyed())win.destroy();onClose();}
 ipcMain.handle(channel,async(event,op,text)=>{
  if(event.sender!==win.webContents||closed)throw Error('输入框已关闭');
  if(op==='cancel')return close();
  if(op!=='commit'||typeof text!=='string'||!text.trim()||text.length>20000)throw Error('请输入1至20000字的便签内容');
  if(busy)throw Error('正在保存便签，请稍候');busy=true;
  try{await onCommit(text);}catch(error){busy=false;throw error;}
  busy=false;await close();
 });
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());
 win.on('close',event=>{event.preventDefault();close().catch(error=>console.error(error.message));});
 try{await win.loadFile(path.join(__dirname,'desktop-tag-composer.html'));if(show)open();}
 catch(error){await close();throw error;}
 return {window:win,close,open};
}
module.exports={createComposer};
