// View navigation reuses the editor's measured geometry, selection and history.
(()=>{
 const locators=document.createElement('div');locators.id='view-locators';locators.setAttribute('aria-hidden','true');canvas.append(locators);
 let navigating=false,windowBusy=false,autoBoard='',pendingResize=false,resizeTimer,request=0;
 function manualNavigation(){autoBoard='';pendingResize=false;request++;clearTimeout(resizeTimer);}
 function canFit(){return ready&&!locked&&!drag&&!draft&&!window.NoteUI?.empty&&activeId&&!window.NoteBookmark?.compact&&!window.NoteBookmark?.recovering;}
 function fitCurrent(){const padding=32+Math.max(0,...shapes.map(s=>(s.strokeWidth||2)/2));for(let i=0;i<2;i++){view=model.fitView(contentBoxes(),canvas.clientWidth,canvas.clientHeight,padding);applyView();}changed();}
 // Only native viewport resize requests a fit; property rows and edits merely refresh locators.
 function resizeFit(){clearTimeout(resizeTimer);if(!pendingResize||autoBoard!==activeId||!autoBoard||!canFit()||navigating)return;resizeTimer=setTimeout(()=>{if(pendingResize&&autoBoard===activeId&&autoBoard&&canFit()&&!navigating){pendingResize=false;fitCurrent();}},100);}
 function visibleItems(){const hidden=window.NoteMindMap?.hidden||new Set();return allItems().filter(item=>!hidden.has(item.id));}
 function contentBoxes(){const boxes=visibleItems().map(item=>bounds(item));for(const edge of MindMapPaths.edges(active()?.mindMaps||[],id=>{const b=blocks.find(b=>b.id===id);return b?{...b,height:holders.get(id)?.offsetHeight||44}:null;}))boxes.push({x:edge.extent.x,y:edge.extent.y,width:edge.extent.right-edge.extent.x,height:edge.extent.bottom-edge.extent.y});return boxes;}
 function windowState(value){const button=el('maximize'),label=value.maximized?'还原窗口':'最大化';button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(value.maximized));button.replaceChildren(NoteUI.icon(value.maximized?'restore':'maximize'));}
 async function toggleWindow(){if(windowBusy||navigating||locked||window.NoteBookmark?.transitioning)return;windowBusy=true;try{windowState(await window.noteApi.windowDrag('toggle-maximize'));}catch(error){status.textContent='窗口调整未完成：'+error.message;}finally{windowBusy=false;}}
 async function fitAll(){
  if(navigating||windowBusy||!canFit())return;navigating=true;el('home').setAttribute('aria-busy','true');const board=activeId,token=++request;
  try{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(token!==request||activeId!==board||!canFit())return;
   autoBoard=board;pendingResize=false;fitCurrent();
  }catch(error){status.textContent='查看全部内容未完成：'+error.message;}finally{navigating=false;el('home').setAttribute('aria-busy','false');resizeFit();}
 }

 function update(){
  if(window.NoteUI?.empty&&autoBoard)manualNavigation();
  resizeFit();
  const wanted=new Set(),current=new Map([...locators.children].map(node=>[node.dataset.id,node]));if(ready&&!locked&&!window.NoteUI?.empty&&view.zoom<.15)for(const item of visibleItems()){
   const b=bounds(item),small=item.type?(Math.max(b.width,b.height)*view.zoom<12||((!item.fill||item.fill==='none')&&(item.strokeWidth||2)*view.zoom<.75)):(Math.max(b.width,b.height)*view.zoom<24&&(item.fontSize||22)*view.zoom<5);if(!small)continue;
   const width=item.type?14:Math.max(14,b.width*view.zoom),height=item.type?14:Math.max(14,b.height*view.zoom),x=view.x+(b.x+b.width/2)*view.zoom,y=view.y+(b.y+b.height/2)*view.zoom;if(x+width/2<0||x-width/2>canvas.clientWidth||y+height/2<0||y-height/2>canvas.clientHeight)continue;
   wanted.add(item.id);let marker=current.get(item.id);if(!marker){marker=document.createElement('div');marker.className='view-locator';marker.dataset.id=item.id;locators.append(marker);}marker.style.cssText=`left:${x}px;top:${y}px;width:${Math.min(width,canvas.clientWidth)}px;height:${Math.min(height,canvas.clientHeight)}px`;
  }
  for(const marker of [...locators.children])if(!wanted.has(marker.dataset.id))marker.remove();
 }
 el('home').onclick=fitAll;el('maximize').onclick=toggleWindow;el('maximize').onpointerdown=event=>event.preventDefault();
 document.querySelector('.titlebar').addEventListener('dblclick',event=>{if(event.target.closest('.window-actions,.tabs-row,button,input,select'))return;event.preventDefault();event.stopPropagation();void toggleWindow();});
 window.noteApi.onWindowState(windowState);window.noteApi.windowDrag('window-state').then(windowState).catch(error=>status.textContent='窗口状态读取失败：'+error.message);
 document.addEventListener('DOMContentLoaded',update);window.addEventListener('resize',()=>{if(autoBoard===activeId&&autoBoard)pendingResize=true;requestAnimationFrame(update);});window.NoteView={fitAll,toggleWindow,update,manualNavigation,get autoFit(){return !!autoBoard&&autoBoard===activeId;},get busy(){return navigating||windowBusy;}};
})();
