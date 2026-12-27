const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),planner=require('./mindmap-export-plan');
function write(file,bytes,format){if(path.extname(file).toLowerCase()!=='.'+format)throw Error(`请使用 .${format} 扩展名，不能覆盖其他格式的数据文件`);if(bytes.length>64*1024*1024)throw Error('导出文件超过64MB，请缩小范围');const temp=path.join(path.dirname(file),'.mind-export-'+crypto.randomUUID()+'.tmp');let fd;try{fd=fs.openSync(temp,'wx');fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);}finally{if(fd!==undefined)fs.closeSync(fd);if(fs.existsSync(temp))fs.unlinkSync(temp);}}
function createExporter({BrowserWindow,dialog}){
 let busy=false;
 return async function(owner,data){
  if(busy)throw Error('正在导出导图，请稍候');if(!data||Buffer.byteLength(JSON.stringify(data))>10*1024*1024)throw Error('导图快照超过10MB，请减少范围');
  const prepared=planner.prepare(data,data.options),format=prepared.format;busy=true;
  try{
   const name=prepared.title.split('\n')[0].replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,60)||'思维导图';
   const result=await dialog.showSaveDialog(owner,{title:'导出思维导图',defaultPath:name+'.'+format,filters:[{name:format.toUpperCase(),extensions:[format]}],properties:['showOverwriteConfirmation','createDirectory']});
   if(result.canceled||owner.isDestroyed())return {cancelled:true};if(!result.filePath||path.extname(result.filePath).toLowerCase()!=='.'+format)throw Error(`请使用 .${format} 文件名`);
   let bytes;if(format==='md')bytes=Buffer.from(planner.markdown(prepared),'utf8');else if(format==='docx')bytes=await require('./mindmap-documents').docx(prepared);else bytes=await require('./note-scene-export').renderScene({BrowserWindow,owner,data:prepared.data,layout:prepared.layout,format,pdfMode:prepared.pdfMode});
   if(owner.isDestroyed())return {cancelled:true};write(result.filePath,bytes,format);return {saved:true,format,nodes:prepared.order.length,...(['png','jpg'].includes(format)?{width:prepared.layout.width,height:prepared.layout.height}:{}),...(format==='pdf'?{pages:prepared.pages}:{})};
  }finally{busy=false;}
 };
}
module.exports={createExporter,write};
