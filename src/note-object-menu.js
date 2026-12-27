// Object menus follow the target. Right-button tap/drag classification lives in note.js.
(()=>{
 const menu=document.createElement('div');menu.id='object-menu';menu.popover='auto';document.body.append(menu);NoteMenus.prepare(menu);
 const providers=[];
 const orders=[['top','置于顶层'],['bottom','置于底层'],['forward','上移一层'],['backward','下移一层']];
 function command(host,label,fn,{shortcut='',disabled=false,action='',order='',clip=''}={}){
  const button=NoteMenus.item(host,label,fn,{shortcut,disabled:locked||disabled});
  if(action)button.dataset.mindAction=action;if(order)button.dataset.order=order;if(clip)button.dataset.objectClipboard=clip;
  if(order){const trial=clone(allItems());button.disabled=locked||!model.reorder(trial,selected,order);}
  return button;
 }
 function reorder(action){if(!locked&&model.reorder(allItems(),selected,action)){applyView();changed();}}
 function clip(action){const saved=NoteEditMenu.capture(canvas);return NoteEditMenu.execute(action,saved);}
 function textSettings(host,block){
  command(host,'适应内容（自动尺寸）',()=>NoteMindMap.mutate(()=>{block.sizeMode='auto';}),{action:'fit'});
  for(const [value,label] of [['left','文字左对齐'],['center','文字居中'],['right','文字右对齐']])command(host,label,()=>NoteMindMap.mutate(()=>{block.textAlign=value;}),{action:'align-'+value});
 }
 function layers(host,actions){for(const [action,label] of orders)if(actions.includes(action))command(host,label,()=>reorder(action),{order:action});}
 function branchMenu(host,block,found){
  command(host,'展开整张导图',()=>NoteMindMap.expandMap(block.id),{action:'expand-map',shortcut:ShortcutModel.display(ShortcutModel.defaults().canvas.expandMindMap)});
  command(host,'选择此节点及下级分支',()=>{selected=new Set(MindMapModel.walk(found.map,block.id).map(n=>n.id));applyView();},{action:'branch'});
 }
 function open(event,item){
  if(locked||!selected.size)return;
  document.querySelectorAll(':popover-open').forEach(popup=>{if(popup.matches(':popover-open'))popup.hidePopover();});
  menu.replaceChildren();
  const items=allItems().filter(entry=>selected.has(entry.id));
  const one=items.length===1?items[0]:null;
  const found=one&&!one.type?NoteMindMap.member(one.id):null;
  const kind=items.length>1?'multi':one?.type?'shape':found?(found.node.parentId===null?'center':'node'):'text';
  const outer=NoteMenus.group(menu,'对象操作'),more=document.createElement('div');
  const copyHint=ShortcutModel.display(ShortcutModel.defaults().canvas.copy),pasteHint=ShortcutModel.display(ShortcutModel.defaults().canvas.paste),cutHint=ShortcutModel.display(ShortcutModel.defaults().canvas.cut),deleteHint=ShortcutModel.display(ShortcutModel.defaults().canvas.delete);
  const copy=()=>clip('copy'),paste=()=>clip('paste'),cut=()=>clip('cut'),remove=()=>removeSelection();
  if(kind==='text'||kind==='node'||kind==='center'){
   const settingsHost=kind==='text'?NoteMenus.submenu(outer,'文字设置'):null;
   if(settingsHost)textSettings(settingsHost,one);
   command(outer,'创建子节点',()=>NoteMindMap.create(one.id),{action:'child',shortcut:'Tab'});
   if(kind==='node')command(outer,'创建同级节点',()=>NoteMindMap.create(one.id,true),{action:'sibling',shortcut:'Enter'});
   if(kind!=='text')command(outer,'折叠／展开下级分支',()=>NoteMindMap.fold(one.id),{action:'fold',disabled:MindMapModel.walk(found.map,one.id).length===1});
   if(kind==='center'){command(outer,'整理当前导图',()=>NoteMindMap.organize(one.id),{action:'arrange'});command(outer,'导出思维导图…',()=>NoteMindMapExport?.open(one.id),{action:'export'});}
  }
  command(outer,'复制',copy,{clip:'copy',shortcut:copyHint});
  command(outer,'粘贴',paste,{clip:'paste',shortcut:pasteHint});
  command(outer,'删除',remove,{shortcut:deleteHint});
  if(kind==='shape')layers(outer,['top','bottom']);
  if(kind==='multi'){
   const grouped=items.every(entry=>entry.groupId&&entry.groupId===items[0].groupId);
   if(!grouped)command(outer,'成组',()=>groupSelection(false),{action:'group'});
   if(items.some(entry=>entry.groupId))command(outer,'拆组',()=>groupSelection(true),{action:'ungroup'});
  }
  command(more,'剪切',cut,{clip:'cut',shortcut:cutHint});
  if(kind==='shape')layers(more,['forward','backward']);
  else if(kind==='multi'){const layer=NoteMenus.submenu(more,'对象层级');layers(layer,['top','bottom','forward','backward']);}
  else {const layer=NoteMenus.submenu(more,'对象层级');layers(layer,['top','bottom','forward','backward']);}
  if(kind==='node'||kind==='center'){const settings=NoteMenus.submenu(more,'文字设置');textSettings(settings,one);}
  if(kind==='text'||kind==='node'||kind==='center')command(more,'连接已有文字块…',()=>NoteMindMap.link(one.id),{action:'connect'});
  if(kind==='node'||kind==='center'){const branch=NoteMenus.submenu(more,'分支管理');branchMenu(branch,one,found);}
  if(kind==='node'){command(more,'整理当前导图',()=>NoteMindMap.organize(one.id),{action:'arrange'});command(more,'导出思维导图…',()=>NoteMindMapExport?.open(one.id),{action:'export'});if(found.node.parentId!==null)command(more,'断开父连接（保留整条分支）',()=>NoteMindMap.cut([one.id]),{action:'cut'});command(more,'解除此节点关联（文字保留）',()=>NoteMindMap.mutate(()=>MindMapModel.detach(active(),one.id,uid)),{action:'detach'});}
  if(kind==='center')command(more,'解除整张导图关系（保留文字）',()=>NoteMindMap.mutate(()=>MindMapModel.detach(active(),one.id,uid)),{action:'detach'});
  if(more.childElementCount){const popup=NoteMenus.submenu(outer,'更多…');popup.closest('.command-submenu').querySelector('button').dataset.menu='more';while(more.firstChild)popup.append(more.firstChild);}
  menu.showPopover();NoteMenus.place(menu,event.clientX,event.clientY);
 }
 window.NoteObjectMenu={addSection(fn){providers.push(fn);},open};
})();
