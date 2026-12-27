// PNG layout and allocation limits; independent of editor state and file I/O.
(function(root){
  const model=typeof module!=='undefined'&&module.exports?require('./note-model'):root.NoteModel;
  const paths=typeof module!=='undefined'&&module.exports?require('./mindmap-paths'):root.MindMapPaths;
  const MAX_PIXELS=16*1024*1024,MAX_EDGE=16384;
  function objectBounds(item,height){
    if(item.type!=='ellipse')return model.bounds(item,height,1);
    // Rotated ellipses have a tighter extent than their rotated rectangle.
    const a=(item.rotation||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),rx=item.width/2,ry=item.height/2;
    const x=item.x+rx*c-ry*s,y=item.y+rx*s+ry*c,dx=Math.hypot(rx*c,ry*s),dy=Math.hypot(rx*s,ry*c);
    return {x:x-dx,y:y-dy,width:dx*2,height:dy*2};
  }
  function contentBox(included,text,mindMaps=[]){
      const boxes=included.map(item=>{
        const height=text?.[item.id]?.height||44;
        if(!Number.isFinite(height)||height<0||height>1e8)throw Error('文字尺寸不正确');
        const b=objectBounds(item,height),width=item.strokeWidth??2;
        // The open arrow head uses SVG's miter join (half-angle .5 radians).
        // Its pointed stroke can extend farther than half the stroke width.
        const pad=item.type==='arrow'&&item.arrowStyle!=='tapered'?width/(2*Math.sin(.5)):item.type?width/2:4;
        return {x:b.x-pad,y:b.y-pad,right:b.x+b.width+pad,bottom:b.y+b.height+pad};
      });
      const byId=new Map(included.filter(b=>!b.type).map(b=>[b.id,b]));
      for(const edge of paths.edges(mindMaps,id=>{const b=byId.get(id);return b?{...b,height:text?.[id]?.height||44}:null;},false))boxes.push(edge.extent);
      const x=Math.floor(Math.min(...boxes.map(b=>b.x))-24),y=Math.floor(Math.min(...boxes.map(b=>b.y))-24);
      return {x,y,width:Math.ceil(Math.max(...boxes.map(b=>b.right))+24)-x,height:Math.ceil(Math.max(...boxes.map(b=>b.bottom))+24)-y};
  }
  function plan(data,options={}){
    const range=options.range||'all',scale=Number(options.scale??2),background=options.background||'transparent';
    if(!['all','selected','viewport'].includes(range)||![1,2].includes(scale)||!['transparent','solid'].includes(background))throw Error('PNG 导出选项不正确');
    const color=options.color||'#ffffff';if(!/^#[\da-f]{6}$/i.test(color))throw Error('背景颜色不正确');
    const board=model.normalizeCanvas(data.canvas),ids=new Set(data.selected||[]),items=[...board.blocks,...board.shapes];
    // Selecting any member exports the complete group, just like the editor.
    const groups=new Set(items.filter(i=>ids.has(i.id)&&i.groupId).map(i=>i.groupId));
    const included=range==='selected'?items.filter(i=>ids.has(i.id)||groups.has(i.groupId)):items;
    if(range!=='viewport'&&!included.length)throw Error(range==='selected'?'请先选择需要导出的对象':'当前画布为空，没有可导出的内容');
    let box,zoom=1;
    if(range==='viewport'){
      const {width,height}=data.viewport||{};
      if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw Error('可视区域尺寸不正确');
      box={x:0,y:0,width:Math.ceil(width),height:Math.ceil(height)};zoom=board.view.zoom;
    }else{
      box=contentBox(included,data.text,board.mindMaps);
    }
    const width=box.width*scale,height=box.height*scale,pixels=width*height,bytes=pixels*16;
    if(!Number.isSafeInteger(pixels)||width>MAX_EDGE||height>MAX_EDGE||pixels>MAX_PIXELS)throw Error(`图片预计为 ${width} × ${height} 像素，超过安全上限（1600 万像素 / 单边 16384）。请降低倍率，或只导出选中对象、当前可视区域。`);
    return {range,scale,background,color,box,zoom,width,height,bytes,ids:included.map(i=>i.id),canvas:{...board,title:data.canvas.title}};
  }
  const api={plan,contentBox,objectBounds,MAX_PIXELS,MAX_EDGE};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NotePNGPlan=api;
})(typeof window!=='undefined'?window:globalThis);
