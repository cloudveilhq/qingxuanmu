(()=>{
 const notice=document.createElement('div');notice.id='passthrough-notice';notice.className='popover';notice.hidden=true;notice.setAttribute('role','status');document.body.append(notice);
 let timer,editor=null,range=null;
 function showNotice(text,duration){
  clearTimeout(timer);notice.hidden=false;notice.textContent=text;notice.style.opacity='1';timer=setTimeout(()=>{notice.style.opacity='0';timer=setTimeout(()=>notice.hidden=true,200);},duration);
 }
 function preparationBlockers(){
  return Object.entries({ready:!ready,exiting,locked,drag:!!drag,draft:!!draft,composing:!!document.querySelector('[data-composing="true"]'),dialog:!!document.querySelector('dialog[open]'),recovering:!!window.NoteBookmark?.recovering}).filter(([,value])=>value).map(([key])=>key);
 }
 window.noteApi.onPassthroughPrepare(async(waitForBookmarkRecovery=false)=>{
  let blocked=preparationBlockers();
  // Only a reveal initiated by this switch may wait for bookmark recovery.
  if(waitForBookmarkRecovery&&blocked.length===1&&blocked[0]==='recovering'){
   await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{cleanup();reject(Error('书签展开恢复超时，请稍后再切换穿透'));},3000);
    function cleanup(){clearTimeout(timeout);window.removeEventListener('note-focus-restored',restored);}
    function restored(){if(!window.NoteBookmark.recovering){cleanup();resolve();}}
    window.addEventListener('note-focus-restored',restored);
   });
   blocked=preparationBlockers();
  }
  if(blocked.length){console.warn('穿透准备被拒绝：'+blocked.join('/'));throw Error('请先完成当前编辑或窗口操作，再切换穿透');}
  // Cancel only new, empty ordinary text. Existing empty nodes and typed text stay.
  for(const [id,canvasId] of [...newTextEdits]){
   if(canvasId!==activeId)continue;const block=blocks.find(b=>b.id===id);
   if(block&&!hasTextContent(block.text)&&!MindMapModel.find(active()?.mindMaps,id)){
    newTextEdits.delete(id);discardNewText(block,holders.get(id)?.querySelector('.rich-text'));
    if(id===quickNoteLastId){quickNoteLastId=null;quickNoteActive=false;}
   }
  }
  editor=document.activeElement?.isContentEditable?document.activeElement:null;range=editor?rich.range(editor):null;
  window.NoteOpacity?.close();document.querySelectorAll(':popover-open').forEach(node=>node.hidePopover());
  await flush();await NoteUI.flush();
 });
 window.noteApi.onPassthrough(value=>{
  if(value.error){showNotice('穿透切换未完成：'+value.error,6000);return;}
  clearTimeout(timer);document.body.classList.toggle('note-passthrough',value.active);notice.hidden=!value.active;
  if(value.active){const key=ShortcutModel.display(shortcuts.global.passthrough);showNotice('已穿透 · '+(shortcuts.global.passthrough?key+' 切回':'托盘「退出穿透」切回'),1600);}
 });
 window.noteApi.onPassthroughFocus(()=>{if(editor?.isConnected){editor.contentEditable='true';editor.closest('.text-block')?.classList.add('editing');editor.focus({preventScroll:true});if(range)rich.select(editor,range.start,range.end,range.backward);}else canvas.focus();});
})();
