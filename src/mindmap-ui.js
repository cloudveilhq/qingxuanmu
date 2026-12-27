// Adapter over the existing text editor, selection, history and coordinate system.
(()=>{
 const graph=MindMapModel;let pending=null,edgeLayer,contextId=null,refreshing=false,branchMove=null;
 const maps=()=>active()?.mindMaps||[],member=id=>graph.find(maps(),id);
 const chosen=()=>blocks.find(b=>b.id===contextId&&selected.has(b.id))||blocks.find(b=>selected.has(b.id));
 const rect=id=>{const b=blocks.find(b=>b.id===id),h=holders.get(id);return b?{x:b.x,y:b.y,width:b.width,height:h?.offsetHeight||44,rotation:b.rotation||0}:null;};
 function refresh(){
  if(refreshing||!active())return;refreshing=true;
  try{
   const hidden=graph.hidden(maps()),members=new Map(maps().flatMap(map=>map.nodes.map(node=>[node.id,{map,node}])));
   for(const b of blocks){const holder=holders.get(b.id),found=members.get(b.id);if(!holder)continue;holder.classList.toggle('mind-hidden',hidden.has(b.id));holder.classList.toggle('mind-node',!!found);const text=holder.querySelector('.rich-text');const appearance=found?.node||(b.background!==undefined||b.borderColor!==undefined?b:null);Object.assign(text.style,appearance?graph.paint(appearance):{backgroundColor:'',borderColor:''});}
   for(const id of [...selected])if(hidden.has(id))selected.delete(id);
   if(!edgeLayer||edgeLayer.parentNode!==world){edgeLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');edgeLayer.id='mindmap-lines';edgeLayer.setAttribute('aria-label','思维导图连接线');world.prepend(edgeLayer);}
   MindMapPaths.draw(edgeLayer,MindMapPaths.edges(maps(),rect));window.NoteMindMapInteraction?.refresh();
  }finally{refreshing=false;}
 }
 function mutate(fn){if(locked||!active())return;syncActive();const previous=clone({canvases,activeId}),version=dataVersion;try{graph.upgrade(active());fn();dataVersion=6;model.normalizeLibrary(JSON.parse(snapshot()));renderAll();changed();canvas.focus();return true;}catch(error){dataVersion=version;canvases=previous.canvases;useCanvas(previous.activeId);status.textContent='操作未完成：'+error.message;return false;}}
 function center(id=chosen()?.id){return mutate(()=>graph.center(active(),id,uid));}
 function organize(id=chosen()?.id,layout){return mutate(()=>{const found=member(id);if(!found)throw Error('请先选中导图节点');if(layout)found.map.layout=layout;const positions=MindMapLayout.arrange(found.map,blocks,b=>bounds(b));for(const [key,p]of positions)Object.assign(blocks.find(b=>b.id===key),p);});}
 function create(id,sibling=false,exit){
  const source=blocks.find(b=>b.id===id),found=member(id);if(!source)return;if(sibling&&!found?.node.parentId){status.textContent='独立根节点没有同级；按 Tab 创建子节点';return;}
  const parentId=sibling?found.node.parentId:id,explicit=!!exit,direction=exit||(found?graph.direction(found.map,found.node):'right');let next;
  const ok=mutate(()=>{
   if(blocks.length>=2000)throw Error('文字块已达上限');const r=rect(parentId),size=source.fontSize||22;
   next={id:uid(),x:r.x,y:r.y,width:Math.min(360,size*3+14),sizeMode:'auto',text:sibling?'同级主题':'子主题'};
   for(const key of ['fontSize','fontZh','fontEn','color','bold','italic','underline','textAlign'])if(source[key]!==undefined)next[key]=source[key];
   window.NoteUI?.inheritBlock(next,source);
   // Reuse the editor's real font/content measurement before choosing a position.
   const hidden=graph.hidden(maps()),boxes=blocks.filter(b=>!hidden.has(b.id)).map(b=>rect(b.id));
   blocks.push(next);addBlock(next);
   const horizontal=['left','right'].includes(direction),height=holders.get(next.id).offsetHeight,gap=54;
   next.x=r.x+(r.width-next.width)/2;next.y=r.y+(r.height-height)/2;
   if(direction==='right')next.x=r.x+r.width+gap;if(direction==='left')next.x=r.x-next.width-gap;if(direction==='down')next.y=r.y+r.height+gap;if(direction==='up')next.y=r.y-height-gap;
   if(sibling){next.x=horizontal?source.x:source.x+source.width+36;next.y=horizontal?source.y+(holders.get(source.id)?.offsetHeight||height)+30:source.y;}
   let attempts=0;while(attempts++<2001&&boxes.some(b=>next.x<b.x+b.width+18&&next.x+next.width+18>b.x&&next.y<b.y+b.height+18&&next.y+height+18>b.y)){if(horizontal)next.y+=height+30;else next.x+=next.width+36;}
   graph.attach(active(),parentId,next.id,uid,direction,explicit?'explicit':'inherited');selected=new Set([next.id]);
  });
  if(ok){const node=holders.get(next.id).querySelector('.rich-text');tool='text';input=node;node.contentEditable='true';holders.get(next.id).classList.add('editing');node.focus();rich.select(node,0,next.text.length);rememberTextSelection();const box=holders.get(next.id).getBoundingClientRect(),frame=canvas.getBoundingClientRect();let dx=0,dy=0;if(box.left<frame.left+12)dx=box.left-(frame.left+12);else if(box.right>frame.right-12)dx=box.right-(frame.right-12);if(box.top<frame.top+12)dy=box.top-(frame.top+12);else if(box.bottom>frame.bottom-12)dy=box.bottom-(frame.bottom-12);if(dx||dy){window.NoteView?.manualNavigation();view.x-=dx;view.y-=dy;}applyView();}
 }
 const sharing=document.createElement('div');sharing.id='mind-sharing-choice';sharing.className='popover menu';sharing.popover='auto';document.body.append(sharing);NoteMenus.prepare(sharing);
 function visibility(id,value){return mutate(()=>{const n=member(id)?.node;if(n)n.visibilityMode=value;});}
 function chooseVisibility(id){sharing.replaceChildren();for(const [value,label,description]of [['shared','共享内容','任意一个上级来源可见时显示，所有来源都被折叠隐藏后才隐藏。'],['summary','汇总结果','所有上级来源都可见时显示，任意一个来源被折叠隐藏后就隐藏。']]){const button=NoteMenus.item(sharing,label,()=>{visibility(id,value);sharing.hidePopover();});button.dataset.visibility=value;const explanation=document.createElement('small');explanation.textContent=description;button.append(explanation);}sharing.showPopover();const box=holders.get(id).getBoundingClientRect();NoteMenus.place(sharing,box.right+8,box.top);}
 function attach(parentId,childId,exit='right',mode='explicit'){const before=member(childId),ask=!!before&&graph.parents(before.node).length===1&&!before.node.visibilityMode;const ok=mutate(()=>graph.attach(active(),parentId,childId,uid,exit,mode));if(ok&&ask&&graph.parents(member(childId).node).length>1)chooseVisibility(childId);return ok;}
 function expandMap(id=chosen()?.id){return mutate(()=>{const found=member(id);if(!found)throw Error('请先选中导图节点');graph.expandMap(found.map);selected=new Set([id]);});}
 function connect(from,to,exit='right'){const edge=graph.connection(active(),from,to,exit);return attach(edge.parentId,edge.childId,edge.exit);}
 function cut(ids){return mutate(()=>{for(const id of ids)graph.cut(active(),id,uid);});}
 function collapse(id,exit){return mutate(()=>{const found=member(id);if(found){graph.collapse(found.map,id,exit);selected=new Set([id]);}});}
 function expand(id,exit,scope='next'){return mutate(()=>{const found=member(id);if(found)graph.expand(found.map,id,exit,scope);selected=new Set([id]);});}
 function foldNode(id){const found=member(id);if(!found)return;const opening=graph.directions.some(exit=>graph.isClosed(found.map,id,exit));return mutate(()=>{for(const exit of graph.directions)if(opening)graph.expand(found.map,id,exit,'level');else graph.collapse(found.map,id,exit);selected=new Set([id]);});}
 function startBranchMove(id){branchMove=id;selected=new Set([id]);applyView();status.textContent='拖动此节点可移动整条分支；Esc 取消';canvas.focus();}
 function endBranchMove(){branchMove=null;}
 function movingIds(ids,itemId,copy=false){const result=copy?copySelection():new Set(ids);if(itemId===branchMove){const found=member(branchMove);if(found)for(const n of graph.walk(found.map,branchMove))result.add(n.id);}return result;}
 function copyMaps(ids){return graph.selectedMaps(maps(),ids,uid);}
 function copyBundle(items){return copyMaps(new Set(items.map(i=>i.id)));}
 function duplicate(items,dx,dy,relations=copyBundle(items)){const copies=model.duplicate(items,dx,dy,uid),idMap=new Map(items.map((b,i)=>[b.id,copies[i].id]));return {items:copies,mindMaps:graph.duplicateMaps(relations,idMap,uid)};}
 function beforeDelete(ids){if(maps().length)active().mindMaps=graph.removeNodes(maps(),ids,uid);}
 function copySelection(){const result=new Set(selected);for(const id of selected){const found=member(id);if(found&&found.map.rootId===id)for(const n of found.map.nodes)result.add(n.id);}return result;}
 function cancel(){const handled=!!pending||!!branchMove;pending=null;branchMove=null;window.NoteMindMapInteraction?.cancel();canvas.classList.remove('mind-linking');return handled;}
 function link(id,exit='right'){pending={id,exit,canvasId:activeId};canvas.classList.add('mind-linking');status.textContent='点击已有文字块进行连接；支持多个上级，禁止重复与循环；Esc 取消';canvas.focus();}
 canvas.addEventListener('pointerdown',event=>{if(!pending||event.button!==0||space)return;event.preventDefault();event.stopImmediatePropagation();const id=event.target.closest('.text-block')?.dataset.id,p=pending;cancel();if(id&&p.canvasId===activeId)connect(p.id,id,p.exit);},true);
 window.addEventListener('keydown',event=>{
  if(event.isComposing||event.keyCode===229||locked)return;
  if(event.key==='Escape'&&(pending||branchMove&&!drag)){event.preventDefault();event.stopImmediatePropagation();cancel();return;}
  const typing=event.target.isContentEditable||event.target.closest('input,textarea,select');
  if(event.key==='Escape'&&!quickNoteActive&&event.target.isContentEditable){const id=event.target.closest('.text-block')?.dataset.id;if(blocks.some(b=>b.id===id)){event.preventDefault();event.stopImmediatePropagation();event.target.blur();canvas.focus();selected=new Set([id]);textSelection=null;applyView();return;}}
  if(event.target.closest('.mind-control')||typing||document.querySelector('dialog[open]')||document.querySelector(':popover-open')||drag||draft||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||!canvas.contains(event.target)||selected.size!==1||!['text','select'].includes(tool))return;
  const id=[...selected][0];if(!blocks.some(b=>b.id===id))return;
  if(event.key==='Tab'||event.key==='Enter'){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)create(id,event.key==='Enter');}
 },true);
 const settings=document.createElement('dialog');settings.id='mindmap-settings';settings.className='mind-dialog';settings.innerHTML='<form method="dialog"><h3>思维导图设置</h3><label><span>布局</span><select id="mind-layout"><option value="right">向右展开</option><option value="both">左右展开</option><option value="free">自由布局</option></select></label><label><span>连接线</span><select id="mind-line"><option value="curve">平滑曲线</option><option value="straight">直线</option><option value="orthogonal">直角线</option></select></label><label><span>当前节点背景</span><input id="mind-background" type="color" value="#102e3d"></label><label class="mind-check"><input id="mind-transparent" type="checkbox"><span>节点背景透明</span></label><label><span>当前节点边框</span><input id="mind-border" type="color" value="#679fb4"></label><label><span>当前分支线色</span><input id="mind-color" type="color" value="#7acfe6"></label><p>只在点击「整理当前导图」时重新排列；移动、改字和折叠不会自动整理。</p><div class="mind-actions"><button value="cancel">取消</button><button id="mind-apply" type="button">应用样式</button><button id="mind-arrange" type="button">整理当前导图</button></div></form>';document.body.append(settings);
 function openSettings(id=chosen()?.id){const found=member(id);if(!found){status.textContent='请先选中一个思维导图节点';return;}contextId=id;el('mind-layout').value=found.map.layout;el('mind-line').value=found.map.lineStyle;el('mind-background').value=found.node.background==='none'?'#102e3d':found.node.background||'#102e3d';el('mind-transparent').checked=found.node.background==='none';el('mind-border').value=found.node.borderColor||'#679fb4';el('mind-color').value=MindMapPaths.branchColor(found.map,found.node);document.querySelectorAll(':popover-open').forEach(p=>p.hidePopover());settings.showModal();}
 function apply(arrange){const id=contextId;const ok=mutate(()=>{const found=member(id);if(!found)throw Error('节点已不存在');found.map.layout=el('mind-layout').value;found.map.lineStyle=el('mind-line').value;Object.assign(found.node,{background:el('mind-transparent').checked?'none':el('mind-background').value,borderColor:el('mind-border').value,lineColor:el('mind-color').value});if(arrange){const positions=MindMapLayout.arrange(found.map,blocks,b=>bounds(b));for(const [key,p]of positions)Object.assign(blocks.find(b=>b.id===key),p);}});if(ok)settings.close();}
 el('mind-apply').onclick=()=>apply(false);el('mind-arrange').onclick=()=>apply(true);
 const entry=document.createElement('button');entry.id='mindmap-menu';entry.textContent='整理当前导图';entry.disabled=true;entry.onclick=()=>organize();el('app-popover').append(entry);
 window.NoteObjectMenu?.addSection((section,item)=>{
  const b=!item?.type?item:null;if(!b)return;contextId=b.id;const found=member(b.id);
  let host=NoteMenus.submenu(NoteMenus.group(section,'文字设置'),'文字设置');
  const add=(action,label,fn,disabled=false,shortcut='')=>{const button=NoteMenus.item(host,label,fn,{disabled:locked||disabled,shortcut});button.dataset.mindAction=action;};
  add('fit','适应内容（自动尺寸）',()=>mutate(()=>{b.sizeMode='auto';}));
  for(const [value,label]of [['left','文字左对齐'],['center','文字居中'],['right','文字右对齐']])add('align-'+value,label,()=>mutate(()=>{b.textAlign=value;}));
  host=NoteMenus.group(section,'节点操作');
  add('child','创建子节点',()=>create(b.id),false,'Tab');add('connect','连接已有文字块…',()=>link(b.id));
  if(!found){host=NoteMenus.submenu(NoteMenus.group(section,'分支管理'),'分支管理');add('expand-map','展开整张导图',()=>{},true);return;}
  add('sibling','创建同级节点',()=>create(b.id,true),found.node.parentId===null,'Enter');
  host=NoteMenus.group(section,'分支管理');
  add('fold','折叠／展开下级分支',()=>foldNode(b.id),graph.walk(found.map,b.id).length===1);
  host=NoteMenus.submenu(host,'分支管理');
  add('expand-map','展开整张导图',()=>expandMap(b.id),false,shortcutModel.display(shortcuts.canvas.expandMindMap));
  add('move-branch','移动整条分支（再拖动此节点）',()=>startBranchMove(b.id));
  add('cut-help','划断连接',()=>{status.textContent='按住 Ctrl，在空白处按左键划过连接线；也可选中线后按 Delete';},false,'Ctrl＋拖划');
  add('select','选择整张导图',()=>{selected=new Set(found.map.nodes.map(n=>n.id));applyView();});
  add('branch','选择此节点及下级分支',()=>{selected=new Set(graph.walk(found.map,b.id).map(n=>n.id));applyView();});
  host=NoteMenus.group(section,'导图与导出');
  add('arrange','整理当前导图',()=>organize(b.id));add('export','导出思维导图…',()=>window.NoteMindMapExport?.open(b.id));
  host=NoteMenus.submenu(NoteMenus.group(section,'对象管理'),'对象管理');
  if(found.node.parentId!==null)add('cut','断开父连接（保留整条分支）',()=>cut([b.id]));
  add('detach',found.node.parentId===null?'解除整张导图关系（保留文字）':'解除此节点关联（文字保留）',()=>mutate(()=>graph.detach(active(),b.id,uid)));
  add('delete-node','删除此文字块（下级文字保留）',()=>{selected=new Set([b.id]);removeSelection();});
 });
 window.NoteMindMap={visibility,chooseVisibility,expandMap,refresh,member,rect,center,create,attach,connect,cut,collapse,expand,organize,fold:foldNode,movingIds,startBranchMove,endBranchMove,copySelection,copyMaps,duplicate,beforeDelete,copyBundle,cancel,openSettings,mutate,link,get maps(){return maps();},get hidden(){return graph.hidden(maps());},get pending(){return pending;}};
 refresh();
})();
