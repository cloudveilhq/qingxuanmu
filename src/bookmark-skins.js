// Local, registered bookmark artwork. Window gestures stay in note-bookmark.
const fs=require('node:fs'),path=require('node:path'),motion=require('./bookmark-motion');
const AUDIO_DEFAULTS={enabled:true,volume:.6,hoverEnabled:true};
function audioSettings(value={},previous=AUDIO_DEFAULTS){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['enabled','volume','hoverEnabled'].includes(k)))throw Error('书签音效设置不正确');
 const result={...previous,...value};
 if(typeof result.enabled!=='boolean'||typeof result.hoverEnabled!=='boolean'||!Number.isFinite(result.volume)||result.volume<0||result.volume>1)throw Error('书签音量必须在0到100%之间');return result;
}
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id);
function localFile(root,name){
 if(typeof name!=='string'||!name||path.isAbsolute(name))throw Error('皮肤资源路径不正确');
 const base=fs.realpathSync(root),file=fs.realpathSync(path.resolve(base,name)),relative=path.relative(base,file);
 if(relative.startsWith('..')||path.isAbsolute(relative)||!fs.statSync(file).isFile())throw Error('皮肤资源必须位于素材目录内');return file;
}
function registry(root){
 const data=JSON.parse(fs.readFileSync(localFile(root,'skins.json'),'utf8'));
 if(data.schemaVersion!==1||!Array.isArray(data.skins)||data.skins.length>100)throw Error('皮肤登记格式不正确');
 const ids=new Set();for(const entry of data.skins){if(!validId(entry.id)||ids.has(entry.id)||typeof entry.manifest!=='string')throw Error('皮肤登记标识不正确');ids.add(entry.id);}
 if(!ids.has(data.defaultSkin))throw Error('默认皮肤尚未登记');return data;
}
function loadSounds(folder,config){
 const sounds={},soundErrors=[];
 for(const action of ['hover','expand','collapse']){
  if(!config?.[action])continue;
  let file;
  try{file=localFile(folder,config[action]);}catch(error){if(error.code==='ENOENT')continue;throw error;}
  const bytes=fs.statSync(file).size<=1024*1024?fs.readFileSync(file):null;
  if(path.extname(file).slice(1).toLowerCase()!=='wav'||!bytes||bytes.length<44||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE'){soundErrors.push(action);continue;}
  sounds[action]='data:audio/wav;base64,'+bytes.toString('base64');
 }
 return {sounds,soundErrors};
}
// Max alpha over each display pixel retains thin cords and faint original glow.
// A one-DIP fringe keeps anti-aliased edges inside the native window region.
function regionsFor(layers,size,scale,fringe=()=>1){
 const {width,height}=size,mask=new Uint8Array(width*height);
 for(const layer of layers){const {bitmap}=layer;
  for(let y=Math.max(0,Math.floor(layer.offsetY*scale));y<Math.min(height,Math.ceil((layer.offsetY+layer.height)*scale));y++)for(let x=Math.max(0,Math.floor(layer.offsetX*scale));x<Math.min(width,Math.ceil((layer.offsetX+layer.width)*scale));x++){
   if(mask[y*width+x])continue;
   const left=Math.max(0,Math.floor(x/scale-layer.offsetX)),right=Math.min(layer.width,Math.ceil((x+1)/scale-layer.offsetX)),top=Math.max(0,Math.floor(y/scale-layer.offsetY)),bottom=Math.min(layer.height,Math.ceil((y+1)/scale-layer.offsetY));
   outer:for(let sy=top;sy<bottom;sy++)for(let sx=left;sx<right;sx++)if(bitmap[(sy*layer.width+sx)*4+3]){mask[y*width+x]=1;break outer;}
  }
 }
 const padded=mask.slice();for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(mask[y*width+x])for(let radius=fringe(x,y),dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)if(x+dx>=0&&x+dx<width&&y+dy>=0&&y+dy<height)padded[(y+dy)*width+x+dx]=1;
 const regions=[];let previous=new Map();for(let y=0;y<height;y++){const row=new Map();for(let x=0;x<width;){if(!padded[y*width+x]){x++;continue;}const start=x;while(x<width&&padded[y*width+x])x++;const key=start+':'+(x-start),last=previous.get(key);if(last){last.height++;row.set(key,last);}else{const r={x:start,y,width:x-start,height:1};regions.push(r);row.set(key,r);}}previous=row;}
 if(!regions.length)throw Error('皮肤没有可见内容');return regions;
}
function loadSkin(root,id,nativeImage){
 if(!validId(id))throw Error('皮肤标识不正确');
 const entry=registry(root).skins.find(s=>s.id===id);if(!entry)throw Error('皮肤尚未登记');
 const manifest=localFile(root,entry.manifest),folder=path.dirname(manifest),data=JSON.parse(fs.readFileSync(manifest,'utf8'));
 if(data.schemaVersion!==1||data.id!==id||!data.canvas||![data.canvas.width,data.canvas.height].every(n=>Number.isInteger(n)&&n>0&&n<=8192)||!Number.isFinite(data.defaultDisplayHeightPx)||data.defaultDisplayHeightPx<40||data.defaultDisplayHeightPx>400||!Array.isArray(data.layers)||!data.layers.length||data.layers.length>16)throw Error('皮肤尺寸或分层配置不正确');
 const scale=data.defaultDisplayHeightPx/data.canvas.height,size={width:Math.ceil(data.canvas.width*scale),height:Math.ceil(data.defaultDisplayHeightPx)},ids=new Set();
 if(size.width>400)throw Error('书签皮肤宽度过大');
 const layers=data.layers.map(layer=>{
  if(!validId(layer.id)||ids.has(layer.id)||![layer.width,layer.height].every(n=>Number.isInteger(n)&&n>0)||![layer.offsetX,layer.offsetY,layer.pivot?.x,layer.pivot?.y].every(Number.isFinite)||layer.offsetX<0||layer.offsetY<0||layer.offsetX+layer.width>data.canvas.width||layer.offsetY+layer.height>data.canvas.height)throw Error('皮肤部件位置不正确');ids.add(layer.id);
  const file=localFile(folder,layer.asset);if(path.extname(file).toLowerCase()!=='.png'||fs.statSync(file).size>16*1024*1024)throw Error('请选择有效的透明PNG部件');
  const image=nativeImage.createFromPath(file),actual=image.getSize();if(image.isEmpty()||actual.width!==layer.width||actual.height!==layer.height)throw Error('皮肤图片尺寸与配置不符');
  return {...layer,asset:undefined,dataUrl:'data:image/png;base64,'+fs.readFileSync(file).toString('base64'),bitmap:image.toBitmap()};
 });
 const movement=motion.config(data.motion),joints=motion.rig(layers),regions=regionsFor(layers,size,scale,(x,y)=>motion.fringe(x,y,joints,scale,movement));return {motion:movement,id,name:data.name||id,canvas:data.canvas,scale,size,layers:layers.map(({bitmap,...layer})=>layer),regions,...loadSounds(folder,data.sounds)};
}
function createSkinManager({root,file,nativeImage,onError=()=>{}}){
 const defaultId=registry(root).defaultSkin;
 let requested=defaultId,current=loadSkin(root,requested,nativeImage),motionEnabled=true,audio={...AUDIO_DEFAULTS};
 const publicSkin=()=>{const {regions,...value}=current;return {...value,motionEnabled,audio:{...audio}};};
 const list=()=>registry(root).skins.filter(s=>s.id===defaultId).map(s=>{
  try{const manifest=localFile(root,s.manifest),folder=path.dirname(manifest),data=JSON.parse(fs.readFileSync(manifest,'utf8'));let preview='';
   try{const imageFile=localFile(folder,data.compositePreview);if(path.extname(imageFile).toLowerCase()!=='.png'||fs.statSync(imageFile).size>16*1024*1024)throw Error();const image=nativeImage.createFromPath(imageFile);if(!image.isEmpty())preview=image.resize({height:150}).toDataURL();}catch{}
   return {id:s.id,name:data.name||s.name||s.id,preview,available:true};
  }catch{return {id:s.id,name:s.name||s.id,preview:'',available:false};}
 });
 function persist(id){fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.tmp';const fd=fs.openSync(tmp,'w',0o600);try{fs.writeFileSync(fd,JSON.stringify({version:1,skinId:id,motionEnabled,audio}));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(tmp,file);}
 try{const saved=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;if(saved&&(saved.version!==1||!validId(saved.skinId)||saved.motionEnabled!==undefined&&typeof saved.motionEnabled!=='boolean'))throw Error('书签皮肤设置不正确');motionEnabled=saved?.motionEnabled!==false;try{audio=audioSettings(saved?.audio);}catch(error){onError(error);}const previousId=saved?.skinId;requested=previousId&&registry(root).skins.some(s=>s.id===previousId)?defaultId:previousId||defaultId;current=loadSkin(root,requested,nativeImage);if(!saved||previousId!==requested)persist(requested);}catch(error){requested=current.id;onError(error);}
 return {list,get:publicSkin,load:id=>{const {regions,...value}=loadSkin(root,id,nativeImage);return value;},select(id){if(id!==defaultId)throw Error('当前仅启用默认书签皮肤');const next=loadSkin(root,id,nativeImage);persist(id);requested=id;current=next;return publicSkin();},setAudioSettings(value){const next=audioSettings(value,audio),previous=audio;audio=next;try{persist(requested);}catch(error){audio=previous;throw error;}return {...audio};},get audio(){return {...audio};},setMotionEnabled(value){if(typeof value!=='boolean')throw Error('动画开关不正确');const previous=motionEnabled;motionEnabled=value;try{persist(requested);}catch(error){motionEnabled=previous;throw error;}return motionEnabled;},get current(){return {...current,motionEnabled,audio:{...audio}};},get requestedId(){return requested;}};
}
module.exports={AUDIO_DEFAULTS,audioSettings,registry,loadSkin,loadSounds,regionsFor,createSkinManager};
