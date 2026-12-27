// Independent durable journal. Canvas writes remain in note-store, never in
// the helper. Prepared intents retain originals across any partial commit.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),model=require('./note-model'),notes=require('./note-store');
const clone=v=>JSON.parse(JSON.stringify(v)),hash=v=>crypto.createHash('sha256').update(JSON.stringify(model.normalizeLibrary(v))).digest('hex');
const RETENTION_DAYS=7,DAY=86400000,validId=id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id);
function atomic(file,value){const json=JSON.stringify(value);if(Buffer.byteLength(json)>32*1024*1024)throw Error('便签记录超过32MB，请先清空回收站或减少便签内容');fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.'+crypto.randomUUID()+'.tmp';try{const fd=fs.openSync(tmp,'wx');try{fs.writeFileSync(fd,json);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}if(fs.existsSync(file))fs.copyFileSync(file,file+'.bak');fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
function validate(doc){if(doc?.version!==1||typeof doc.enabled!=='boolean'||!Array.isArray(doc.tags)||doc.tags.length>512)throw Error('桌面标签记录无效，已保留原文件');if(doc.pendingPurge!==undefined&&(!Array.isArray(doc.pendingPurge)||doc.pendingPurge.length>4096||doc.pendingPurge.some(id=>!validId(id))))throw Error('便签清理记录无效');const ids=new Set();for(const t of doc.tags){if(typeof t.id!=='string'||!/^[\w-]{1,100}$/.test(t.id)||ids.has(t.id)||!['prepared','desktop','returning','returned','deleted','canceled','recovery'].includes(t.state))throw Error('桌面标签事务无效');ids.add(t.id);if(t.stackId!==undefined&&(!validId(t.stackId)||!Number.isInteger(t.stackOrder)||t.stackOrder<0||t.stackOrder>511))throw Error('便签摞叠记录无效');if(t.copy!==undefined&&typeof t.copy!=='boolean')throw Error('便签复制记录无效');if(t.width!==undefined&&(!Number.isInteger(t.width)||t.width<128||t.width>320))throw Error('便签宽度应为128至320');if(t.imageScale!==undefined&&![1,2].includes(t.imageScale))throw Error('标签显示倍率无效');if(t.image!==t.id+'.png')throw Error('标签图片路径无效');for(const key of ['deletedAt','expiresAt','retiredAt'])if(t[key]!==undefined&&(typeof t[key]!=='string'||!Number.isFinite(Date.parse(t[key]))))throw Error('便签回收时间无效');if(t.deletedAt&&t.expiresAt&&Date.parse(t.expiresAt)<Date.parse(t.deletedAt))throw Error('便签回收期限无效');model.normalizeCanvas({...t.original,view:{x:0,y:0,zoom:1}});if(![t.x,t.y].every(Number.isFinite)||Math.abs(t.x)>1e6||Math.abs(t.y)>1e6)throw Error('桌面标签位置无效');}if(doc.pendingPurge?.some(id=>ids.has(id)))throw Error('便签清理记录与现用记录冲突');return doc;}
function createStore({file,canvasFile,write=atomic,saveCanvas=notes.saveNote,now=Date.now,removeFile=filename=>fs.unlinkSync(filename)}){
 if(fs.existsSync(file)&&fs.statSync(file).size>32*1024*1024)throw Error('标签文件过大，已停止读取并保留原文件');
 let doc=fs.existsSync(file)?validate(JSON.parse(fs.readFileSync(file,'utf8'))):{version:1,enabled:true,tags:[]};
 const commit=next=>{validate(next);write(file,next);doc=next;return clone(doc);};
 const update=(id,change)=>commit({...doc,tags:doc.tags.map(t=>t.id===id?{...t,...change,...(['returned','canceled'].includes(change.state)?{retiredAt:new Date(now()).toISOString()}:{} )}:t)});
 function refreshBackup(){if(fs.existsSync(file))fs.copyFileSync(file,file+'.bak');}
 function finishPurge(){
  if(!doc.pendingPurge?.length)return;
  // Persisted intent survives a crash. Scrub the rolling backup before unlinking assets.
  refreshBackup();
  for(const id of doc.pendingPurge){const image=path.join(path.dirname(file),id+'.png');for(const target of [image,image+'.content.png',image+'.layout.json'])try{removeFile(target);}catch(error){if(error.code!=='ENOENT')throw Error('便签记录已删除，图片清理待重试：'+error.message);}}
  const next={...doc};delete next.pendingPurge;commit(next);refreshBackup();
 }
 function purge(ids,{finished=false}={}){
  const requested=new Set(ids),targets=doc.tags.filter(t=>requested.has(t.id));
  if(targets.some(t=>!['deleted',...(finished?['returned','canceled']:[])].includes(t.state)))throw Error('只能彻底删除回收站便签');
  if(targets.length){const pending=[...new Set([...(doc.pendingPurge||[]),...targets.map(t=>t.id)])];commit({...doc,tags:doc.tags.filter(t=>!requested.has(t.id)),pendingPurge:pending});}
  finishPurge();return targets.length;
 }
 function deleteTag(id){
  const tag=doc.tags.find(t=>t.id===id);if(!tag)throw Error('便签不存在');if(tag.state==='deleted')return clone(tag);
  if(!['desktop','recovery'].includes(tag.state))throw Error('此便签不能移入回收站');
  update(id,{state:'deleted',deletedFrom:tag.state,deletedAt:new Date(now()).toISOString(),expiresAt:new Date(now()+RETENTION_DAYS*DAY).toISOString()});return clone(doc.tags.find(t=>t.id===id));
 }
 function maintain(protectedIds=[]){
  finishPurge();
  // Older archives had no deletion time: grant a full retention period on upgrade.
  const stamp=new Date(now()).toISOString();let migrated=false;
  const tags=doc.tags.map(t=>{if(t.state==='deleted'&&(!t.deletedAt||!t.expiresAt||Date.parse(t.expiresAt)!==Date.parse(t.deletedAt)+RETENTION_DAYS*DAY)){migrated=true;return {...t,deletedAt:t.deletedAt||stamp,expiresAt:new Date((t.deletedAt?Date.parse(t.deletedAt):now())+RETENTION_DAYS*DAY).toISOString()};}if(['returned','canceled'].includes(t.state)&&!t.retiredAt){migrated=true;return {...t,retiredAt:stamp};}return t;});
  if(migrated)commit({...doc,tags});
  const expired=doc.tags.filter(t=>t.state==='deleted'?!protectedIds.includes(t.id)&&Date.parse(t.expiresAt)<=now():['returned','canceled'].includes(t.state)&&Date.parse(t.retiredAt)+RETENTION_DAYS*DAY<=now());
  if(expired.length)purge(expired.map(t=>t.id),{finished:true});
  const root=path.dirname(file),referenced=new Set(doc.tags.flatMap(t=>[t.image,t.image+'.content.png',t.image+'.layout.json']));
  if(fs.existsSync(root))for(const entry of fs.readdirSync(root,{withFileTypes:true})){
   if(!entry.isFile()||referenced.has(entry.name)||!(/^[\w-]+\.png(?:\.content\.png|\.layout\.json)?$/.test(entry.name)||/^\.preview-[\w-]+\.png(?:\.content\.png|\.layout\.json)?$/.test(entry.name)))continue;
   const asset=path.join(root,entry.name);if(now()-fs.statSync(asset).mtimeMs>=DAY)removeFile(asset);
  }
  return clone(doc);
 }
 function recover(){let library;for(const t of [...doc.tags]){if(t.state==='prepared'){library=library||notes.loadNote(canvasFile);const fingerprint=hash(library);update(t.id,{state:t.copy?'recovery':fingerprint===t.afterHash?'desktop':fingerprint===t.beforeHash?'canceled':'recovery'});}else if(t.state==='returning')returnToCanvas(t.id);}return clone(doc);}
 function prepare({id,canvasId,items,image,imageScale=1,x,y,copy=false}){
  if(typeof copy!=='boolean')throw Error('便签复制方式无效');
  const existing=doc.tags.find(t=>t.id===id);if(existing)return clone(existing);
  const library=notes.loadNote(canvasFile),canvas=library.canvases.find(c=>c.id===canvasId);if(!canvas)throw Error('原画布不存在，未转移');
  const normalized=model.normalizeCanvas({...items,view:{x:0,y:0,zoom:1}}),selected=[...normalized.blocks,...normalized.shapes],all=[...canvas.blocks,...canvas.shapes],ids=new Set(selected.map(i=>i.id));if(!ids.size)throw Error('没有选中对象');if(canvas.mindMaps?.some(m=>m.nodes.some(n=>ids.has(n.id))))throw Error('导图节点不能转为桌面标签，请先解除导图关系（文字保留）');
  for(const item of selected)if(JSON.stringify(all.find(i=>i.id===item.id))!==JSON.stringify(item))throw Error('对象已变化，已保留原对象，请重新拖动');
  const groups=new Set(selected.map(i=>i.groupId).filter(Boolean));if(all.some(i=>groups.has(i.groupId)&&!ids.has(i.id)))throw Error('请转移完整组合');
  const next=clone(library),target=next.canvases.find(c=>c.id===canvasId);if(!copy){target.blocks=target.blocks.filter(i=>!ids.has(i.id));target.shapes=target.shapes.filter(i=>!ids.has(i.id));}
  const originals=copy?model.duplicate(selected,0,0,crypto.randomUUID):selected;
  const tag={id,skin:'a-day',state:'prepared',canvasId,title:canvas.title,...(copy?{copy:true}:{}),order:copy?{blocks:[],shapes:[]}:{blocks:canvas.blocks.map(i=>i.id),shapes:canvas.shapes.map(i=>i.id)},original:{blocks:originals.filter(i=>!i.type),shapes:originals.filter(i=>i.type)},image,imageScale,x,y,beforeHash:hash(library),afterHash:hash(next),createdAt:new Date().toISOString()};commit({...doc,tags:[...doc.tags,tag]});return clone(tag);
 }
 function transfer(id){const tag=doc.tags.find(t=>t.id===id);if(!tag)throw Error('标签不存在');if(tag.state==='desktop')return tag.copy?{copied:true}:{library:notes.loadNote(canvasFile)};if(tag.state!=='prepared')throw Error('该事务已经结束，请重新拖动');const library=notes.loadNote(canvasFile);if(hash(library)!==tag.beforeHash)throw Error('画布已变化，未移除原对象');if(tag.copy){update(id,{state:'desktop'});return {copied:true};}const ids=new Set([...tag.original.blocks,...tag.original.shapes].map(i=>i.id)),c=library.canvases.find(c=>c.id===tag.canvasId);c.blocks=c.blocks.filter(i=>!ids.has(i.id));c.shapes=c.shapes.filter(i=>!ids.has(i.id));saveCanvas(canvasFile,library);let warning;try{update(id,{state:'desktop'});}catch(error){warning='标签已安全记录，事务将在重启时核对：'+error.message;}return {library:clone(library),warning};}
 function returnToCanvas(id){let t=doc.tags.find(t=>t.id===id);if(!t)throw Error('标签不存在');if(t.state==='returned')return {library:notes.loadNote(canvasFile)};if(t.state==='deleted'&&t.expiresAt&&Date.parse(t.expiresAt)<=now())throw Error('便签已超过回收保留期限');if(t.state==='prepared'){update(id,{state:'recovery'});t=doc.tags.find(t=>t.id===id);}if(!['desktop','recovery','returning','deleted'].includes(t.state))throw Error('此标签不能返回');let library=notes.loadNote(canvasFile);
  if(t.state!=='returning'){
   let target=library.canvases.find(c=>c.id===t.canvasId),targetId=target?.id||crypto.randomUUID();
   let original=[...t.original.blocks,...t.original.shapes];if(!t.copy&&(t.state==='recovery'||t.state==='deleted'&&t.deletedFrom==='recovery')&&target)original=original.filter(i=>![...target.blocks,...target.shapes].some(existing=>JSON.stringify(existing)===JSON.stringify(i)));
   const boxes=original.map(i=>model.bounds(i)),dx=!target&&boxes.length?24-Math.min(...boxes.map(b=>b.x)):0,dy=!target&&boxes.length?24-Math.min(...boxes.map(b=>b.y)):0;
   const restored=model.duplicate(original,dx,dy,crypto.randomUUID);const returnRanks=Object.fromEntries(restored.map((item,index)=>[item.id,(original[index].type?t.order?.shapes:t.order?.blocks)?.indexOf(original[index].id)??-1]));update(id,{state:'returning',targetId,returnItems:restored,returnRanks});t=doc.tags.find(t=>t.id===id);
  }
  let target=library.canvases.find(c=>c.id===t.targetId);if(!target){if(library.canvases.length>=100)throw Error('画布数量已达上限，标签原始数据已保留');target={id:t.targetId,title:'桌面标签恢复',blocks:[],shapes:[],view:{x:0,y:0,zoom:1}};library.canvases.push(target);}
  const ids=new Set([...target.blocks,...target.shapes].map(i=>i.id));for(const item of t.returnItems)if(!ids.has(item.id)){const list=item.type?target.shapes:target.blocks,order=(item.type?t.order?.shapes:t.order?.blocks)||[],rank=id=>{const n=t.returnRanks?.[id]??order.indexOf(id);return n<0?Infinity:n;},index=list.findIndex(existing=>rank(existing.id)>rank(item.id));list.splice(index<0?list.length:index,0,clone(item));}
  library.activeId=target.id;
  saveCanvas(canvasFile,library);let warning;try{update(id,{state:'returned'});}catch(error){warning='内容已返回，事务将在重启时核对：'+error.message;}return {library:clone(library),warning,targetId:target.id,itemIds:t.returnItems.map(item=>item.id)};
 }
 function createText({id,text,imageScale,x,y}){
  if(typeof text!=='string'||!text.trim()||text.length>20000)throw Error('请输入1至20000字的便签内容');
  if(doc.tags.filter(t=>['prepared','desktop','returning','recovery'].includes(t.state)).length>=32)throw Error('桌面便签已达32张上限，请先删除或返回画布');
  const original=model.normalizeCanvas({blocks:[{id:crypto.randomUUID(),text,x:0,y:0,width:240}],shapes:[],view:{x:0,y:0,zoom:1}});
  const tag={id,skin:'a-day',state:'recovery',canvasId:'desktop-quick-notes',title:'桌面便签',copy:true,order:{blocks:[],shapes:[]},original:{blocks:original.blocks,shapes:[]},image:id+'.png',imageScale,x,y,createdAt:new Date(now()).toISOString()};
  commit({...doc,tags:[...doc.tags,tag]});return clone(tag);
 }
 return {createText,get:()=>clone(doc),review:day=>commit({...doc,reviewedOn:day}),setTags:tags=>commit({...doc,tags}),setEnabled:enabled=>commit({...doc,enabled:!!enabled}),prepare,transfer,returnToCanvas,recover,maintain,purge,update,cancel:id=>update(id,{state:'canceled'}),delete:deleteTag,position:(id,x,y)=>update(id,{x,y})};
}
module.exports={createStore,atomic,hash,validate,RETENTION_DAYS};
