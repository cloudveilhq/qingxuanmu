// Shared geometry only; native top-layer transitions handle enter/exit lifetime.
(()=>{
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 window.NotePopupMotion={afterExit(popup,fn){queueMicrotask(()=>{if(popup.matches(':popover-open,[open]'))return;void popup.offsetHeight;let settled=false;const run=()=>{if(settled||popup.matches(':popover-open,[open]'))return;settled=true;fn();};const timer=setTimeout(run,220);Promise.allSettled(popup.getAnimations().map(a=>a.finished)).then(()=>{clearTimeout(timer);run();});});},async exitWindow(){if(reduce())return;const body=document.body;const effect=body.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.985)'}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)',fill:'forwards'});await effect.finished.catch(()=>{});},resetWindow(){document.body.getAnimations().forEach(a=>a.cancel());}};
 if(document.title==='轻悬幕设置'&&!reduce())document.body.animate([{opacity:0,transform:'scale(.985)'},{opacity:1,transform:'scale(1)'}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)'});
 let pointer={x:innerWidth/2,y:innerHeight/2};
 document.addEventListener('pointerdown',e=>pointer={x:e.clientX,y:e.clientY},true);
 document.addEventListener('beforetoggle',e=>{
  const popup=e.target;if(!(popup instanceof HTMLElement)||!popup.matches('[popover],dialog')||e.newState!=='open')return;
  if(popup.matches('dialog')){popup.style.setProperty('--popup-origin','center');return;}
  if(popup.matches('.menu,.command-menu'))window.NoteMenus?.decorate(popup);
  // Most callers place synchronously after showPopover; defer until that layout.
  queueMicrotask(()=>{if(!popup.matches(':popover-open'))return;const w=popup.offsetWidth,h=popup.offsetHeight;
   const x=Math.max(8,Math.min(parseFloat(popup.style.left)||pointer.x,innerWidth-w-8)),y=Math.max(8,Math.min(parseFloat(popup.style.top)||pointer.y,innerHeight-h-8));
   popup.style.left=x+'px';popup.style.top=y+'px';popup.style.setProperty('--popup-origin',`${Math.max(0,Math.min(w,pointer.x-x))}px ${Math.max(0,Math.min(h,pointer.y-y))}px`);
  });
 },true);
})();
