// SVG presentation and shape handles. Geometry and editor operations are injected.
(function(root){
  const geometry=root.NoteShapeGeometry,transform=root.NoteTransform;
  const originRings=new WeakMap();let originSerial=0;
  function svg(tag,attrs={}){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));return node;}
  function clearOrigin(entry){for(const node of entry.nodes)node.removeAttribute('mask');entry.animation?.cancel();for(const animation of entry.extraAnimations||[])animation.cancel();entry.overlay.remove();}
  function originRing(surface,feedback,zoom,draft,shapes){
    let entry=originRings.get(surface);
    if(!feedback){if(entry){clearOrigin(entry);originRings.delete(surface);}return null;}
    if(entry?.closing===feedback&&entry.completed)return null;
    if(!entry){
      const id='line-origin-'+(++originSerial),overlay=svg('svg',{width:'100%',height:'100%',class:'line-origin-feedback','aria-hidden':'true'}),defs=svg('defs');
      const gradient=svg('radialGradient',{id:id+'-paint',gradientUnits:'userSpaceOnUse'});
      for(const [offset,color]of [['36%','#164e66'],['50%','#51cce5'],['62%','#d4fbff'],['78%','#39adcf'],['92%','#105b79'],['100%','#092e40']])gradient.append(svg('stop',{offset,'stop-color':color}));
      const mask=svg('mask',{id:id+'-cutout',maskUnits:'userSpaceOnUse',maskContentUnits:'userSpaceOnUse','mask-type':'luminance'}),white=svg('rect',{fill:'white'}),cutout=svg('circle',{fill:'black',class:'line-origin-cutout'});
      mask.append(white,cutout);defs.append(gradient,mask);
      const rim=svg('circle',{class:'line-origin-rim',fill:'none',stroke:'#092f40','vector-effect':'non-scaling-stroke'}),ring=svg('circle',{class:'line-origin-ring',fill:'none',stroke:'url(#'+id+'-paint)','vector-effect':'non-scaling-stroke'});
      overlay.append(defs,rim,ring);surface.parentNode.append(overlay);entry={overlay,ring,rim,gradient,mask,white,cutout,maskId:id+'-cutout',nodes:[]};originRings.set(surface,entry);ring.getBoundingClientRect();
    }else if(!entry.overlay.isConnected)surface.parentNode.append(entry.overlay);
    entry.nodes=[];
    const {ring,rim,gradient,mask,white,cutout}=entry,p=feedback.point;
    for(const circle of [ring,rim,cutout]){circle.setAttribute('cx',p.x);circle.setAttribute('cy',p.y);circle.setAttribute('r',(circle===cutout?13.5:8)/zoom);}
    gradient.setAttribute('cx',p.x);gradient.setAttribute('cy',p.y);gradient.setAttribute('r',12.5/zoom);ring.classList.toggle('is-snapped',feedback.snapped);
    const item=shapes.find(i=>i.id===feedback.itemId),points=[p,...(item?.points||[]),...(draft?.kind==='polyline'?draft.points:[]),...(draft?.hover?[draft.hover]:[])],pad=Math.max(16,(item?.strokeWidth||draft?.strokeWidth||2)/2+2)/zoom;
    const left=Math.min(...points.map(q=>q.x))-pad,top=Math.min(...points.map(q=>q.y))-pad,right=Math.max(...points.map(q=>q.x))+pad,bottom=Math.max(...points.map(q=>q.y))+pad;
    for(const node of [mask,white])for(const [key,value]of Object.entries({x:left,y:top,width:right-left,height:bottom-top}))node.setAttribute(key,value);
    if(feedback.closing){
      if(entry.closing!==feedback){
        entry.animation?.cancel();for(const animation of entry.extraAnimations||[])animation.cancel();entry.closing=feedback;entry.completed=false;
        const duration=root.matchMedia('(prefers-reduced-motion: reduce)').matches?0:170,options={duration,easing:'ease-out',fill:'forwards'};
        for(const circle of [ring,rim,cutout])circle.style.transition='none';
        entry.animation=ring.animate([{r:8/zoom+'px',opacity:.95},{r:'0px',opacity:0}],options);
        entry.extraAnimations=[rim.animate([{r:8/zoom+'px',opacity:.95},{r:'0px',opacity:0}],options),cutout.animate([{r:13.5/zoom+'px',opacity:1},{r:5.5/zoom+'px',opacity:1}],options)];
        entry.animation.onfinish=()=>{entry.completed=true;for(const node of entry.nodes)node.removeAttribute('mask');entry.overlay.remove();};
      }
    }else{
      entry.animation?.cancel();for(const animation of entry.extraAnimations||[])animation.cancel();entry.animation=null;entry.extraAnimations=[];entry.closing=null;entry.completed=false;
      for(const circle of [ring,rim]){circle.style.transition='';circle.style.opacity=feedback.opacity;}cutout.style.transition='';cutout.classList.toggle('has-ring',feedback.opacity>0);
    }
    return entry;
  }
  function beneathOrigin(node,entry){if(entry){node.setAttribute('mask','url(#'+entry.maskId+')');entry.nodes.push(node);}return node;}
  function draw(layer,item,{preview=false,selected=false,zoom=1,arrowPoints,onMove,zIndex=1}={}){
    if(layer.namespaceURI!=='http://www.w3.org/2000/svg'){const viewport=svg('svg',{width:'100%',height:'100%',class:'shape-viewport'});viewport.style.cssText='position:absolute;inset:0;overflow:visible;pointer-events:none;z-index:'+zIndex;layer.append(viewport);layer=viewport;}
    const g=svg('g',{'data-item':item.id||'',color:item.color||'#9deaff',class:preview?'draft-shape':selected?'shape selected':'shape'}),d=geometry.path(item,arrowPoints),fill=geometry.closed(item)?item.fill||'none':'none',width=item.strokeWidth??2;
    if(['rect','ellipse'].includes(item.type)&&item.rotation)g.setAttribute('transform',`rotate(${item.rotation} ${item.x} ${item.y})`);
    if(!preview)g.append(svg('path',{d,fill:fill==='none'?'none':'transparent',stroke:'transparent','stroke-width':Math.max(14,width)/zoom,'pointer-events':fill==='none'?'stroke':'all'}));
    g.append(svg('path',{d,fill,stroke:'currentColor','stroke-width':width,'vector-effect':'non-scaling-stroke','pointer-events':'none','stroke-linejoin':'round'}));
    if(item.type==='arrow'&&item.arrowStyle!=='tapered'){
      const [a,b]=item.points,angle=Math.atan2(b.y-a.y,b.x-a.x),size=Math.min((item.arrowSize||14)/zoom,Math.hypot(b.x-a.x,b.y-a.y)*.4);
      g.append(svg('path',{d:`M${b.x-size*Math.cos(angle-.5)},${b.y-size*Math.sin(angle-.5)} L${b.x},${b.y} L${b.x-size*Math.cos(angle+.5)},${b.y-size*Math.sin(angle+.5)}`,fill:'none',stroke:'currentColor','stroke-width':width,'vector-effect':'non-scaling-stroke','pointer-events':'none'}));
    }
    if(preview)g.style.pointerEvents='none';else g.onpointerdown=event=>onMove?.(event,item);
    layer.append(g);return g;
  }
  function scene(layer,{shapes,items,selected,zoom,drag,draft,lineFeedback,bounds,outline,arrowPoints,onMove,onResize,canRotate,rotation,stack=new Map()}){
    const origin=originRing(layer,lineFeedback,zoom,draft,shapes);
    layer.replaceChildren();const options={zoom,arrowPoints,onMove};
    const painted=new Map();
    for(const item of shapes)painted.set(item.id,beneathOrigin(draw(layer,item,{...options,selected:selected.has(item.id),zIndex:stack.get(item.id)||1}),item.id===lineFeedback?.itemId?origin:null));
    const surface=layer;layer=svg('svg',{width:'100%',height:'100%',class:'shape-controls'});layer.style.cssText='position:absolute;inset:0;overflow:visible;pointer-events:none;z-index:50000';surface.append(layer);
    if(drag?.kind==='move'&&drag.copy)for(const {original} of drag.items)if(original.type){const item=JSON.parse(JSON.stringify(original));if(item.points)item.points=item.points.map(p=>({x:p.x+drag.delta.dx,y:p.y+drag.delta.dy}));else{item.x+=drag.delta.dx;item.y+=drag.delta.dy;}draw(layer,item,{...options,preview:true});}
    for(const item of items.filter(i=>['rect','ellipse'].includes(i.type)&&!(i.groupId&&items.filter(other=>other.groupId===i.groupId).length>1))){
      const pad=4/zoom,unit=svg('g',{'data-item':item.id,class:'shape-corners',transform:`rotate(${item.rotation||0} ${item.x} ${item.y})`});
      // Interior movement belongs to the object's paint order, not the top control layer.
      painted.get(item.id).append(svg('path',{d:geometry.path(item,arrowPoints),fill:'transparent',stroke:'none','pointer-events':'fill',class:'shape-interior-hit'}));unit.onpointerdown=event=>onMove?.(event,item);
      if(!canRotate(items))unit.append(svg('rect',{x:item.x-pad,y:item.y-pad,width:item.width+pad*2,height:item.height+pad*2,class:'shape-selection','pointer-events':'none'}));
      for(const [edge,x,y]of [['nw',item.x,item.y],['ne',item.x+item.width,item.y],['se',item.x+item.width,item.y+item.height],['sw',item.x,item.y+item.height]])unit.append(svg('rect',{x:x-7/zoom,y:y-7/zoom,width:14/zoom,height:14/zoom,fill:'transparent','pointer-events':'all',class:'shape-corner-hit','data-edge':edge}));
      layer.append(unit);
    }
    if(items.length){
      const boxes=items.map(bounds),x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y)),right=Math.max(...boxes.map(b=>b.x+b.width)),bottom=Math.max(...boxes.map(b=>b.y+b.height));
      if(!canRotate(items))layer.append(svg('rect',{x:x-5/zoom,y:y-5/zoom,width:right-x+10/zoom,height:bottom-y+10/zoom,class:'selection-box','pointer-events':'none'}));
      if(items.length===1&&items[0].type&&!['rect','ellipse'].includes(items[0].type)&&draft?.itemId!==items[0].id){
        const item=items[0],parameter=geometry.parametric(item),frame=parameter?transform.frame([item],item.rotation||0,outline):null,points=frame?frame.corners:item.points||outline(item);
        const handle=(p,index,box=false,list=points)=>{const h=svg('circle',{cx:p.x,cy:p.y,r:(box?4:6)/zoom,class:'shape-handle',[box?'data-resize':'data-handle']:index});h.onpointerdown=event=>onResize(event,item,index,list[(index+2)%4],box||parameter);layer.append(h);};
        points.forEach((p,index)=>{if(points.length<=200||index===0||index===points.length-1)handle(p,index);});
        if(item.type==='polyline'){const corners=transform.frame([item],item.rotation||0,outline).corners;corners.forEach((p,i)=>handle(p,i,true,corners));}
      }
    }
    rotation(items);
    if(draft?.kind==='polygon'&&draft.points.length){const points=[...draft.points,...(draft.hover?[draft.hover]:[])];layer.append(svg('polyline',{points:points.map(p=>p.x+','+p.y).join(' '),class:'polygon-preview','pointer-events':'none'}));draft.points.forEach(p=>layer.append(svg('circle',{cx:p.x,cy:p.y,r:4/zoom,class:'polygon-vertex','pointer-events':'none'})));}
    else if(draft?.kind==='shape'||draft?.kind==='stamp')draw(layer,draft.item,{...options,preview:true});
    else if(draft?.kind==='polyline'&&draft.hover){const a=draft.points.at(-1);layer.append(beneathOrigin(svg('path',{class:'polyline-live-preview',d:`M${a.x},${a.y} L${draft.hover.x},${draft.hover.y}`,fill:'none',stroke:draft.color||'#9deaff','stroke-width':draft.strokeWidth||2,'stroke-opacity':.7,'vector-effect':'non-scaling-stroke','pointer-events':'none'}),origin));}
    if(drag?.kind==='marquee'){const a=drag.start,b=drag.end;layer.append(svg('rect',{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y),class:'marquee','pointer-events':'none'}));}
  }
  root.NoteShapeRenderer={svg,draw,scene};
})(window);
