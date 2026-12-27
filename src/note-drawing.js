// Drawing gestures only. Selection/move/rotate/history/storage remain editor services.
(function(root){
  const geometry=root.NoteShapeGeometry;
  function create(ctx){
    const copy=value=>JSON.parse(JSON.stringify(value));
    let lastPoint={x:0,y:0},shift=false,linePress=null,feedback=null;
    function render(){ctx.render();ctx.controls();}
    function closeTarget(point){
      const s=ctx.state(),d=s.draft;if(s.tool!=='polyline'||d?.kind!=='polyline'||linePress?.dragging||d.points.length<3||d.points.length>=2000)return null;
      const unique=new Set();for(const p of d.points){unique.add(p.x+','+p.y);if(unique.size===3)break;}if(unique.size<3)return null;
      const distance=Math.hypot(point.x-d.points[0].x,point.y-d.points[0].y)*s.zoom;
      return {itemId:d.id,point:{...d.points[0]},snapped:distance<=12,opacity:distance<=12?.95:Math.max(0,(28-distance)/16)*.6};
    }
    function preview(point=lastPoint,constrain=shift){
      lastPoint={...point};shift=constrain;const {draft:d}=ctx.state();if(!d)return;
      if(d.kind==='polyline'){
        try{d.hover=geometry.segment(d.points.at(-1),point,{...ctx.precision(),shift});}catch{d.hover=geometry.segment(d.points.at(-1),point,{shift});}
        feedback=closeTarget(point);if(feedback?.snapped)d.hover={...d.points[0]};
      }else if(d.kind==='shape'){
        if(d.item.type==='arrow')d.item.points[1]=geometry.segment(d.start,point,{shift});
        else Object.assign(d.item,geometry.box(d.start,point,shift));
      }else if(d.kind==='stamp'){d.item.x=point.x;d.item.y=point.y;}
      render();
    }
    function appendLine(point){
      const s=ctx.state(),d=s.draft;if(d?.kind!=='polyline')return;
      if(d.points.length>=2000)throw Error('一条折线最多2000个节点');
      const end=geometry.segment(d.points.at(-1),point,{...ctx.precision(),shift});if(Math.hypot(end.x-d.points.at(-1).x,end.y-d.points.at(-1).y)<1e-6)throw Error('线段长度应大于0');
      if(d.points.length>=3&&Math.hypot(end.x-d.points[0].x,end.y-d.points[0].y)<1e-6){closeLine();return;}
      const points=[...d.points,end],existing=s.shapes.find(i=>i.id===d.id);
      if(existing)existing.points=copy(points);
      else{if(s.shapes.length>=2000)throw Error('图形已达上限');s.shapes.push({id:d.id,type:'polyline',points:copy(points),color:d.color,strokeWidth:d.strokeWidth});}
      d.points=points;d.itemId=d.id;ctx.resetPrecision();ctx.select([d.id]);ctx.changed();preview(lastPoint,shift);
    }
    function closeLine(clicked=false){
      const s=ctx.state(),d=s.draft;if(d?.kind!=='polyline'||d.points.length<3)return;
      if(new Set(d.points.map(p=>p.x+','+p.y)).size<3)throw Error('至少三个不同顶点才能闭合');
      if(d.points.length>=2000)throw Error('一条折线最多2000个节点');
      const item=s.shapes.find(i=>i.id===d.id);if(!item)return;
      item.points=copy([...d.points,d.points[0]]);item.fill=d.fill||'none';
      feedback=clicked?{itemId:item.id,point:{...d.points[0]},snapped:true,opacity:1,closing:true}:null;
      linePress=null;ctx.draft(null);ctx.resetPrecision();ctx.select([item.id]);ctx.changed();render();
    }
    function finish(){
      linePress=null;feedback=null;const {draft:d}=ctx.state();if(!d)return;
      ctx.draft(null);ctx.resetPrecision();render();
    }
    function pointerDown(event,p){
      const s=ctx.state();if(!['polyline','polygon','arrow','rect','ellipse'].includes(s.tool))return false;
      shift=event.shiftKey;lastPoint={...p};const d=s.draft;
      if(d?.kind==='stamp'){
        if(s.shapes.length>=2000)throw Error('图形已达上限');
        d.item.x=p.x;d.item.y=p.y;ctx.draft(null);ctx.commit(d.item);render();return true;
      }
      if(s.tool==='polyline'){
        if(event.button===0&&closeTarget(p)?.snapped){closeLine(true);return true;}
        if(!d&&event.target.closest?.('.shape'))return true;
        linePress={pointer:event.pointerId,start:{...p},clientStart:{x:event.clientX,y:event.clientY},previous:d?copy(d):null,travel:0,dragging:false};ctx.capture(event);
        if(!d){ctx.select([]);ctx.draft({kind:'polyline',id:ctx.uid(),points:[p],hover:p,...ctx.style()});}render();return true;
      }
      if(s.tool==='polygon'){
        if(event.target.closest?.('.shape,.text-block'))return true;ctx.select([]);ctx.controls();ctx.openParameters(event);return true;
      }
      if(s.shapes.length>=2000)throw Error('图形已达上限');
      const item={id:ctx.uid(),type:s.tool,...ctx.style(),...(s.tool==='arrow'?{points:[p,{...p}],...ctx.arrow()}:{...p,width:1,height:1})};
      ctx.draft({kind:'shape',item,start:p,clientStart:{x:event.clientX,y:event.clientY},blank:!event.target.closest?.('.shape,.text-block,.shape-handle,[data-rotation-unit]'),travel:0,pointer:event.pointerId});ctx.capture(event);render();return true;
    }
    function pointerMove(event,p){
      if(linePress&&linePress.pointer===event.pointerId){linePress.travel=Math.max(linePress.travel,Math.hypot(event.clientX-linePress.clientStart.x,event.clientY-linePress.clientStart.y));if(linePress.travel>=5&&!linePress.dragging){linePress.dragging=true;ctx.select([]);ctx.draft({kind:'polyline',id:ctx.uid(),points:[linePress.start],hover:p,...ctx.style()});}}
      const d=ctx.state().draft;if(!d)return false;if(!ctx.inside(event)&&d.kind!=='shape'&&!linePress){if(feedback){feedback=null;render();}return false;}if(d.kind==='shape')d.travel=Math.max(d.travel,Math.hypot(event.clientX-d.clientStart.x,event.clientY-d.clientStart.y));preview(p,event.shiftKey);return true;}
    function pointerUp(event,p=lastPoint){
      if(linePress&&linePress.pointer===event.pointerId&&event.button===0){
        pointerMove(event,p);const press=linePress;linePress=null;
        try{if(press.dragging){const end=geometry.segment(press.start,p,{...ctx.precision(),shift:event.shiftKey}),d=ctx.state().draft;ctx.draft(null);if(Math.hypot(end.x-press.start.x,end.y-press.start.y)>1e-6){if(ctx.state().shapes.length>=2000)throw Error('图形已达上限');ctx.commit({id:d.id,type:'polyline',points:[press.start,end],...ctx.style()});}ctx.resetPrecision();render();}
        else if(press.previous)appendLine(press.start);}
        catch(error){ctx.draft(press.previous);ctx.message(error.message);render();}
        return true;
      }
      const d=ctx.state().draft;if(!d||event.button!==0||d.pointer!==event.pointerId)return false;
      if(d.kind==='shape'){
        const b=ctx.bounds(d.item),travel=Math.max(d.travel||0,Math.hypot(event.clientX-d.clientStart.x,event.clientY-d.clientStart.y));ctx.draft(null);if(travel<5&&['rect','ellipse'].includes(d.item.type)){if(d.blank)ctx.openSize(event,d.start,d.item);}else if(Math.hypot(b.width,b.height)*ctx.state().zoom>=8)ctx.commit(d.item);render();return true;
      }
      return false;
    }
    function pointerCancel(event){if(!linePress||event&&event.pointerId!==linePress.pointer)return false;ctx.draft(linePress.previous);linePress=null;feedback=null;ctx.resetPrecision();render();return true;}
    function arm(){
      finish();const p=ctx.parameters();if(!['regular','star'].includes(p.mode))throw Error('请选择正多边形或星形');
      const item={id:ctx.uid(),type:p.mode,x:lastPoint.x,y:lastPoint.y,count:p.count,radius:p.radius,startAngle:p.startAngle,...(p.mode==='star'?{innerRatio:p.innerRatio}:{}),scaleX:1,scaleY:1,rotation:0,...ctx.style()};
      const bottomHorizontal=item.type==='regular'&&p.bottomHorizontal;if(bottomHorizontal)item.startAngle=geometry.bottomEdgeAngle(item.count);
      geometry.normalize(item);ctx.select([]);ctx.tool('polygon');ctx.draft({kind:'stamp',item,bottomHorizontal});ctx.closeProperties();render();ctx.focus();
    }
    function keyDown(event){
      const d=ctx.state().draft;if(!d)return false;
      if(d.kind==='polyline'&&/^[0-9.\[]$/.test(event.key)&&!event.ctrlKey&&!event.altKey){ctx.focusPrecision(event.key);return true;}
      if(event.key==='Shift'){preview(lastPoint,true);return false;}
      if(event.key==='Escape'){finish();render();return true;}
      if(event.key==='Enter'&&d.kind==='polyline'){if(d.points.length>=3)closeLine();else finish();return true;}
      if(d.kind==='stamp'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)){
        const item=d.item;
        if(['ArrowUp','ArrowDown'].includes(event.key))item.count=Math.max(item.type==='star'?2:3,Math.min(item.type==='star'?100:200,item.count+(event.key==='ArrowUp'?1:-1)));
        else item.radius=Math.max(1,Math.min(1e6,item.radius*(event.key==='ArrowRight'?1.05:1/1.05)));
        if(d.bottomHorizontal)item.startAngle=geometry.bottomEdgeAngle(item.count);
        render();return true;
      }
      return false;
    }
    function keyUp(event){if(event.key==='Shift'&&ctx.state().draft)preview(lastPoint,false);}
    function history(direction){
      const d=ctx.state().draft;if(d?.kind!=='polyline'||(direction==='undo'&&d.points.length<2)||!ctx.canHistory(direction))return false;
      const saved=copy(d);ctx.history(direction);const item=ctx.state().shapes.find(i=>i.id===saved.id);
      ctx.draft({...saved,points:item?copy(item.points):[saved.points[0]],itemId:item?.id||null});ctx.select(item?[item.id]:[]);preview(lastPoint,shift);return true;
    }
    return {cancel(){linePress=null;feedback=null;ctx.draft(null);ctx.resetPrecision();render();},pointerDown,pointerMove,pointerUp,pointerCancel,keyDown,keyUp,finish,arm,precision:()=>linePress?.dragging?preview():appendLine(lastPoint),refresh:()=>preview(),history,get feedback(){return feedback;},get active(){return !!ctx.state().draft;}};
  }
  root.NoteDrawing={create};
})(window);
