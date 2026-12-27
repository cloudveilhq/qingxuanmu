// Shared offscreen DOM renderer for existing PNG and mind-map PNG/JPG/PDF/SVG.
const {randomUUID}=require('node:crypto'),path=require('node:path');
async function renderScene({BrowserWindow,owner,data,layout,format='png',pdfMode='fit'}){
 let hidden,timer,stage='加载导出页面';const close=()=>{if(hidden&&!hidden.isDestroyed())hidden.destroy();};
 owner.once('closed',close);
 try{
  hidden=new BrowserWindow({width:1024,height:768,show:false,frame:false,transparent:true,backgroundColor:'#00000000',skipTaskbar:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true,backgroundThrottling:false,partition:'canvas-export-'+randomUUID()}});
  hidden.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  const job=(async()=>{
   await hidden.loadFile(path.join(__dirname,'note-png.html'));hidden.webContents.on('will-navigate',event=>event.preventDefault());hidden.webContents.setZoomFactor(1);
   if(format==='shape-assets')return hidden.webContents.executeJavaScript(`window.renderShapeSVGs(${JSON.stringify(data.canvas.shapes)})`);
   stage='字体排版';await hidden.webContents.executeJavaScript(`window.renderPNG(${JSON.stringify(data)},${JSON.stringify(layout)})`);
   if(format==='pdf'){
    stage='PDF分页';await hidden.webContents.executeJavaScript(`window.prepareMindPDF(${JSON.stringify(layout)},${JSON.stringify(pdfMode)})`);
    return hidden.webContents.printToPDF({landscape:true,pageSize:'A4',printBackground:true,preferCSSPageSize:true,margins:{top:0,bottom:0,left:0,right:0},generateTaggedPDF:true});
   }
   if(format==='svg'){
    stage='生成矢量图';const svg=await hidden.webContents.executeJavaScript(`window.renderMindSVG(${JSON.stringify(data)},${JSON.stringify(layout)})`);
    const font=require('node:fs').readFileSync(path.join(__dirname,'../assets/fonts/MaShanZheng-Regular.ttf')).toString('base64');
    // Only embed the unmodified bundled OFL font, never local system font files.
    const notice=require('node:fs').readFileSync(path.join(__dirname,'../assets/fonts/MaShanZheng-OFL.txt'),'utf8').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
    let faces=`@font-face{font-family:NoteHandwriting;src:url(data:font/ttf;base64,${font})}`,notices=notice;
    for(const [family,file,license] of [['Noto Serif CJK SC','NotoSerifSC-VF.ttf','NotoSerifSC-OFL.txt'],['Noto Sans CJK SC','NotoSansSC-VF.ttf','NotoSansSC-OFL.txt']])if(data.fonts?.some(entry=>entry.family===family)){
      const bytes=require('node:fs').readFileSync(path.join(__dirname,'../assets/fonts',file)).toString('base64');faces+=`@font-face{font-family:'${family}';src:url(data:font/ttf;base64,${bytes})}`;
      notices+='\n'+require('node:fs').readFileSync(path.join(__dirname,'../assets/fonts',license),'utf8').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
    }
    return Buffer.from(svg.replace(/<metadata>.*?<\/metadata>/s,`<metadata>${notices}</metadata>`).replace('/*BUNDLED_FONT*/',faces),'utf8');
   }
   stage='生成图片';const debug=hidden.webContents.debugger;debug.attach('1.3');
   await debug.sendCommand('Emulation.setDeviceMetricsOverride',{width:Math.min(layout.box.width,2048),height:Math.min(layout.box.height,2048),deviceScaleFactor:1,mobile:false});
   await debug.sendCommand('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
   const capture=await debug.sendCommand('Page.captureScreenshot',{format:format==='jpg'?'jpeg':'png',...(format==='jpg'?{quality:92}:{}),captureBeyondViewport:true,fromSurface:true,clip:{x:0,y:0,width:layout.box.width,height:layout.box.height,scale:layout.scale}});
   const bytes=Buffer.from(capture.data,'base64');
   if(format==='png'&&(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.readUInt32BE(16)!==layout.width||bytes.readUInt32BE(20)!==layout.height))throw Error('图片尺寸校验失败，请重试');
   if(format==='jpg'&&(bytes[0]!==255||bytes[1]!==216))throw Error('JPG图片生成失败');return bytes;
  })();
  return await Promise.race([job,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(stage+'超时，请减少导出范围后重试')),45000);})]);
 }finally{clearTimeout(timer);owner.removeListener('closed',close);close();}
}
module.exports={renderScene};
