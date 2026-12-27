const fs=require('node:fs'),path=require('node:path');
function createGuideStore(file){
 return {load(){
  let raw;try{raw=JSON.parse(fs.readFileSync(file,'utf8'));}catch(error){if(error.code==='ENOENT')return {started:false,completed:false};throw error;}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('引导记录不正确');
  const legacy=raw.skipAll===true||Object.values(raw.seen||{}).some(value=>value===true);
  return {started:legacy||raw.started===true,completed:legacy||raw.completed===true};
 },save(value){
  if(typeof value?.started!=='boolean'||typeof value?.completed!=='boolean'||(value.completed&&!value.started))throw Error('引导记录不正确');
  const next={started:value.started,completed:value.completed};fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(next));fs.renameSync(file+'.tmp',file);return next;
 }};
}
module.exports={createGuideStore};
