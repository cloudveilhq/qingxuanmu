// Same page, same editor DOM: only the visible window chrome changes.
(function(){
  const tab=document.createElement('button');tab.id='top-bookmark';tab.type='button';tab.title='向下拖动展开 · 左右拖动移位 · 单击展开';tab.setAttribute('aria-label','向下拖动或单击展开轻悬幕，左右拖动调整书签位置');document.body.append(tab);
  const notice=document.createElement('div');notice.id='top-dock-notice';notice.setAttribute('role','status');notice.textContent='↑ 松开收纳';document.body.append(notice);
  const art=document.createElement('div');art.className='bookmark-art';art.setAttribute('aria-hidden','true');tab.append(art);let currentSkin=null;
  const audio=BookmarkAudio.create();window.NoteBookmarkAudio=audio;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let motionFrame=0,motionImpulses=[],motionLastTrigger=-Infinity,motionRunning=false,motionAllowed=true,motionNodes=[],motionJoints=[],motionPose=[],motionConfig=BookmarkMotion.config(),nativeHover=null;
  function stopMotion(reset=true){cancelAnimationFrame(motionFrame);motionFrame=0;motionRunning=false;if(reset){motionImpulses=[];motionLastTrigger=-Infinity;motionPose=motionNodes.map(()=>0);motionNodes.forEach(node=>node.style.transform='rotate(0deg)');}}
  function animateMotion(now){
    if(!compact||moving||document.hidden||!motionAllowed||reducedMotion.matches){stopMotion();return;}
    const time=now/1000;motionImpulses=motionImpulses.filter(impulse=>time-impulse.start<motionConfig.duration);if(!motionImpulses.length){stopMotion();return;}
    motionPose=BookmarkMotion.blend(time,motionImpulses,motionJoints,motionConfig);motionNodes.forEach((node,i)=>node.style.transform=`rotate(${motionPose[i]}deg)`);motionFrame=requestAnimationFrame(animateMotion);
  }
  function exciteMotion(event){
    if(!compact||moving||pointer||transition.active||document.hidden||!motionAllowed||reducedMotion.matches||!motionConfig.enabled||!motionNodes.length)return;
    const time=performance.now()/1000;if(time-motionLastTrigger<motionConfig.retrigger)return;motionLastTrigger=time;
    const bounds=tab.getBoundingClientRect(),pin=motionJoints[0].x*currentSkin.scale;motionImpulses.push({start:time,direction:event.clientX-bounds.left<pin?-1:1});
    if(!motionRunning){motionRunning=true;motionFrame=requestAnimationFrame(animateMotion);}
  }
  tab.addEventListener('pointerenter',exciteMotion);
  reducedMotion.addEventListener('change',()=>stopMotion());document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMotion();audio.hover(false);audio.stop();}else if(nativeHover?.inside)exciteMotion({clientX:nativeHover.x,clientY:nativeHover.y});});
  window.addEventListener('pagehide',()=>audio.dispose(),{once:true});
  window.NoteBookmarkMotion={setEnabled:value=>window.noteApi.bookmarkSkin('motion',value).then(enabled=>{motionAllowed=enabled;stopMotion();return enabled;}),get enabled(){return motionAllowed&&!reducedMotion.matches&&motionConfig.enabled;},get running(){return motionRunning;},get angles(){return [...motionPose];}};
  async function applySkin(value){
    if(!value)return;stopMotion();audio.configure(value);currentSkin=value;motionAllowed=value.motionEnabled!==false;motionConfig=BookmarkMotion.config(value.motion);motionJoints=BookmarkMotion.rig(value.layers||[]);motionNodes=[];motionPose=[];art.replaceChildren();tab.classList.toggle('has-skin',!!value.layers?.length);tab.dataset.skin=value.id;
    if(!value.layers?.length)return;
    Object.assign(art.style,{width:value.canvas.width+'px',height:value.canvas.height+'px',transform:`scale(${value.scale})`});
    const joints=new Map();for(const [index,layer] of value.layers.entries()){const joint=motionJoints[index],node=document.createElement('div');node.className='bookmark-joint';node.dataset.joint=layer.id;Object.assign(node.style,{left:joint.dx+'px',top:joint.dy+'px',transform:'rotate(0deg)'});(joint.parent?joints.get(joint.parent):art).append(node);joints.set(layer.id,node);motionNodes.push(node);motionPose.push(0);const image=document.createElement('img');image.dataset.part=layer.id;image.alt='';image.draggable=false;image.src=layer.dataUrl;
      Object.assign(image.style,{left:-layer.pivot.x+'px',top:-layer.pivot.y+'px',width:layer.width+'px',height:layer.height+'px',transformOrigin:layer.pivot.x+'px '+layer.pivot.y+'px'});
      node.append(image);
    }
    await Promise.all([...art.querySelectorAll('img')].map(image=>image.decode()));
  }
  const skinReady=window.noteApi.bookmarkSkin('get').then(applySkin);
  skinReady.catch(error=>{status.textContent='挂饰书签加载失败：'+error.message;console.error('挂饰书签加载失败：',error);});
  window.noteApi.onBookmarkReady(async()=>{
    await skinReady;
    // Animation frames can pause while this login window is still hidden.
    if(!tab.getBoundingClientRect().width)throw Error('书签尚未完成布局');
  });
  window.NoteBookmarkSkins={ready:skinReady,list:()=>window.noteApi.bookmarkSkin('list'),load:id=>window.noteApi.bookmarkSkin('load',id),set:id=>window.noteApi.bookmarkSkin('select',id).then(async value=>{await applySkin(value);return value;}),get current(){return currentSkin;}};
  let compact=false,moving=false,savedFocus=null,pointer=null,starting=null,restoring=false,restoreFrame,composing=false;
  const transition=BookmarkTransition.create({tab,glass:document.querySelector('.glass'),getSkin:()=>currentSkin,onSettled:()=>{
    if(compact&&motionAllowed&&!reducedMotion.matches&&motionConfig.enabled&&motionNodes.length){
      motionImpulses.push({start:performance.now()/1000,direction:.7});if(!motionRunning){motionRunning=true;motionFrame=requestAnimationFrame(animateMotion);}
    }
    if(!compact&&!pointer)restore();
  }});
  window.noteApi.onBookmarkTransition(async value=>{stopMotion(false);audio.cancelHover();await transition.handle(value);});
  window.addEventListener('keydown',event=>{if(!transition.active)return;if(event.key==='Escape'){if(pointer)finish(true);else window.noteApi.windowDrag('cancel');}if(!(event.ctrlKey&&event.key.toLowerCase()==='q')){event.preventDefault();event.stopImmediatePropagation();}},true);
  document.addEventListener('compositionstart',()=>composing=true);document.addEventListener('compositionend',()=>composing=false);
  function remember(){const node=document.activeElement;savedFocus={node,editable:node?.isContentEditable,range:node?.isContentEditable?rich.range(node):null,textSelection:textSelection?clone(textSelection):null,selected:[...selected],input};}
  function restore(){
    if(compact)return;cancelAnimationFrame(restoreFrame);restoring=true;
    restoreFrame=requestAnimationFrame(()=>{const s=savedFocus;restoring=false;moving=false;savedFocus=null;if(!s||exiting){window.dispatchEvent(new Event('note-focus-restored'));return;}
      if(ready&&locked)editable(true);if(s.node?.isConnected){if(s.editable){s.node.contentEditable='true';s.node.closest('.text-block')?.classList.add('editing');}s.node.focus({preventScroll:true});if(s.range&&s.node.isContentEditable)rich.select(s.node,s.range.start,s.range.end,s.range.backward);}
      input=s.input?.isConnected?s.input:input;selected=new Set(s.selected);textSelection=s.textSelection;applyView();window.dispatchEvent(new Event('note-focus-restored'));
    });
  }
  function finish(cancel=false){
    if(!pointer)return;const current=pointer;pointer=null;
    if(current.target.hasPointerCapture(current.id))current.target.releasePointerCapture(current.id);
    Promise.resolve(starting).then(()=>window.noteApi.windowDrag(cancel?'cancel':'end')).then(result=>{if(result?.mode!=='bookmark'&&!compact)restore();else if(!pointer){moving=false;stopMotion();}}).catch(error=>{status.textContent='窗口移动未完成：'+error.message;restore();});
  }
  window.addEventListener('pointerdown',event=>{
    const handle=event.target.closest(compact?'#top-bookmark':'.titlebar');
    if(!handle||transition.active||event.button!==0||event.target.closest('.window-actions,.tab,button:not(#top-bookmark),input,select')||pointer||locked||!ready||composing||drag||document.querySelector('dialog[open]'))return;
    event.preventDefault();event.stopPropagation();stopMotion(false);audio.cancelHover();if(compact)audio.stop();if(!compact)remember();moving=true;
    pointer={id:event.pointerId,target:handle};handle.setPointerCapture(event.pointerId);
    starting=window.noteApi.windowDrag('start',compact?'bookmark':'title',{x:event.clientX,y:event.clientY}).then(result=>{if(!result.accepted){finish(true);return false;}return true;});
  },true);
  window.addEventListener('pointermove',event=>{if(pointer?.id===event.pointerId)Promise.resolve(starting).then(accepted=>{if(accepted&&pointer)window.noteApi.windowDrag('move').catch(()=>finish(true));});},true);
  window.addEventListener('pointerup',event=>{if(pointer?.id===event.pointerId){event.preventDefault();event.stopPropagation();finish();}},true);
  window.addEventListener('pointercancel',()=>finish(true),true);
  window.addEventListener('lostpointercapture',event=>{if(pointer?.target===event.target)finish(true);},true);
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&pointer){event.preventDefault();event.stopImmediatePropagation();finish(true);}else if(compact&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();saveAndHide(undefined,false);}},true);
  // Keyboard activation stays distinct from a pointer drag/click.
  tab.onclick=event=>{if(event.detail===0&&compact)window.noteApi.windowDrag('expand');};
  window.noteApi.onBookmarkPrepare(async()=>{window.NoteOpacity?.close();if(!ready||exiting||composing||drag||document.querySelector('dialog[open]'))throw Error('请先完成当前编辑操作');if(!savedFocus)remember();moving=true;document.querySelectorAll(':popover-open').forEach(node=>node.hidePopover());await flush();});
  window.noteApi.onBookmarkState(value=>{
    if(value.skin)applySkin(value.skin).catch(error=>{status.textContent='挂饰书签加载失败：'+error.message;console.error('挂饰书签加载失败：',error);});
    if(value.hover){nativeHover=value.hover;audio.hover(value.hover.inside&&compact&&!moving&&!pointer&&!transition.active&&!document.hidden);if(value.hover.inside)exciteMotion({clientX:value.hover.x,clientY:value.hover.y});}
    if(value.audio){audio.setPreferences(value.audio);if(currentSkin)currentSkin.audio=value.audio;}
    if('motionEnabled'in value){motionAllowed=value.motionEnabled;if(currentSkin)currentSkin.motionEnabled=value.motionEnabled;stopMotion();}
    if(value.error)status.textContent='收纳未完成：'+value.error;
    if('hint'in value)document.body.classList.toggle('top-dock-hint',value.hint);
    if(value.bookRect)transition.layout(value.bookRect);
    if(value.capture&&pointer){pointer.target=document.body;document.body.setPointerCapture(pointer.id);}
    if('dockPreview'in value){if(value.dockPreview){stopMotion();audio.cancelHover();void transition.preview(value.dockPreview,value.fromBlank);}else void transition.leave();}
    if(value.mode==='bookmark'){
      if(!savedFocus)remember();compact=true;moving=false;
      document.querySelectorAll(':popover-open').forEach(node=>node.hidePopover());
      document.body.style.setProperty('--bookmark-full-width',value.fullBounds.width-12+'px');document.body.style.setProperty('--bookmark-full-height',value.fullBounds.height-12+'px');
      document.body.classList.add('bookmark-mode');tab.focus({preventScroll:true});
    }else if(value.mode==='normal'){
      compact=false;nativeHover=null;audio.hover(false);stopMotion();
      // The bookmark disappears during a pull. Move pointer capture first so
      // the same physical gesture can continue moving the expanded window.
      if(value.dragging&&pointer){pointer.target=document.body;document.body.setPointerCapture(pointer.id);moving=true;}
      document.body.classList.remove('bookmark-mode','top-dock-hint');if(!value.transitioning&&(!value.dragging||!pointer))restore();
    }
    if(value.audioAction){audio.cancelHover();void audio.play(value.audioAction);}
  });
  window.NoteBookmark={get compact(){return compact;},get recovering(){return restoring||moving||transition.active;},get transitioning(){return transition.active;},get dockPreview(){return transition.previewing;},get visualPhase(){return transition.phase;},preservesText:node=>(moving||compact||restoring||transition.active)&&savedFocus?.node===node};
})();
