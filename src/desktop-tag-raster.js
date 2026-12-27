// The very same Chromium/SVG/text snapshot renderer used by PNG export.
const path=require('node:path'),crypto=require('node:crypto'),{plan}=require('./note-png-plan');
async function renderTag(BrowserWindow,data,appearance='decorative',limits={maxWidth:320,maxHeight:420}){
 if(Buffer.byteLength(JSON.stringify(data))>8*1024*1024)throw Error('所选内容超过8MB限制');const layout=data.text?plan(data,{range:'all',scale:1,background:'transparent'}):null;
 if(layout&&data.canvas.shapes.length&&(layout.width>1024||layout.height>1024))throw Error('所选内容范围超过1024×1024，请减少所选范围；原对象保留');
 const imageScale=limits.imageScale===1?1:2;let width=320,height=280;
 let win,timer;try{win=new BrowserWindow({width,height,show:false,frame:false,transparent:true,skipTaskbar:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true,backgroundThrottling:false,partition:'desktop-tag-'+crypto.randomUUID()}});win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 const task=(async()=>{
  await win.loadFile(path.join(__dirname,'desktop-tag-card.html'));win.webContents.on('will-navigate',e=>e.preventDefault());
  await win.webContents.executeJavaScript('document.documentElement.dataset.theme='+JSON.stringify(require('electron').nativeTheme.shouldUseDarkColors?'dark':'light'));
  const card=await win.webContents.executeJavaScript(`renderDesktopCard(${JSON.stringify(data)},${JSON.stringify(layout)},${JSON.stringify(appearance)},${JSON.stringify(limits)})`);
  width=card.width;height=card.height;const debug=win.webContents.debugger;debug.attach('1.3');await debug.sendCommand('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await debug.sendCommand('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
  const capture=()=>debug.sendCommand('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,fromSurface:true,clip:{x:0,y:0,width,height,scale:imageScale}});
  let scrollBytes;
  if(card.scrollHeight){
   await win.webContents.executeJavaScript("document.body.classList.add('card-capture-content')");
   const body=await debug.sendCommand('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,fromSurface:true,clip:{x:card.viewport.x,y:card.viewport.y,width:card.viewport.width,height:card.scrollHeight,scale:imageScale}});scrollBytes=Buffer.from(body.data,'base64');
   await win.webContents.executeJavaScript("document.body.classList.remove('card-capture-content');document.getElementById('card-scale').style.visibility='hidden'");
  }
  const result=await capture();await win.webContents.executeJavaScript('setDesktopCardPinned(true)');const pinned=await capture();
  return {bytes:Buffer.from(result.data,'base64'),pinnedBytes:Buffer.from(pinned.data,'base64'),scrollBytes,width,height,imageScale,content:card.content,viewport:card.viewport,glassMode:card.glassMode};
 })();return await Promise.race([task,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('标签渲染超时，原对象保留')),20000))]);
 }finally{clearTimeout(timer);if(win&&!win.isDestroyed())win.destroy();}
}
module.exports={renderTag};
