// Browser-local cursors only. No registry, SetSystemCursor or global OS changes.
(()=>{
 if(window.NoteCursors)return;
 const names=new Set(['default','help','progress','wait','crosshair','text','not-allowed','ns-resize','ew-resize','nwse-resize','nesw-resize','move','pointer','grab','grabbing','copy']);
 const cached=new Map(),root=document.documentElement;let pressed=false;
 function resource(name,down){const tip=['default','help','progress','copy'].includes(name)?[4,3]:name==='pointer'?[14,3]:[16,16];return `url("${new URL('../assets/cursors/infinite/'+name+(down?'-pressed':'')+'.svg',location.href).href}") ${tip[0]} ${tip[1]}, ${name}`;}
 function value(name){return names.has(name)?`var(--cursor-${name})`:name;}
 for(const name of names){cached.set(name,[resource(name,false),resource(name,true)]);for(const down of [false,true]){const im=new Image();im.src=new URL('../assets/cursors/infinite/'+name+(down?'-pressed':'')+'.svg',location.href).href;}}
 function setPressed(down){if(down===pressed)return;pressed=down;for(const name of names)root.style.setProperty('--cursor-'+name,cached.get(name)[Number(down)]);}
 for(const name of names)root.style.setProperty('--cursor-'+name,cached.get(name)[0]);
 // Observe only: never consume clicks, capture pointers, move focus or run a timer.
 const options={capture:true,passive:true},sync=event=>{if(event.pointerType==='mouse')setPressed(!!(event.buttons&3));};
 for(const event of ['pointerdown','pointerup','pointermove'])window.addEventListener(event,sync,options);
 window.addEventListener('pointercancel',()=>setPressed(false),options);
 window.addEventListener('blur',()=>setPressed(false));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)setPressed(false);});
 document.addEventListener('pointerleave',()=>setPressed(false),{passive:true});
 window.NoteCursors={value};
})();
