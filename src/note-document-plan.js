// Ordinary canvas reading order; never infers mind-map parents from positions.
(function(root){
 const node=typeof module!=='undefined'&&module.exports,model=node?require('./note-model'):root.NoteModel;
 function reading(items,measure){
  const pending=items.map((item,index)=>({item,index,box:measure(item)})).sort((a,b)=>a.box.y-b.box.y||a.box.x-b.box.x||a.index-b.index),rows=[];
  for(const entry of pending){let row=rows.at(-1);if(!row||entry.box.y-row.top>12){row={top:entry.box.y,entries:[]};rows.push(row);}row.entries.push(entry);}
  return rows.flatMap(row=>row.entries.sort((a,b)=>a.box.x-b.box.x||a.box.y-b.box.y||a.index-b.index).map(e=>e.item));
 }
 function prepare(data,options={}){
  const canvas=model.normalizeCanvas(data?.canvas),format=options.format||'docx',range=options.range||'all';if(!['docx','md'].includes(format)||!['all','selected'].includes(range))throw Error('普通画布文档导出设置不正确');
  const all=[...canvas.blocks,...canvas.shapes],selected=new Set(data.selected||[]),groups=new Set(all.filter(i=>selected.has(i.id)&&i.groupId).map(i=>i.groupId)),included=range==='all'?all:all.filter(i=>selected.has(i.id)||groups.has(i.groupId));if(!included.length)throw Error(range==='selected'?'请先选中需要导出的对象':'画布为空，没有可导出的内容');
  const textHeights=Object.fromEntries(included.filter(i=>!i.type).map(i=>{const height=data.text?.[i.id]?.height??44;if(!Number.isFinite(height)||height<0||height>1e8)throw Error('文字测量高度不正确');return [i.id,height];}));
  const measure=item=>model.bounds(item,textHeights[item.id]??44),units=model.units(included,measure);let groupNumber=0;
  const ordered=reading(units,u=>u.bounds).map(unit=>({grouped:!!unit.items[0].groupId,label:unit.items[0].groupId?'分组 '+(++groupNumber):'',items:reading(unit.items,measure)}));
  return {format,range,textHeights,title:String(data.canvas.title||'画布文档').slice(0,60),units:ordered,items:ordered.flatMap(u=>u.items),hasMindMaps:!!canvas.mindMaps?.length};
 }
 const api={reading,prepare};if(node)module.exports=api;else root.NoteDocumentPlan=api;
})(typeof window!=='undefined'?window:globalThis);
