// One visual owner: animate the actual editor and actual bookmark, never clones.
(function(root){
  const timing={preview:150,hang:800,lift:120,canvasIn:340,canvasOut:280,drop:180};
  function create({tab,glass,getSkin,onSettled=()=>{}}){
    let active=false,phase='normal',serial=0,animations=[],previewing=false;
    const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    function layout(rect){if(!rect)return;for(const name of ['x','y','width','height'])document.body.style.setProperty('--bookmark-'+name,rect[name]+'px');const skin=getSkin(),top=skin?.layers?.[0];tab.style.transformOrigin=(top?(top.offsetX+top.pivot.x)*skin.scale:rect.width/2)+'px 0px';}
    function stop(){++serial;animations.forEach(a=>a.cancel());animations=[];}
    function stage(value){phase=value;document.body.dataset.bookmarkVisual=value;document.body.classList.remove('opening','closing','top-dock-hint');}
    function animate(node,keys,duration,easing='cubic-bezier(.22,.72,.18,1)'){
      const a=node.animate(keys,{duration:reduced()?Math.min(duration,100):duration,fill:'both',easing});animations.push(a);return a.finished.catch(()=>{});
    }
    function clear(){stop();active=false;previewing=false;stage(document.body.classList.contains('bookmark-mode')?'bookmark':'normal');glass.style.removeProperty('transform-origin');}
    async function preview(rect,fromBlank=false){
      layout(rect);if(previewing)return;stop();active=true;previewing=true;stage('preview');glass.style.transformOrigin='50% 0';
      await Promise.all([animate(glass,[{transform:fromBlank?'scale(.035,.025)':'none',opacity:fromBlank?0:1},{transform:'scale(.035,.025)',opacity:0}],timing.preview),animate(tab,[{opacity:0},{opacity:1}],timing.preview)]);
    }
    async function leave(){if(!previewing)return;stop();previewing=false;const id=serial;stage('preview');
      await Promise.all([animate(glass,[{transform:'scale(.035,.025)',opacity:0},{transform:'none',opacity:1}],timing.preview),animate(tab,[{opacity:1},{opacity:0}],timing.preview)]);if(id===serial)clear();
    }
    async function handle(value){
      if(value.phase==='cancel'){clear();return;}
      if(value.phase==='finish'){if(!active)return;await paint();clear();onSettled();return;}
      layout(value.bookRect);
      if(value.phase==='geometry'){stage('blank');active=true;await window.NoteBookmarkSkins.ready;await Promise.all([...tab.querySelectorAll('img')].map(img=>img.decode()));await paint();return;}
      const startOpacity=Number(getComputedStyle(tab).opacity);stop();active=true;previewing=false;const id=serial;
      if(value.phase==='hang'){
        stage('hanging');await animate(tab,[{transform:'none',opacity:startOpacity,easing:'ease-in-out'},{transform:'translateY(-12px) rotate(-1.2deg)',opacity:1,offset:.4,easing:'ease-in-out'},{transform:'translateY(2px) rotate(.8deg)',opacity:1,offset:.8,easing:'ease-out'},{transform:'none',opacity:1}],timing.hang,'linear');
      }else if(value.phase==='lift'){
        stage('lifting');await animate(tab,[{transform:'none',opacity:1},{transform:'translateY(-12px) rotate(-1deg)',opacity:0}],timing.lift,'ease-in-out');if(id===serial){stage('blank');await paint();}
      }else if(value.phase==='canvas-out'){
        stage('canvas-out');glass.style.transformOrigin=value.origin||'50% 0';await animate(glass,[{transform:'none',opacity:1},{transform:'scale(.035,.025)',opacity:0}],timing.canvasOut);if(id===serial){stage('blank');await paint();}
      }else if(value.phase==='canvas-in'){
        stage('canvas-in');glass.style.transformOrigin=value.origin||'50% 0';await animate(glass,[{transform:'scale(.035,.025)',opacity:0},{transform:'none',opacity:1}],timing.canvasIn);
      }else if(value.phase==='drop'){
        stage('dropping');await animate(tab,[{transform:'translateY(-100%)',opacity:0},{transform:'translateY(1px) rotate(.6deg)',opacity:1,offset:.8},{transform:'none',opacity:1}],timing.drop);
      }
    }
    window.addEventListener('pagehide',clear,{once:true});
    return {handle,preview,leave,clear,layout,get active(){return active;},get previewing(){return previewing;},get phase(){return phase;},timing};
  }
  root.BookmarkTransition={create,timing};
})(window);
