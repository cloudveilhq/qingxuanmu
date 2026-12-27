const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{createStore,hash,RETENTION_DAYS}=require('./desktop-tag-store'),{loadNote}=require('./note-store'),{writePNG}=require('./note-png');
function writeBody(image,bytes,layout){const file=image+'.content.png';if(bytes)writePNG(file,bytes);else if(fs.existsSync(file))fs.unlinkSync(file);const meta=image+'.layout.json';if(layout){const temp=meta+'.tmp';try{fs.writeFileSync(temp,JSON.stringify(layout));fs.renameSync(temp,meta);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}else if(fs.existsSync(meta))fs.unlinkSync(meta);}
function installDesktopTags({app,BrowserWindow,screen,dialog,prepare,nativeTheme,getDialogOwner=()=>undefined,onLibrary=()=>{},onState=()=>{},confirmPurge,preloadComposer=false,composerFactory=options=>require('./desktop-tag-composer').createComposer(options),focusReturn=require('./focus-return').createFocusReturn(app),pickerFactory=options=>require('./desktop-tag-picker').createPicker(options),hostFactory=require('./desktop-tag-host').startHost,raster=(data,appearance,limits)=>require('./desktop-tag-raster').renderTag(BrowserWindow,data,appearance,limits)}){
 const root=path.join(app.getPath('userData'),'desktop-tags'),canvasFile=path.join(app.getPath('userData'),'sticky-note.json');let store,error='',host,starting,frame,mutating=false,stopped=false,hostEpoch=0;const confirmations=new Map();let actions,picker,composer,composerTask,composerActive=false,composerPrevious,composerOpening=false,notice='',noticeVersion=0,trashOpen=false,previewId=null,errorRead=false;
 const appearanceFile=path.join(app.getPath('userData'),'desktop-tags-appearance.json');let appearance='decorative';try{const value=JSON.parse(fs.readFileSync(appearanceFile,'utf8'));if(['decorative','transparent'].includes(value.style))appearance=value.style;}catch(e){if(e.code!=='ENOENT')error='便签外观设置无法读取，已使用装饰便签';}
 const cancelConfirmations=()=>{for(const controller of confirmations.values())controller.abort();};
 try{store=createStore({file:path.join(root,'tags.json'),canvasFile});const migrated=store.get().tags.map(t=>({...t,skin:require('./desktop-tag-actions').validSkin(t.skin)?t.skin:appearance==='transparent'?'e-'+(nativeTheme?.shouldUseDarkColors?'night':'day'):'a-day'}));if(!store.get().enabled)store.setEnabled(true);if(JSON.stringify(migrated)!==JSON.stringify(store.get().tags))store.setTags(migrated);actions=require('./desktop-tag-actions').createActions({store});try{store.recover();store.maintain();}catch(e){error='待恢复事务已保留：'+e.message;}}catch(e){error=e.message;}
 const today=()=>new Date().toLocaleDateString('en-CA');
 const state=()=>({enabled:!!store,error,notice,noticeVersion,canUndo:!!actions?.canUndo,canRedo:!!actions?.canRedo,reminder:!!error&&!errorRead||!!store&&store.get().reviewedOn!==today()&&store.get().tags.some(t=>t.state==='deleted'&&Date.parse(t.expiresAt)-Date.now()<=86400000),retentionDays:RETENTION_DAYS,pendingCleanup:store?.get().pendingPurge?.length||0,tags:(store?.get().tags||[]).filter(t=>!['canceled','returned'].includes(t.state)).map(t=>({id:t.id,state:t.state,title:t.title,text:t.original.blocks.map(b=>b.text).join('\n'),skin:t.skin,stackId:t.stackId,stackOrder:t.stackOrder,count:t.original.blocks.length+t.original.shapes.length,x:t.x,y:t.y,width:t.width,deletedAt:t.deletedAt,expiresAt:t.expiresAt}))});
 const notify=()=>onState(state());
 async function announce(message){notice=message;noticeVersion++;const owner=getDialogOwner();if(host&&(!owner||owner.isDestroyed()||!owner.isVisible()))await host.command('notice',{text:message});}
 function nativeRecord(t,overrides){const skin=require('./desktop-tag-skins').get(overrides?.get(t.id)||t.skin),shadow=skin.shadow.match(/^0\s+([\d.]+)px\s+([\d.]+)px\s+rgba\(([^)]+)\)/),rgba=shadow[3].split(',').map(Number);return {Id:t.id,Frosted:skin.letter==='E',Dark:!!nativeTheme?.shouldUseDarkColors,UiFontPath:path.join(__dirname,'../assets/fonts/NotoSansSC-VF.ttf'),Accent:nativeTheme?.shouldUseDarkColors?'#5fd3e6':'#1a8fa8',Title:t.original.blocks.map(b=>b.text).join(' ').slice(0,80)||t.title||'空白便签',ImagePath:path.join(root,t.image),ContentImagePath:fs.existsSync(path.join(root,t.image)+'.content.png')?path.join(root,t.image)+'.content.png':null,X:Math.round(t.x),Y:Math.round(t.y),ImageScale:t.imageScale||1,ShadowOffset:Number(shadow[1]),ShadowBlur:Number(shadow[2]),ShadowR:rgba[0],ShadowG:rgba[1],ShadowB:rgba[2],ShadowOpacity:rgba[3],Resizable:true,StackId:t.stackId||'',Members:t.stackId?require('./desktop-tag-actions').members(store.get().tags,t).map(m=>({Id:m.id,Frosted:require('./desktop-tag-skins').get(overrides?.get(m.id)||m.skin).letter==='E',Title:m.original.blocks.map(b=>b.text).join(' ').slice(0,80)||m.title||'空白便签',DotColor:require('./desktop-tag-skins').get(overrides?.get(m.id)||m.skin).dot,ImagePath:path.join(root,m.image),ImageScale:m.imageScale||1})):[]};}

 const topTags=()=>store.get().tags.filter(t=>t.state==='desktop'&&(!t.stackId||require('./desktop-tag-actions').members(store.get().tags,t)[0].id===t.id));
 async function getHost(){if(stopped)throw Error('程序正在退出');if(host)return host;if(starting)return starting;const epoch=++hostEpoch;starting=hostFactory({onEvent:event=>handleEvent(event).catch(e=>{error=e.message;notify();}),onError:e=>{error=e.message;notify();},onExit:()=>{if(epoch!==hostEpoch||stopped)return;host=null;error='桌面辅助进程已退出；便签数据保留，请从回收站点击重新显示便签';notify();}}).then(h=>{if(stopped||epoch!==hostEpoch){h.stop();throw Error('桌面组件已停用');}return host=h;}).finally(()=>starting=null);return starting;}
 async function sync(frontId){if(!store?.get().enabled||stopped)return;const tags=topTags();if(!tags.length&&!host){notify();return;}const h=await getHost();await h.command('sync',{tags:tags.map(t=>nativeRecord(t)),frontId});const p=await h.command('probe');error=!p.available?'未找到可验证的Explorer桌面层，标签数据保留':p.windows.length<tags.length?'部分标签未显示：位置与图标重叠或资源不可用；可从管理面板返回画布':'';notify();}
 async function exclusive(fn){if(mutating)throw Error('正在处理另一个桌面标签，请稍后');mutating=true;try{return await fn();}finally{mutating=false;notify();}}
 async function closeTag(id){try{await host?.command('remove',{tagId:id});}catch(e){hostEpoch++;host?.stop();host=null;error='桌面窗口已暂停，原始数据已保存；重新启用可恢复：'+e.message;}}
 async function returnTag(id){return exclusive(async()=>{let result;try{await prepare();result=store.returnToCanvas(id);}catch(e){onLibrary({error:e.message});throw e;}await onLibrary(result);actions.forget([id]);await closeTag(id);await sync();return result;});}
 async function handleEvent(e){if(e.eventName==='skin'){await openPicker(e.id);return;}if(e.eventName==='history'){await action(e.direction);return;}if(e.eventName==='front'){await exclusive(async()=>{actions.front(e.id);await sync();});return;}if(e.eventName==='return')await returnTag(e.id);else if(e.eventName==='delete')await remove(e.id);else if(e.eventName==='resize'){try{await resizeTag(e);}finally{await host?.command('cancelResize',{tagId:e.id});}}else if(e.eventName==='move'){try{if(mutating)throw Error('正在转移其他标签');actions.move(e.id,e.x,e.y,{whole:!!e.whole,targetId:e.targetId});await sync(e.id);notify();}catch(error){await host?.command('position',{tagId:e.id,x:e.oldX,y:e.oldY});throw error;}}}
 async function resizeTag(e){return exclusive(async()=>{
  if(!Number.isInteger(e.width)||e.width<128||e.width>320||![e.x,e.y,e.oldX,e.oldY].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))throw Error('无效的便签宽度或位置');
  const tag=store.get().tags.find(t=>t.id===e.id&&t.state==='desktop');if(!tag||!store.get().enabled)throw Error('便签已关闭');
  const display=screen.getDisplayNearestPoint(screen.screenToDipPoint({x:e.x,y:e.y})),area=display.workArea||display.bounds,maxWidth=Math.min(320,Math.floor(area.width*.6));if(e.width>maxWidth)throw Error('便签宽度超出当前屏幕范围');
  const data={canvas:{...tag.original,title:tag.title,view:{x:0,y:0,zoom:1}},selected:[]},image=await raster(data,tag.skin,{width:e.width,maxWidth,maxHeight:Math.min(420,Math.floor(area.height*.7))});if(stopped)throw Error('程序正在退出，原便签保留');
  const file=path.join(root,tag.image),previous=fs.readFileSync(file),body=fs.existsSync(file+'.content.png')?fs.readFileSync(file+'.content.png'):null,layout=fs.existsSync(file+'.layout.json')?JSON.parse(fs.readFileSync(file+'.layout.json','utf8')):null,h=await getHost();
  try{writePNG(file,image.pinnedBytes||image.bytes);writeBody(file,image.scrollBytes,image.viewport);await h.command('resize',{tag:nativeRecord({...tag,x:e.x,y:e.y,imageScale:image.imageScale||1})});store.update(tag.id,{width:e.width,x:e.x,y:e.y,imageScale:image.imageScale||1});error='';}
  catch(failure){writePNG(file,previous);writeBody(file,body,layout);await h.command('resize',{tag:nativeRecord({...tag,x:e.oldX,y:e.oldY})});throw failure;}
 });}
 async function confirmOperation(key,options,operation){
  if(confirmations.has(key))throw Error('这个便签的删除确认已打开，请先确认或取消');
  const controller=new AbortController();confirmations.set(key,controller);let temporary;
  try{
   let owner=getDialogOwner();const useRenderer=!!(confirmPurge&&owner&&!owner.isDestroyed()&&owner.isVisible());
   // A tray-hidden canvas must stay hidden. A tiny transient owner gives the
   // native confirmation a visible foreground owner without expanding it.
   if((!owner||owner.isDestroyed()||!owner.isVisible())&&BrowserWindow){const p=screen.getCursorScreenPoint();temporary=new BrowserWindow({x:p.x,y:p.y,width:1,height:1,show:false,frame:false,transparent:true,skipTaskbar:true,alwaysOnTop:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});temporary.setAlwaysOnTop(true,'screen-saver');temporary.show();owner=temporary;}
   options={type:'question',defaultId:0,cancelId:0,noLink:true,...options,signal:controller.signal};
   const result=await (useRenderer?confirmPurge(options):owner&&!owner.isDestroyed()?dialog.showMessageBox(owner,options):dialog.showMessageBox(options));
   if(result.response!==1||controller.signal.aborted||stopped)return;
   await exclusive(operation);
  }finally{confirmations.delete(key);if(temporary&&!temporary.isDestroyed())temporary.destroy();}
 }
 async function remove(id){
  if(picker?.id===id)await picker.close();
  return exclusive(async()=>{actions.remove(id);await announce('已删除 · Ctrl+Z撤回');error='';await closeTag(id);await sync();});
 }
 async function purgeTrash(value){
  const wanted=Array.isArray(value)?value:value===undefined?null:[value];
  if(wanted&&(wanted.length>512||wanted.some(id=>typeof id!=='string')))throw Error('无效的便签选择');
  const ids=store.get().tags.filter(t=>t.state==='deleted'&&(!wanted||wanted.includes(t.id))).map(t=>t.id);if(!ids.length)return;
  const empty=value===undefined;
  return confirmOperation(empty?'empty-trash':'purge',{title:empty?'清空便签回收站':'彻底删除便签',message:empty?'清空回收站？共 '+ids.length+' 张便签将被彻底删除，无法找回。':'彻底删除这 '+ids.length+' 张便签？删除后无法找回。',buttons:['取消',empty?'清空':'彻底删除']},async()=>{store.purge(ids);actions.forget(ids);error='';});
 }
 async function maintenance(){if(!store||stopped||mutating||frame||confirmations.size)return;await exclusive(async()=>store.maintain(trashOpen&&previewId?[previewId]:[]));}
 const cleanupTimer=setInterval(()=>maintenance().catch(e=>{error='便签清理未完成：'+e.message;notify();}),3600000);cleanupTimer.unref?.();
 function point(){const dip=screen.getCursorScreenPoint(),p=screen.dipToScreenPoint(dip);const d=screen.getDisplayNearestPoint(dip);return {...p,scale:d.scaleFactor||1,monitor:d.id};}
 function placement(f,p){return {x:Math.round(p.x-f.width*p.scale/2),y:Math.round(p.y-16*p.scale)};}
 async function preview(id,data){if(data?.copy!==undefined&&typeof data.copy!=='boolean')throw Error('无效的便签复制方式');if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('无效的拖动标识');if(!store?.get().enabled)throw Error('桌面便签功能未开启');if(mutating)throw Error('正在转移标签');let f=frame;if(!f||f.id!==id){f={id,data};frame=f;const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()),area=display.workArea||display.bounds;f.promise=raster(data,'a-day',{maxWidth:Math.min(320,Math.floor(area.width*.6)),maxHeight:Math.min(420,Math.floor(area.height*.7))}).then(image=>Object.assign(f,image));}await f.promise;if(frame!==f||mutating)return {valid:false};const p=point(),position=placement(f,p),h=await getHost();const imagePath=await previewImage(f);if(frame!==f||mutating)return {valid:false};return h.command('preview',{tag:{Id:'preview-'+id,ImagePath:imagePath,ContentImagePath:f.scrollBytes?imagePath+'.content.png':null,X:position.x,Y:position.y,ImageScale:f.imageScale||1},pointerX:p.x,pointerY:p.y});}
 async function previewImage(f){if(!f.previewPath){fs.mkdirSync(root,{recursive:true});f.previewPath=path.join(root,'.preview-'+crypto.randomUUID()+'.png');writePNG(f.previewPath,f.bytes);writeBody(f.previewPath,f.scrollBytes,f.viewport);}return f.previewPath;}
 async function cancel(){const old=frame;frame=null;await host?.command('hidePreview');if(old?.previewPath)try{writeBody(old.previewPath,null);fs.unlinkSync(old.previewPath);}catch{}}
 async function drop(id){const p=point();return exclusive(async()=>{const previous=store?.get().tags.find(t=>t.id===id);if(previous?.state==='desktop')return previous.copy?{copied:true}:{library:loadNote(canvasFile)};const f=frame;if(!store?.get().enabled||!f||f.id!==id)throw Error('拖动已经取消，原对象保留');await f.promise;const h=await getHost();await h.command('hidePreview');const position=placement(f,p),image=id+'.png';if(!/^[\w-]{1,100}$/.test(id))throw Error('无效的转移标识');
   let tag,attempted=false;try{writePNG(path.join(root,image),f.pinnedBytes||f.bytes);writeBody(path.join(root,image),f.scrollBytes,f.viewport);tag=store.prepare({id,canvasId:f.data.canvas.id,items:f.data.canvas,image,imageScale:f.imageScale||1,copy:!!f.data.copy,...position});if(tag.state==='desktop'){return tag.copy?{copied:true}:{library:loadNote(canvasFile)};}if(tag.state!=='prepared')throw Error('转移已结束，请重新拖动');attempted=true;await h.command('create',{tag:nativeRecord(tag),pointerX:p.x,pointerY:p.y});const result=store.transfer(id);return result;}
   catch(e){if(tag){let after=false;try{after=!tag.copy&&hash(loadNote(canvasFile))===tag.afterHash;}catch{}if(after){try{store.update(id,{state:'desktop'});}catch{}const result={library:loadNote(canvasFile),warning:e.message};return result;}try{store.cancel(id);}catch{}if(attempted)try{await h.command('remove',{tagId:id});}catch(cleanup){hostEpoch++;h.stop();host=null;error='候选窗口已关闭，保存的标签可重新启用恢复：'+cleanup.message;}}throw e;}
   finally{await cancel().catch(e=>{hostEpoch++;host?.stop();host=null;error='桌面预览已关闭，原始数据保留：'+e.message;});}
 });}
 async function refreshImages(ids,previewSkin){
  const rendered=[];
  for(const tag of store.get().tags.filter(t=>['desktop','recovery'].includes(t.state)&&(!ids||ids.includes(t.id)))){
   const data={canvas:{...tag.original,title:tag.title,view:{x:0,y:0,zoom:1}},selected:[]},display=screen.getDisplayNearestPoint(screen.screenToDipPoint({x:tag.x,y:tag.y})),area=display.workArea||display.bounds;
   const image=await raster(data,previewSkin||tag.skin,{imageScale:tag.imageScale||1,width:tag.width,maxWidth:Math.min(320,Math.floor(area.width*.6)),maxHeight:Math.min(420,Math.floor(area.height*.7))}),file=path.join(root,tag.image);
   rendered.push({id:tag.id,file,image,previous:fs.existsSync(file)?fs.readFileSync(file):null,body:fs.existsSync(file+'.content.png')?fs.readFileSync(file+'.content.png'):null,layout:fs.existsSync(file+'.layout.json')?JSON.parse(fs.readFileSync(file+'.layout.json','utf8')):null});
  }
  try{for(const item of rendered){writePNG(item.file,item.image.pinnedBytes||item.image.bytes);writeBody(item.file,item.image.scrollBytes,item.image.viewport);}if(host){const overrides=new Map(rendered.map(item=>[item.id,previewSkin||store.get().tags.find(tag=>tag.id===item.id).skin]));await host.command('sync',{tags:topTags().map(t=>nativeRecord(t,overrides)),refreshImages:true});}}
  catch(failure){for(const item of rendered){if(item.previous)writePNG(item.file,item.previous);writeBody(item.file,item.body,item.layout);}try{if(host)await host.command('sync',{tags:topTags().map(t=>nativeRecord(t)),refreshImages:true});}catch(rollback){throw Error(failure.message+'；便签显示恢复未完成：'+rollback.message);}throw failure;}
 }
 async function openPicker(id){
  if(!store.get().tags.some(t=>t.id===id&&t.state==='desktop'))throw Error('便签已关闭');
  if(picker)await picker.close();
  picker=await pickerFactory({id,BrowserWindow,screen,getTag:()=>store.get().tags.find(t=>t.id===id&&t.state==='desktop'),onPreview:skin=>exclusive(()=>refreshImages([id],skin)),onCancel:()=>exclusive(()=>refreshImages([id])),onCommit:async(skin,all)=>exclusive(async()=>{await refreshImages(all?null:[id],skin);try{actions.skin(id,skin,all);}catch(error){await refreshImages();throw error;}if(all)await announce('已全部应用 · Ctrl+Z撤回');notify();}),onClose:()=>{picker=null;}});
 }
 async function createText(text){
  if(typeof text!=='string'||!text.trim()||text.length>20000)throw Error('请输入1至20000字的便签内容');
  await initialized;
  return exclusive(async()=>{
   if(!store)throw Error(error||'便签存储不可用');
   if(store.get().tags.filter(t=>['prepared','desktop','returning','recovery'].includes(t.state)).length>=32)throw Error('桌面便签已达32张上限，请先删除或返回画布');
   const p=point(),area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea,id=crypto.randomUUID();
   const data={canvas:{id:'desktop-quick-notes',title:'桌面便签',blocks:[{id:crypto.randomUUID(),text,x:0,y:0,width:240}],shapes:[],view:{x:0,y:0,zoom:1}},selected:[]};
   const image=await raster(data,'a-day',{maxWidth:Math.min(320,Math.floor(area.width*.6)),maxHeight:Math.min(420,Math.floor(area.height*.7))});
   if(stopped)throw Error('程序正在退出');
   fs.mkdirSync(root,{recursive:true});const file=path.join(root,id+'.png');writePNG(file,image.pinnedBytes||image.bytes);writeBody(file,image.scrollBytes,image.viewport);
   const tag=store.createText({id,text,imageScale:image.imageScale||1,...placement(image,p)});
   try{const h=await getHost(),placed=await h.command('createQuick',{tag:nativeRecord(tag),pointerX:p.x,pointerY:p.y});
    if(!placed?.created||![placed.x,placed.y].every(Number.isFinite))throw Error('桌面组件未确认新便签位置');
    store.update(id,{state:'desktop',x:placed.x,y:placed.y});error='';return {id};
   }catch(failure){await closeTag(id);throw Error('内容已保留在待恢复便签中，请从桌面便签管理返回画布，勿重复提交：'+failure.message);}
  });
 }
 function prepareComposer(){
  if(composer)return Promise.resolve(composer);
  if(!composerTask)composerTask=composerFactory({BrowserWindow,screen,show:false,onCommit:createText,onClose:()=>{composer=null;if(!composerActive)return;composerActive=false;try{focusReturn.restore(composerPrevious);}catch(error){dialog.showErrorBox('原窗口焦点恢复失败',error.message);}}}).then(value=>composer=value).finally(()=>composerTask=null);
  return composerTask;
 }
 async function openComposer(){
  if(composerActive){composer.window.show();composer.window.focus();return;}
  if(composerOpening)return;composerOpening=true;
  try{const [previous,input]=await Promise.all([focusReturn.captureAsync(),prepareComposer()]);if(stopped)throw Error('程序正在退出');composerPrevious=previous;composerActive=true;input.open();}
  finally{composerOpening=false;}
 }
 async function action(op,value){
  if(!store)throw Error(error||'便签存储不可用');
  if(op==='refresh-theme')return refreshTheme();
  if(op==='state'){await initialized;await maintenance();return state();}
  if(op==='trash-open'){trashOpen=true;store.review(today());errorRead=true;return state();}
  if(op==='trash-close'){trashOpen=false;previewId=null;await maintenance();return state();}
  if(op==='trash-preview'){if(value!==null&&!store.get().tags.some(t=>t.id===value&&t.state==='deleted'))throw Error('便签不存在');previewId=value;const tag=store.get().tags.find(t=>t.id===value);if(!tag||!fs.existsSync(path.join(root,tag.image)))return {id:value,image:null};const bytes=fs.readFileSync(path.join(root,tag.image));if(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('便签预览图片无效，原始数据已保留');return {id:value,image:'data:image/png;base64,'+bytes.toString('base64'),width:bytes.readUInt32BE(16)/(tag.imageScale||1)};}
  if(op==='return'){await returnTag(value);return state();}
  if(op==='delete'){await remove(value);return state();}
  if(op==='skin'){await openPicker(value);return state();}
  if(op==='restore'){const ids=Array.isArray(value)?value:[value];if(ids.length>512||ids.some(id=>typeof id!=='string'))throw Error('无效的便签选择');await exclusive(async()=>{actions.restore(ids,tag=>{const p=screen.screenToDipPoint({x:tag.x,y:tag.y}),displays=screen.getAllDisplays?.()||[screen.getDisplayNearestPoint(p)];if(displays.some(d=>{const a=d.workArea||d.bounds;return p.x>=a.x&&p.x<a.x+a.width&&p.y>=a.y&&p.y<a.y+a.height;}))return {x:tag.x,y:tag.y};const a=(screen.getPrimaryDisplay?.()||displays[0]).workArea;return screen.dipToScreenPoint({x:Math.round(a.x+a.width/2-100),y:Math.round(a.y+a.height/2-80)});});await announce('已恢复 '+ids.length+' 张');error='';await sync();});return state();}
  if(op==='undo'||op==='redo'){await exclusive(async()=>{if(picker)throw Error('请先关闭皮肤选框');actions.history(op);await refreshImages();await sync();await announce(op==='undo'?'已撤回':'已重做');});return state();}
  if(op==='purge'){await purgeTrash(value);return state();}
  if(op==='empty-trash'){await purgeTrash();return state();}
  if(op==='retry'){await maintenance();error='';await sync();return state();}
  if(op==='toggle'){if(value===false)throw Error('桌面便签始终开启');await sync();return state();}
  throw Error('无效的桌面便签操作');
 }
 // Refresh current artwork only; never migrate removed legacy records.
 let themeTask=null,themeRevision=0,lastTheme=null;
 const themeKey=()=>nativeTheme?.shouldUseDarkColors?'dark':'light';
 const initialized=Promise.allSettled([Promise.resolve().then(async()=>{
  if(nativeTheme&&store?.get().tags.some(t=>['desktop','recovery'].includes(t.state))){const key=themeKey();await refreshImages();lastTheme=key;}
  if(store?.get().enabled)await sync();
 }),preloadComposer?Promise.resolve().then(prepareComposer):null]).then(results=>{const failures=results.filter(r=>r.status==='rejected');if(failures.length)throw Error(failures.map(r=>r.reason.message).join('；'));}).catch(e=>{error=e.message;notify();});
 function refreshTheme(){
  if(stopped||!store)return Promise.resolve(state());themeRevision++;
  if(!themeTask)themeTask=(async()=>{
   await initialized;let completed=0;
   while(!stopped&&completed<themeRevision){
    while(!stopped&&(mutating||frame))await new Promise(resolve=>setTimeout(resolve,40));
    if(stopped)break;const revision=themeRevision,key=themeKey();
    if(key!==lastTheme){lastTheme=key;if(host)await sync();}
    completed=revision;
   }
   return state();
  })().finally(()=>{themeTask=null;});
  return themeTask;
 }
 const onTheme=()=>refreshTheme().catch(e=>{error='便签主题刷新未完成：'+e.message;notify();});
 nativeTheme?.on('updated',onTheme);
 return {state,action,createText,openComposer,preview,drop,cancel,cancelConfirmations,initialized,refreshTheme,async closePicker(){if(composer)await composer.close();if(picker)await picker.close();},async stop(){await composerTask;if(composer)await composer.close();if(picker)await picker.close();stopped=true;nativeTheme?.removeListener('updated',onTheme);await themeTask?.catch(()=>{});clearInterval(cleanupTimer);cancelConfirmations();hostEpoch++;const retiring=host;host=null;retiring?.stop();await cancel().catch(()=>{});},get busy(){return mutating;}};
}
module.exports={installDesktopTags};
