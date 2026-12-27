// Runs only in the existing isolated export page. No editor state or Node access.
(()=>{
 window.renderShapeSVGs=function(shapes){return shapes.map(item=>{const b=NoteModel.bounds(item),pad=Math.max(4,(item.strokeWidth||2)*2),svg=NoteShapeRenderer.svg('svg',{xmlns:'http://www.w3.org/2000/svg',width:b.width+pad*2,height:b.height+pad*2,viewBox:`${b.x-pad} ${b.y-pad} ${Math.max(1,b.width+pad*2)} ${Math.max(1,b.height+pad*2)}`});NoteShapeRenderer.draw(svg,item,{preview:true,zoom:1,arrowPoints:NoteModel.arrowPoints});return {id:item.id,svg:new XMLSerializer().serializeToString(svg)};});};
 window.prepareMindPDF=function(plan,mode){
  const original=document.getElementById('export-world'),width=1122,height=794,margin=30,usableW=1062,usableH=734;
  const scale=mode==='fit'?Math.min(usableW/plan.box.width,usableH/plan.box.height,1):1,cols=mode==='fit'?1:Math.ceil(plan.box.width/usableW),rows=mode==='fit'?1:Math.ceil(plan.box.height/usableH);
  if(cols*rows>64)throw Error('PDF分页超过64页，请缩小导出范围');
  document.documentElement.style.cssText='background:'+plan.color+';width:auto;height:auto;overflow:visible';document.body.style.cssText='margin:0;background:'+plan.color+';overflow:visible';
  const style=document.createElement('style');style.textContent='@page{size:A4 landscape;margin:0}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.pdf-page{position:relative;width:1122px;height:794px;overflow:hidden;break-after:page;background:'+plan.color+'}.pdf-page:last-child{break-after:auto}.pdf-area{position:absolute;left:30px;top:30px;width:1062px;height:734px;overflow:hidden}.pdf-world{position:absolute;inset:0;transform-origin:0 0}.pdf-world>svg{position:absolute;inset:0;overflow:visible}.pdf-world>.export-text{position:absolute;transform-origin:0 0}.pdf-world .export-text,.pdf-world .export-text *{text-shadow:none!important}';document.head.append(style);
  const pages=document.createDocumentFragment();for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const page=document.createElement('section');page.className='pdf-page';const area=document.createElement('div');area.className='pdf-area';const scene=original.cloneNode(true);scene.removeAttribute('id');scene.className='pdf-world';scene.style.transform=`translate(${(-plan.box.x-col*usableW)*scale}px,${(-plan.box.y-row*usableH)*scale}px) scale(${scale})`;area.append(scene);page.append(area);pages.append(page);
  }original.remove();document.body.append(pages);return {pages:cols*rows};
 };
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 window.renderMindSVG=function(data,plan){
  const world=document.getElementById('export-world'),pieces=[],fontMap=new Map((data.fonts||[]).map(f=>[f.alias,f.bundled?'NoteHandwriting':f.family]));
  const family=value=>{for(const [alias,real]of fontMap)value=value.replaceAll(alias,real);return value;};
  if(plan.background==='solid')pieces.push(`<rect x="${plan.box.x}" y="${plan.box.y}" width="${plan.box.width}" height="${plan.box.height}" fill="${plan.color}"/>`);
  for(const p of world.querySelectorAll('#export-mindmap-lines path'))pieces.push(`<path d="${escape(p.getAttribute('d'))}" fill="none" stroke="${escape(p.getAttribute('stroke'))}" stroke-width="2"/>`);
  const blocks=new Map(plan.canvas.blocks.map(b=>[b.id,b]));
  for(const holder of [...world.querySelectorAll('.export-text')].sort((a,b)=>Number(a.style.zIndex)-Number(b.style.zIndex))){
   const block=blocks.get(holder.dataset.id);if(!block)continue;
   const transform=holder.style.transform;holder.style.transform='none';const rect=holder.getBoundingClientRect(),text=holder.firstElementChild,relation=MindMapModel.find(plan.canvas.mindMaps,block.id);
   pieces.push(`<g transform="translate(${block.x} ${block.y}) rotate(${block.rotation||0})">`);
   if(relation)pieces.push(`<rect width="${block.width}" height="${holder.offsetHeight}" rx="7" fill="${relation.node.background==='none'?'none':relation.node.background||'#102e3d'}" stroke="${relation.node.borderColor||'#679fb4'}" stroke-width="1" fill-opacity="${1-(relation.node.backgroundTransparency??0)/100}" stroke-opacity="${1-(relation.node.borderTransparency??0)/100}"/>`);
   const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){
    const computed=getComputedStyle(node.parentElement),size=parseFloat(computed.fontSize),textValue=node.textContent;let offset=0;
    const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(textValue)].map(s=>s.segment):Array.from(textValue);
    let line=null;const flush=()=>{if(!line)return;pieces.push(`<text x="${line.x.toFixed(3)}" y="${line.y.toFixed(3)}" font-family="${escape(family(computed.fontFamily))}" font-size="${size}" font-weight="${escape(computed.fontWeight)}" font-style="${escape(computed.fontStyle)}" text-decoration="${escape(computed.textDecorationLine)}" fill="${escape(computed.color)}" xml:space="preserve">${escape(line.text)}</text>`);line=null;};
    for(const glyph of segments){const range=document.createRange();range.setStart(node,offset);offset+=glyph.length;range.setEnd(node,offset);if(glyph==='\n'){flush();continue;}const r=range.getBoundingClientRect();if(!r.width&&!r.height)continue;
     const x=r.x-rect.x,y=r.y-rect.y+r.height*.8;if(line&&(Math.abs(line.y-y)>.5||Math.abs(line.right-x)>1))flush();if(!line)line={x,y,right:x,text:''};line.text+=glyph;line.right=x+r.width;
    }flush();
   }pieces.push('</g>');holder.style.transform=transform;
  }
  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${plan.box.width}" height="${plan.box.height}" viewBox="${plan.box.x} ${plan.box.y} ${plan.box.width} ${plan.box.height}"><metadata>Bundled Ma Shan Zheng font unmodified under SIL Open Font License 1.1. Full font notice is distributed with the application.</metadata><defs><style>/*BUNDLED_FONT*/</style></defs>${pieces.join('')}</svg>`;
 };
})();
