// Mini window control reuses the existing hide action and open-canvas menu.
(()=>{
 const group=document.createElement('div');group.id='mini-controls';group.className='mini-controls';
 const hide=document.createElement('button');hide.id='mini-hide';hide.type='button';hide.title='收起';hide.setAttribute('aria-label','收起');hide.append(NoteUI.icon('minus'),document.createTextNode('收起'));
 const list=document.createElement('button');list.id='mini-canvas-menu';list.type='button';list.title='已打开的画布';list.setAttribute('aria-label','已打开的画布');list.setAttribute('aria-haspopup','menu');list.setAttribute('aria-expanded','false');list.append(NoteUI.icon('down'));
 group.append(hide,list);document.querySelector('.window-actions').prepend(group);
 const panel=el('canvas-popover');let initialized=false,hintTimer;
 function stopHint(){clearTimeout(hintTimer);group.classList.remove('first-mini-hint');list.removeAttribute('data-flashing');}
 function resize(){
  const mini=innerWidth<=420;group.hidden=!mini;
  if(initialized&&mini&&!NoteUI.getState().miniHintSeen){NoteUI.setMiniHintSeen();group.classList.add('first-mini-hint');list.setAttribute('data-flashing','');hintTimer=setTimeout(stopHint,2400);}
  if(!mini)stopHint();
 }
 function toggle(){if(locked)return;if(panel.matches(':popover-open')){panel.hidePopover();return;}NoteUI.openCanvasMenu(list);panel.querySelector('[aria-checked="true"],button:enabled')?.focus();}
 hide.onclick=()=>el('hide').click();list.onclick=toggle;
 list.addEventListener('keydown',event=>{if(event.key!=='ArrowDown')return;event.preventDefault();event.stopPropagation();if(!panel.matches(':popover-open'))toggle();});
 panel.addEventListener('keydown',event=>{
  if(panel.dataset.miniOwner!=='true')return;
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();panel.hidePopover();list.focus();return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key))return;event.preventDefault();event.stopImmediatePropagation();const buttons=[...panel.querySelectorAll('button:enabled')],index=buttons.indexOf(document.activeElement);buttons[(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();
 });
 panel.addEventListener('toggle',()=>{const open=panel.matches(':popover-open');list.setAttribute('aria-expanded',String(open&&panel.dataset.miniOwner==='true'));if(!open)delete panel.dataset.miniOwner;});
 list.addEventListener('click',()=>{if(panel.matches(':popover-open'))panel.dataset.miniOwner='true';});
 list.addEventListener('keydown',()=>{if(panel.matches(':popover-open'))panel.dataset.miniOwner='true';});
 window.addEventListener('pointerdown',stopHint,true);window.addEventListener('resize',resize);
 window.NoteMiniControls={init(){initialized=true;resize();},resize};if(typeof ready!=='undefined'&&ready)window.NoteMiniControls.init();else resize();
})();
