// Reuse the editor's SVG renderer and a style snapshot of its live text DOM.
// No editor/preload/IPC is loaded in this isolated page.
(function(){
  window.renderPNG=async function(data,plan){
    Object.assign(document.documentElement.style,{width:plan.box.width+'px',height:plan.box.height+'px',background:plan.background==='solid'?plan.color:'transparent'});
    const fonts=[];
    for(const font of data.fonts||[]){
      if(!/^NoteLanguageFont\d+$/.test(font.alias)||!['zh','en'].includes(font.language)||typeof font.family!=='string'||font.family.length>200)throw Error('字体快照格式不正确');
      const face=new FontFace(font.alias,font.family==='Noto Serif CJK SC'?'url("../assets/fonts/NotoSerifSC-VF.ttf")':font.family==='Noto Sans CJK SC'?'url("../assets/fonts/NotoSansSC-VF.ttf")':font.bundled?'url("../assets/fonts/MaShanZheng-Regular.ttf")':`local(${JSON.stringify(font.family)})`,{unicodeRange:font.language==='en'?'U+0000-024F,U+1E00-1EFF,U+2000-206F':'U+2E80-9FFF,U+F900-FAFF,U+FE10-FE6F,U+FF00-FFEF,U+20000-323AF'});
      document.fonts.add(face);fonts.push(face.load().catch(()=>{}));
    }
    await Promise.all(fonts);
    const world=document.getElementById('export-world'),ids=new Set(plan.ids),view=plan.canvas.view;
    document.body.style.background=plan.background==='solid'?plan.color:'transparent';
    world.style.transform=plan.range==='viewport'?`translate(${view.x}px,${view.y}px) scale(${view.zoom})`:`translate(${-plan.box.x}px,${-plan.box.y}px)`;
    const stack=new Map(NoteModel.stackOrder([...plan.canvas.blocks,...plan.canvas.shapes]).map((item,index)=>[item.id,index+1]));
    for(const item of plan.canvas.shapes)if(ids.has(item.id)){const layer=NoteShapeRenderer.svg('svg',{width:plan.box.width,height:plan.box.height});layer.style.zIndex=stack.get(item.id);world.append(layer);NoteShapeRenderer.draw(layer,item,{zoom:plan.zoom,arrowPoints:NoteModel.arrowPoints});}
    if(plan.canvas.mindMaps?.length){const byId=new Map(plan.canvas.blocks.map(b=>[b.id,b]));const measure=id=>{const b=ids.has(id)&&byId.get(id);return b?{...b,height:data.text?.[id]?.height||44}:null;};const lines=NoteShapeRenderer.svg('svg',{width:plan.box.width,height:plan.box.height});lines.style.zIndex='0';lines.id='export-mindmap-lines';MindMapPaths.draw(lines,MindMapPaths.edges(plan.canvas.mindMaps,measure,false));world.append(lines);}
    const texts=[];
    for(const block of plan.canvas.blocks)if(ids.has(block.id)){
      const snapshot=data.text?.[block.id];if(!snapshot)throw Error('缺少文字快照，请稍后重试');
      const holder=document.createElement('div');holder.className='export-text';holder.dataset.id=block.id;Object.assign(holder.style,{left:block.x+'px',top:block.y+'px',width:block.width+'px',zIndex:stack.get(block.id),transform:`rotate(${block.rotation||0}deg)`});
      const node=NotePNGText.restore(snapshot.node);node.style.height='auto';node.style.borderColor='transparent';node.style.background='transparent';node.style.boxShadow='none';const relation=MindMapModel.find(plan.canvas.mindMaps,block.id);const appearance=relation?.node||(block.background!==undefined||block.borderColor!==undefined?block:null);if(appearance){Object.assign(node.style,MindMapModel.paint(appearance));node.style.borderRadius='7px';}holder.append(node);world.append(holder);texts.push({holder,snapshot});
    }
    // Hidden windows need not receive animation frames. A synchronous layout after
    // fonts are ready is sufficient; captureScreenshot then paints that layout.
    await document.fonts.ready;void world.offsetHeight;
    for(const {holder,snapshot}of texts)if(Math.abs(holder.offsetHeight-snapshot.height)>1)throw Error('导出字体排版与画布不一致，请等待字体加载后重试');
    return true;
  };
})();
