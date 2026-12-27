const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto'),model=require('./note-model');
function exportCanvas(record){
  if(typeof record?.title!=='string'||!record.title.trim()||record.title.length>60)throw Error('画布名称不正确');
  const data=model.normalizeCanvas(record);return {format:'ache-note-canvas',version:4,canvas:{...(data.mindMaps!==undefined?{mindMaps:data.mindMaps}:{}),title:record.title.trim(),blocks:data.blocks,shapes:data.shapes,view:data.view,...(data.textStyle?{textStyle:data.textStyle}:{})}};
}
function importCanvases(record){
  if(record?.format==='ache-note-canvas'&&[1,2,3,4].includes(record.version))return [exportCanvas(record.canvas).canvas];
  if([3,4,5,6].includes(record?.version))return model.normalizeLibrary(record).canvases.map(c=>exportCanvas(c).canvas);
  if(record?.version===2)return [exportCanvas({...record,title:'读取的画布'}).canvas];
  throw Error('请选择本程序保存的画布JSON文件');
}
function readCanvasFile(file){if(fs.statSync(file).size>10*1024*1024)throw Error('画布文件超过10MiB');let record;try{record=JSON.parse(fs.readFileSync(file,'utf8'));}catch{throw Error('画布文件无法读取或JSON格式不正确，原画布未改动');}return importCanvases(record);}
function writeCanvasFile(file,record){
  const data=JSON.stringify(exportCanvas(record),null,2);if(Buffer.byteLength(data)>10*1024*1024)throw Error('画布文件超过10MiB');
  const temporary=file+'.'+randomUUID()+'.tmp';
  try{const fd=fs.openSync(temporary,'wx',0o600);try{fs.writeFileSync(fd,data,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temporary,file);}
  catch(error){try{fs.unlinkSync(temporary);}catch{}throw error;}
}
module.exports={exportCanvas,importCanvases,readCanvasFile,writeCanvasFile};
