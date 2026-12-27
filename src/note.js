const el=id=>document.getElementById(id),status=el('status'),canvas=el('canvas'),world=el('world'),model=window.NoteModel,rich=window.NoteRichText,transform=window.NoteTransform;
const uiReady=new Promise(resolve=>{window.resolveNoteUI=resolve;});
let dataVersion=4;
let blocks=[],shapes=[],view={x:0,y:0,zoom:1},canvases=[],activeId='',input=null;
let timer,saved='',ready=false,queue=Promise.resolve(),hideGeneration=0,exiting=false,locked=true;
let rotationHoverKey=null;
let canvasOriginDepth=0,canvasOriginBoard='';
// Keep property-row reflow from becoming an apparent pan. No edit transaction.
function withStableCanvasOrigin(update){
  if(canvasOriginDepth){canvasOriginDepth++;try{return update();}finally{canvasOriginDepth--;}}
  const before=canvas.getBoundingClientRect(),board=activeId,originalView=view;
  const preserve=ready&&!locked&&canvasOriginBoard===board;canvasOriginDepth++;
  try{return update();}finally{
    canvasOriginDepth--;canvasOriginBoard=activeId;
    if(preserve&&board===activeId&&originalView===view){
      const after=canvas.getBoundingClientRect(),dx=before.left-after.left;
      if(dx){view.x+=dx;if(drag?.kind==='pan')drag.x+=dx;
        world.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.zoom})`;
      }
    }
  }
}
let drag=null,space=false,tool='select',draft=null,selected=new Set(),holders=new Map(),svg,drawing;
let selectionMode='touch',arrowStyle='line',arrowSize=24;
let textColor='#e4f8ff',lineColor='#9deaff',fontSize=22;
const fontPicker=window.FontPicker;let fontZh=fontPicker.DEFAULT,fontEn=fontPicker.DEFAULT,fontCatalog=fontPicker.normalizeFonts([]),fontMenus={},fontFaces=new Map(),fontLayoutFrame;
function languageFont(family,language){const key=language+':'+family;if(fontFaces.has(key))return fontFaces.get(key);const alias='NoteLanguageFont'+fontFaces.size,source=family==='Noto Serif CJK SC'?'url("../assets/fonts/NotoSerifSC-VF.ttf")':family==='Noto Sans CJK SC'?'url("../assets/fonts/NotoSansSC-VF.ttf")':family===fontPicker.DEFAULT?'url("../assets/fonts/MaShanZheng-Regular.ttf")':'local('+JSON.stringify(family)+')';const face=new FontFace(alias,source,{unicodeRange:language==='en'?'U+0000-024F,U+1E00-1EFF,U+2000-206F':'U+2E80-9FFF,U+F900-FAFF,U+FE10-FE6F,U+FF00-FFEF,U+20000-323AF'});fontFaces.set(key,alias);document.fonts.add(face);face.load().then(()=>{cancelAnimationFrame(fontLayoutFrame);fontLayoutFrame=requestAnimationFrame(()=>{const before=blocks.map(b=>b.width).join(',');world.querySelectorAll('.rich-text').forEach(fit);renderShapes();if(ready&&!locked&&before!==blocks.map(b=>b.width).join(','))changed();});}).catch(()=>{});return alias;}
function textFontFamily(block){const zh=block.fontZh||fontPicker.DEFAULT,en=block.fontEn||fontPicker.DEFAULT;return zh===fontPicker.DEFAULT&&en===fontPicker.DEFAULT?'"NoteHandwriting",cursive':languageFont(en,'en')+','+languageFont(zh,'zh')+',"NoteHandwriting",cursive';}
const shortcutModel=window.ShortcutModel;let shortcuts=shortcutModel.defaults();
function applyShortcuts(value){try{shortcuts=shortcutModel.normalize(value);}catch{return;}document.querySelector('.shortcut').textContent=shortcutModel.display(shortcuts.global.note);for(const key of ['group','ungroup','undo','redo'])el(key).title=shortcutModel.definitions.canvas[key][0]+' · '+shortcutModel.display(shortcuts.canvas[key]);el('delete-selection').title='删除选中元素 · '+shortcutModel.display(shortcuts.canvas.delete);el('hide').title='收起 · '+shortcutModel.display(shortcuts.canvas.hide);applyTools();}
const boardHistories=new Map();let historyBoard='';
let past=[],future=[],lastEdit='',textSelection=null,typingStyle=null,textToolbarFocus=false;const historySelections=new Map();const clone=value=>JSON.parse(JSON.stringify(value)),uid=()=>crypto.randomUUID();
let clipboardBusy=false,lastPasteKey='',pasteCount=0;
// Only ordinary text created by this editing session can be discarded as empty.
const newTextEdits=new Map();
let quickNoteActive=false,quickNoteLastId=null,quickRevealPending=false;
async function beginQuickNote(){
 if(!ready||locked||window.NoteBookmark?.recovering)return;
 quickRevealPending=false;
 if(!active()||window.NoteUI?.empty)await el('board-new').onclick();
 if(!active()||locked)return;
 const area=canvas.getBoundingClientRect(),point=worldPoint({clientX:area.left+16,clientY:area.top+100});
 const plan=NoteQuick.plan({blocks,items:allItems(),lastId:quickNoteLastId,area:{...point,width:Math.max(1,(area.width-32)/view.zoom),height:Math.max(1,(area.height-116)/view.zoom)},bounds,hasText:hasTextContent});
 if(plan.pan)view.y+=(point.y-plan.point.y)*view.zoom;
 if(blocks.length>=2000&&!plan.reuse){status.textContent='文字块已达上限';return;}
 if(input?.dataset.composing==='true')return;
 if(!plan.reuse)finishNewText();tool='text';selected.clear();
 let block=plan.reuse;
 if(!block){block={id:uid(),...plan.point,width:36,sizeMode:'auto',text:'',fontSize,color:textColor,fontZh,fontEn};window.NoteUI?.newBlock(block);newTextEdits.set(block.id,activeId);blocks.push(block);addBlock(block,true);}
 else{const node=holders.get(block.id).querySelector('.rich-text');node.contentEditable='true';node.focus();}
 quickNoteLastId=block.id;quickNoteActive=true;applyView();
}

const hasTextContent=model.hasTextContent;
const allItems=()=>[...blocks,...shapes],active=()=>canvases.find(c=>c.id===activeId);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function syncActive(){const c=active();if(c){c.blocks=blocks;c.shapes=shapes;c.view=view;}}
function snapshot(){syncActive();return JSON.stringify({version:dataVersion,activeId,canvases:canvases.map(c=>({...c,blocks:c.blocks.filter(b=>newTextEdits.get(b.id)!==c.id||hasTextContent(b.text))}))});}
function editable(value){locked=!value;document.body.classList.toggle('ui-busy',!value);document.querySelectorAll('main button,main select,main input,.popover button,.popover select,.popover input').forEach(node=>node.disabled=!value);world.querySelectorAll('.rich-text').forEach(node=>{if(!value)node.contentEditable='false';});updateControls();window.NoteView?.update();}
function changed(){
  if(snapshot()===lastEdit){updateControls();return;}dataVersion=6;const now=snapshot();if(lastEdit&&NoteEditHistory.signature(lastEdit,activeId)!==NoteEditHistory.signature(now,activeId)){past.push(lastEdit);while(past.length>30||past.reduce((n,s)=>n+s.length,0)>8000000)past.shift();future=[];}lastEdit=now;rememberTextSelection();if(textSelection)historySelections.set(now,clone(textSelection));for(const key of historySelections.keys())if(key!==now&&!past.includes(key)&&!future.includes(key))historySelections.delete(key);
  clearTimeout(timer);if(!window.NoteUI?.paintCloseNotice?.())status.textContent='正在记录…';timer=setTimeout(()=>flush().catch(()=>{}),350);updateControls();
}
function updateControls(){
  const items=allItems().filter(item=>selected.has(item.id));
  updateLayoutControls(items);
  el('undo').disabled=locked||!past.length;el('redo').disabled=locked||!future.length;
  el('group').disabled=locked||items.length<2;el('ungroup').disabled=locked||!items.some(item=>item.groupId);el('delete-selection').disabled=locked||!items.length;
  for(const [id,holder] of holders){holder.classList.toggle('selected',selected.has(id));holder.classList.toggle('text-sizing',items.length===1);}
  updateTextButtons();
  const texts=items.filter(i=>!i.type),lines=items.filter(i=>i.type),context=textContext(),samples=context&&context.start===context.end?[typingAttributes(context)]:context?rich.slice(rich.runs(context.block),context.start,context.end).map(run=>({...context.block,...run})):texts.flatMap(block=>rich.runs(block).map(run=>({...block,...run})));
  for(const [id,value] of [['text-color',samples.length?samples[0].color||'#e4f8ff':textColor],['line-color',lines.length?lines[0].color||'#9deaff':lineColor],['font-size',samples.length?(samples.every(i=>(i.fontSize||22)===(samples[0].fontSize||22))?samples[0].fontSize||22:''):fontSize]])if(document.activeElement!==el(id))el(id).value=value;
  const arrow=lines.find(i=>i.type==='arrow');el('arrow-options').hidden=tool!=='arrow'&&!arrow;if(document.activeElement!==el('arrow-style'))el('arrow-style').value=arrow?.arrowStyle||arrowStyle;if(document.activeElement!==el('arrow-size'))el('arrow-size').value=arrow?.arrowSize||arrowSize;
  el('font-size').placeholder='多种';
  // The UI adapter owns defaults when no text is selected. Do not alternate
  // these inputs between the canvas font and the saved UI font on each update.
  if(samples.length||!window.NoteUI)for(const [key,fallback] of [['fontZh',fontZh],['fontEn',fontEn]])fontMenus[key]?.set(samples.length?samples[0][key]||fontPicker.DEFAULT:fallback,samples.length>1&&!samples.every(item=>(item[key]||fontPicker.DEFAULT)===(samples[0][key]||fontPicker.DEFAULT)));
  withStableCanvasOrigin(()=>{window.NoteUI?.update();window.NoteMindProperties?.update();window.NoteTextToolbar?.sync();});
}
function fit(node){const block=blocks.find(b=>b.id===node.closest('.text-block')?.dataset.id);if(block)window.NoteTextSize.update(node,block);else node.style.height='auto';}
function styleText(block,node){node.style.fontSize=(block.fontSize||22)+'px';node.style.color=block.color||'#e4f8ff';node.style.fontFamily=textFontFamily(block);node.style.fontWeight=block.bold?'700':'400';node.style.fontStyle=block.italic?'italic':'normal';node.style.textDecoration='none';node.style.textAlign=block.textAlign||'left';rich.render(node,block,textFontFamily);fit(node);}
function bounds(item){return model.bounds(item,holders.get(item.id)?.offsetHeight||44,view.zoom);}
function capture(event,owner=canvas){try{owner.setPointerCapture(event.pointerId);}catch{}}
function worldPoint(event){const r=world.getBoundingClientRect();return {x:clamp((event.clientX-r.left)/view.zoom,-1e9,1e9),y:clamp((event.clientY-r.top)/view.zoom,-1e9,1e9)};}
function itemIds(item){return item.groupId?allItems().filter(other=>other.groupId===item.groupId).map(other=>other.id):[item.id];}
function choose(item,add=false){const ids=itemIds(item);if(!add){if(!selected.has(item.id))selected=new Set(ids);}else{const remove=ids.every(id=>selected.has(id));ids.forEach(id=>remove?selected.delete(id):selected.add(id));}renderShapes();updateControls();}
function beginMove(event,item){
  if(locked||event.button!==0)return;textSelection=null;event.preventDefault();event.stopPropagation();const wasSelected=selected.has(item.id);if(event.shiftKey){if(!wasSelected)choose(item,true);}else choose(item);
  const movingIds=window.NoteMindMap?.movingIds(selected,item.id,event.altKey)||selected;
  capture(event,holders.get(item.id)||canvas);canvas.focus();drag={kind:'move',shiftTap:event.shiftKey&&wasSelected,itemId:item.id,pointer:event.pointerId,start:worldPoint(event),copy:event.altKey,axis:null,delta:{dx:0,dy:0},items:allItems().filter(i=>movingIds.has(i.id)).map(i=>({item:i,original:clone(i)})),ghosts:[]};
  if(drag.copy)for(const {item,original} of drag.items){const source=holders.get(item.id);if(!source)continue;const ghost=source.cloneNode(true);ghost.className='text-block copy-preview';ghost.removeAttribute('data-id');ghost.querySelectorAll('button').forEach(button=>button.remove());const text=ghost.querySelector('.rich-text');text.contentEditable='false';world.append(ghost);drag.ghosts.push({node:ghost,original});}renderShapes();
}
function discardNewText(block,node){
  blocks=blocks.filter(b=>b.id!==block.id);holders.get(block.id)?.remove();holders.delete(block.id);selected.delete(block.id);if(input===node)input=null;syncActive();
  // Remove this cancelled creation from the existing history, preserving unrelated
  // edits. Snapshots that now describe the same canvas collapse to one entry.
  const strip=value=>{const data=JSON.parse(value),c=data.canvases.find(c=>c.id===activeId);if(c)c.blocks=c.blocks.filter(b=>b.id!==block.id);return JSON.stringify(data);};
  const signature=value=>{const {version,...rest}=JSON.parse(value);return JSON.stringify(rest);};
  const clean=list=>{const result=[];for(const value of list){const next=strip(value);if(!result.length||signature(result.at(-1))!==signature(next))result.push(next);}return result;};
  past=clean(past);future=clean(future);lastEdit=snapshot();for(const list of [past,future])while(list.length&&signature(list.at(-1))===signature(lastEdit))list.pop();
  for(const [key,selection]of historySelections)if(selection.id===block.id)historySelections.delete(key);textSelection=null;applyView();
}
function finishNewText(){for(const [id,canvasId]of [...newTextEdits]){if(canvasId!==activeId)continue;const node=holders.get(id)?.querySelector('.rich-text');if(node){if(document.activeElement===node)node.blur();else node.onblur?.();}}}
function addBlock(block,focus=false){
  const holder=document.createElement('div');holder.className='text-block';holder.dataset.id=block.id;holders.set(block.id,holder);
  holder.style.left=block.x+'px';holder.style.top=block.y+'px';holder.style.width=block.width+'px';holder.style.transformOrigin='0 0';holder.style.transform=`rotate(${block.rotation||0}deg)`;
  const move=document.createElement('button');move.className='block-move';move.textContent='⠿';move.title='拖动文字或整组';move.setAttribute('aria-label','移动文字');
  const node=document.createElement('div');node.className='rich-text';node.tabIndex=0;node.contentEditable=String(focus&&!locked);node.spellcheck=false;node.setAttribute('role','textbox');node.setAttribute('aria-multiline','true');node.setAttribute('aria-label','画布文字（双击编辑）');node.disabled=locked;
  const resize=document.createElement('button');resize.className='block-resize';resize.dataset.side='right';resize.title='拖动右边缘调整文字宽度';resize.setAttribute('aria-label','调整文字宽度');
  holder.append(move,node,resize);world.append(holder);styleText(block,node);if(!input)input=node;
  for(let corner=0;corner<4;corner++){const handle=document.createElement('button');handle.className='font-corner';handle.dataset.corner=corner;handle.title='拖动调整字号和文字大小';handle.setAttribute('aria-label','拖角调整字号');holder.append(handle);handle.onpointerdown=event=>{if(locked||event.button!==0)return;event.preventDefault();event.stopPropagation();textSelection=null;selected=new Set(itemIds(block));canvas.focus();capture(event);const b={x:block.x,y:block.y,width:block.width,height:holder.offsetHeight},right=corner===1||corner===2,bottom=corner>=2,anchor=transform.rotate({x:right?b.x:b.x+b.width,y:bottom?b.y:b.y+b.height},block.rotation||0,{x:block.x,y:block.y});drag={kind:'text-scale',pointer:event.pointerId,block,holder,node,fontSize:block.fontSize||22,original:clone(block),width:block.width,height:holder.offsetHeight,anchor,v:transform.rotate({x:right?b.width:-b.width,y:bottom?b.height:-b.height},block.rotation||0),right,bottom};const start=worldPoint(event);drag.projection=((start.x-anchor.x)*drag.v.x+(start.y-anchor.y)*drag.v.y)/(drag.v.x*drag.v.x+drag.v.y*drag.v.y);applyView();};}
  node.onfocus=()=>{textToolbarFocus=false;input=node;choose(block);};
  node.addEventListener('pointerdown',event=>{if(event.button!==0||!node.isContentEditable||event.shiftKey||event.ctrlKey||event.metaKey||node.dataset.composing==='true')return;const range=rich.range(node);if(range?.start===0&&range.end===block.text.length&&range.end>0){const hit=document.caretRangeFromPoint(event.clientX,event.clientY);if(hit&&node.contains(hit.startContainer)){const selection=document.getSelection();selection.removeAllRanges();selection.addRange(hit);rememberTextSelection();}}});
  mountTextEditor(node,block);
  node.onblur=event=>{
    // Attribute controls temporarily take focus without ending the text session.
    if(event&&(textToolbarFocus||event.relatedTarget?.closest('.style-tools,.font-tools,#properties,#property-popover,.font-list')))return;
    if(window.NoteDocumentExport?.preservesText(node)||window.NoteMindMapExport?.preservesText(node)||window.NotePNG?.preservesText(node)||window.NoteBookmark?.preservesText(node))return;
    if(node.dataset.composing==='true'){node.dataset.finishNewEdit='true';return;}
    node.contentEditable='false';holder.classList.remove('editing');if(typingStyle?.node===node)typingStyle=null;
    if(newTextEdits.get(block.id)===activeId){newTextEdits.delete(block.id);if(!hasTextContent(block.text)&&!MindMapModel.find(active()?.mindMaps,block.id))discardNewText(block,node);}
    flush().catch(()=>{});
  };
  move.onpointerdown=event=>beginMove(event,block);
  holder.addEventListener('pointerdown',event=>{if(event.target===move||event.target.classList.contains('block-resize')||event.target.classList.contains('font-corner'))return;if(node.contentEditable!=='true'||event.altKey)beginMove(event,block);});
  holder.ondblclick=event=>{if(locked||event.button!==0||event.target.closest('button'))return;event.preventDefault();event.stopPropagation();endDrag();tool='text';node.contentEditable='true';holder.classList.add('editing');node.focus();const hit=document.caretRangeFromPoint(event.clientX,event.clientY);if(hit&&node.contains(hit.startContainer)){const selection=document.getSelection();selection.removeAllRanges();selection.addRange(hit);}else rich.select(node,block.text.length);rememberTextSelection();applyView();};
  const leftResize=resize.cloneNode();leftResize.dataset.side='left';leftResize.title='拖动左边缘调整文字宽度';leftResize.setAttribute('aria-label','调整文字左侧宽度');holder.append(leftResize);
  for(const edge of [resize,leftResize])edge.onpointerdown=event=>{if(locked||event.button!==0)return;event.preventDefault();event.stopPropagation();capture(event);drag={kind:'width',pointer:event.pointerId,start:worldPoint(event),left:edge.dataset.side==='left',original:clone(block),width:block.width,block,holder,node};};
  if(focus){input=node;holder.classList.add('editing');node.focus();}
}
function sv(tag,attrs={}){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));return node;}
function shapePath(item){return window.NoteShapeGeometry.path(item,model.arrowPoints);}
function drawShape(item,preview=false){return window.NoteShapeRenderer.draw(svg,item,{preview,selected:selected.has(item.id),zoom:view.zoom,arrowPoints:model.arrowPoints,onMove:(event,item)=>{if(['text','select'].includes(tool))beginMove(event,item);}});}
function renderShapes(){
  document.body.classList.toggle('copy-drag',drag?.kind==='move'&&!!drag.copy);
  window.NoteMindMap?.refresh();
  const stack=new Map(model.stackOrder(allItems()).map((item,index)=>[item.id,index+1]));
  for(const block of blocks){const holder=holders.get(block.id);if(holder){holder.style.zIndex=stack.get(block.id);holder.style.left=block.x+'px';holder.style.top=block.y+'px';holder.style.transform=`rotate(${block.rotation||0}deg)`;holder.dataset.grouped=String(!!block.groupId&&itemIds(block).length>1);for(const edge of holder.querySelectorAll('.block-resize')){edge.style.top=edge.style.bottom=Math.min(14/view.zoom,holder.offsetHeight*.3)+'px';}for(const handle of holder.querySelectorAll('.font-corner')){handle.style.width=Math.max(1,Math.min(14/view.zoom,block.width*.3))+'px';handle.style.height=Math.max(1,Math.min(14/view.zoom,holder.offsetHeight*.3))+'px';const index=Number(handle.dataset.corner),angle=((block.rotation||0)+(index===0||index===2?45:-45)+180)%180;handle.style.cursor=NoteCursors.value(['ew-resize','nwse-resize','ns-resize','nesw-resize'][Math.round(angle/45)%4]);}}}
  if(!svg){svg=document.createElement('div');svg.id='shape-layer';svg.setAttribute('aria-label','画布图形');}if(svg.parentNode!==world)world.prepend(svg);window.NoteShapeRenderer.scene(svg,{stack,shapes,items:allItems().filter(i=>selected.has(i.id)),selected,zoom:view.zoom,drag,draft,lineFeedback:tool==='polyline'&&(draft?.kind==='polyline'||drawing?.feedback?.closing)?drawing?.feedback:null,bounds,outline:item=>model.outline(item,44,view.zoom),arrowPoints:model.arrowPoints,onMove:(event,item)=>{if(['text','select'].includes(tool))beginMove(event,item);},onResize:(event,item,index,opposite,box)=>{if(locked||event.button!==0)return;event.preventDefault();event.stopPropagation();capture(event);canvas.focus();drag={kind:'handle',pointer:event.pointerId,item,index,original:clone(item),opposite,box};},canRotate:items=>['text','select'].includes(tool)&&rotationSelection(items),rotation:renderRotationSelection});
}

function applyTools(){document.querySelectorAll('[data-selection]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.selection===selectionMode&&['text','select'].includes(tool))));document.body.dataset.tool=tool;document.body.classList.toggle('polygon-placement',draft?.kind==='stamp');document.querySelectorAll('button[data-tool]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.tool===tool)));const draw=el('draw-menu');if(draw)draw.setAttribute('aria-pressed',String(['polyline','arrow','rect','ellipse','polygon'].includes(tool)));
  const details=draft?.kind==='stamp'?'移动预览；↑↓改边角数、←→等比缩放；左键单击放置；Esc取消':tool==='polyline'?'单击连续绘线，回到起点或Enter闭合；拖放画独立线段；Shift水平/垂直；Esc结束开放折线；撤销最近一段；直接输入长度或[长度,角度]，回车确认':tool==='polygon'?'单击空白处设置正多边形或星形，确认后移动鼠标并单击放置；Esc取消':
    tool==='select'?`Shift加选；框外角旋转，R输入角度；${shortcutModel.display(shortcuts.canvas.group)}成组。Alt拖复制，Shift锁定水平／垂直。Ctrl拖划断线；右键节点可移动整支。`:tool==='text'?'双击输入；两侧边缘调宽；外角旋转，内角直接缩放；R输入角度。Alt拖复制，Shift直线移动；Ctrl拖划断线。':'拖动绘图；矩形／椭圆单击输入尺寸；选择后靠近轮廓缩放，Shift等比，外角旋转。';
  const help=el('tool-help');help.textContent=draft?.kind==='stamp'?'预览 · 单击放置 / Esc取消':({select:'选择 · 拖动移动',text:'文字 · 双击编辑',polyline:'折线 · 回到起点闭合 / 拖放直线',arrow:'箭头 · 拖动绘制',rect:'矩形 · 拖动或单击尺寸',ellipse:'椭圆 · 拖动或单击尺寸',polygon:'多边形 · 单击设置'})[tool]||'选择';help.title=details;
  for(const button of document.querySelectorAll(`button[data-tool="${tool}"]`)){button.dataset.baseTitle||=button.title;button.title=button.dataset.baseTitle+'\n'+details;}
}
function applyView(){world.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.zoom})`;el('zoom').textContent=model.zoomLabel(view.zoom);el('hint').hidden=blocks.some(b=>b.text.length)||shapes.length>0;renderShapes();applyTools();updateControls();window.NoteView?.update();}
function renderBoards(){const list=el('board-list');list.replaceChildren();for(const c of canvases){const option=document.createElement('option');option.value=c.id;option.textContent=c.title;list.append(option);}list.value=activeId;window.NoteUI?.renderTabs();}
function renderAll(){rotationHoverKey=null;textSelection=null;typingStyle=null;input=null;holders=new Map();world.replaceChildren();blocks.forEach(block=>addBlock(block));if(active())MindMapModel.upgrade(active(),id=>{const b=blocks.find(b=>b.id===id);return b?{...b,height:holders.get(id)?.offsetHeight||44}:null;});renderBoards();applyView();}
function useCanvas(id,openTab=true){if(id!==activeId)window.NoteOpacity?.close();if(id!==activeId)window.NoteView?.manualNavigation();if(ready&&historyBoard!==id){if(historyBoard)boardHistories.set(historyBoard,{past,future,lastEdit});const cached=boardHistories.get(id);past=cached?.past||[];future=cached?.future||[];lastEdit=cached?.lastEdit||'';historyBoard=id;}window.NoteMindMap?.cancel();const c=canvases.find(c=>c.id===id);if(!c){if(id!==''||canvases.length)throw Error('画布不存在');activeId='';blocks=[];shapes=[];view={x:0,y:0,zoom:1};selected.clear();draft=null;renderAll();return;}activeId=id;blocks=c.blocks;shapes=c.shapes;view=c.view;fontZh=c.textStyle?.fontZh||fontPicker.DEFAULT;fontEn=c.textStyle?.fontEn||fontPicker.DEFAULT;selected.clear();draft=null;if(openTab)window.NoteUI?.open(id);renderAll();if(ready)lastEdit=snapshot();}
function flush(){
  clearTimeout(timer);if(!ready)return Promise.resolve();const data=snapshot();status.textContent='正在保存…';
  queue=queue.catch(()=>{}).then(async()=>{await window.NoteUI?.flush();if(data!==saved){await window.noteApi.save(JSON.parse(data));saved=data;}})
    .then(()=>{status.parentElement.classList.remove('error');if(window.NoteUI?.paintCloseNotice?.())return;status.textContent=snapshot()===data?'已保存':'正在记录…';})
    .catch(error=>{status.textContent='保存失败，请先保留窗口';status.parentElement.classList.add('error');throw error;});return queue;
}

function setTool(next){if(locked)return;drawing.finish();tool=next;if(['polyline','arrow','rect','ellipse','polygon'].includes(next)){document.activeElement?.blur();selected.clear();textSelection=null;}applyView();canvas.focus();window.NoteGuide?.onTool(next);}

function removeSelection(){if(locked||!selected.size)return;window.NoteMindMap?.beforeDelete(selected);blocks=blocks.filter(b=>!selected.has(b.id));shapes=shapes.filter(s=>!selected.has(s.id));selected.clear();renderAll();changed();canvas.focus();}
function groupSelection(ungroup=false){if(locked)return;const items=allItems().filter(i=>selected.has(i.id));if(ungroup){items.forEach(item=>{delete item.groupId;delete item.groupRotation;delete item.rotationPivot;});}else{if(items.length<2)return;const id=uid();items.forEach(item=>{item.groupId=id;item.groupRotation=0;item.rotationPivot='center';});}applyView();changed();canvas.focus();}
function appendItems(items,mindMaps=[]){syncActive();const next={...active(),...(mindMaps.length?{mindMaps:[...(active().mindMaps||[]),...mindMaps]}:{}),blocks:[...blocks,...items.filter(i=>!i.type)],shapes:[...shapes,...items.filter(i=>i.type)]};model.normalizeLibrary({version:6,activeId,canvases:canvases.map(c=>c.id===activeId?next:c)});if(mindMaps.length)dataVersion=6;blocks=next.blocks;shapes=next.shapes;if(next.mindMaps)active().mindMaps=next.mindMaps;selected=new Set(items.map(i=>i.id));renderAll();changed();canvas.focus();}
function cancelMove(){if(drag?.kind!=='move')return;window.NoteMindMap?.endBranchMove();const moving=drag;drag=null;for(const {item,original} of moving.items){if(!moving.copy)Object.assign(item,clone(original));const holder=holders.get(item.id);if(holder){holder.style.left=item.x+'px';holder.style.top=item.y+'px';}}moving.ghosts.forEach(g=>g.node.remove());applyView();}
async function clipboardAction(action){if(locked||clipboardBusy)return;clipboardBusy=true;try{if(action==='paste'){const canvasId=activeId,response=await window.noteApi.paste();if(locked||activeId!==canvasId)return;const key=activeId+JSON.stringify(response);pasteCount=key===lastPasteKey?pasteCount+1:0;lastPasteKey=key;const target={x:(24+pasteCount*20-view.x)/view.zoom,y:(24+pasteCount*20-view.y)/view.zoom};if(response.items){const items=[...response.items.blocks,...response.items.shapes],boxes=items.map(i=>model.bounds(i)),x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));const copied=window.NoteMindMap.duplicate(items,target.x-x,target.y-y,response.items.mindMaps||[]);appendItems(copied.items,copied.mindMaps);}else if(response.text){const block={id:uid(),...target,width:36,sizeMode:'auto',text:response.text,color:textColor,fontSize,fontZh,fontEn};window.NoteUI?.newBlock(block);appendItems([block]);}return;}
  const idsForCopy=action==='cut'?selected:window.NoteMindMap?.copySelection()||selected,items=allItems().filter(i=>idsForCopy.has(i.id));if(!items.length)return;const originals=clone(items),canvasId=activeId,mindMaps=window.NoteMindMap?.copyMaps(idsForCopy)||[],relationSnapshot=JSON.stringify(active().mindMaps||[]);await window.noteApi.copy({format:'ache-note-items',version:4,blocks:originals.filter(i=>!i.type),shapes:originals.filter(i=>i.type),...(mindMaps.length?{mindMaps}:{})});if(action==='cut'){if(locked||activeId!==canvasId||JSON.stringify(active().mindMaps||[])!==relationSnapshot||originals.some(item=>JSON.stringify(allItems().find(i=>i.id===item.id))!==JSON.stringify(item))){status.textContent='已复制；内容已变化，保留原对象';return;}const ids=new Set(originals.map(i=>i.id));window.NoteMindMap?.beforeDelete(ids);blocks=blocks.filter(i=>!ids.has(i.id));shapes=shapes.filter(i=>!ids.has(i.id));selected.clear();renderAll();changed();canvas.focus();}else status.textContent='已复制选中对象';
 }catch(error){status.textContent='操作未完成：'+String(error.message||'请重试').replace(/^Error invoking remote method '[^']+': Error: /,'');}finally{clipboardBusy=false;}}
function restoreHistory(direction,internal=false){if(locked)return;if(!internal&&drawing.history(direction))return;rememberTextSelection();const editorState=textSelection?clone(textSelection):null;const from=direction==='undo'?past:future,to=direction==='undo'?future:past;if(!from.length)return;to.push(snapshot());const restored=from.pop(),caret=historySelections.get(restored)||editorState,data=JSON.parse(restored);canvases=NoteEditHistory.restore(JSON.parse(snapshot()),data,activeId).canvases;useCanvas(activeId,false);lastEdit=snapshot();if(caret&&holders.has(caret.id)){const node=holders.get(caret.id).querySelector('.rich-text'),b=blocks.find(b=>b.id===caret.id);tool='text';node.contentEditable='true';holders.get(caret.id).classList.add('editing');node.focus();rich.select(node,Math.min(caret.start,b.text.length),Math.min(caret.end,b.text.length),caret.backward);rememberTextSelection();}clearTimeout(timer);flush().catch(()=>{});updateControls();}
async function transition(fn){if(locked)return;finishNewText();editable(false);try{endDrag();drawing.finish();await flush();await fn();changed();await flush();}catch(error){status.textContent='操作未完成：'+String(error.message||'请重试').replace(/^Error invoking remote method '[^']+': Error: /,'');el('board-list').value=activeId;}finally{editable(ready&&!exiting);}}
async function saveAndHide(request,dock=true){
  if(quickNoteActive&&input?.dataset.composing==='true'){status.textContent='请先确认输入法中的文字，再收起';return;}
  window.NoteOpacity?.close();
  finishNewText();const generation=++hideGeneration;editable(false);
  try{endDrag();drawing.finish();await flush();if(!ready||generation!==hideGeneration){editable(ready&&!exiting);return;}
    if(dock){const collapsed=await window.noteApi.windowDrag('collapse');if(collapsed?.mode==='bookmark'&&quickNoteActive){quickNoteActive=false;window.noteApi.quickCollapsed();}}
    else{const result=await window.noteApi.beforeCollapse(request?.generation?request:undefined);if(!result.allowed||generation!==hideGeneration){editable(ready&&!exiting);return;}
      document.body.classList.remove('opening');document.body.classList.add('closing');await new Promise(resolve=>setTimeout(resolve,220));if(generation===hideGeneration)window.noteApi.hide();}
  }catch(error){editable(ready&&!exiting);if(!dock)window.noteApi.cancelCollapse(request?.generation?request:undefined);status.textContent='收纳未完成：'+error.message;}
  finally{if(dock)editable(ready&&!exiting);}
}
drawing=window.NoteDrawing.create({state:()=>({tool,draft,shapes,zoom:view.zoom}),draft:value=>draft=value,tool:value=>tool=value,uid,style:()=>window.NoteShapeUI?.style()||{color:lineColor,fill:'none',strokeWidth:2},parameters:()=>window.NoteShapeUI?.parameters()||{mode:'point'},precision:()=>window.NoteShapeUI?.precision()||{},resetPrecision:()=>window.NoteShapeUI?.resetPrecision(),openParameters:event=>window.NoteShapeUI?.openParameters(event),openSize:(event,point,item)=>window.NoteShapeSize?.open(event,point,item),arrow:()=>({arrowStyle,arrowSize}),inside:event=>canvas.contains(event.target),capture,select:ids=>selected=new Set(ids),commit:item=>{window.NoteShapeUI?.committed(item);shapes.push(item);selected=new Set([item.id]);changed();},changed,render:()=>{el('hint').hidden=blocks.some(b=>b.text.length)||shapes.length>0;renderShapes();applyTools();},controls:updateControls,focusPrecision:value=>window.NoteShapeUI?.focusPrecision(value),bounds,message:message=>status.textContent=message,focus:()=>canvas.focus(),closeProperties:()=>el('property-popover').hidePopover(),canHistory:direction=>(direction==='undo'?past:future).length>0,history:direction=>restoreHistory(direction,true)});
// Capture pan before object controls; editing text keeps its native right click.
canvas.addEventListener('pointerdown',event=>{
  if(locked||window.NoteUI?.empty||event.button!==2&&!(space&&event.button===0))return;
  if(event.button===2&&event.target.closest('[contenteditable="true"]'))return;
  event.preventDefault();event.stopImmediatePropagation();capture(event);canvas.classList.add('panning');drag={kind:'pan',pointer:event.pointerId,clientX:event.clientX,clientY:event.clientY,x:view.x,y:view.y,button:event.button,moved:false,rightItem:rotationItemAt(rotationUnderlyingTarget(event)),rightEditing:!!event.target.closest('[contenteditable="true"]')};
},true);
canvas.addEventListener('contextmenu',event=>{if(!event.target.closest('[contenteditable="true"]'))event.preventDefault();});
// Resize the visible top object directly; grouped members remain one unit.
canvas.addEventListener('pointerdown',event=>{
 if(locked||event.button!==0||space||!['select','text'].includes(tool)||event.target.closest('[contenteditable="true"]'))return;
 const item=rotationItemAt(rotationUnderlyingTarget(event));if(!item||item.groupId&&itemIds(item).length>1)return;
 if(event.shiftKey&&(!selected.has(item.id)||selected.size>1))return;const edge=window.NoteShapeGeometry.edgeHit(item,worldPoint(event),view.zoom,selected.has(item.id));if(!edge)return;
 event.preventDefault();event.stopImmediatePropagation();selected=new Set([item.id]);textSelection=null;canvas.focus();capture(event);drag={kind:'shape-resize',pointer:event.pointerId,item,original:clone(item),start:worldPoint(event),last:worldPoint(event),edge,shiftTap:event.shiftKey};applyView();
},true);
function applyEdgeResize(p,shift,alt=drag.alt){drag.last=p;drag.alt=!!alt;Object.assign(drag.item,window.NoteShapeGeometry.edgeResize(drag.original,drag.start,p,drag.edge,shift,drag.alt));applyView();}
function shapeCursor(event){for(const g of world.querySelectorAll('.shape,.shape-corners'))g.style.cursor='';if(!['select','text'].includes(tool))return;const item=rotationItemAt(rotationUnderlyingTarget(event));if(!item||item.groupId&&itemIds(item).length>1)return;const edge=window.NoteShapeGeometry.edgeHit(item,worldPoint(event),view.zoom,selected.has(item.id));for(const g of world.querySelectorAll('.shape[data-item="'+item.id+'"],.shape-corners[data-item="'+item.id+'"]'))g.style.cursor=NoteCursors.value(edge?window.NoteShapeGeometry.edgeCursor(edge,item.rotation||0):'move');}
// Floating stamps place over existing objects too; pan capture above keeps priority.
canvas.addEventListener('pointerdown',event=>{if(locked||event.button!==0||draft?.kind!=='stamp')return;event.preventDefault();event.stopImmediatePropagation();canvas.focus();try{drawing.pointerDown(event,worldPoint(event));}catch(error){status.textContent=error.message;}},true);
canvas.addEventListener('pointerdown',event=>{
  if(locked||window.NoteUI?.empty||event.button!==0||event.target.closest('.text-block'))return;textSelection=null;event.preventDefault();canvas.focus();window.NoteShapeUI?.pointer(event);const p=worldPoint(event);
  if(['text','select'].includes(tool)){capture(event);drag={kind:'marquee',pointer:event.pointerId,start:p,end:p,base:event.shiftKey?new Set(selected):new Set()};selected=new Set(drag.base);renderShapes();return;}
  try{drawing.pointerDown(event,p);}catch(error){status.textContent=error.message;}
});
window.addEventListener('pointermove',event=>{
  window.NoteShapeUI?.pointer(event);const p=worldPoint(event);if(!drag){if(!locked&&drawing.pointerMove(event,p))return;shapeCursor(event);updateRotationHover(event);return;}if(drag.pointer!==event.pointerId)return;
  if(drag.kind==='pan'){const wasMoved=drag.moved;drag.moved=drag.moved||Math.hypot(event.clientX-drag.clientX,event.clientY-drag.clientY)>=5;if(!wasMoved&&drag.moved&&drag.button===2)window.NoteGuide?.gesture('pan');if(drag.moved||drag.button!==2){if(event.clientX!==drag.clientX||event.clientY!==drag.clientY)window.NoteView?.manualNavigation();view.x=drag.x+event.clientX-drag.clientX;view.y=drag.y+event.clientY-drag.clientY;applyView();}}
  else if(drag.kind==='rotate'){updateRotationGesture(p,event.shiftKey);}
  else if(drag.kind==='shape-resize'){try{applyEdgeResize(p,event.shiftKey,event.altKey);}catch(error){status.textContent=error.message;}}
  else if(drag.kind==='width'){drag.block.sizeMode='manual';Object.assign(drag.block,transform.widthResize(drag.original,drag.start,p,drag.left,event.altKey));drag.holder.style.left=drag.block.x+'px';drag.holder.style.top=drag.block.y+'px';drag.holder.style.width=drag.block.width+'px';fit(drag.node);renderShapes();}
  else if(drag.kind==='text-scale'){const d=drag,cornerScale=((p.x-d.anchor.x)*d.v.x+(p.y-d.anchor.y)*d.v.y)/(d.v.x*d.v.x+d.v.y*d.v.y)/(d.projection||1),scale=event.altKey?cornerScale*2-1:cornerScale,factor=clamp(scale,Math.max(8/d.fontSize,18/d.width),Math.min(200/d.fontSize,4000/d.width));d.block.fontSize=Math.round(d.fontSize*factor*10)/10;if(d.original.runs)d.block.runs=d.original.runs.map(r=>({...r,fontSize:clamp((r.fontSize||d.fontSize)*factor,8,200)}));d.block.width=d.width*factor;d.holder.style.width=d.block.width+'px';styleText(d.block,d.node);const center=transform.rotate({x:d.width/2,y:d.height/2},d.block.rotation||0),anchor=event.altKey?{x:d.original.x+center.x,y:d.original.y+center.y}:d.anchor,offset=transform.rotate(event.altKey?{x:d.block.width/2,y:d.holder.offsetHeight/2}:{x:d.right?0:d.block.width,y:d.bottom?0:d.holder.offsetHeight},d.block.rotation||0);d.block.x=anchor.x-offset.x;d.block.y=anchor.y-offset.y;d.holder.style.left=d.block.x+'px';d.holder.style.top=d.block.y+'px';renderShapes();updateControls();}
  else if(drag.kind==='move'){
    drag.delta=model.constrain(p.x-drag.start.x,p.y-drag.start.y,event.shiftKey,drag.axis);drag.axis=drag.delta.axis;
    if(drag.copy){for(const ghost of drag.ghosts){ghost.node.style.left=ghost.original.x+drag.delta.dx+'px';ghost.node.style.top=ghost.original.y+drag.delta.dy+'px';}}else for(const {item,original} of drag.items){Object.assign(item,clone(original));model.move(item,drag.delta.dx,drag.delta.dy);const holder=holders.get(item.id);if(holder){holder.style.left=item.x+'px';holder.style.top=item.y+'px';}}renderShapes();
  }else if(drag.kind==='handle'){try{if(drag.item.points&&!drag.box)drag.item.points[drag.index]=p;else Object.assign(drag.item,window.NoteShapeGeometry.resize(drag.original,p,drag.opposite,event.shiftKey,item=>model.outline(item,44,view.zoom),event.altKey));renderShapes();updateControls();}catch(error){status.textContent=error.message;}}
  else if(drag.kind==='marquee'){drag.end=p;renderShapes();}
});
function endDrag(event){
  if(!event&&window.NoteDesktopTags?.cancelPending())return;
  if(!drag||event&&event.pointerId!==drag.pointer)return;
  if(drag.kind==='pan'&&drag.button===2&&event&&!drag.moved){const tap=drag;drag=null;canvas.classList.remove('panning');if(tap.rightEditing)return;if(tap.rightItem){choose(tap.rightItem);window.NoteObjectMenu?.open(event,tap.rightItem);}else if(['polyline','polygon','arrow','rect','ellipse'].includes(tool)){drawing.cancel();document.querySelectorAll(':popover-open').forEach(p=>p.hidePopover());setTool('select');}return;}

  if(drag.kind==='move'&&drag.copy){const copying=drag;drag=null;copying.ghosts.forEach(g=>g.node.remove());if(Math.hypot(copying.delta.dx,copying.delta.dy)*view.zoom>=3){try{const copied=window.NoteMindMap.duplicate(copying.items.map(i=>i.original),copying.delta.dx,copying.delta.dy);appendItems(copied.items,copied.mindMaps);}catch(error){applyView();status.textContent=error.message;}}else applyView();return;}
  if(drag.kind==='shape-resize'&&drag.shiftTap&&Math.hypot(drag.last.x-drag.start.x,drag.last.y-drag.start.y)*view.zoom<3)choose(drag.item,true);
  if(drag.kind==='move'&&drag.shiftTap&&Math.hypot(drag.delta.dx,drag.delta.dy)*view.zoom<3){const item=allItems().find(i=>i.id===drag.itemId);if(item)choose(item,true);}
  if(drag.kind==='marquee'){
    const box=model.box(drag.start,drag.end);selected=new Set(drag.base);
    model.marquee(allItems().filter(i=>!window.NoteMindMap?.hidden.has(i.id)),box,selectionMode,bounds).forEach(id=>selected.add(id));
  }
  window.NoteMindMap?.endBranchMove();drag=null;canvas.classList.remove('panning','rotating');applyView();changed();
}
function cancelTextResize(){if(!['width','text-scale'].includes(drag?.kind))return;const d=drag;drag=null;restoreTransformItem(d.block,d.original);d.holder.style.width=d.block.width+'px';styleText(d.block,d.node);applyView();}
window.addEventListener('pointerup',event=>{if(!locked&&drawing.pointerUp(event,worldPoint(event)))return;endDrag(event);});window.addEventListener('pointercancel',event=>{if(drawing.pointerCancel(event))return;if(['width','text-scale'].includes(drag?.kind))cancelTextResize();else if(drag?.kind==='move')cancelMove();else if(drag?.kind==='rotate')cancelRotation();else if(drag?.kind==='shape-resize'){restoreTransformItem(drag.item,drag.original);drag=null;applyView();}else if(draft?.kind==='shape'||draft?.kind==='stamp'){draft=null;applyView();}else endDrag(event);});canvas.addEventListener('dblclick',event=>{if(locked||window.NoteUI?.empty||event.button!==0)return;if(tool==='polygon')return;if(!['text','select'].includes(tool)||event.target.closest('.text-block,.shape,.shape-handle,.rotation-hit-area,.rotation-frame'))return;if(blocks.length>=2000){status.textContent='文字块已达上限';return;}event.preventDefault();tool='text';selected.clear();const b={id:uid(),...worldPoint(event),width:36,sizeMode:'auto',text:'',fontSize,color:textColor,fontZh,fontEn};window.NoteUI?.newBlock(b);newTextEdits.set(b.id,activeId);blocks.push(b);addBlock(b,true);applyView();});
function zoomAt(scale,x,y){if(locked)return;window.NoteView?.manualNavigation();const next=clamp(scale,model.MIN_ZOOM,3);view.x=x-(x-view.x)*next/view.zoom;view.y=y-(y-view.y)*next/view.zoom;view.zoom=next;applyView();changed();}
canvas.addEventListener('wheel',event=>{event.preventDefault();if(locked)return;window.NoteGuide?.gesture('wheel');const r=canvas.getBoundingClientRect();zoomAt(view.zoom*Math.exp(-(event.deltaY||event.deltaX)*.002),event.clientX-r.left,event.clientY-r.top);},{passive:false});
document.querySelectorAll('button[data-tool]').forEach(button=>button.onclick=()=>setTool(button.dataset.tool));
el('zoom-in').onclick=()=>zoomAt(view.zoom*1.2,canvas.clientWidth/2,canvas.clientHeight/2);el('zoom-out').onclick=()=>zoomAt(view.zoom/1.2,canvas.clientWidth/2,canvas.clientHeight/2);

function setAppearance(kind,value){if(locked)return;const isText=kind!=='line',items=(isText?blocks:shapes).filter(i=>selected.has(i.id));if(kind==='font'){if(!Number.isFinite(value)||value<8||value>200){status.textContent='字号请输入8至200';updateControls();return;}fontSize=value;window.NoteUI?.rememberDefault('fontSize',value);}else if(!/^#[0-9a-f]{6}$/i.test(value))return;else if(isText){textColor=value;window.NoteUI?.rememberDefault('color',value);}else lineColor=value;
  if(isText){applyTextFormat({[kind==='font'?'fontSize':'color']:value});return;}
  if(draft?.kind==='shape'||draft?.kind==='stamp')draft.item.color=value;else if(draft?.kind==='polyline')draft.color=value;
  for(const item of items){if(kind==='font')item.fontSize=value;else item.color=value;const node=holders.get(item.id)?.querySelector('.rich-text');if(node)styleText(item,node);}applyView();if(items.length)changed();else status.textContent=isText?'已设置新文字样式':'已设置新图形颜色';}
el('text-color').oninput=event=>setAppearance('text',event.target.value);el('line-color').oninput=event=>setAppearance('line',event.target.value);el('font-size').onchange=event=>setAppearance('font',event.target.value===''?NaN:Number(event.target.value));
el('font-size').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();event.target.blur();if(!focusTextContext())canvas.focus();}};
function setLanguageFont(key,value){if(locked||!fontPicker.validFamily(value))return;if(key==='fontZh')fontZh=value;else fontEn=value;const context=textContext();if(!context||context.start!==context.end)active().textStyle={fontZh,fontEn};window.NoteUI?.rememberLanguageFont(key,value);applyTextFormat({[key]:value});if(!context||context.start!==context.end)changed();}
for(const [key,prefix] of [['fontZh','font-zh'],['fontEn','font-en']])fontMenus[key]=fontPicker.mount({input:el(prefix),list:el(prefix+'-list'),ghost:el(prefix+'-ghost'),toggle:el(prefix+'-toggle'),getFonts:()=>fontCatalog,onConfirm:family=>setLanguageFont(key,family),onError:message=>{status.textContent=message;}});
window.noteApi.fonts().then(values=>{fontCatalog=fontPicker.normalizeFonts(values);Object.values(fontMenus).forEach(menu=>menu.refresh());updateControls();}).catch(()=>{status.textContent='本机字体读取失败，暂可选内置手写体；重开便签可重试。';});
el('undo').onclick=()=>restoreHistory('undo');el('redo').onclick=()=>restoreHistory('redo');el('group').onclick=()=>groupSelection();el('ungroup').onclick=()=>groupSelection(true);el('delete-selection').onclick=removeSelection;
el('board-list').onchange=()=>{const id=el('board-list').value;transition(()=>useCanvas(id));};
el('board-new').onclick=()=>transition(()=>{if(canvases.length>=100)throw Error('最多100张画布');const reserved=[...(window.NoteUI?.getState?.().openIds||[]),...(window.NoteUI?.pendingCloseIds?.()||[])];const c={id:uid(),title:model.nextCanvasTitle(canvases,reserved),blocks:[],shapes:[],view:{x:0,y:0,zoom:1}};canvases.push(c);useCanvas(c.id);});
el('board-rename').onclick=()=>{if(locked)return;el('board-name').value=active().title;el('name-dialog').returnValue='';el('name-dialog').showModal();el('board-name').select();};
el('name-dialog').onclose=()=>{if(el('name-dialog').returnValue!=='save')return;const title=el('board-name').value.trim();if(title){active().title=title;renderBoards();changed();}};
el('board-export').onclick=()=>transition(async()=>{const result=await window.noteApi.exportCanvas(clone(active()));if(result.saved)status.textContent='画布文件已保存';});
el('board-import').onclick=()=>transition(async()=>{const result=await window.noteApi.importCanvas();if(result.cancelled)return;if(!result.canvases.length)throw Error('文件中没有可读取的画布');if(canvases.length+result.canvases.length>100)throw Error('读取后超过100张画布，未添加');const added=result.canvases.map(c=>({...c,id:uid()})),nextVersion=6;syncActive();model.normalizeLibrary({version:nextVersion,activeId:added[0].id,canvases:[...canvases,...added]});dataVersion=nextVersion;canvases.push(...added);added.forEach(c=>window.NoteUI?.open(c.id));useCanvas(added[0].id);});
window.noteApi.onReveal((options)=>{hideGeneration++;document.body.classList.remove('closing','opening');if(!options?.bookmarkTransition){void document.body.offsetWidth;document.body.classList.add('opening');}editable(ready&&!exiting);quickNoteActive=false;quickRevealPending=options?.quickNote===true;if(options?.quickNote){requestAnimationFrame(()=>{if(quickRevealPending)beginQuickNote().catch(error=>status.textContent='速记未打开：'+error.message);});}else if(!options?.preserveFocus&&!window.NoteBookmark?.recovering)canvas.focus();});
window.addEventListener('note-focus-restored',()=>{if(quickRevealPending)beginQuickNote().catch(error=>status.textContent='速记未打开：'+error.message);});
canvas.addEventListener('pointerdown',event=>{if(quickNoteActive&&event.target.closest('.text-block')?.dataset.id!==quickNoteLastId)quickNoteActive=false;},true);
window.addEventListener('blur',()=>{shortcutModel.resetModifiers();space=false;canvas.classList.remove('pan-ready');drawing.pointerCancel();endDrag();if(draft?.kind==='shape'){draft=null;applyView();}flush().catch(()=>{});});
window.addEventListener('keydown',event=>{
  shortcutModel.observe(event);
  if(window.NoteBookmark?.compact||event.isComposing||event.keyCode===229||el('rotation-dialog').open||el('name-dialog').open||el('png-dialog')?.open||el('mindmap-settings')?.open||el('mindmap-export')?.open||document.querySelector('.global-help')?.open||event.target.closest('.font-combo'))return;const typing=event.target.isContentEditable||['TEXTAREA','INPUT','SELECT'].includes(event.target.tagName);
  if(event.target.closest('.mind-control')&&['Enter',' '].includes(event.key))return;
  if(!locked&&!typing){try{if(drawing.keyDown(event)){event.preventDefault();return;}}catch(error){status.textContent=error.message;event.preventDefault();return;}}
  if(drag?.kind==='rotate'&&event.key==='Shift'){event.preventDefault();transform.gesture(drag.gesture,drag.gesture.pointer,true);applyRotationDrag();return;}
  if(event.key==='Escape'&&drag?.kind==='rotate'){event.preventDefault();cancelRotation();return;}
  if(!typing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key.toLowerCase()==='r'&&rotationSelection()){event.preventDefault();openRotationAngle();return;}
  if(event.key==='Escape'&&['width','text-scale'].includes(drag?.kind)){event.preventDefault();cancelTextResize();return;}
  if(event.key==='Escape'&&drag?.kind==='shape-resize'){event.preventDefault();restoreTransformItem(drag.item,drag.original);drag=null;applyView();return;}
  if(event.key==='Shift'&&drag?.kind==='shape-resize'){applyEdgeResize(drag.last,true);}
  if(event.key==='Escape'&&drag?.kind==='move'){event.preventDefault();cancelMove();return;}
  if(event.key==='Escape'&&draft){event.preventDefault();draft=null;applyView();return;}
  if(event.key==='Escape'&&document.querySelector('dialog[open]'))return;
  if(event.key==='Escape'&&document.querySelector(':popover-open')){event.preventDefault();document.querySelectorAll(':popover-open').forEach(p=>p.hidePopover());return;}
  if(event.key==='Escape'&&quickNoteActive){if(event.defaultPrevented||input?.dataset.composing==='true')return;event.preventDefault();if(!event.repeat)saveAndHide();return;}
  if(event.key==='Escape'&&!typing&&['polyline','arrow','rect','ellipse','polygon'].includes(tool)){event.preventDefault();setTool('select');return;}
  if(event.key==='Escape'){if(event.defaultPrevented)return;if(event.target.isContentEditable){event.preventDefault();textToolbarFocus=false;event.target.blur();event.target.onblur?.();canvas.focus();return;}if(typing||document.querySelector('[contenteditable="true"]')||document.querySelector('#guide-card')?.getClientRects().length)return;event.preventDefault();if(selected.size){selected.clear();textSelection=null;applyView();}else if(!locked&&!event.repeat)saveAndHide();return;}
  const key=shortcutModel.fromEvent(event),action=key?Object.keys(shortcuts.canvas).find(action=>shortcutModel.matches(shortcuts.canvas[action],key)):null;
  if(window.NoteUI?.empty&&action!=='hide'){if(action)event.preventDefault();return;}
  if(event.target.isContentEditable&&['undo','redo'].includes(action)){event.preventDefault();restoreHistory(action);return;}
  if(typing&&key&&['Control+A','Control+C','Control+X','Control+V','Control+Z','Control+Y','Control+Shift+Z'].some(chord=>shortcutModel.matches(chord,key)))return;
  if(action&&(!typing||['group','ungroup','hide'].includes(action))){event.preventDefault();if(['copy','paste','cut'].includes(action))clipboardAction(action);else if(action==='group'||action==='ungroup')groupSelection(action==='ungroup');else if(action==='selectAll'){selected=new Set(allItems().filter(i=>!window.NoteMindMap?.hidden.has(i.id)).map(i=>i.id));applyView();}else if(action==='delete')removeSelection();else if(action==='hide'){if(!event.repeat)saveAndHide();}else if(action==='expandMindMap'){if(!event.repeat)window.NoteMindMap?.expandMap();}else restoreHistory(action);return;}
  if(!typing&&key&&shortcutModel.matches('Control+Y',key)){event.preventDefault();restoreHistory('redo');return;}
  if(event.code==='Space'&&!typing){event.preventDefault();space=true;canvas.classList.add('pan-ready');}
});
window.addEventListener('keyup',event=>{shortcutModel.observe(event);if(!locked)drawing.keyUp(event);if(event.code==='Space'){space=false;canvas.classList.remove('pan-ready');}if(event.key==='Shift'&&drag?.kind==='shape-resize')applyEdgeResize(drag.last,false);if(event.key==='Shift'&&drag?.kind==='rotate'){transform.gesture(drag.gesture,drag.gesture.pointer,false);applyRotationDrag();}});
el('hide').onclick=()=>saveAndHide(undefined,true);window.noteApi.onFlush(()=>flush().catch(()=>{}));window.noteApi.onHide(request=>saveAndHide(request,true));
window.noteApi.onShortcutsUpdated(applyShortcuts);window.noteApi.shortcuts().then(applyShortcuts).catch(()=>{});
window.noteApi.onPrepareExit(async()=>{window.NoteUI?.commitClosedCanvases?.();finishNewText();exiting=true;hideGeneration++;editable(false);endDrag();drawing.finish();await flush();});window.noteApi.onCancelExit(()=>{exiting=false;editable(ready);});
Promise.all([window.noteApi.load(),window.noteApi.uiLoad(),uiReady]).then(([record,uiState])=>{
  if([3,4,5,6].includes(record.version)){dataVersion=Math.max(4,record.version);canvases=record.canvases;activeId=record.activeId;}
  else{const c={id:uid(),title:model.nextCanvasTitle([]),blocks:record.version===2?record.blocks:record.text?[{id:uid(),x:18,y:18,width:260,text:record.text}]:[],shapes:[],view:record.version===2?record.view:{x:0,y:0,zoom:1}};canvases=[c];activeId=c.id;}
  window.NoteUI?.init(uiState,{canvases,activeId});ready=true;useCanvas(activeId,false);editable(true);lastEdit=snapshot();saved=[3,4,5,6].includes(record.version)?snapshot():'';
  document.fonts.ready.then(()=>{world.querySelectorAll('.rich-text').forEach(fit);renderShapes();});status.textContent=record.updatedAt?'已保存':'自动保存';canvas.focus();if(quickRevealPending)beginQuickNote().catch(error=>status.textContent=error.message);if(![3,4,5,6].includes(record.version))flush().catch(()=>{});
}).catch(error=>{console.error('Canvas initialization failed:',error);window.__uiStartupError=error.stack;status.textContent='读取失败，原文件已保留';status.parentElement.classList.add('error');});

document.querySelectorAll('[data-selection]').forEach(button=>button.onclick=()=>{selectionMode=button.dataset.selection;window.NoteUI?.saveSelectionMode(selectionMode);setTool('select');});
function setArrowAppearance(){if(locked)return;const size=Number(el('arrow-size').value);if(!Number.isFinite(size)||size<4||size>200){updateControls();return;}arrowStyle=el('arrow-style').value;arrowSize=size;let edited=false;for(const item of shapes.filter(i=>selected.has(i.id)&&i.type==='arrow')){item.arrowStyle=arrowStyle;item.arrowSize=arrowSize;edited=true;}applyView();if(edited)changed();}
el('arrow-style').onchange=setArrowAppearance;el('arrow-size').onchange=setArrowAppearance;

function updateLayoutControls(items){const list=model.units(items,bounds),select=el('key-object'),previous=select.value;select.replaceChildren(new Option('整体外框',''));list.forEach(unit=>{const name=unit.items.length>1?'组合（'+unit.items.length+'项）':unit.items[0].text?.slice(0,12)||({arrow:'箭头',rect:'方框',ellipse:'圆框',polygon:'定点框'}[unit.items[0].type]||'对象');select.add(new Option(list.length>1?'某一项：'+name:'某一项',unit.id));});select.value=list.some(u=>u.id===previous)?previous:'';el('apply-layout').disabled=locked||list.length<(['horizontal','vertical'].includes(el('layout-action').value)?3:2);}
el('layout-action').onchange=()=>updateControls();
el('apply-layout').onclick=()=>{if(locked)return;const items=allItems().filter(i=>selected.has(i.id)),action=el('layout-action').value,key=el('key-object').value;const edited=['horizontal','vertical'].includes(action)?model.distribute(items,action==='horizontal'?'x':'y',bounds):model.align(items,action,key,bounds);if(edited){for(const item of blocks){const holder=holders.get(item.id);holder.style.left=item.x+'px';holder.style.top=item.y+'px';}applyView();changed();canvas.focus();}};

// Keep text offsets rather than DOM Range objects: rendering and toolbar focus cannot invalidate them.
function rememberTextSelection(){if(!input||document.activeElement!==input||input.contentEditable!=='true'||input.dataset.composing==='true')return;const range=rich.range(input);if(range){if(typingStyle&&(typingStyle.node!==input||typingStyle.offset!==range.start||range.start!==range.end))typingStyle=null;textSelection={id:input.closest('.text-block').dataset.id,...range};}}
function textContext(){if(!textSelection||!selected.has(textSelection.id))return null;const block=blocks.find(b=>b.id===textSelection.id),node=holders.get(textSelection.id)?.querySelector('.rich-text');return block&&node&&node.contentEditable==='true'?{block,node,...textSelection}:null;}
function focusTextContext(){const context=textContext();if(!context)return false;context.node.focus();rich.select(context.node,context.start,context.end,context.backward);return true;}
function typingAttributes(context,language=null){const pending=typingStyle?.node===context.node?typingStyle:null;return {...rich.atStyle(context.block,context.start),...pending?.patch,...(language?pending?.[language]:{})};}
function formatInsertedText(block,list,previous,selection,pending){
 const text=list.map(r=>r.text).join(''),range=rich.insertedRange(previous,text,selection);let formatted=window.NoteUI?.insertedDefaults(block,list,previous,range)||list;
 if(pending&&range.end>range.start){let value={...block,text,runs:formatted};value.runs=rich.format(value,range.start,range.end,pending.patch);for(const language of ['zh','en'])value.runs=rich.formatLanguage(value,range.start,range.end,language,pending[language]);formatted=value.runs;}
 return formatted;
}
function insertEditorText(node,block,text){const range=rich.range(node);if(!range)return;beforeTextChange();const list=rich.replace(block,range.start,range.end,[{...typingAttributes({node,block,start:range.start}),text}]);commitText(node,block,formatInsertedText(block,list,block.text,range,typingStyle),range.start+text.length);}
function beforeTextChange(){rememberTextSelection();if(textSelection)historySelections.set(lastEdit,clone(textSelection));}
function commitText(node,block,list,caret){if(typingStyle?.node===node&&caret!==undefined)typingStyle.offset=caret;const text=list.map(r=>r.text).join('');if(text.length>200000){status.textContent='文字超过20万字';rich.render(node,block,textFontFamily);return;}block.text=text;block.runs=rich.compact(list);rich.render(node,block,textFontFamily);if(caret!==undefined){node.contentEditable='true';node.focus();rich.select(node,caret);}fit(node);rememberTextSelection();applyView();changed();}
function applyTextFormat(patch,language=null){
 if(locked)return;beforeTextChange();const context=textContext();
 if(context?.node.dataset.composing==='true'){(context.node.pendingFormats||=[]).push({patch,language});return;}
 // A collapsed range changes only the next insertion, never the saved runs.
 if(context&&context.start===context.end){
  if(typingStyle?.node!==context.node)typingStyle={node:context.node,offset:context.start,patch:{},zh:{},en:{}};
  Object.assign(language?typingStyle[language]:typingStyle.patch,patch);if(!language)for(const key of Object.keys(patch)){delete typingStyle.zh[key];delete typingStyle.en[key];}
  context.node.focus();rich.select(context.node,context.start);rememberTextSelection();updateControls();return;
 }
 typingStyle=null;window.NoteUI?.clearDraft();
 const format=(block,start,end)=>{
  const whole=start===0&&end===block.text.length,source=whole&&patch.fontSize!==undefined?{...block,runs:rich.runs(block).map(r=>({...r,fontSize:r.fontSize??block.fontSize??22}))}:block;
  const runs=language?rich.formatLanguage(source,start,end,language,patch):rich.format(source,start,end,patch);
  if(whole){if(!language)Object.assign(block,patch);else if(patch.fontSize!==undefined){const smallest=runs.reduce((size,r)=>/\S/u.test(r.text)?Math.min(size,r.fontSize||block.fontSize||22):size,Infinity);block.fontSize=Number.isFinite(smallest)?smallest:patch.fontSize;}}
  return runs;
 };
 if(context&&context.start!==context.end){context.block.runs=format(context.block,context.start,context.end);styleText(context.block,context.node);context.node.contentEditable='true';holders.get(context.id).classList.add('editing');context.node.focus();rich.select(context.node,context.start,context.end,context.backward);rememberTextSelection();}
 else{for(const block of blocks.filter(b=>selected.has(b.id))){block.runs=format(block,0,block.text.length);styleText(block,holders.get(block.id).querySelector('.rich-text'));}if(context){context.node.contentEditable='true';holders.get(context.id).classList.add('editing');context.node.focus();rich.select(context.node,context.start,context.end,context.backward);rememberTextSelection();}}
 applyView();changed();
}
function editStructure(block,sibling){const found=window.NoteMindMap?.member(block.id);if(sibling&&(!found||found.node.parentId===null))return;window.NoteMindMap?.create(block.id,sibling);}
function mountTextEditor(node,block){let composing=false,compositionBase='',inputRange=null,compositionRange=null,compositionStyle=null;
  node.addEventListener('compositionstart',()=>{beforeTextChange();compositionBase=block.text;compositionRange=rich.range(node);compositionStyle=typingStyle;composing=true;node.dataset.composing='true';});
  node.addEventListener('compositionend',()=>{composing=false;delete node.dataset.composing;readInput(compositionBase,compositionRange,compositionStyle);for(const entry of node.pendingFormats||[])applyTextFormat(entry.patch,entry.language);delete node.pendingFormats;if(node.dataset.finishNewEdit){delete node.dataset.finishNewEdit;node.onblur?.();}});
  function readInput(previous=block.text,selection=inputRange,pending=typingStyle){let list=rich.read(node);const text=list.map(r=>r.text).join('');if(text.length>200000){rich.render(node,block,textFontFamily);status.textContent='文字超过20万字';return;}const caret=rich.range(node),formatted=formatInsertedText(block,list,previous,selection,pending);block.text=text;block.runs=formatted;if(typingStyle?.node===node&&caret)typingStyle.offset=caret.start;if(formatted!==list){styleText(block,node);if(caret)rich.select(node,caret.start,caret.end,caret.backward);}else fit(node);inputRange=null;rememberTextSelection();applyView();changed();}
  node.oninput=()=>{if(!composing)readInput();};
  node.onbeforeinput=event=>{if(locked){event.preventDefault();return;}if(composing||event.isComposing)return;beforeTextChange();inputRange=rich.range(node);if(['formatBold','formatItalic','formatUnderline'].includes(event.inputType)){event.preventDefault();const key={formatBold:'bold',formatItalic:'italic',formatUnderline:'underline'}[event.inputType];applyTextFormat({[key]:el('text-'+key).getAttribute('aria-pressed')!=='true'});return;}if(['historyUndo','historyRedo'].includes(event.inputType)){event.preventDefault();restoreHistory(event.inputType==='historyUndo'?'undo':'redo');return;}if(['insertParagraph','insertLineBreak'].includes(event.inputType)){event.preventDefault();insertEditorText(node,block,'\n');}};
  node.addEventListener('keydown',event=>{
    shortcutModel.observe(event);
    if(!event.repeat&&!composing&&!event.isComposing&&event.keyCode!==229){
      const physical=shortcutModel.fromEvent(event);
      if(physical&&shortcutModel.matches(shortcuts.editing.child,physical)){event.preventDefault();event.stopPropagation();if(!locked)editStructure(block,false);return;}
      if(physical&&shortcutModel.matches(shortcuts.editing.sibling,physical)){event.preventDefault();event.stopPropagation();if(!locked)editStructure(block,true);return;}
      if(physical==='ShiftRight+Tab'||physical==='AltLeft+Enter'){event.preventDefault();event.stopPropagation();return;}
    }
    if(event.key!=='Tab'||event.shiftKey||event.ctrlKey||event.altKey||event.metaKey||composing||event.isComposing)return;event.preventDefault();event.stopPropagation();if(!locked)insertEditorText(node,block,'\t');
  });
  node.addEventListener('paste',event=>{event.preventDefault();if(locked)return;beforeTextChange();const r=rich.range(node);if(!r)return;try{const clipboard=event.clipboardData,custom=clipboard.getData('application/x-qingxuanmu-runs');let list;if(custom){const data=JSON.parse(custom);list=rich.normalize(data.runs,data.text);}else{const html=clipboard.getData('text/html');if(html&&html.length<=4*1024*1024){const fragment=html.match(/<!--StartFragment-->([\s\S]*?)<!--EndFragment-->/i)?.[1]||html;const doc=new DOMParser().parseFromString(fragment,'text/html');list=rich.read(doc.body,true);}else {insertEditorText(node,block,clipboard.getData('text/plain').replace(/\r\n?/g,'\n'));return;}}const length=list.reduce((n,r)=>n+r.text.length,0);commitText(node,block,rich.replace(block,r.start,r.end,list),r.start+length);}catch{status.textContent='粘贴内容格式不正确，原文字已保留';}});
  for(const action of ['copy','cut'])node.addEventListener(action,event=>{const r=rich.range(node);if(!r||r.start===r.end)return;event.preventDefault();const list=rich.slice(rich.runs(block),r.start,r.end).map(run=>({...rich.style(block),...run})),text=list.map(r=>r.text).join('');event.clipboardData.setData('text/plain',text);event.clipboardData.setData('text/html',rich.html(list,block));event.clipboardData.setData('application/x-qingxuanmu-runs',JSON.stringify({text,runs:list}));if(action==='cut'&&!locked){beforeTextChange();commitText(node,block,rich.replace(block,r.start,r.end,[]),r.start);}});
  node.addEventListener('drop',event=>event.preventDefault());
}
let lastControlSelection=null;
document.addEventListener('selectionchange',event=>{
  // Toolbar input selections also emit this event. Only an actual change to
  // the editable canvas text range needs to refresh the canvas properties.
  if(event.target!==document||document.activeElement!==input)return;
  if(input?.dataset.composing==='true')return;
  const range=input?.isConnected&&input.contentEditable==='true'?rich.range(input):null;
  if(!range){lastControlSelection=null;return;}
  if(lastControlSelection?.node===input&&lastControlSelection.start===range.start&&lastControlSelection.end===range.end&&lastControlSelection.backward===range.backward)return;
  lastControlSelection={node:input,...range};rememberTextSelection();updateControls();
});
function updateTextButtons(){const c=textContext(),items=blocks.filter(b=>selected.has(b.id)),styles=c&&c.start===c.end?[typingAttributes(c)]:c?rich.slice(rich.runs(c.block),c.start,c.end).map(r=>({...c.block,...r})):items.flatMap(b=>rich.runs(b).map(r=>({...b,...r})));for(const key of ['bold','italic','underline']){el('text-'+key).disabled=locked||!items.length;el('text-'+key).setAttribute('aria-pressed',String(styles.length>0&&styles.every(s=>s[key])));}}
for(const key of ['bold','italic','underline']){el('text-'+key).onpointerdown=event=>{event.preventDefault();rememberTextSelection();};el('text-'+key).onclick=()=>{applyTextFormat({[key]:el('text-'+key).getAttribute('aria-pressed')!=='true'});updateTextButtons();};}
document.addEventListener('pointerdown',event=>{if(el('property-popover').matches(':popover-open')&&canvas.contains(event.target))return;textToolbarFocus=!!event.target.closest('.style-tools,.font-tools,#properties,#property-popover,.font-list');if(textToolbarFocus){setTimeout(()=>textToolbarFocus=false,0);rememberTextSelection();beforeTextChange();}else if(event.target.closest('.rich-text')!==input||input?.contentEditable!=='true'){const selection=document.getSelection();if(selection?.anchorNode&&world.contains(selection.anchorNode))selection.removeAllRanges();textSelection=null;}},true);

// Wrapped toolbar rows move the layout trigger as the window width changes.
function positionLayoutMenu(){const details=el('layout-tools');if(!details.open)return;const trigger=details.querySelector('summary').getBoundingClientRect(),menu=details.querySelector('div');menu.style.left=Math.max(8,Math.min(trigger.left,window.innerWidth-menu.offsetWidth-8))+'px';menu.style.top=trigger.bottom+4+'px';}
el('layout-tools').addEventListener('toggle',positionLayoutMenu);
function clampPropertySheet(){const sheet=el('property-popover');if(!sheet?.matches(':popover-open'))return;const toolbarBottom=document.querySelector('.main-toolbar').getBoundingClientRect().bottom,maxHeight=Math.max(120,innerHeight-toolbarBottom-16);sheet.style.maxHeight=maxHeight+'px';const height=Math.min(sheet.offsetHeight,maxHeight);sheet.style.top=Math.max(toolbarBottom+4,Math.min(parseFloat(sheet.style.top)||toolbarBottom+4,innerHeight-height-8))+'px';}
window.addEventListener('resize',()=>{positionLayoutMenu();clampPropertySheet();});

let rotationOverlay=null,angleDialogTarget=null;
function rotationSelection(items=allItems().filter(i=>selected.has(i.id))){if(!items.length)return null;const grouped=items[0].groupId&&items.every(i=>i.groupId===items[0].groupId)&&allItems().filter(i=>i.groupId===items[0].groupId).length===items.length;if(!grouped&&items.length!==1)return null;const angle=grouped?items[0].groupRotation||0:items[0].rotation||0,frame=transform.frame(items,angle,item=>model.outline(item,holders.get(item.id)?.offsetHeight||44,view.zoom)),pivotKey='center';return {items,grouped:!!grouped,angle,frame,pivotKey,pivot:transform.pivot(frame,pivotKey)};}
function rotationUnderlyingTarget(event){if(!event.target.closest?.('[data-rotation-unit]'))return event.target;return document.elementsFromPoint(event.clientX,event.clientY).find(node=>!rotationOverlay.contains(node))||null;}
function rotationItemAt(node){const holder=node?.closest?.('.text-block'),shape=node?.closest?.('[data-item]');return allItems().find(i=>i.id===(holder?.dataset.id||shape?.dataset.item));}
function updateRotationHover(event){const underlying=rotationUnderlyingTarget(event),item=rotationItemAt(underlying),hit=event.target.closest?.('[data-rotation-unit]');let key=item?(item.groupId?'g:'+item.groupId:'i:'+item.id):hit?.dataset.rotationUnit||null;
  if(!key&&rotationHoverKey){const items=allItems().filter(i=>(i.groupId?'g:'+i.groupId:'i:'+i.id)===rotationHoverKey),selection=rotationSelection(items);if(selection){const point=transform.rotate(worldPoint(event),-selection.frame.angle),f=selection.frame,pad=24/view.zoom;if(point.x>=f.x-pad&&point.x<=f.x+f.width+pad&&point.y>=f.y-pad&&point.y<=f.y+f.height+pad)key=rotationHoverKey;}}
  if(key===rotationHoverKey)return;rotationHoverKey=key;syncRotationHover();}
function syncRotationHover(){rotationOverlay?.querySelectorAll('[data-rotation-unit]').forEach(node=>node.classList.toggle('is-hovered',node.dataset.rotationUnit===rotationHoverKey));for(const item of blocks){holders.get(item.id)?.classList.toggle('hovered',rotationHoverKey===(item.groupId?'g:'+item.groupId:'i:'+item.id));}}
function renderRotationSelection(items){if(!rotationOverlay)rotationOverlay=sv('svg',{id:'rotation-layer',width:'100%',height:'100%','aria-label':'旋转控制'});if(rotationOverlay.parentNode!==world)world.append(rotationOverlay);rotationOverlay.replaceChildren();if(!['text','select'].includes(tool))return;
  const selectedUnit=rotationSelection(items),hidden=window.NoteMindMap?.hidden||new Set(),units=model.units(allItems().filter(i=>!hidden.has(i.id)));units.sort((a,b)=>Number(a.items.some(i=>selected.has(i.id)))-Number(b.items.some(i=>selected.has(i.id))));
  for(const unit of units){const selection=rotationSelection(unit.items);if(!selection||unit.items.some(item=>holders.get(item.id)?.classList.contains('editing')))continue;const group=sv('g',{'data-rotation-unit':unit.id,class:'rotation-unit'+(selectedUnit&&unit.items.every(i=>selected.has(i.id))?' is-selected':'')});const {frame}=selection;group.append(sv('polygon',{points:frame.corners.map(p=>p.x+','+p.y).join(' '),class:'rotation-frame','pointer-events':'none'}));
    frame.corners.forEach((corner,index)=>{const zone=transform.rotationZone(frame,index,view.zoom,selection.items.length===1&&selection.items[0].type?8:4),hit=sv('path',{d:zone.points.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ')+' Z',class:'rotation-hit-area','data-rotation-corner':index,'data-hit-x':zone.hover.x,'data-hit-y':zone.hover.y});hit.onpointerdown=event=>{const target=rotationUnderlyingTarget(event),other=rotationItemAt(target);if(other&&!selection.items.includes(other)){if(target?.onpointerdown&&target.closest('.text-block')&&target.closest('button'))target.onpointerdown(event);else beginMove(event,other);}else beginRotation(event,selection);};group.append(hit);});rotationOverlay.append(group);
  }syncRotationHover();
}
canvas.addEventListener('pointerleave',()=>{if(!drag){rotationHoverKey=null;syncRotationHover();}});
function beginRotation(event,selection){if(locked||event.button!==0)return;event.preventDefault();event.stopPropagation();textSelection=null;selected=new Set(selection.items.map(i=>i.id));canvas.focus();capture(event);canvas.classList.add('rotating');const point=worldPoint(event);drag={kind:'rotate',pointer:event.pointerId,pivot:selection.pivot,grouped:selection.grouped,items:selection.items.map(item=>({item,original:clone(item)})),gesture:{pointer:Math.atan2(point.y-selection.pivot.y,point.x-selection.pivot.x)*180/Math.PI,base:selection.angle,raw:0,delta:0}};renderShapes();}
function applyRotationDrag(){if(drag?.kind!=='rotate')return;const transformed=transform.turn(drag.items.map(i=>i.original),drag.gesture.delta,drag.pivot,drag.grouped);drag.items.forEach(({item},index)=>restoreTransformItem(item,transformed[index]));renderShapes();status.textContent='旋转 '+Math.round(rotationSelection()?.angle||0)+'° · Shift吸附45° · R输入角度';}
function updateRotationGesture(point,shift){if(Math.hypot(point.x-drag.pivot.x,point.y-drag.pivot.y)<2/view.zoom)return;transform.gesture(drag.gesture,Math.atan2(point.y-drag.pivot.y,point.x-drag.pivot.x)*180/Math.PI,shift);applyRotationDrag();}
function restoreTransformItem(item,original){Object.keys(item).forEach(key=>delete item[key]);Object.assign(item,clone(original));}
function cancelRotation(){if(drag?.kind!=='rotate')return;drag.items.forEach(({item,original})=>restoreTransformItem(item,original));drag=null;canvas.classList.remove('rotating');applyView();changed();}
function openRotationAngle(){if(locked)return;if(drag?.kind==='rotate')endDrag();const selection=rotationSelection();if(!selection)return;angleDialogTarget=selection.items.map(i=>i.id).join('|');el('rotation-angle').value=Math.round(selection.angle*1000)/1000;el('rotation-dialog').returnValue='';el('rotation-dialog').showModal();el('rotation-angle').focus();el('rotation-angle').select();}
el('rotation-dialog').addEventListener('close',()=>{if(el('rotation-dialog').returnValue==='save'&&!locked){const selection=rotationSelection(),angle=Number(el('rotation-angle').value);if(selection&&selection.items.map(i=>i.id).join('|')===angleDialogTarget&&Number.isFinite(angle)&&Math.abs(angle)<=36000){const rotated=transform.turn(selection.items,transform.angle(angle-selection.angle),selection.pivot,selection.grouped);selection.items.forEach((item,index)=>restoreTransformItem(item,rotated[index]));applyView();changed();}}canvas.focus();});

el('rotation-cancel').onclick=()=>el('rotation-dialog').close('cancel');
