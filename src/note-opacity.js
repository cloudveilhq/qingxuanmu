// Canvas background preference; intentionally outside document edit history.
(()=>{
 const {default:DEFAULT,min:MIN,max:MAX}=window.NoteUIState.CANVAS_OPACITY;
 const control=document.createElement('div');control.id='canvas-opacity';control.hidden=true;
 const line=document.createElement('div');line.className='opacity-line';
 const fill=document.createElement('div');fill.className='opacity-fill';line.append(fill);
 const cap=document.createElement('button');cap.id='canvas-opacity-cap';cap.type='button';cap.tabIndex=0;cap.setAttribute('role','slider');cap.setAttribute('aria-orientation','vertical');cap.setAttribute('aria-label','拖动画布透明度，双击恢复默认');
 const ticks=document.createElement('div');ticks.className='opacity-ticks';ticks.setAttribute('aria-hidden','true');
 for(let i=0;i<11;i++){const tick=document.createElement('i');tick.style.setProperty('--tick-position',i/10);ticks.append(tick);}
 const warning=document.createElement('p');warning.className='opacity-warning';warning.hidden=true;warning.textContent='系统已关闭透明效果，请到 Windows 设置 › 个性化 › 颜色 打开';
 control.append(line,ticks,cap,warning);canvas.append(control);
 let value=DEFAULT,target=DEFAULT,press=null,middle=null,frame=0,fadeTimer,tickTimer,fadeAnimation,available=true,initialized=false;
 const constrain=n=>Math.max(MIN,Math.min(MAX,n));
 function paint(){
  const position=Math.max(0,Math.min(1,(value-MIN)/(MAX-MIN)));
  control.style.setProperty('--opacity-position',position);
  document.documentElement.style.setProperty('--canvas-alpha',value);
  cap.setAttribute('aria-valuemin',Math.min(MIN,value));cap.setAttribute('aria-valuemax',Math.max(MAX,value));cap.setAttribute('aria-valuenow',Math.round(value*100)/100);cap.setAttribute('aria-valuetext',Math.round(value*100)+'%');
  const active=control.dataset.ticking==='true'?Math.round(position*10):-1;
  [...ticks.children].forEach((tick,i)=>tick.toggleAttribute('data-active',i===active));
 }
 function store(){if(initialized)window.NoteUI.setCanvasOpacity(target);}
 function stopAnimation(){cancelAnimationFrame(frame);frame=0;}
 function animate(next){
  stopAnimation();const start=value,begin=performance.now();target=constrain(next);store();
  function step(now){const t=Math.min(1,(now-begin)/150);value=start+(target-start)*(1-Math.pow(1-t,3));paint();if(t<1)frame=requestAnimationFrame(step);else{value=target;frame=0;paint();}}
  frame=requestAnimationFrame(step);
 }
 function clearTicks(){clearTimeout(tickTimer);delete control.dataset.ticking;paint();}
 function ticking(wheel=false){control.dataset.ticking='true';paint();clearTimeout(tickTimer);if(wheel)tickTimer=setTimeout(clearTicks,500);}
 function endPress(){if(!press)return;const id=press.id;press=null;delete control.dataset.dragging;if(cap.hasPointerCapture(id))cap.releasePointerCapture(id);clearTicks();show();}
 function close(){fadeAnimation?.cancel();fadeAnimation=null;middle=null;endPress();clearTimeout(fadeTimer);control.hidden=true;clearTicks();}
 function fade(){const animation=control.animate([{opacity:1},{opacity:0}],{duration:200});fadeAnimation=animation;animation.finished.then(()=>{if(fadeAnimation===animation)close();}).catch(()=>{});}
 function show(){fadeAnimation?.cancel();fadeAnimation=null;clearTimeout(fadeTimer);control.hidden=false;if(!press)fadeTimer=setTimeout(fade,1500);}
 function setAvailable(enabled){available=enabled;control.dataset.disabled=String(!enabled);cap.disabled=!enabled;warning.hidden=enabled;if(!enabled){endPress();clearTicks();}}
 function consume(event){event.preventDefault();event.stopImmediatePropagation();}
 const typing=()=>document.activeElement?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
 canvas.addEventListener('pointerdown',event=>{
  if(event.button!==1)return;consume(event);
  if(!ready||locked||typing()||window.NoteBookmark?.compact||window.NoteUI?.empty)return;
  middle={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};canvas.setPointerCapture(event.pointerId);
 },true);
 window.addEventListener('pointermove',event=>{if(middle?.id===event.pointerId&&Math.hypot(event.clientX-middle.x,event.clientY-middle.y)>4)middle.moved=true;},true);
 window.addEventListener('pointerup',event=>{
  if(event.button!==1)return;consume(event);const click=middle;middle=null;
  if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  if(click?.id!==event.pointerId||click.moved||typing())return;
  if(!control.hidden)close();else show();
 },true);
 canvas.addEventListener('auxclick',event=>{if(event.button===1)consume(event);},true);
 canvas.addEventListener('mousedown',event=>{if(event.button===1)consume(event);},true);
 canvas.addEventListener('wheel',event=>{
  if(!event.ctrlKey||!event.shiftKey||event.altKey||event.metaKey)return;
  consume(event);if(!ready||locked||window.NoteBookmark?.compact||window.NoteUI?.empty)return;
  show();if(!available)return;
  const units=event.deltaMode===1?40:event.deltaMode===2?canvas.clientHeight:1;
  animate(target-(event.deltaY||event.deltaX)*units*.0005);ticking(true);
 },{capture:true,passive:false});
 control.addEventListener('pointerdown',event=>{
  event.stopPropagation();if(event.button!==0||event.target!==cap||!available||locked)return;
  event.preventDefault();show();stopAnimation();target=value;clearTimeout(fadeTimer);
  const rect=line.getBoundingClientRect(),travel=Math.max(1,rect.height);
  press={id:event.pointerId,y:event.clientY,start:value,travel,moved:false};control.dataset.dragging='true';cap.setPointerCapture(event.pointerId);
 });
 cap.addEventListener('pointermove',event=>{
  if(press?.id!==event.pointerId)return;consume(event);
  if(!press.moved&&Math.abs(event.clientY-press.y)<=4)return;
  press.moved=true;value=target=constrain(press.start-(event.clientY-press.y)/press.travel*(MAX-MIN));paint();store();ticking();
 });
 cap.addEventListener('pointerup',event=>{if(press?.id!==event.pointerId)return;consume(event);endPress();});
 cap.addEventListener('lostpointercapture',endPress);
 window.addEventListener('pointercancel',()=>{middle=null;endPress();},true);
 window.addEventListener('blur',()=>{middle=null;endPress();});
 cap.addEventListener('dblclick',event=>{consume(event);if(!available||locked)return;endPress();clearTicks();animate(DEFAULT);show();});
 control.addEventListener('wheel',event=>{if(!event.ctrlKey||!event.shiftKey)consume(event);},{passive:false});
 cap.addEventListener('keydown',event=>{if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;consume(event);if(!available||locked)return;animate(event.key==='Home'?MIN:event.key==='End'?MAX:target+(['ArrowUp','ArrowRight'].includes(event.key)?.01:-.01));show();});
 control.addEventListener('contextmenu',consume);
 // Capture before other renderer features so an open thermometer owns Escape.
 window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing&&!control.hidden){consume(event);close();}},true);
 if(window.noteApi.transparency){window.noteApi.transparency().then(state=>setAvailable(!state.reduced)).catch(error=>{status.textContent='系统透明效果状态读取失败：'+error.message;});window.noteApi.onTransparency?.(state=>setAvailable(!state.reduced));}
 window.NoteOpacity={init(state){value=target=state.canvasOpacity;initialized=true;paint();},show,close,get open(){return !control.hidden;},get value(){return value;},get target(){return target;},setAvailable};paint();
})();
