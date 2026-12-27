// The close choice is part of the existing page; actions reuse bookmark/save-exit paths.
(()=>{
 const popup=document.createElement('div');popup.id='close-popover';popup.className='popover close-popover';popup.popover='auto';popup.setAttribute('role','dialog');popup.setAttribute('aria-labelledby','close-heading');
 popup.innerHTML='<div class="close-heading"><strong id="close-heading">关闭方式</strong><button id="close-dismiss" aria-label="取消关闭"></button></div><button id="close-bookmark" class="close-choice close-primary" autofocus><span><strong>收起（顶部书签＋托盘图标）</strong><small>顶部留一个小书签，点它就回来</small></span><span class="close-return" aria-hidden="true">Enter</span></button><button id="close-quit" class="close-choice"><span><strong>彻底关闭</strong><small>保存并退出</small></span></button><label class="close-remember"><input id="close-remember" type="checkbox">记住选择，下次不再问</label><p class="close-hint">小提示：此处按 <span class="close-kbd">Esc</span> 只关闭选择框；无弹窗、未编辑且未选中对象时才收起主窗口</p>';
 document.body.append(popup);el('close-dismiss').append(NoteUI.icon('close'));el('close-bookmark').prepend(NoteUI.icon('bookmark'));el('close-quit').prepend(NoteUI.icon('power'));let busy=false;
 async function execute(action,remember){
  if(busy)return;busy=true;
  try{if(remember!==undefined)NoteUI.setCloseAction(remember?action:null);await NoteUI.flush();popup.hidePopover();if(action==='bookmark')await saveAndHide(undefined,true);else window.noteApi.quit();}
  catch(error){status.textContent='关闭未完成：'+error.message;}finally{busy=false;}
 }
 popup.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();popup.hidePopover();el('close').focus();}});
 el('close-dismiss').onclick=()=>popup.hidePopover();
 for(const action of ['bookmark','quit'])el('close-'+action).onclick=()=>execute(action,el('close-remember').checked);
 el('close').onpointerdown=event=>event.preventDefault();
 function openClose(event){
  const action=NoteUI.getState().closeAction;if(action&&!event.shiftKey){void execute(action);return;}
  if(popup.matches(':popover-open')){popup.hidePopover();return;}
  el('close-remember').checked=true;popup.showPopover();const r=(el('close').getClientRects().length?el('close'):el('app-menu')).getBoundingClientRect();popup.style.left=Math.max(8,r.right-popup.offsetWidth)+'px';popup.style.top=Math.min(r.bottom+6,innerHeight-popup.offsetHeight-8)+'px';  el('close-bookmark').focus();
 }
 el('close').onclick=event=>{
  if(busy||locked||drag||draft||window.NoteBookmark?.recovering||document.querySelector('dialog[open]'))return;
  openClose(event);
 };
 window.addEventListener('resize',()=>{if(popup.matches(':popover-open'))popup.hidePopover();});
})();
