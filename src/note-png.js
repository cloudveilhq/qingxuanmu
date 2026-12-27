const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {plan}=require('./note-png-plan');
function filename(title,date=new Date()){
  const clean=String(title||'画布').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,60)||'画布';
  const stamp=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('')+'-'+[date.getHours(),date.getMinutes(),date.getSeconds()].map(n=>String(n).padStart(2,'0')).join('')+'-'+String(date.getMilliseconds()).padStart(3,'0');
  return clean+'-'+stamp+'.png';
}
function writePNG(file,bytes){
  if(path.extname(file).toLowerCase()!=='.png')throw Error('请使用 .png 文件名，不能覆盖其他格式的数据文件');
  const temp=path.join(path.dirname(file),'.png-export-'+crypto.randomUUID()+'.tmp');let fd;
  try{fd=fs.openSync(temp,'wx');fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);}
  finally{if(fd!==undefined)fs.closeSync(fd);if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
function createExporter({BrowserWindow,dialog}){
  let busy=false;
  return async function exportPNG(owner,data){
    if(busy)throw Error('正在导出图片，请稍候');
    if(!data||Buffer.byteLength(JSON.stringify(data))>10*1024*1024)throw Error('导出数据超过 10 MB，请减少导出范围');
    const layout=plan(data,data.options);busy=true;
    try{const result=await dialog.showSaveDialog(owner,{title:'导出 PNG 图片',defaultPath:filename(layout.canvas.title),filters:[{name:'PNG 图片',extensions:['png']}],properties:['showOverwriteConfirmation','createDirectory']});if(result.canceled||owner.isDestroyed())return {cancelled:true};if(!result.filePath||path.extname(result.filePath).toLowerCase()!=='.png')throw Error('请使用 .png 文件名，不能覆盖其他格式的数据文件');const bytes=await require('./note-scene-export').renderScene({BrowserWindow,owner,data,layout});if(owner.isDestroyed())return {cancelled:true};writePNG(result.filePath,bytes);return {saved:true,width:layout.width,height:layout.height};}finally{busy=false;}
  };
}
module.exports={createExporter,filename,writePNG};
