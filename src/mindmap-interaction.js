// Ports, directional fold controls and explicit connection gestures share one controller.
(()=>{
 const graph=MindMapModel,api=NoteMindMap,NS='http://www.w3.org/2000/svg';
 let gesture=null,overlay=null,selectedEdge=null,hover=null,suppressClick=false,lastPointer=null;
 const menu=document.createElement('div');menu.id='mind-expand-menu';menu.className='popover menu';menu.popover='auto';document.body.append(menu);NoteMenus.prepare(menu);
 function svg(tag,attrs){const n=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;}
 function layer(){if(!overlay||overlay.parentNode!==world){overlay=svg('svg',{id:'mind-interaction-layer'});world.append(overlay);}return overlay;}
 function control(holder,kind,exit){let b=holder.querySelector(`[data-mind-control="${kind}"][data-direction="${exit}"]`);if(!b){b=document.createElement('button');b.className='mind-control mind-'+kind;b.dataset.mindControl=kind;b.dataset.direction=exit;b.tabIndex=kind==='expand'?0:-1;holder.append(b);}return b;}
 const controlScale=()=>Math.min(1,Math.max(.45,view.zoom));
 function place(button,box,exit,distance,offset=0){const v=MindMapPaths.vectors[exit];button.style.left=(box.width*(v.x+1)/2+v.x*distance-v.y*offset)+'px';button.style.top=(box.height*(v.y+1)/2+v.y*distance+v.x*offset)+'px';button.style.setProperty('--control-scale',controlScale()/view.zoom);}
 function refresh(){
  const hidden=api.hidden,area=canvas.getBoundingClientRect(),origin=world.getBoundingClientRect(),eligibility=new Map();
  // Use the whole map footprint so folding does not itself disable its controls.
  for(const map of api.maps){const boxes=map.nodes.map(n=>{const r=api.rect(n.id);if(!r)return null;const points=[{x:r.x,y:r.y},{x:r.x+r.width,y:r.y},{x:r.x,y:r.y+r.height},{x:r.x+r.width,y:r.y+r.height}].map(p=>transform.rotate(p,r.rotation,{x:r.x,y:r.y}));return {left:origin.left+Math.min(...points.map(p=>p.x))*view.zoom,right:origin.left+Math.max(...points.map(p=>p.x))*view.zoom,top:origin.top+Math.min(...points.map(p=>p.y))*view.zoom,bottom:origin.top+Math.max(...points.map(p=>p.y))*view.zoom};}).filter(Boolean),left=Math.min(...boxes.map(r=>r.left)),right=Math.max(...boxes.map(r=>r.right)),top=Math.min(...boxes.map(r=>r.top)),bottom=Math.max(...boxes.map(r=>r.bottom)),coverage=Math.max(0,Math.min(right,area.right)-Math.max(left,area.left))*Math.max(0,Math.min(bottom,area.bottom)-Math.max(top,area.top))/(area.width*area.height||1);for(const n of map.nodes)eligibility.set(n.id,coverage>=.06);}
  for(const b of blocks){
   const holder=holders.get(b.id);if(!holder)continue;const found=api.member(b.id),box={width:b.width,height:holder.offsetHeight},font=parseFloat(getComputedStyle(holder.querySelector('.rich-text')).fontSize)||22,eligible=font*view.zoom>=10&&(eligibility.get(b.id)??true);
   holder.classList.toggle('mind-controls-overview',!eligible);holder.classList.toggle('mind-unavailable',hidden.has(b.id));
   for(const exit of graph.directions){
    // Keep a modest screen gap: a little wider when zoomed out, tighter when zoomed in.
    const state=found?graph.exitState(found.map,b.id,exit):{direct:[],pending:[],expanded:[]},branched=state.direct.length>0,gap=Math.max(branched?3:9,Math.min(branched?9:18,(branched?4:13)-2*Math.log2(view.zoom))),distance=(9*controlScale()+gap)/view.zoom;
    const plus=control(holder,'port',exit);plus.textContent='＋';plus.title='单击创建子节点；拖到已有文字块建立连接';plus.setAttribute('aria-label',exit+'方向创建或连接子节点');plus.disabled=locked;place(plus,box,exit,distance,branched?-14/view.zoom:0);plus.onpointerdown=e=>startPort(e,b.id,exit);
    const fold=control(holder,'collapse',exit);fold.hidden=!state.expanded.length;fold.disabled=locked;fold.textContent='−';fold.title='收起此方向子节点，后代全部重置为收起';fold.setAttribute('aria-label',fold.title);place(fold,box,exit,distance,14/view.zoom);fold.onpointerdown=e=>{e.preventDefault();e.stopPropagation();};fold.onclick=e=>{e.stopPropagation();api.collapse(b.id,exit);};
    let more=holder.querySelector(`.mind-expand[data-direction="${exit}"]`);
    if(state.pending.length){
     more=control(holder,'expand',exit);more.hidden=false;more.disabled=locked;more.title='单击恢复一个直接子节点；Shift＋单击恢复当前方向全部直接子节点；Ctrl＋单击展开当前分支全部后代；右键更多';more.setAttribute('aria-label',more.title);
     more.replaceChildren(svg('svg',{viewBox:'0 0 24 16','aria-hidden':'true'}));more.firstChild.append(svg('path',{d:{right:'M10 4l4 4-4 4',left:'M14 4l-4 4 4 4',up:'M8 10l4-4 4 4',down:'M8 6l4 4 4-4'}[exit]}));
     const size=Math.min(19,Math.max(9,font*view.zoom*.65));more.style.setProperty('--pill-width',size*1.65+'px');more.style.setProperty('--pill-height',size+'px');place(more,box,exit,32*controlScale()/view.zoom);more.style.setProperty('--control-scale',1/view.zoom);
     more.onkeydown=e=>{if(!['Enter',' '].includes(e.key))return;e.preventDefault();e.stopPropagation();if(e.repeat)return;operate(b.id,exit,'expand',e.ctrlKey,e.shiftKey);const next=holders.get(b.id)?.querySelector(`.mind-expand[data-direction="${exit}"]:not([hidden])`);(next||canvas).focus();};
     more.onpointerdown=e=>{e.preventDefault();e.stopPropagation();};more.onclick=e=>{e.stopPropagation();operate(b.id,exit,'expand',e.ctrlKey,e.shiftKey);if(e.detail===0)(holders.get(b.id)?.querySelector(`.mind-expand[data-direction="${exit}"]:not([hidden])`)||canvas).focus();};more.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openExpandMenu(e,b.id,exit);};
    }else if(more)more.hidden=true;
   }
  }
  if(lastPointer)updateSensors(lastPointer);
  if(selected.size)selectedEdge=null;const p=document.querySelector(`#mindmap-lines path[data-node="${CSS.escape(selectedEdge||'')}"]`);p?.classList.add('mind-edge-selected');
  if(selectedEdge&&!p)selectedEdge=null;
 }
 function operate(id,exit,kind,all=false,level=false){if(kind==='collapse')api.collapse(id,exit);else api.expand(id,exit,all?'all':level?'level':'next');}
 function openExpandMenu(e,id,exit){document.querySelectorAll(':popover-open').forEach(p=>p.hidePopover());menu.replaceChildren();for(const [label,scope]of [['恢复一个直接子节点','next'],['恢复当前方向全部直接子节点','level'],['展开当前分支全部后代','all']])NoteMenus.item(menu,label,()=>api.expand(id,exit,scope));menu.showPopover();NoteMenus.place(menu,e.clientX,e.clientY);}
 function available(){return !locked&&!space&&!drag&&!draft&&!api.pending&&['text','select'].includes(tool)&&!document.querySelector('dialog[open]')&&!window.NoteBookmark?.compact;}
 function startPort(e,id,exit){if(e.button!==0||!available()||holders.get(id)?.classList.contains('editing'))return;e.preventDefault();e.stopPropagation();canvas.focus();capture(e);gesture={kind:'link',id,exit,pointer:e.pointerId,canvasId:activeId,start:worldPoint(e),client:{x:e.clientX,y:e.clientY},moved:false};selectedEdge=null;}
 function targetAt(e){const holder=document.elementsFromPoint(e.clientX,e.clientY).map(n=>n.closest?.('.text-block')).find(n=>n&&!n.classList.contains('mind-hidden'));return holder?.dataset.id;}
 function showTarget(id,valid){world.querySelectorAll('.mind-target,.mind-target-invalid').forEach(h=>h.classList.remove('mind-target','mind-target-invalid'));if(id)holders.get(id)?.classList.add(valid?'mind-target':'mind-target-invalid');}
 function cancel(){if(!gesture)return false;gesture=null;overlay?.replaceChildren();showTarget();return true;}
 function samples(){return [...document.querySelectorAll('#mindmap-lines path')].map(path=>{const length=path.getTotalLength(),points=[],count=Math.min(2048,Math.max(1,Math.ceil(length/(6/view.zoom))));for(let n=0;n<=count;n++){const p=path.getPointAtLength(length*n/count);points.push({x:p.x,y:p.y});}return {id:path.dataset.node,path,points};});}
 function distance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);}
 function crossing(a,b,c,d){const v={x:b.x-a.x,y:b.y-a.y},w={x:d.x-c.x,y:d.y-c.y},den=v.x*w.y-v.y*w.x;if(Math.abs(den)<1e-8)return null;const x=c.x-a.x,y=c.y-a.y,t=(x*w.y-y*w.x)/den,u=(x*v.y-y*v.x)/den;if(t<0||t>1||u<0||u>1||Math.abs(den)/(Math.hypot(v.x,v.y)*Math.hypot(w.x,w.y)||1)<.4)return null;return {x:a.x+t*v.x,y:a.y+t*v.y};}
 function edgeAt(p){let nearest=null,dist=7/view.zoom;for(const edge of samples())for(let i=1;i<edge.points.length;i++){const d=distance(p,edge.points[i-1],edge.points[i]);if(d<dist){dist=d;nearest=edge.id;}}return nearest;}
 // Window capture runs before marquee/rotation: a control starts exactly one gesture.
 window.addEventListener('pointerdown',e=>{
  if(!canvas.contains(e.target)||!available())return;
  const actual=rotationUnderlyingTarget(e),button=actual?.closest?.('.mind-control');
  if(button){if(e.button!==0&&e.button!==2)return;e.preventDefault();e.stopImmediatePropagation();const id=button.closest('.text-block').dataset.id,exit=button.dataset.direction;if(e.button===2){if(button.dataset.mindControl==='expand')openExpandMenu(e,id,exit);return;}if(button.dataset.mindControl==='port')startPort(e,id,exit);else{capture(e);gesture={kind:'control',control:button.dataset.mindControl,id,exit,pointer:e.pointerId,canvasId:activeId,client:{x:e.clientX,y:e.clientY}};}return;}
  if(e.button!==0||actual?.closest?.('.text-block,.shape,.shape-handle,.font-corner,[data-item]'))return;
  if(e.ctrlKey&&!e.altKey&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();capture(e);canvas.focus();gesture={kind:'cut',pointer:e.pointerId,canvasId:activeId,points:[worldPoint(e)],edges:samples(),length:0,started:performance.now()};selectedEdge=null;return;}
  if(e.shiftKey||e.altKey||e.metaKey)return;const id=edgeAt(worldPoint(e));if(id){e.preventDefault();e.stopImmediatePropagation();selectedEdge=id;selected.clear();canvas.focus();applyView();status.textContent='连接已选中；Delete 断开关系，Ctrl＋左键拖划可划断';}else selectedEdge=null;
 },true);
 window.addEventListener('pointermove',e=>{
  if(!gesture){updateSensors(e);return;}if(e.pointerId!==gesture.pointer)return;e.preventDefault();e.stopImmediatePropagation();const g=gesture,p=worldPoint(e);if(g.canvasId!==activeId){cancel();return;}if(g.kind==='control')return;
  if(g.kind==='link'){g.moved||=Math.hypot(e.clientX-g.client.x,e.clientY-g.client.y)>=5;if(!g.moved)return;const box=api.rect(g.id),a=MindMapPaths.anchor(box,g.exit),trunk={x:a.point.x+a.vector.x*MindMapPaths.stem,y:a.point.y+a.vector.y*MindMapPaths.stem};layer().replaceChildren(svg('path',{d:`M ${a.point.x} ${a.point.y} L ${trunk.x} ${trunk.y} L ${p.x} ${p.y}`,class:'mind-link-preview'}));g.target=targetAt(e);g.valid=false;if(g.target){try{const edge=graph.connection(active(),g.id,g.target,g.exit);graph.canAttach(active(),edge.parentId,edge.childId,edge.exit);g.valid=true;}catch{}}showTarget(g.target,g.valid);}
  else{const last=g.points.at(-1);g.length+=Math.hypot(p.x-last.x,p.y-last.y)*view.zoom;if(g.points.length<2048)g.points.push(p);layer().replaceChildren(svg('polyline',{points:g.points.map(p=>p.x+','+p.y).join(' '),class:'mind-cut-preview'}));}
 },true);
 function finish(e){if(!gesture||e.pointerId!==gesture.pointer)return;e.preventDefault();e.stopImmediatePropagation();const g=gesture;cancel();suppressClick=true;setTimeout(()=>{suppressClick=false;},0);if(locked||g.canvasId!==activeId)return;
  if(g.kind==='control'){if(Math.hypot(e.clientX-g.client.x,e.clientY-g.client.y)<6){operate(g.id,g.exit,g.control,e.ctrlKey,e.shiftKey);}return;}
  if(g.kind==='link'){if(g.moved){const target=targetAt(e);if(target)api.connect(g.id,target,g.exit);}else api.create(g.id,false,g.exit);return;}
  if(g.length<24||performance.now()-g.started>2500)return;const hits=new Map();for(const edge of g.edges)for(let i=1;i<g.points.length;i++)for(let j=1;j<edge.points.length;j++){const hit=crossing(g.points[i-1],g.points[i],edge.points[j-1],edge.points[j]);if(hit){hits.set(edge.id,{...edge,hit});break;}}
  if(hits.size){const effects=[...hits.values()].map(h=>({d:h.path.getAttribute('d'),point:h.hit}));if(api.cut([...hits.keys()]))animateCut(effects);}
 }
 window.addEventListener('pointerup',finish,true);window.addEventListener('pointercancel',()=>cancel(),true);window.addEventListener('blur',()=>cancel());
 canvas.addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'&&gesture){e.preventDefault();e.stopImmediatePropagation();cancel();return;}if(selectedEdge&&['Delete','Backspace'].includes(e.key)&&!e.target.isContentEditable&&!e.target.closest('input,textarea,select')&&!document.querySelector('dialog[open]')&&canvas.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();const id=selectedEdge;selectedEdge=null;api.cut([id]);}},true);
 function animateCut(effects){for(const effect of effects){const path=svg('path',{d:effect.d,class:'mind-cut-fade'}),point=svg('circle',{cx:effect.point.x,cy:effect.point.y,r:5/view.zoom,class:'mind-cut-spark'});layer().append(path,point);setTimeout(()=>{path.remove();point.remove();},420);}}
 function sense(control,on){if(control)for(const button of control.parentElement.querySelectorAll('.mind-control[data-direction="'+control.dataset.direction+'"]'))button.classList.toggle('is-sensed',on);}
 function updateSensors(e){lastPointer=e;if(hover){sense(hover,false);hover=null;}if(!available())return;const area=canvas.getBoundingClientRect();if(e.clientX<area.left||e.clientX>=area.right||e.clientY<area.top||e.clientY>=area.bottom||!canvas.contains(document.elementFromPoint(e.clientX,e.clientY)))return;const p=worldPoint(e);let nearest=12*controlScale()/view.zoom;for(const b of blocks){const h=holders.get(b.id);if(!h||h.classList.contains('editing')||h.classList.contains('mind-hidden')||h.classList.contains('mind-controls-overview'))continue;const local=transform.rotate(p,-(b.rotation||0),{x:b.x,y:b.y});if(local.x<b.x-70/view.zoom||local.x>b.x+b.width+70/view.zoom||local.y<b.y-70/view.zoom||local.y>b.y+h.offsetHeight+70/view.zoom)continue;for(const control of h.querySelectorAll('.mind-port,.mind-collapse')){if(control.hidden)continue;const d=Math.hypot(local.x-b.x-parseFloat(control.style.left),local.y-b.y-parseFloat(control.style.top));if(d<nearest){nearest=d;hover=control;}}}sense(hover,true);}
 canvas.addEventListener('pointerleave',()=>{sense(hover,false);hover=null;lastPointer=null;});
 window.NoteMindMapInteraction={refresh,cancel,get gesture(){return gesture;},get selectedEdge(){return selectedEdge;}};refresh();
})();
