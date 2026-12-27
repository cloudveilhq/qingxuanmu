// Advanced property controls share the existing selection, transaction and persistence.
(()=>{
 const alignment=document.createElement('div');alignment.className='prop-section prop-text-align';alignment.setAttribute('aria-label','文字对齐');const alignLabel=document.createElement('span');alignLabel.className='prop-label';alignLabel.textContent='段落对齐';alignment.append(alignLabel);
 for(const [value,label,path]of [['left','文字左对齐','M4 5h16M4 10h11M4 15h16M4 20h11'],['center','文字居中','M4 5h16M7 10h10M4 15h16M7 20h10'],['right','文字右对齐','M4 5h16M9 10h11M4 15h16M9 20h11']]){
  const button=document.createElement('button');button.type='button';button.dataset.textAlign=value;button.title=label;button.setAttribute('aria-label',label);const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');const lines=document.createElementNS(icon.namespaceURI,'path');lines.setAttribute('d',path);icon.append(lines);button.append(icon);alignment.append(button);
  button.onpointerdown=e=>{e.preventDefault();rememberTextSelection();};button.onclick=()=>{if(locked)return;for(const b of blocks.filter(b=>selected.has(b.id))){b.textAlign=value;holders.get(b.id).querySelector('.rich-text').style.textAlign=value;}applyView();changed();};
 }el('text-properties').append(alignment);
 const row=document.createElement('div');row.id='mind-properties';row.hidden=true;row.setAttribute('aria-label','文字外观与思维导图属性');
 row.innerHTML='<section class="advanced-group"><h4 id="appearance-heading">外观</h4><div class="property-fields"><label>背景<input id="map-prop-background" type="color" aria-label="背景颜色"></label><label>透明度<input id="map-prop-backgroundTransparency" type="number" min="0" max="100" step="1" aria-label="背景透明度，百分比"><span>%</span></label><label>边框<input id="map-prop-borderColor" type="color" aria-label="边框颜色"></label><label>透明度<input id="map-prop-borderTransparency" type="number" min="0" max="100" step="1" aria-label="边框透明度，百分比"><span>%</span></label></div></section><section id="mind-relations" class="advanced-group"><h4>导图关系</h4><div class="property-fields"><label>布局<select id="map-prop-layout"><option value="right">向右展开</option><option value="both">左右展开</option><option value="free">自由布局</option></select></label><label>连线<select id="map-prop-line"><option value="curve">平滑曲线</option><option value="straight">直线</option><option value="orthogonal">直角线</option></select></label><label>分支<input id="map-prop-lineColor" type="color" aria-label="分支线颜色"></label><button id="map-prop-arrange" type="button">整理导图</button></div></section>';
 const condition=document.createElement('label');condition.textContent='显示条件';const select=document.createElement('select');select.id='map-prop-visibility';select.add(new Option('共享内容','shared'));select.add(new Option('汇总结果','summary'));condition.append(select);row.querySelector('#mind-relations .property-fields').append(condition);select.onchange=()=>{const t=targets().find(t=>t.found&&MindMapModel.parents(t.found.node).length>1);if(t){const value=select.value;preserveEditing(()=>NoteMindMap.visibility(t.block.id,value));}};
 el('text-properties').append(row);
 function preserveEditing(action){
  beforeTextChange();const context=textContext();
  if(context?.node.dataset.composing==='true'){context.node.addEventListener('compositionend',()=>preserveEditing(action),{once:true});return;}
  const focused=document.activeElement,pending=typingStyle,result=action();
  if(context){const node=holders.get(context.id)?.querySelector('.rich-text');if(node){input=node;node.contentEditable='true';holders.get(context.id).classList.add('editing');textSelection={id:context.id,start:context.start,end:context.end,backward:context.backward};if(pending?.node===context.node)typingStyle={...pending,node};historySelections.set(lastEdit,clone(textSelection));updateControls();}}
  if(focused?.isConnected&&el('property-popover').contains(focused))focused.focus({preventScroll:true});
  return result;
 }
 const fields=['layout','line','background','backgroundTransparency','borderColor','borderTransparency','lineColor'];
 const targets=()=>blocks.filter(b=>selected.has(b.id)).map(block=>({block,found:NoteMindMap.member(block.id)}));
 const source=t=>t.found?.node||t.block;
 function read(t,key){const node=source(t);return key==='layout'?t.found?.map.layout:key==='line'?node.lineStyle||t.found?.map.lineStyle:key==='backgroundTransparency'&&node.background==='none'?100:node[key]??({background:'#102e3d',borderColor:'#679fb4',lineColor:t.found?MindMapPaths.branchColor(t.found.map,node):'#7acfe6',backgroundTransparency:0,borderTransparency:0})[key];}
 function update(){return withStableCanvasOrigin(updateContent);}
  function updateContent(){
  const list=targets(),members=list.filter(t=>t.found);row.hidden=!list.length;el('mind-relations').hidden=!members.length;el('appearance-heading').textContent=members.length?'节点外观':'外观';
  for(const button of alignment.querySelectorAll('button')){button.disabled=locked||!list.length;button.setAttribute('aria-pressed',String(!!list.length&&list.every(t=>(t.block.textAlign||'left')===button.dataset.textAlign)));}
  const exporter=el('board-export-mindmap');if(exporter)exporter.disabled=locked||!members.length;
  const menu=el('mindmap-menu');if(menu)menu.disabled=locked||members.length!==1||list.length!==1;
  for(const key of fields){const control=el('map-prop-'+key),valid=['layout','line','lineColor'].includes(key)?members:list,values=valid.map(t=>read(t,key)),mixed=values.some(v=>v!==values[0]);control.disabled=locked||!valid.length;control.dataset.mixed=String(mixed);control.title=mixed?'多种值；修改后统一应用':control.getAttribute('aria-label')||'';control.placeholder='多种';
   if(document.activeElement!==control){if(control.tagName==='SELECT'){let option=control.querySelector('[data-mixed]');if(mixed&&!option){option=new Option('多种','');option.dataset.mixed='true';control.add(option);}control.value=mixed?'':values[0]||'';}else control.value=mixed&&control.type==='number'?'':values[0]??(control.type==='color'?'#102e3d':'');}
  }
  const shared=members.filter(t=>MindMapModel.parents(t.found.node).length>1);condition.hidden=list.length!==1||shared.length!==1;select.disabled=locked;if(shared.length===1)select.value=shared[0].found.node.visibilityMode||'shared';
  el('map-prop-arrange').disabled=locked||!members.length;
 }
 for(const key of fields)el('map-prop-'+key).addEventListener('change',event=>{
  let value=event.target.value;if(value===''){update();return;}if(key.endsWith('Transparency')){value=Number(value);if(!Number.isFinite(value)||value<0||value>100){update();return;}}
  const list=targets();preserveEditing(()=>NoteMindMap.mutate(()=>{for(const t of list){const n=source(t);if(key==='layout'){if(t.found)t.found.map.layout=value;}else if(key==='line'){if(t.found)n.lineStyle=value;}else if(key==='lineColor'){if(t.found)n.lineColor=value;}else{n[key]=value;if(key==='backgroundTransparency'&&n.background==='none')n.background='#102e3d';if(!t.found){n.background??='#102e3d';n.borderColor??='#679fb4';}}}}));update();
 });
 el('map-prop-arrange').onclick=()=>{const maps=new Map(targets().filter(t=>t.found).map(t=>[t.found.map.id,t.found.map]));preserveEditing(()=>NoteMindMap.mutate(()=>{for(const map of maps.values())for(const [id,p]of MindMapLayout.arrange(map,blocks,b=>bounds(b)))Object.assign(blocks.find(b=>b.id===id),p);}));};
 window.NoteMindProperties={update};update();
})();
