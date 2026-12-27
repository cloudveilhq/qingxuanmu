// Window geometry and one cancellable interaction coordinator; no canvas data.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const ZONE=24,THRESHOLD=5,PULL=24;
function clamp(bounds,area){const width=Math.min(bounds.width,area.width),height=Math.min(bounds.height,area.height);return {x:Math.round(Math.max(area.x,Math.min(bounds.x,area.x+area.width-width))),y:Math.round(Math.max(area.y,Math.min(bounds.y,area.y+area.height-height))),width,height};}
function bookmarkBounds(bounds,display,size){return {...clamp({x:bounds.x+bounds.width/2-size.width/2,y:display.workArea.y,...size},display.workArea),y:display.workArea.y};}
function nearTop(bounds,cursor,display){return cursor.y>=display.bounds.y&&cursor.y<=display.workArea.y+ZONE&&bounds.y<=display.workArea.y+ZONE;}
function load(file){if(!fs.existsSync(file))return null;const p=JSON.parse(fs.readFileSync(file,'utf8'));if(p.version!==1||![p.x,p.y].every(n=>Number.isFinite(n)&&Math.abs(n)<1e6))throw Error('书签位置格式不正确');return p;}
function save(file,bounds){const p={version:1,x:Math.round(bounds.x),y:Math.round(bounds.y)},temp=file+'.'+randomUUID()+'.tmp';fs.mkdirSync(path.dirname(file),{recursive:true});try{fs.writeFileSync(temp,JSON.stringify(p),{flag:'wx'});const fd=fs.openSync(temp,'r+');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}
function createBookmark({win,screen,file,prepare,onSaved=()=>{},onError=()=>{},skin=null,transition=null}){
  if(!skin?.size||!skin.layers?.length)throw Error('挂饰书签缺少有效皮肤');
  let compact=false,book=null,carrier=false,full=null,returnMaximized=false,gesture=null,busy=false,revision=0,operation=Promise.resolve(),hint=false,currentSkin=skin,shaped=false,transientShape=false,lastPosition=null,presenceTimer=null,hoverInside=false;
  try{lastPosition=load(file);}catch(error){onError(error);}
  const send=value=>{if(!win.isDestroyed())win.webContents.send('note-bookmark-state',value);};
  const size=()=>currentSkin.size,bookBounds=()=>book||win.getBounds(),display=()=>screen.getDisplayMatching(compact?bookBounds():win.getBounds());
  const skinInfo=()=>{if(!currentSkin)return null;const {regions,...value}=currentSkin;return value;};
  const rect=target=>{const native=win.getBounds();return {x:target.x-native.x,y:target.y-native.y,width:target.width,height:target.height};};
  function shape(){transientShape=false;const b=bookBounds(),native=win.getBounds(),regions=compact?(currentSkin?.layers?.length?currentSkin.regions:carrier?[{x:0,y:0,width:b.width,height:b.height}]:[]).map(r=>({...r,x:r.x+b.x-native.x,y:r.y+b.y-native.y})):[];if(regions.length||shaped){win.setShape?.(regions);shaped=!!regions.length;}}
  // While the art moves, use its small motion envelope rather than a static
  // per-pixel stencil. The rest of the transparent carrier remains click-through.
  function motionShape(target){if(!transition)return;const b=rect(target),native=win.getBounds(),x=Math.max(0,Math.floor(b.x-6)),y=Math.max(0,Math.floor(b.y-14)),right=Math.min(native.width,Math.ceil(b.x+b.width+6)),bottom=Math.min(native.height,Math.ceil(b.y+b.height+4));win.setShape?.([{x,y,width:right-x,height:bottom-y}]);shaped=true;transientShape=true;}
  function mode(dragging=false,settled=false){send(compact?{mode:'bookmark',fullBounds:full,bookRect:rect(bookBounds())}:{mode:'normal',dragging,transitioning:busy&&!settled});}
  // A hanging ornament must not activate when clicked or acquire a taskbar entry.
  function inputMode(){win.setFocusable(!compact);win.setSkipTaskbar(true);win.setMinimizable(!compact);}
  function ensureTop(){if(!compact||win.isDestroyed()||!win.isVisible()||gesture||busy)return;win.setAlwaysOnTop?.(true,'screen-saver');}
  function checkPresence(){
    if(!compact||win.isDestroyed()||!win.isVisible()||gesture||busy)return;
    const b=bookBounds(),p=screen.getCursorScreenPoint(),x=p.x-b.x,y=p.y-b.y,regions=currentSkin?.layers?.length?currentSkin.regions:[{x:0,y:0,width:b.width,height:b.height}],inside=x>=0&&y>=0&&x<b.width&&y<b.height&&regions.some(r=>x>=r.x-2&&y>=r.y-2&&x<r.x+r.width+2&&y<r.y+r.height+2);
    if(inside!==hoverInside){hoverInside=inside;const native=win.getBounds();send({hover:{inside,x:p.x-native.x,y:p.y-native.y}});}
  }
  function stopPresence(){clearInterval(presenceTimer);presenceTimer=null;hoverInside=false;}
  function startPresence(){stopPresence();ensureTop();presenceTimer=setInterval(checkPresence,100);presenceTimer.unref?.();}
  function setHint(value){if(value!==hint){hint=value;send({hint});}}
  function normalBounds(){if(!compact)return win.isMaximized()?win.getNormalBounds():win.getBounds();const b=bookBounds(),area=display().workArea;return clamp({...full,x:b.x+b.width/2-full.width/2,y:area.y+6},area);}
  function persist(){if(compact){save(file,bookBounds());lastPosition={...bookBounds()};}onSaved();}
  function snapshot(){return {compact,book:book&&{...book},carrier,full:full&&{...full},returnMaximized,maximized:win.isMaximized(),normal:win.isMaximized()?win.getNormalBounds():null,bounds:win.getBounds()};}
  function restore(state){if(win.isDestroyed())return;compact=state.compact;book=state.book;carrier=state.carrier;full=state.full;returnMaximized=state.returnMaximized;inputMode();win.setMinimumSize(compact?size().width:Math.min(360,state.bounds.width),compact?size().height:Math.min(420,state.bounds.height));if(!transition)win.setResizable(!compact);if(win.isMaximized())win.unmaximize();win.setBounds(state.maximized?state.normal:state.bounds);if(state.maximized)win.maximize();shape();mode(false,true);if(compact)startPresence();}
  function cancel(){revision++;const g=gesture;gesture=null;setHint(false);if(transientShape)shape();transition?.cancel();send({dockPreview:null});if(g)restore(g.original);}
  const valid=token=>token===revision&&!win.isDestroyed()&&win.isVisible();
  function run(task){
    const token=++revision,original=snapshot();busy=true;stopPresence();
    operation=(async()=>{let retainVisual=false;try{const result=await task(token);retainVisual=result?.retainVisual===true;return result;}catch(error){onError(error);transition?.cancel();restore(original);return {mode:compact?'bookmark':'normal',error:error.message};}finally{try{if(!retainVisual)await transition?.finish();}catch(error){transition?.cancel();onError(error);}finally{busy=false;if(!win.isDestroyed()){if(transientShape)shape();if(compact&&win.isVisible())startPresence();}}}})();return operation;
  }
  function start(kind,origin){
    if(busy||win.isDestroyed()||!win.isVisible()||!['title','bookmark'].includes(kind)||(kind==='bookmark')!==compact)return {accepted:false};
    cancel();const native=win.getBounds(),bounds=compact?{...bookBounds()}:native;
    const validOrigin=origin&&Number.isFinite(origin.x)&&Number.isFinite(origin.y)&&origin.x>=0&&origin.y>=0&&origin.x<native.width&&origin.y<native.height;
    gesture={kind,cursor:validOrigin?{x:native.x+origin.x,y:native.y+origin.y}:screen.getCursorScreenPoint(),bounds,original:snapshot(),maximized:win.isMaximized(),moved:false};return {accepted:true};
  }
  function updateDock(g,b,p,fromBlank=false){const d=screen.getDisplayNearestPoint(p),target=nearTop(b,p,d)?bookmarkBounds(b,d,size()):null;if(target||g.dockTarget){g.dockTarget=target;if(!busy)send({dockPreview:target?rect(target):null,fromBlank});}if(!busy)setHint(!!target);}
  function dockPosition(b,p,d){return nearTop(b,p,d)?{...b,y:d.workArea.y}:b;}
  function moveBook(target){const previous=bookBounds(),native=win.getBounds();if(carrier)win.setPosition(native.x+target.x-previous.x,native.y+target.y-previous.y);else win.setBounds(target);book={...target};shape();send({bookRect:rect(book)});}
  function move(){
    const g=gesture;if(!g||win.isDestroyed()||busy&&!g.pulled)return;const p=screen.getCursorScreenPoint();let dx=p.x-g.cursor.x,dy=p.y-g.cursor.y;
    if(Math.hypot(dx,dy)>=THRESHOLD)g.moved=true;if(!g.moved)return;const d=screen.getDisplayNearestPoint(p);if(g.maximized){const normal=win.getNormalBounds(),fraction=(g.cursor.x-g.bounds.x)/g.bounds.width;win.unmaximize();g.bounds={...normal,x:Math.round(p.x-normal.width*fraction),y:Math.round(p.y-Math.min(26,g.cursor.y-g.bounds.y))};g.cursor=p;g.maximized=false;dx=dy=0;win.setBounds(g.bounds);}
    let b={...g.bounds,x:Math.round(g.bounds.x+dx),y:Math.round(g.bounds.y+dy)};
    if(g.pulled){g.target=dockPosition(clamp(b,d.workArea),p,d);if(!compact)win.setPosition(g.target.x,g.target.y);updateDock(g,g.target,p);return;}
    if(compact&&dy>=PULL&&dy>Math.abs(dx)/2){
      returnMaximized=false;g.bookmarkBounds={...bookBounds()};g.pulled=true;g.target=clamp({...full,x:p.x-full.width/2,y:p.y-Math.min(g.cursor.y-g.bounds.y,26)},d.workArea);g.bounds={...g.target};g.cursor=p;
      send({capture:true});
      if(!transition){compact=false;book=null;carrier=false;inputMode();shape();win.setResizable(true);win.setBounds(g.target);win.setMinimumSize(Math.min(360,g.target.width),Math.min(420,g.target.height));mode(true);return;}
      g.flow=run(async token=>{
        motionShape(g.bookmarkBounds);
        await transition.run('lift',{bookRect:rect(g.bookmarkBounds)});if(!valid(token))return;await transition.blank?.();if(!valid(token))return;
        compact=false;book=null;carrier=false;inputMode();shape();if(!transition)win.setResizable(true);win.setBounds(g.target);win.setMinimumSize(Math.min(360,g.target.width),Math.min(420,g.target.height));mode(true);
        await transition.run('geometry');if(!valid(token))return;
        if(g.dockTarget)return {retainVisual:true};
        await transition.run('canvas-in');if(valid(token))send({audioAction:'expand'});
      }).then(result=>{if(gesture===g&&!compact)updateDock(g,g.target,screen.getCursorScreenPoint(),result?.retainVisual===true);});return;
    }
    if(compact){b={...clamp({...b,y:d.workArea.y},d.workArea),y:d.workArea.y};moveBook(b);}
    else{b=dockPosition(b,p,d);win.setPosition(b.x,b.y);updateDock(g,b,p);}
  }
  async function end(){
    if(!gesture)return {mode:compact?'bookmark':'normal'};move();const g=gesture;if(g.flow)await g.flow;if(gesture!==g)return {mode:compact?'bookmark':'normal'};move();gesture=null;setHint(false);
    if(compact){if(g.moved)persist();else await expand();return {mode:compact?'bookmark':'normal'};}
    if(g.dockTarget)return collapse({target:g.dockTarget,preview:true});
    if(g.pulled){onSaved();if(!transition)send({audioAction:'expand'});}return {mode:'normal'};
  }
  function collapse({target=null,preview=false}={}){
    if(busy||compact||gesture||win.isDestroyed()||!win.isVisible())return Promise.resolve({mode:compact?'bookmark':'normal'});
    return run(async token=>{
      await prepare();if(!valid(token))return {mode:'normal'};returnMaximized=win.isMaximized();full=returnMaximized?win.getNormalBounds():win.getBounds();target=target||bookmarkBounds(win.getBounds(),display(),size());save(file,target);lastPosition={...target};
      if(preview&&transition){
        motionShape(target);
        await transition.run('hang',{bookRect:rect(target)});if(!valid(token))return {mode:'normal'};
        if(win.isMaximized())win.unmaximize();compact=true;book={...target};carrier=true;inputMode();if(!transition)win.setResizable(false);shape();mode();
      }else{
        await transition?.run('canvas-out');if(!valid(token))return {mode:'normal'};await transition?.blank?.();if(!valid(token))return {mode:'normal'};
        if(win.isMaximized())win.unmaximize();compact=true;book={...target};carrier=false;inputMode();win.setMinimumSize(size().width,size().height);if(!transition)win.setResizable(false);win.setBounds(target);shape();mode();
        await transition?.run('geometry',{bookRect:rect(target)});if(!valid(token))return {mode:'bookmark'};
        motionShape(target);
        await transition?.run('drop',{bookRect:rect(target)});
      }
      if(valid(token)){persist();send({audioAction:'collapse'});}return {mode:'bookmark'};
    });
  }
  function expand(silent=false){
    if(busy||!compact)return false;cancel();const target=normalBounds(),source={...bookBounds()};
    const commit=()=>{compact=false;book=null;carrier=false;inputMode();shape();if(!transition)win.setResizable(true);win.setBounds(target);win.setMinimumSize(Math.min(360,target.width),Math.min(420,target.height));if(returnMaximized){returnMaximized=false;win.maximize();}mode();};
    if(!transition||silent||!win.isVisible()){commit();if(!silent)send({audioAction:'expand'});onSaved();return true;}
    return run(async token=>{
      motionShape(source);
      await transition.run('lift',{bookRect:rect(source)});if(!valid(token))return false;await transition.blank?.();if(!valid(token))return false;commit();
      await transition.run('geometry');if(!valid(token))return false;await transition.run('canvas-in');if(!valid(token))return false;
      send({audioAction:'expand'});onSaved();return true;
    });
  }
  function setMotionEnabled(value){if(currentSkin)currentSkin={...currentSkin,motionEnabled:value};send({motionEnabled:value});}
  function setAudioSettings(value){if(currentSkin)currentSkin={...currentSkin,audio:value};send({audio:value});}
  function setSkin(value){cancel();const previous=compact?{...bookBounds()}:null;currentSkin=value;if(compact){const d=display(),next=size(),target={...clamp({...previous,x:previous.x+(previous.width-next.width)/2,...next},d.workArea),y:d.workArea.y};if(carrier){book=target;shape();}else{book=target;win.setMinimumSize(next.width,next.height);win.setBounds(target);shape();}send({bookRect:rect(target)});persist();checkPresence();ensureTop();}send({skin:skinInfo()});}
  win.on('will-resize',event=>{if(compact||busy){event?.preventDefault?.();return;}if(gesture)cancel();});win.on('hide',()=>{cancel();stopPresence();});win.on('show',()=>{if(compact)startPresence();});win.on('restore',()=>{if(compact)startPresence();});win.on('always-on-top-changed',(_event,value)=>{if(value===false)ensureTop();});win.on('closed',()=>{revision++;gesture=null;stopPresence();});
  const onDisplay=()=>{if(win.isDestroyed())return;cancel();if(compact){const d=display();moveBook({...clamp(bookBounds(),d.workArea),y:d.workArea.y});persist();}else win.setBounds(clamp(win.getBounds(),display().workArea));};
  screen.on?.('display-removed',onDisplay);screen.on?.('display-metrics-changed',onDisplay);win.once('closed',()=>{screen.removeListener?.('display-removed',onDisplay);screen.removeListener?.('display-metrics-changed',onDisplay);});
  function showInitial(){
    full=win.getBounds();book=lastPosition?{...lastPosition,...size()}:bookmarkBounds(full,display(),size());book=clamp(book,screen.getDisplayMatching(book).workArea);book.y=screen.getDisplayMatching(book).workArea.y;
    compact=true;inputMode();win.setMinimumSize(size().width,size().height);win.setBounds(book);shape();mode();startPresence();
  }
  return {showInitial,start,move,end,cancel,expand,collapse,setSkin,setMotionEnabled,setAudioSettings,checkPresence,normalBounds,savePosition:persist,get compact(){return compact;},get busy(){return busy;},get idle(){return operation;},get bookmarkBounds(){return compact?{...bookBounds()}:null;},get lastPosition(){return lastPosition;}};
}
module.exports={ZONE,THRESHOLD,clamp,bookmarkBounds,nearTop,load,save,createBookmark};
