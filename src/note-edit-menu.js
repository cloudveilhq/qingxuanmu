// Edit commands keep the target captured before the menu steals focus.
(()=>{
 const root=el('app-popover');NoteMenus.prepare(root);
 for(const node of root.querySelectorAll('[data-clipboard],#group,#ungroup,#delete-selection'))node.hidden=true;
 const composingFields=new WeakSet(),fieldUndo=new WeakMap(),fieldRedo=new WeakMap();
 document.addEventListener('compositionstart',event=>{if(event.target.matches('input,textarea'))composingFields.add(event.target);},true);
 document.addEventListener('compositionend',event=>{if(event.target.matches('input,textarea'))composingFields.delete(event.target);},true);
 function capture(node=document.activeElement){
  if(node?.isContentEditable&&node===input){if(node.dataset.composing==='true')return {kind:'rich',node,composing:true};const range=rich.range(node);return range?{kind:'rich',node,id:node.closest('.text-block').dataset.id,board:activeId,range,composing:false,value:blocks.find(b=>b.id===node.closest('.text-block').dataset.id)?.text}:null;}
  if(node&&['INPUT','TEXTAREA'].includes(node.tagName)){const start=node.selectionStart,end=node.selectionEnd;return {kind:'field',node,start,end,direction:node.selectionDirection,value:node.value,composing:composingFields.has(node)};}
  return {kind:'objects',board:activeId,ids:[...selected]};
 }
 async function restore(t,requireCurrent=false){
  if(!t||t.composing)return false;
  if(t.kind==='rich'){
   const block=blocks.find(b=>b.id===t.id),node=holders.get(t.id)?.querySelector('.rich-text');
   if(activeId!==t.board||node!==t.node||!block||block.text!==t.value||node.dataset.composing==='true')return false;
   if(requireCurrent){const current=rich.range(node);if(document.activeElement!==node||!current||current.start!==t.range.start||current.end!==t.range.end||current.backward!==t.range.backward)return false;}
   input=node;node.contentEditable='true';holders.get(t.id).classList.add('editing');selected=new Set([t.id]);textSelection={id:t.id,...t.range};node.focus();rich.select(node,t.range.start,t.range.end,t.range.backward);return true;
  }
  if(t.kind==='field'){
   if(!t.node.isConnected||t.node.value!==t.value||t.start===null||composingFields.has(t.node))return false;
   if(requireCurrent&&(document.activeElement!==t.node||t.node.selectionStart!==t.start||t.node.selectionEnd!==t.end))return false;
   if(!t.node.getClientRects().length){const inPopover=el('property-popover').contains(t.node);if(inPopover){if(!el('property-popover').matches(':popover-open'))el('property-popover').showPopover();}else if(t.node.closest('#text-properties,#shape-properties'))NoteUI.expandAt();if(inPopover||t.node.closest('#text-properties,#shape-properties'))await new Promise(requestAnimationFrame);}
   t.node.focus({preventScroll:true});t.node.setSelectionRange(t.start,t.end,t.direction||'none');return document.activeElement===t.node;
  }
  return activeId===t.board&&t.ids.length===selected.size&&t.ids.every(id=>selected.has(id));
 }
 function rememberFieldEdit(node){const stack=fieldUndo.get(node)||[];stack.push({value:node.value,start:node.selectionStart,end:node.selectionEnd});fieldUndo.set(node,stack);fieldRedo.set(node,[]);}
 function applyFieldHistory(node,from,to){const stack=from.get(node),record=stack&&stack[stack.length-1];if(!record)return false;stack.pop();const next=to.get(node)||[];next.push({value:node.value,start:node.selectionStart,end:node.selectionEnd});to.set(node,next);node.value=record.value;if(record.start!==null&&record.end!==null)node.setSelectionRange(record.start,record.end);node.dispatchEvent(new Event('input',{bubbles:true}));return true;}
 async function execute(action,t){
  if(!await restore(t)){status.textContent='编辑目标已变化，请重新选择';return;}
  if(t.kind==='objects'){
   if(['copy','cut','paste'].includes(action))return clipboardAction(action);
   if(action==='selectAll'){selected=new Set(allItems().filter(i=>!NoteMindMap?.hidden.has(i.id)).map(i=>i.id));applyView();return;}
   if(action==='delete')return removeSelection();if(action==='group'||action==='ungroup')return groupSelection(action==='ungroup');return restoreHistory(action);
  }
  const node=t.node;
  if(action==='undo'||action==='redo'){if(t.kind==='rich')restoreHistory(action);else if(t.kind!=='field'||!applyFieldHistory(node,action==='undo'?fieldUndo:fieldRedo,action==='undo'?fieldRedo:fieldUndo))document.execCommand(action);return;}
  if(action==='selectAll'){if(t.kind==='rich'){rich.select(node,0,t.value.length);rememberTextSelection();}else node.select();return;}
  if(action==='delete'){document.execCommand('forwardDelete');return;}
  if(action==='copy'||action==='cut'){
   let text,html='';
   if(t.kind==='rich'){const data=new DataTransfer();node.dispatchEvent(new ClipboardEvent('copy',{clipboardData:data,bubbles:true,cancelable:true}));text=data.getData('text/plain');html=data.getData('text/html');}
   else text=t.value.slice(t.start,t.end);
   await window.noteApi.textClipboard('write',{text,html});
   if(action==='cut'){
    if(!await restore(t,true)){status.textContent='已复制；内容或选区已变化，保留原文字';return;}
    if(t.kind==='rich'){const block=blocks.find(b=>b.id===t.id);beforeTextChange();commitText(node,block,rich.replace(block,t.range.start,t.range.end,[]),t.range.start);}
    else{rememberFieldEdit(node);document.execCommand('delete');}
   }
   return;
  }
  const data=await window.noteApi.textClipboard('read');if(!await restore(t,true)){status.textContent='粘贴目标已变化，原文字已保留';return;}
  if(t.kind==='rich'){const transfer=new DataTransfer();transfer.setData('text/plain',data.text);if(data.html)transfer.setData('text/html',data.html);node.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true}));}
  else{rememberFieldEdit(node);document.execCommand('insertText',false,data.text);}
 }
 // The Edit submenu retired in round 11; context menus share these commands.
 window.NoteEditMenu={capture,execute};
})();
