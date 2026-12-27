// A read-only, validated export snapshot, shared by every output format.
(function(root){
 const node=typeof module!=='undefined'&&module.exports,model=node?require('./note-model'):root.NoteModel,graph=node?require('./mindmap-model'):root.MindMapModel,png=node?require('./note-png-plan'):root.NotePNGPlan;
 const formats=['png','jpg','pdf','docx','md','svg'];
 function prepare(data,options={}){
  const source=model.normalizeCanvas(data.canvas),found=graph.find(source.mindMaps,options.nodeId);if(!found)throw Error('请先选择思维导图节点');
  const format=options.format||'png',scope=options.scope||'map',background=options.background||'transparent',color=options.color||(format==='pdf'?'#0b1e2c':'#ffffff'),pdfMode=options.pdfMode||'fit';
  if(!formats.includes(format)||!['map','branch'].includes(scope)||!['transparent','solid'].includes(background)||!/^#[a-f\d]{6}$/i.test(color)||!['fit','tiles'].includes(pdfMode)||options.visibleOnly!==undefined&&typeof options.visibleOnly!=='boolean')throw Error('导图导出设置不正确');
  const rootId=scope==='map'?found.map.rootId:found.node.id,order=graph.walk(found.map,scope==='map'?undefined:rootId,!!options.visibleOnly),ids=new Set(order.map(n=>n.id));let component=0;const exportMaps=graph.selectedMaps([found.map],ids,()=>found.map.id.slice(0,80)+'-export-'+(++component)),exportNodes=exportMaps.flatMap(m=>m.nodes);if(!order.length)throw Error('当前范围没有可见节点');
  const stack=new Map(model.stackOrder(source.blocks).map((b,i)=>[b.id,i]));
  const board={title:data.canvas.title,blocks:order.map(n=>({...source.blocks.find(b=>b.id===n.id),zOrder:stack.get(n.id)})),shapes:[],mindMaps:exportMaps,view:source.view},snapshot={...data,canvas:board,text:Object.fromEntries(Object.entries(data.text||{}).filter(([id])=>ids.has(id))),selected:[],options:{range:'all',scale:options.scale??2,background:format==='jpg'||format==='pdf'?'solid':background,color}};
  let layout;if(['png','jpg'].includes(format))layout=png.plan(snapshot,snapshot.options);else{const box=png.contentBox(board.blocks,snapshot.text,board.mindMaps);if(['pdf','svg'].includes(format)&&(box.width>1e7||box.height>1e7))throw Error('导图跨度过大，请导出较小的分支');layout={range:'all',scale:1,background:snapshot.options.background,color,box,zoom:1,width:box.width,height:box.height,ids:[...ids],canvas:board};}
  const pages=pdfMode==='tiles'?Math.ceil(layout.box.width/1062)*Math.ceil(layout.box.height/734):1;if(format==='pdf'&&pages>64)throw Error(`分页预计 ${pages} 页，超过64页上限；请选择适应单页或导出分支`);
  const primary=new Map();for(const item of order){const n=exportNodes.find(n=>n.id===item.id);primary.set(n.id,ids.has(item.parentId)?item.parentId:graph.parents(n)[0]?.id??null);}const references=exportNodes.flatMap(n=>graph.parents(n).filter(e=>e.id!==primary.get(n.id)).map(e=>({from:e.id,to:n.id})));
  return {references,format,scope,rootId,order:order.map(n=>({id:n.id,depth:n.depth})),data:snapshot,layout,pdfMode,pages,title:source.blocks.find(b=>b.id===rootId).text||'思维导图'};
 }
 const escape=text=>String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\`*_{}\[\]#!|])/g,'\\$1');
 function markdown(prepared){const byId=new Map(prepared.data.canvas.blocks.map(b=>[b.id,b]));return prepared.order.map(({id,depth})=>{const lines=byId.get(id).text.split('\n');if(prepared.references?.some(e=>e.to===id))lines[0]+='〔'+id+'〕';if(!depth)return '# '+escape(lines[0]||'中心主题')+(lines.length>1?'\n\n'+lines.slice(1).map(escape).join('  \n'):'');const indent='  '.repeat(depth-1);return indent+'- '+escape(lines[0])+(lines.length>1?'  \n'+lines.slice(1).map(line=>indent+'  '+escape(line)).join('  \n'):'');}).join('\n\n')+(prepared.references?.length?'\n\n共享关系（正文只沿主路径出现一次）：\n'+prepared.references.map(e=>'- '+escape(byId.get(e.from).text)+' → 引用：'+escape(byId.get(e.to).text)+'〔'+e.to+'〕').join('\n'):'')+'\n';}
 const api={prepare,markdown,formats};if(node)module.exports=api;else root.MindMapExportPlan=api;
})(typeof window!=='undefined'?window:globalThis);
