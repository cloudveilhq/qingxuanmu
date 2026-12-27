// Context actions reuse the same target-aware editor commands.
(()=>{
 const menu=document.createElement('div');menu.id='text-edit-menu';menu.popover='auto';document.body.append(menu);NoteMenus.prepare(menu);
 const actions=[['cut','剪切'],['copy','复制'],['paste','粘贴'],['selectAll','全选'],['delete','删除']];
 canvas.addEventListener('contextmenu',event=>{
  const node=event.target.closest('.rich-text[contenteditable=true]');if(!node||node!==input||locked)return;
  const saved=NoteEditMenu.capture(node);if(!saved||saved.composing)return;event.preventDefault();event.stopPropagation();menu.replaceChildren();
  for(const [action,label] of actions){const selectedText=saved.range.start!==saved.range.end,button=NoteMenus.item(menu,label,()=>{}, {disabled:['cut','copy'].includes(action)&&!selectedText});button.dataset.textEdit=action;button.onpointerdown=e=>e.preventDefault();button.onclick=()=>{NoteMenus.close(menu);Promise.resolve(NoteEditMenu.execute(action,saved)).catch(error=>status.textContent='操作未完成：'+error.message);};}
  menu.showPopover();NoteMenus.place(menu,event.clientX,event.clientY);
 });
 NoteObjectMenu.addSection((section)=>{const host=NoteMenus.group(section,'剪贴板');for(const [action,label] of [['cut','剪切'],['copy','复制'],['paste','粘贴']]){const saved=NoteEditMenu.capture(canvas),button=NoteMenus.item(host,label,()=>NoteEditMenu.execute(action,saved),{disabled:locked||!selected.size&&action!=='paste'});button.dataset.objectClipboard=action;}});
})();
