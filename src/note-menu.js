// Shared presentation for popup commands. No canvas state or command logic lives here.
(()=>{
 let serial=0;
 function decorate(menu){
  if(!window.NoteUI?.icon)return;
  for(const button of menu.querySelectorAll('button')){if(button.querySelector('svg'))continue;const label=button.textContent,match=[[/退出/,'power'],[/帮助/,'help'],[/桌面便签/,'tag'],[/思维导图/,'group'],[/视图/,'eye'],[/删除|回收|清空/,'delete'],[/导出|保存/,'save'],[/读取|打开/,'open'],[/新建|创建|展开/,'plus'],[/画布/,'board'],[/折叠|收起/,'minus'],[/复制/,'copy'],[/粘贴/,'paste'],[/拆组|解除|断开|划断/,'ungroup'],[/成组|导图|分支|连接/,'group'],[/设置|属性|皮肤/,'settings'],[/对齐|文字|命名|适应/,'text'],[/上移|顶层/,'top'],[/下移|底层/,'bottom'],[/选择|包含|触碰/,'select'],[/恢复|返回|重试/,'reopen']].find(([pattern])=>pattern.test(label));const mark=NoteUI.icon(button.dataset.icon||match?.[1]||'menu');mark.classList.add('command-icon');mark.setAttribute('aria-hidden','true');button.prepend(mark);}
 }
 function place(menu,x,y){
  menu.style.right='auto';menu.style.bottom='auto';menu.style.left='8px';menu.style.top='8px';
  const r=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(x,innerWidth-r.width-8))+'px';
  menu.style.top=Math.max(8,Math.min(y,innerHeight-r.height-8))+'px';
 }
 function close(menu){
  const root=menu.closest('.command-root')||menu;
  for(const popup of [...root.querySelectorAll('[popover]'),root].reverse())if(popup.matches(':popover-open'))popup.hidePopover();
 }
 function group(menu,label){
  const section=document.createElement('div');section.className='command-group';section.setAttribute('role','group');
  if(label)section.setAttribute('aria-label',label);
  menu.append(section);return section;
 }
 function item(host,label,handler,{shortcut='',disabled=false}={}){
  const b=document.createElement('button');b.type='button';b.role='menuitem';b.disabled=disabled;
  const text=document.createElement('span');text.className='command-label';text.textContent=label;b.append(text);
  if(shortcut){const key=document.createElement('span');key.className='command-shortcut';key.textContent=shortcut;b.append(key);}
  b.onclick=()=>{close(b);canvas.focus();handler();};host.append(b);return b;
 }
 function submenu(host,label){
  const wrap=document.createElement('div');wrap.className='command-submenu';host.append(wrap);
  const button=item(wrap,label,()=>{});button.onclick=null;button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');
  const arrow=document.createElement('span');arrow.className='command-chevron';arrow.textContent='›';button.append(arrow);
  const popup=document.createElement('div');popup.id='command-submenu-'+(++serial);popup.className='command-menu';popup.popover='auto';popup.role='menu';wrap.append(popup);button.setAttribute('aria-controls',popup.id);
  function open(){
   for(const other of (wrap.closest('.command-root')?.querySelectorAll('.command-menu:popover-open') ?? []))if(other!==popup&&!other.contains(popup))other.hidePopover();
   if(!popup.matches(':popover-open'))popup.showPopover();
   const r=button.getBoundingClientRect(),w=popup.offsetWidth;
   place(popup,r.right+w+8<=innerWidth?r.right+3:r.left-w-3,r.top-5);
  }
  button.onpointerenter=open;button.onclick=open;
  popup.addEventListener('toggle',()=>button.setAttribute('aria-expanded',String(popup.matches(':popover-open'))));
  button.onkeydown=e=>{if(e.key==='ArrowRight'){e.preventDefault();open();popup.querySelector('button:enabled')?.focus();}};
  popup.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='Escape'){e.preventDefault();e.stopPropagation();popup.hidePopover();button.focus();}});
  return popup;
 }
 function prepare(menu){
  menu.classList.add('command-menu','command-root');menu.role='menu';
  const hideChildren=()=>{for(const child of menu.querySelectorAll('.command-menu:popover-open'))child.hidePopover();};
  menu.addEventListener('scroll',hideChildren);
  menu.addEventListener('pointerover',e=>{const button=e.target.closest('button');if(button?.closest('[popover]')===menu&&!button.hasAttribute('aria-haspopup'))hideChildren();});
  menu.addEventListener('keydown',e=>{
   e.stopPropagation();
   if(e.key==='Escape'){e.preventDefault();close(menu);canvas.focus();}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();const popup=e.target.closest('[popover]')||menu;
    const buttons=[...popup.querySelectorAll('button:enabled')].filter(b=>b.closest('[popover]')===popup);
    const index=buttons.indexOf(document.activeElement),step=e.key==='ArrowDown'?1:-1;
    buttons[(index+step+buttons.length)%buttons.length]?.focus();
   }
  });
  menu.addEventListener('keyup',e=>e.stopPropagation());
 }
 window.NoteMenus={place,close,group,item,submenu,prepare,decorate};
})();
