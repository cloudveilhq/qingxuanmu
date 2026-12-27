// Presentation adapter. Canvas gestures, history, clipboard and rich editor stay in note.js.
(() => {
  const ICONS={menu:'M4 6h16M4 12h16M4 18h16',plus:'M12 5v14M5 12h14',close:'M6 6l12 12M18 6L6 18',minus:'M5 12h14',down:'M7 9l5 5 5-5',select:'M5 3l14 10-7 1-3 7z',text:'M5 5h14M12 5v15M8 20h8',arrow:'M4 19L20 3M10 3h10v10',rect:'M4 5h16v14H4z',ellipse:'M21 12a9 7 0 1 1-18 0 9 7 0 1 1 18 0',polygon:'M12 3l9 7-4 11H7L3 10z',undo:'M9 5L4 10l5 5M4 10h9a7 7 0 0 1 7 7',redo:'M15 5l5 5-5 5M20 10h-9a7 7 0 0 0-7 7',home:'M9 3H3v6M15 3h6v6M3 15v6h6M21 15v6h-6M8 8h8v8H8z',maximize:'M4 4h16v16H4z',restore:'M8 8H4v12h12v-4M8 4h12v12H8z',more:'M5 12h.01M12 12h.01M19 12h.01',save:'M5 3h12l4 4v14H3V3zM7 3v6h10V3M7 21v-8h10v8',open:'M3 7V4h7l3 3h8v3M3 10h19l-4 10H3z',settings:'M5 6h14M5 12h14M5 18h14M8 4v4M16 10v4M10 16v4',group:'M3 3h8v8H3zM13 13h8v8h-8zM16 3h5v5M3 16v5h5',ungroup:'M3 3h7v7H3zM14 14h7v7h-7zM15 3h6v6M3 15v6h6M10 14l4-4',delete:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',left:'M4 3v18M8 5h12v5H8zM8 14h8v5H8z',centerX:'M12 2v20M5 5h14v5H5zM8 14h8v5H8z',right:'M20 3v18M4 5h12v5H4zM8 14h8v5H8z',top:'M3 4h18M5 8h5v12H5zM14 8h5v8h-5z',centerY:'M2 12h20M5 5h5v14H5zM14 8h5v8h-5z',bottom:'M3 20h18M5 4h5v12H5zM14 8h5v8h-5z',horizontal:'M3 4v16M21 4v16M7 8h3v8H7zM14 8h3v8h-3z',vertical:'M4 3h16M4 21h16M8 7h8v3H8zM8 14h8v3H8z',empty:'M4 4h6M4 4v6M20 4h-6M20 4v6M4 20h6M4 20v-6M20 20h-6M20 20v-6',reopen:'M5 8a8 8 0 1 1-1 9M5 3v6h6'};
  ICONS.polyline='M4 19L11 5l9 10M3 18h2v2H3zM10 4h2v2h-2zM19 14h2v2h-2z';
  ICONS.bookmark='M6 3h12v18l-6-4-6 4z';ICONS.power='M12 3v9M6.4 5.7a8 8 0 1 0 11.2 0';
  ICONS.copy='M8 8h13v13H8zM3 16V3h13';ICONS.paste='M8 4H4v17h16V4h-4M8 2h8v5H8z';ICONS.help='M12 18h.01M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4';ICONS.eye='M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';ICONS.board='M4 5h16v14H4zM4 9h16';ICONS.tag='M4 12V5h7l9 9-7 7zM8 8h.01';
  const $=id=>document.getElementById(id);
  let state=window.NoteUIState.defaults(),initialized=false,savedState='',saveTimer,saveQueue=Promise.resolve(),sheetPanel=null,sheetExtras=[];
  const newTextDefaults=new Map();
  const unitLabel=document.createElement('label');unitLabel.className='canvas-unit-choice';unitLabel.textContent='尺寸单位';const unitSelect=document.createElement('select');unitSelect.id='canvas-unit';unitSelect.setAttribute('aria-label','画布尺寸单位');for(const [value,label] of [['px','像素 px'],['mm','毫米 mm'],['cm','厘米 cm']])unitSelect.add(new Option(label,value));unitLabel.append(unitSelect);$('settings').before(unitLabel);
  unitSelect.onchange=()=>{const previous=state.unit;state.unit=unitSelect.value;persist();window.NoteShapeUI?.unitChanged?.(previous,state.unit);updateControls();};

  function icon(name){const node=document.createElementNS('http://www.w3.org/2000/svg','svg');node.setAttribute('viewBox','0 0 24 24');node.setAttribute('fill','none');node.setAttribute('aria-hidden','true');const ns=node.namespaceURI;const align={left:{line:'M3 3v18',bars:[[6,6,13,5],[6,14,8,5]]},centerX:{line:'M12 3v18',dash:true,bars:[[4,6,16,5],[7,14,10,5]]},right:{line:'M21 3v18',bars:[[5,6,13,5],[10,14,8,5]]},horizontal:{lines:['M3 4v16','M21 4v16'],bars:[[9,7,6,10]]},vertical:{lines:['M4 3h16','M4 21h16'],bars:[[7,9,10,6]]}},rotated={top:'left',centerY:'centerX',bottom:'right'},spec=align[rotated[name]||name];if(spec){const g=document.createElementNS(ns,'g');if(rotated[name])g.setAttribute('transform','rotate(90 12 12)');const add=d=>{const p=document.createElementNS(ns,'path');p.setAttribute('d',d);if(spec.dash&&d===spec.line)p.setAttribute('stroke-dasharray','2 2.4');g.append(p);};if(spec.line)add(spec.line);for(const d of spec.lines||[])add(d);for(const [x,y,w,h] of spec.bars){const r=document.createElementNS(ns,'rect');r.setAttribute('x',x);r.setAttribute('y',y);r.setAttribute('width',w);r.setAttribute('height',h);r.setAttribute('rx','1.5');g.append(r);}node.append(g);return node;}const p=document.createElementNS(ns,'path');p.setAttribute('d',ICONS[name]||ICONS.more);node.append(p);return node;}
  function iconize(button,name,only=true){if(only)button.replaceChildren(icon(name));else button.prepend(icon(name));if(!button.getAttribute('aria-label'))button.setAttribute('aria-label',button.title||button.textContent);}
  function persist(){if(!initialized)return;clearTimeout(saveTimer);saveTimer=setTimeout(()=>flush().catch(()=>{}),350);}
  function flush(){clearTimeout(saveTimer);if(!initialized)return Promise.resolve();const value=JSON.stringify(state);saveQueue=saveQueue.catch(()=>{}).then(async()=>{if(value!==savedState){await window.noteApi.uiSave(JSON.parse(value));savedState=value;}}).catch(error=>{status.textContent='界面设置保存失败，请保留窗口';throw error;});return saveQueue;}
  function init(value,library){
    state=window.NoteUIState.normalize(value);
    if(!value){const legacy=library.canvases?.find(c=>c.id===library.activeId)?.textStyle;if(legacy){state.textMode='split';state.split.zh.font=legacy.fontZh||fontPicker.DEFAULT;state.split.en.font=legacy.fontEn||fontPicker.DEFAULT;}}
    const valid=new Set(canvases.map(c=>c.id));state.openIds=state.openIds===null?canvases.map(c=>c.id):state.openIds.filter(id=>valid.has(id));
    if(state.openIds.length&&!state.openIds.includes(library.activeId))state.openIds.push(library.activeId);
    selectionMode=state.selectionMode;tool=state.activeTool;initialized=true;savedState=value?JSON.stringify(window.NoteUIState.normalize(value)):'';
    if(state.textMode==='unified'){fontSize=state.unified.fontSize;textColor=state.unified.color;fontZh=fontEn=state.unified.font;}
    window.NoteOpacity?.init(state);window.NoteMiniControls?.init();paintStatus();persist();
  }
  const CLOSE_UNDO_MS=4000,pendingCloses=[];
  function cancelPendingClose(id){const index=pendingCloses.findIndex(item=>item.id===id);if(index<0)return;clearTimeout(pendingCloses[index].timer);pendingCloses.splice(index,1);}
  function pendingCloseIds(){return pendingCloses.filter(item=>item.blank).map(item=>item.id);}
  function paintCloseNotice(){const item=pendingCloses.at(-1),status=$('status');if(!status)return false;if(!item){if(status.querySelector('#tab-undo'))status.textContent='已关闭画布';return false;}status.replaceChildren(document.createTextNode('已关闭 '+item.title+' · '));const undo=document.createElement('button');undo.type='button';undo.id='tab-undo';undo.className='tab-undo';undo.textContent='撤销';undo.onclick=event=>{event.stopPropagation();undoLatestClose();};status.append(undo);return true;}
  function dropBlank(id){if(state.openIds.includes(id))return;const closing=canvases.find(c=>c.id===id);if(!closing||model.hasCanvasContent(closing))return;const wasActive=activeId===id;canvases=canvases.filter(c=>c.id!==id);dataVersion=6;if(wasActive){const next=state.openIds.find(value=>canvases.some(c=>c.id===value))||canvases[0]?.id||'';useCanvas(next,!!next&&state.openIds.includes(next));}else renderBoards();changed();flush();}
  function expireClose(id){const index=pendingCloses.findIndex(item=>item.id===id);if(index<0)return;const item=pendingCloses[index];pendingCloses.splice(index,1);if(item.blank)dropBlank(id);paintCloseNotice();}
  function armCloseUndo(closing){cancelPendingClose(closing.id);const item={id:closing.id,title:closing.title,blank:!model.hasCanvasContent(closing)};item.timer=setTimeout(()=>expireClose(closing.id),CLOSE_UNDO_MS);pendingCloses.push(item);}
  function undoLatestClose(){const item=pendingCloses.pop();if(!item)return;clearTimeout(item.timer);if(canvases.some(c=>c.id===item.id))transition(()=>useCanvas(item.id));else paintCloseNotice();}
  function commitClosedCanvases(){const doomed=pendingCloses.filter(item=>item.blank&&!state.openIds.includes(item.id));for(const item of pendingCloses)clearTimeout(item.timer);pendingCloses.length=0;if(!doomed.length)return;const ids=new Set(doomed.map(item=>item.id));canvases=canvases.filter(c=>!ids.has(c.id)||model.hasCanvasContent(c));dataVersion=6;if(!canvases.some(c=>c.id===activeId)){const next=state.openIds.find(id=>canvases.some(c=>c.id===id))||canvases[0]?.id||'';useCanvas(next,!!next&&state.openIds.includes(next));}else renderBoards();}
  function open(id){if(!initialized)return;cancelPendingClose(id);if(!state.openIds.includes(id)){state.openIds.push(id);persist();}renderTabs();}
  function renderTabs(){
    if(!initialized)return;
    unitSelect.value=state.unit;
    const host=$('tabs'),ids=state.openIds.filter(id=>canvases.some(c=>c.id===id));
    // Preserve existing tab DOM during a click so the second click can become a double click.
    if([...host.children].map(n=>n.dataset.id).join('|')!==ids.join('|')){
      host.replaceChildren();
      for(const id of ids){
        const tab=document.createElement('div');tab.className='tab';tab.dataset.id=id;tab.role='tab';
        const dot=document.createElement('span');dot.className='tab-dot';const name=document.createElement('span');name.className='tab-name';
        const close=document.createElement('button');close.className='tab-close';close.title='关闭标签';close.setAttribute('aria-label','关闭标签');iconize(close,'close');
        close.onclick=event=>{event.stopPropagation();closeTab(id);};
        tab.onclick=()=>{if(!locked&&activeId!==id)transition(()=>useCanvas(id));};
        name.ondblclick=event=>{event.stopPropagation();rename(id,name);};
        tab.onkeydown=event=>{if(event.target!==tab)return;if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();const index=ids.indexOf(id),next=ids[(index+(event.key==='ArrowRight'?1:-1)+ids.length)%ids.length];transition(()=>useCanvas(next));}};
        tab.append(dot,name,close);host.append(tab);
      }
    }
    for(const tab of host.children){const c=canvases.find(c=>c.id===tab.dataset.id),chosen=tab.dataset.id===activeId;tab.setAttribute('aria-selected',String(chosen));tab.tabIndex=chosen?0:-1;tab.title=c.title+' · 双击名称重命名';if(!tab.querySelector('input'))tab.querySelector('.tab-name').textContent=c.title;tab.querySelector('button').disabled=locked;}
    host.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    document.body.classList.toggle('tabs-empty',state.openIds.length===0);document.body.classList.toggle('tabs-single',innerWidth<=700);const canvasName=state.openIds.length?canvases.find(c=>c.id===activeId)?.title||'画布':'画布已收起';$('canvas-menu').replaceChildren(document.createTextNode(canvasName),icon('down'));$('canvas-menu').title=canvasName+' · 画布管理';$('canvas-menu').setAttribute('aria-label',canvasName+' · 画布管理');$('closed-canvases').hidden=state.openIds.length!==0;
  }
  function rename(id,name){if(locked||name.querySelector('input'))return;const c=canvases.find(c=>c.id===id),field=document.createElement('input');field.maxLength=60;field.value=c.title;field.setAttribute('aria-label','重命名画布');name.replaceChildren(field);field.focus();field.select();let done=false;
    function finish(cancel){if(done)return;done=true;const title=field.value.trim();if(!cancel&&title&&title!==c.title){c.title=title;changed();}name.replaceChildren(document.createTextNode(c.title));renderTabs();}
    field.onclick=e=>e.stopPropagation();field.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')finish(false);if(e.key==='Escape')finish(true);};field.onblur=()=>finish(false);
  }
  function closeTab(id){if(locked||!state.openIds.includes(id))return;if(id===activeId&&world.querySelector('.rich-text[data-composing="true"]'))return;transition(()=>{
    syncActive();const closing=canvases.find(c=>c.id===id),index=state.openIds.indexOf(id);if(!closing)return;
    state.openIds=state.openIds.filter(v=>v!==id);
    if(id===activeId){const next=state.openIds[Math.min(index,state.openIds.length-1)];if(next)useCanvas(next);else{selected.clear();textSelection=null;renderAll();}}
    renderBoards();persist();armCloseUndo(closing);
  });}
  function closePopovers(except=null){for(const p of document.querySelectorAll('[popover]'))if(p!==except&&p.matches(':popover-open'))p.hidePopover();if(except!==$('property-popover'))returnSheet();}
  function place(panel,anchor){panel.showPopover();const r=anchor.getBoundingClientRect();NoteMenus.place(panel,r.left,r.bottom+4);}
  function show(panel,anchor){rememberTextSelection();beforeTextChange();closePopovers();place(panel,anchor);}
  function fillCanvasMenu(anchor,mode){const panel=$('canvas-popover');panel.replaceChildren();panel.classList.toggle('tab-switch',mode==='open');const title=document.createElement('div');title.className='menu-heading';title.textContent=mode==='open'?'已打开的画布':'重新打开画布';panel.append(title);const list=canvases.filter(c=>mode==='open'?state.openIds.includes(c.id):!state.openIds.includes(c.id));if(!list.length){const empty=document.createElement('div');empty.className='menu-empty';empty.textContent=mode==='open'?'没有已打开的画布':'没有已关闭的画布';panel.append(empty);}for(const c of list){const button=document.createElement('button');button.type='button';button.title=c.title;button.textContent=c.title;button.disabled=locked;if(mode==='open'){const current=c.id===activeId;button.setAttribute('role','menuitemcheckbox');button.setAttribute('aria-checked',String(current));if(current){const mark=document.createElement('span');mark.className='tab-switch-check';mark.setAttribute('aria-hidden','true');mark.textContent='✓';button.prepend(mark);}button.onclick=()=>{panel.hidePopover();if(c.id!==activeId)transition(()=>useCanvas(c.id));};}else{iconize(button,'reopen',false);button.onclick=()=>{panel.hidePopover();transition(()=>useCanvas(c.id));};}panel.append(button);}if(mode==='open'){for(const [label,action] of [['新建画布',()=>$('board-new').click()],['重命名当前画布',()=>$('board-rename').click()],['关闭当前画布',()=>closeTab(activeId)],['重新打开画布',()=>reopenMenu(anchor)]]){const button=document.createElement('button');button.textContent=label;button.disabled=locked||(label.includes('当前')&&!state.openIds.length);button.onclick=()=>{panel.hidePopover();action();};panel.append(button);}}show(panel,anchor);}
  function openMenu(anchor){fillCanvasMenu(anchor,'open');}
  function reopenMenu(anchor){fillCanvasMenu(anchor,'closed');}
  function textHeading(){return blocks.some(b=>selected.has(b.id)&&window.NoteMindMap?.member(b.id))?'节点设置':state.textMode==='split'?'中英分别设置':'统一文字设置';}
  let sheetExitRevision=0;
  function returnSheet(immediate=false){
    const revision=++sheetExitRevision,move=()=>{if(revision!==sheetExitRevision||!sheetPanel||window.NoteEditMenuHolding&&sheetPanel.contains(window.NoteEditMenuHolding))return;window.NoteShapeUI?.restoreSettings();if(sheetPanel.id!=='text-properties')$('property-content').append(sheetPanel);$('property-content').append(...sheetExtras);sheetPanel=null;sheetExtras=[];update();};
    if(immediate||!window.NotePopupMotion)move();else NotePopupMotion.afterExit($('property-popover'),move);
  }
  function expand(point,requestedPanel){
    rememberTextSelection();beforeTextChange();closePopovers();returnSheet(true);sheetPanel=requestedPanel||visiblePanel();sheetPanel.hidden=false;sheetExtras=model.units(allItems().filter(i=>selected.has(i.id)),bounds).length>=2?[$('multi-properties')]:[];
    const sheetKind=sheetPanel.id==='text-properties'?'text':sheetPanel.id==='shape-properties'?'shape':'empty',sheet=$('property-popover'),polygon=sheetPanel.id==='shape-properties'&&(tool==='polygon'||shapes.some(i=>selected.has(i.id)&&window.NoteShapeGeometry.parametric(i)));
    sheet.popover=polygon?'manual':'auto';sheet.toggleAttribute('data-persistent-shape',polygon);sheet.querySelector('h3')?.remove();sheet.querySelectorAll(':scope > .settings-actions').forEach(node=>node.remove());$('text-properties').hidden=sheetKind!=='text';
    const heading=document.createElement('h3');heading.textContent=sheetKind==='text'?textHeading():{shape:'图形属性',multi:'对齐与分布',empty:'属性'}[sheetKind];
    const done=document.createElement('button');done.id='properties-done';done.type='button';done.textContent=polygon?'关闭':'完成';done.onclick=()=>{sheet.hidePopover();if(!focusTextContext())canvas.focus();};heading.append(done);sheet.prepend(heading);if(sheetKind!=='text')sheet.append(sheetPanel);sheet.append(...sheetExtras);
    if(polygon){heading.firstChild.textContent='多边形与星形设置';window.NoteShapeUI.settings(sheet,done);}
    if(point){sheet.showPopover();sheet.style.left=Math.max(8,Math.min(point.clientX,innerWidth-sheet.offsetWidth-8))+'px';sheet.style.top=Math.max(8,Math.min(point.clientY,innerHeight-sheet.offsetHeight-8))+'px';}else place(sheet,$('properties-more'));
    const toolbarBottom=document.querySelector('.main-toolbar').getBoundingClientRect().bottom;sheet.style.maxHeight=Math.max(80,innerHeight-toolbarBottom-16)+'px';sheet.style.top=Math.max(toolbarBottom+4,Math.min(parseFloat(sheet.style.top)||toolbarBottom+4,innerHeight-sheet.offsetHeight-8))+'px';
  }
  // Dismissing settings is not a drawing gesture or a request to change tools.
  document.addEventListener('pointerdown',event=>{const sheet=$('property-popover');if(sheet.matches(':popover-open')&&canvas.contains(event.target)){event.preventDefault();event.stopImmediatePropagation();if(!sheet.hasAttribute('data-persistent-shape')){sheet.hidePopover();if(!focusTextContext())canvas.focus();}}},true);
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing&&$('property-popover').matches(':popover-open')&&canvas.contains(event.target)&&textContext()){event.preventDefault();event.stopImmediatePropagation();$('property-popover').hidePopover();focusTextContext();}},true);
  $('property-popover').addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing&&!$('property-popover').dataset.drawingParameters){event.preventDefault();event.stopImmediatePropagation();$('property-popover').hidePopover();if(!focusTextContext())canvas.focus();}});
  function kind(){if(!state.openIds?.length)return 'empty';const units=model.units(allItems().filter(i=>selected.has(i.id)),bounds);if(units.length>=2&&!units.every(u=>u.items.every(i=>!i.type)))return 'multi';if(units[0]?.items.some(i=>!i.type)||!units.length&&tool==='text')return 'text';if(units.length||['polyline','arrow','rect','ellipse','polygon'].includes(tool))return 'shape';return 'empty';}
  function visiblePanel(){const current=kind();return $((current==='multi'?(blocks.some(b=>selected.has(b.id))?'text':'shape'):current)+'-properties');}
  function update(){return withStableCanvasOrigin(updateContent);}
  function updateContent(){
    if(!initialized)return;
    const current=kind(),panel=visiblePanel();$('properties').hidden=selected.size===0;if($('board-export-document'))$('board-export-document').disabled=locked||!state.openIds.length;if(sheetPanel&&panel!==sheetPanel){$('property-popover').hidePopover();returnSheet();}
    for(const name of ['text','shape','empty']){const p=$(name+'-properties');if(p===sheetPanel&&!$('property-popover').matches(':popover-open'))continue;p.hidden=p!==panel&&p!==sheetPanel&&!sheetExtras.includes(p);}
    document.body.dataset.textMode=state.textMode;
    if(panel===$('text-properties')){const heading=$('property-popover').querySelector('h3');if(heading?.firstChild?.nodeType===Node.TEXT_NODE)heading.firstChild.textContent=textHeading();}
    if(state.activeTool!==tool){state.activeTool=tool;persist();}
    const more=$('properties-more');more.classList.remove('is-text-settings');if(!more.querySelector('svg'))more.replaceChildren(icon('more'));more.title='更多属性、对齐与分布';more.setAttribute('aria-label',more.title);
    document.querySelectorAll('[data-text-mode]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.textMode===state.textMode));b.disabled=locked;});
    const chosen=allItems().filter(i=>selected.has(i.id)),units=model.units(chosen,bounds),context=textContext();
    $('selection-count').textContent=units.length+'个对象';
    $('multi-properties').hidden=units.length<2;$('properties').classList.toggle('has-alignment',units.length>=2);
    document.querySelectorAll('[data-align]').forEach(b=>b.disabled=locked||units.length<(['horizontal','vertical'].includes(b.dataset.align)?3:2));
    for(const [id,language] of [['font-size-zh','zh'],['font-size-en','en'],['text-color-zh','zh'],['text-color-en','en']])if(document.activeElement!==$(id)){
      const samples=context&&context.start===context.end?[typingAttributes(context,language)]:chosen.filter(i=>!i.type).flatMap(b=>{const runs=context?.block===b&&context.start!==context.end?rich.slice(rich.runs(b),context.start,context.end):rich.runs(b);return runs.filter(r=>language==='zh'?/[\p{Script=Han}\u3000-\u303f\uff00-\uffef]/u.test(r.text):/[A-Za-z0-9\u00c0-\u024f]/u.test(r.text)).map(r=>({fontSize:22,color:'#e4f8ff',...b,...r}));});
      const key=id.startsWith('font')?'fontSize':'color',fallback=state.split[language][key];$(id).value=samples.length?(samples.every(s=>(s[key]||fallback)===(samples[0][key]||fallback))?samples[0][key]||fallback:key==='fontSize'?'':samples[0][key]||fallback):fallback;$(id).placeholder='多种';
    }
    const textSamples=context&&context.start===context.end?[typingAttributes(context)]:chosen.filter(i=>!i.type).flatMap(b=>(context?.block===b&&context.start!==context.end?rich.slice(rich.runs(b),context.start,context.end):rich.runs(b)).map(r=>({...b,...r}))),family=textSamples.length?textSamples[0].fontZh||fontPicker.DEFAULT:state.unified.font;
    if(!textSamples.length&&state.textMode==='split'){fontMenus.fontZh?.set(state.split.zh.font);fontMenus.fontEn?.set(state.split.en.font);}
    fontMenus.unified?.set(family,textSamples.some(s=>(s.fontZh||fontPicker.DEFAULT)!==family||(s.fontEn||fontPicker.DEFAULT)!==family));
    if(!chosen.some(i=>!i.type)&&state.textMode==='unified'){if(document.activeElement!==$('font-size'))$('font-size').value=state.unified.fontSize;if(document.activeElement!==$('text-color'))$('text-color').value=state.unified.color;}
    $('shape-label').textContent={arrow:'箭头',rect:'矩形',ellipse:'椭圆',polygon:'多边形'}[chosen.find(i=>i.type)?.type]||({polyline:'直线',regular:'正多边形',star:'星形'}[chosen.find(i=>i.type)?.type||tool]||'图形');
    for(const id of ['font-unified','font-zh','font-en'])$(id).title=$(id).value||'多种字体';
    window.NoteShapeUI?.update();window.NoteTextToolbar?.update();positionProperties();
    for(const id of ['mindmap-create','opacity-entry'])$(id).disabled=locked||!state.openIds.length;
    if(state.openIds.length===0){for(const b of document.querySelectorAll('.main-toolbar button,[data-align],#board-rename,#board-export,#board-export-png,#group,#ungroup,#delete-selection,[data-clipboard]'))if(!['app-menu','tools-more'].includes(b.id))b.disabled=true;}
    for(const b of document.querySelectorAll('[data-command]'))b.disabled=locked||$(b.dataset.command).disabled;
    document.querySelectorAll('[data-clipboard]').forEach(b=>b.disabled=locked||!state.openIds.length||b.dataset.clipboard==='copy'&&!selected.size);
    if($('properties-more'))$('properties-more').disabled=locked||current==='empty';
    document.querySelectorAll('.tab-close').forEach(b=>b.disabled=locked);
  }
  function setMode(mode){if(locked||mode===state.textMode)return;rememberTextSelection();state.textMode=mode;persist();update();if(!selected.size){fontSize=state.unified.fontSize;textColor=state.unified.color;} }
  function configure(language,key,value){if(locked)return;const config=language==='unified'?state.unified:state.split[language],next={...config,[key]:value};try{window.NoteUIState.normalize({...state,[language==='unified'?'unified':'split']:language==='unified'?next:{...state.split,[language]:next}});}catch{updateControls();return;}
    Object.assign(config,next);if(key==='color')config.colorCustom=true;persist();const context=textContext();if(!context||context.start!==context.end)newTextDefaults.clear();
    const patch=key==='font'?language==='unified'?{fontZh:value,fontEn:value}:{[language==='zh'?'fontZh':'fontEn']:value}:{[key]:value};
    if(language==='unified'){if(key==='font'){fontZh=fontEn=value;if(!context||context.start!==context.end)active().textStyle={fontZh,fontEn};}if(key==='fontSize')fontSize=value;if(key==='color')textColor=value;applyTextFormat(patch);}
    else if(key==='font'){setLanguageFont(language==='zh'?'fontZh':'fontEn',value);}
    else applyTextFormat(patch,language);
  }
  function rememberDefault(key,value){if(!initialized)return;state.unified[key]=value;if(key==='color')state.unified.colorCustom=true;persist();const context=textContext();if(!context||context.start!==context.end)newTextDefaults.clear();}
  function newBlock(block){if(state.textMode==='unified')Object.assign(block,{fontSize:state.unified.fontSize,color:state.unified.colorCustom?state.unified.color:(document.documentElement.dataset.theme==='light'?'#13232d':'#f2f8fb'),fontZh:state.unified.font,fontEn:state.unified.font});else{block.fontZh=state.split.zh.font;block.fontEn=state.split.en.font;const config=clone(state.split);for(const entry of Object.values(config))if(!entry.colorCustom)entry.color=document.documentElement.dataset.theme==='light'?'#13232d':'#f2f8fb';newTextDefaults.set(block.id,config);if(block.text)block.runs=insertedDefaults(block,rich.runs(block),'');}return block;}
  function inheritBlock(block,source){
    const config={},styles={};
    for(const language of ['zh','en']){const pattern=language==='zh'?/[\p{Script=Han}\u3000-\u303f\uff00-\uffef]/u:/[A-Za-z0-9\u00c0-\u024f]/u,run=rich.runs(source).find(r=>pattern.test(r.text));const style={fontSize:source.fontSize||22,color:source.color||'#e4f8ff',...rich.style(source),...rich.style(run||{})};styles[language]=style;config[language]={...style,font:style[language==='zh'?'fontZh':'fontEn']||fontPicker.DEFAULT};}
    Object.assign(block,styles.zh,{fontZh:config.zh.font,fontEn:config.en.font});block.runs=rich.format(block,0,block.text.length,styles.zh);block.runs=rich.formatLanguage(block,0,block.text.length,'en',styles.en);newTextDefaults.set(block.id,config);return block;
  }
  function insertedDefaults(block,list,previous,range){const config=newTextDefaults.get(block.id);if(!config)return null;const text=list.map(r=>r.text).join('');const {start,end}=range||rich.insertedRange(previous,text);let value={...block,text,runs:list};for(const language of ['zh','en']){const style=config[language];value.runs=rich.formatLanguage(value,start,end,language,{...rich.style(style),[language==='zh'?'fontZh':'fontEn']:style.font});}return value.runs;}
  function fitLegacyToolbar(){const bar=document.querySelector('.main-toolbar'),more=$('tools-more'),pop=$('tools-popover');if(!bar||!more||!pop)return;const history=bar.querySelector('.history'),zoom=bar.querySelector('.island-zoom'),tools=bar.querySelector('.island-tools');if(innerWidth<=420){tools.append(history);more.hidden=false;$('zoom').hidden=false;pop.replaceChildren();for(const id of ['draw-menu','selection-menu','home','zoom-in','zoom-out']){const button=$(id),item=document.createElement('button');item.type='button';item.dataset.command=id;item.textContent=button.getAttribute('aria-label')||button.title;item.onclick=()=>{if(pop.matches(':popover-open'))pop.hidePopover();if(id==='draw-menu')show($('draw-popover'),more);else if(id==='selection-menu')show($('selection-popover'),more);else button.click();};pop.append(item);}return;}zoom.prepend(history);const order=['zoom-in','zoom-out','home'];for(const id of order)$(id).hidden=false;$('zoom').hidden=false;more.hidden=true;const hidden=[],overflow=()=>bar.scrollWidth>bar.clientWidth+1;for(const id of order){if(!overflow())break;$(id).hidden=true;hidden.push($(id));}if(hidden.length){more.hidden=false;if(overflow()){const extra=order.find(id=>!$(id).hidden);if(extra){$(extra).hidden=true;hidden.push($(extra));}}}if(overflow())$('zoom').hidden=true;more.hidden=!hidden.length;if(!hidden.length&&pop.matches(':popover-open'))pop.hidePopover();pop.replaceChildren();for(const button of hidden){const item=document.createElement('button');item.type='button';item.dataset.command=button.id;item.textContent=button.getAttribute('aria-label')||button.id;item.onclick=()=>{button.click();pop.hidePopover();};pop.append(item);}}
  function fitToolbar(){$('tools-more').hidden=true;}
  function resize(){document.body.classList.toggle('tabs-single',innerWidth<=700);document.body.dataset.layout=innerWidth>1050?'large':innerWidth>700?'medium':innerWidth>420?'small':'mini';const sheet=$('property-popover'),keep=sheet.matches(':popover-open');closePopovers(keep?sheet:null);if(keep){const bottom=document.querySelector('.main-toolbar').getBoundingClientRect().bottom;sheet.style.maxHeight=Math.max(80,innerHeight-bottom-16)+'px';const r=sheet.getBoundingClientRect();NoteMenus.place(sheet,r.left,Math.max(bottom+4,r.top));}Object.values(fontMenus).forEach(menu=>menu.close());fitToolbar();window.NoteTextToolbar?.update();positionProperties();if(initialized)renderTabs();}

  for(const [id,name] of [['close','close'],['maximize','maximize'],['hide','minus'],['board-new','plus'],['canvas-menu','down'],['app-menu','menu'],['draw-menu','group'],['selection-menu','down'],['tools-more','more'],['undo','undo'],['redo','redo'],['home','home'],['zoom-out','minus'],['zoom-in','plus'],['properties-more','more']])iconize($(id),name);
  document.querySelectorAll('[data-icon]').forEach(b=>iconize(b,b.dataset.icon,false));
  document.querySelectorAll('button[data-tool]').forEach(b=>iconize(b,b.dataset.tool,!b.closest('.popover')));
  $('property-content').append($('multi-properties'));
  for(const [id,actions] of [['align-horizontal',['left','centerX','right']],['align-vertical',['top','centerY','bottom']],['distribute-tools',['horizontal','vertical']]]){
    const label=document.createElement('span');label.className='prop-label';label.textContent=id==='align-horizontal'?'水平':id==='align-vertical'?'垂直':'分布';$(id).append(label);
    for(const action of actions){const button=document.createElement('button');button.dataset.align=action;button.title={left:'左侧对齐',centerX:'水平居中对齐',right:'右侧对齐',top:'顶部对齐',centerY:'垂直居中对齐',bottom:'底部对齐',horizontal:'水平空白等距分布',vertical:'垂直空白等距分布'}[action];iconize(button,action);button.onclick=()=>{el('layout-action').value=action;el('layout-action').dispatchEvent(new Event('change'));el('apply-layout').click();};$(id).append(button);}
  }
  $('app-menu').onclick=()=>show($('app-popover'),$('app-menu'));$('draw-menu').onclick=()=>show($('draw-popover'),$('draw-menu'));$('tools-more').onclick=()=>{fitToolbar();if(!$('tools-more').hidden)show($('tools-popover'),$('tools-more'));};$('selection-menu').onclick=()=>show($('selection-popover'),$('selection-menu'));
  $('board-reopen').onclick=()=>reopenMenu($('app-menu'));$('canvas-menu').onclick=()=>openMenu($('canvas-menu'));$('reopen-empty').onclick=()=>reopenMenu($('reopen-empty'));$('properties-more').onclick=()=>expand();
  $('property-popover').addEventListener('toggle',()=>{if(!$('property-popover').matches(':popover-open'))returnSheet();});
  $('tabs').onwheel=event=>{event.preventDefault();$('tabs').scrollLeft+=event.deltaY||event.deltaX;};
  document.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>$(b.dataset.command).click());
  document.querySelectorAll('[data-clipboard]').forEach(b=>b.onclick=()=>clipboardAction(b.dataset.clipboard));
  $('settings').onclick=()=>window.noteApi.settings();
  document.querySelectorAll('.popover.menu button').forEach(b=>b.addEventListener('click',()=>b.closest('[popover]').hidePopover()));
  document.querySelectorAll('[data-text-mode]').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();rememberTextSelection();};b.onclick=()=>setMode(b.dataset.textMode);});
  for(const language of ['zh','en']){const size=$('font-size-'+language),color=$('text-color-'+language);size.onchange=()=>configure(language,'fontSize',Number(size.value));color.oninput=()=>configure(language,'color',color.value);size.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();size.blur();focusTextContext();}};}
  fontMenus.unified=fontPicker.mount({input:$('font-unified'),list:$('font-unified-list'),ghost:$('font-unified-ghost'),toggle:$('font-unified-toggle'),getFonts:()=>fontCatalog,onConfirm:value=>configure('unified','font',value),onError:message=>status.textContent=message});
  window.addEventListener('resize',resize);resize();
  function applyPreference(value){if(!initialized||!value)return;if(Object.hasOwn(value,'showStatusBar')){state.showStatusBar=value.showStatusBar===true;persist();paintStatus();}if(value.selectionMode){selectionMode=state.selectionMode=value.selectionMode;persist();updateControls();}if(value.experimentalTool){setTool(value.experimentalTool);canvas.focus();}if(value.unit&&value.unit!==state.unit&&['px','mm','cm'].includes(value.unit)){unitSelect.value=value.unit;unitSelect.dispatchEvent(new Event('change'));}if(Object.hasOwn(value,'theme')&&['system','light','dark'].includes(value.theme)){state.theme=value.theme;persist();}if(Object.hasOwn(value,'closeAction')){const next=value.closeAction||null;if(next!==null&&next!=='bookmark'&&next!=='quit')return;state.closeAction=next;persist();}}

  // Keep the existing controls beside the selected geometry, inside the editable area.
  function positionProperties(){
    const bar=$('properties');if(bar.hidden)return;
    const chosen=allItems().filter(i=>selected.has(i.id));if(!chosen.length)return;
    const boxes=chosen.map(i=>bounds(i)),frame=canvas.getBoundingClientRect(),host=document.querySelector('.glass').getBoundingClientRect();
    const left=frame.left+view.x+Math.min(...boxes.map(b=>b.x))*view.zoom,right=frame.left+view.x+Math.max(...boxes.map(b=>b.x+b.width))*view.zoom;
    const top=frame.top+view.y+Math.min(...boxes.map(b=>b.y))*view.zoom,bottom=frame.top+view.y+Math.max(...boxes.map(b=>b.y+b.height))*view.zoom;
    const minY=Math.max(frame.top+8,document.querySelector('.main-toolbar').getBoundingClientRect().bottom+8),maxY=frame.bottom-bar.offsetHeight-8;
    bar.style.left=Math.max(frame.left+8,Math.min((left+right-bar.offsetWidth)/2,frame.right-bar.offsetWidth-8))-host.left+'px';
    bar.style.top=Math.max(minY,Math.min(bottom+8+bar.offsetHeight<=frame.bottom-8?bottom+8:top-bar.offsetHeight-8,maxY))-host.top+'px';
  }
  let statusTimer,lastNotice='';
  function paintStatus(){
    const footer=$('status').parentElement,message=$('status').textContent,notice=footer.classList.contains('error')||/失败|未完成|错误|请|无法|不能|不支持|无效|不正确|上限|超出|撤销/.test(message);
    if(state.showStatusBar){footer.hidden=false;return;}
    if(!notice){footer.hidden=true;lastNotice='';return;}
    if(message===lastNotice&&!footer.hidden)return;
    lastNotice=message;footer.hidden=false;clearTimeout(statusTimer);statusTimer=setTimeout(()=>{if(!state.showStatusBar)footer.hidden=true;positionProperties();},6000);
  }
  new MutationObserver(paintStatus).observe($('status').parentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
  new ResizeObserver(positionProperties).observe($('properties'));paintStatus();
  $('mindmap-create').onclick=()=>{
    if(locked||window.NoteUI.empty)return;rememberTextSelection();beforeTextChange();
    let block=blocks.find(b=>selected.has(b.id));
    if(!block){if(blocks.length>=2000){status.textContent='文字块已达上限';return;}block={id:uid(),x:(40-view.x)/view.zoom,y:(100-view.y)/view.zoom,width:120,sizeMode:'auto',text:'中心主题',fontSize,color:textColor,fontZh,fontEn};newBlock(block);blocks.push(block);addBlock(block);}
    selected=new Set([block.id]);window.NoteMindMap.center(block.id);
  };
  $('opacity-entry').onclick=()=>{window.NoteOpacity.show(true);$('canvas-opacity-cap').focus();};
  $('draw-menu').replaceChildren(icon('group'),document.createTextNode('画图'),icon('down'));
  // The drawing controls keep their existing icon shapes and command handlers.
  $('draw-menu').before($('mindmap-create'));$('draw-menu').after($('opacity-entry'));

  window.NoteUI={setCanvasOpacity:value=>{state.canvasOpacity=value;persist();},setMiniHintSeen:()=>{state.miniHintSeen=true;persist();},openCanvasMenu:openMenu,setCloseAction:value=>{state.closeAction=value;persist();},applyPreference,setUnit:value=>{if(['px','mm','cm'].includes(value)){unitSelect.value=value;unitSelect.dispatchEvent(new Event('change'));}},icon,expandAt:point=>expand(point),settlePropertySheet(){if($('property-popover').matches(':popover-open'))$('property-popover').hidePopover();returnSheet(true);},init,open,renderTabs,update,flush,configure,rememberDefault,newBlock,inheritBlock,insertedDefaults,rememberLanguageFont:(key,value)=>{state.split[key==='fontZh'?'zh':'en'].font=value;persist();},clearDraft:()=>newTextDefaults.clear(),saveSelectionMode:value=>{state.selectionMode=value;persist();},get unit(){return state.unit;},get empty(){return initialized&&state.openIds.length===0;},get mode(){return state.textMode;},getState:()=>clone(state),closeTab,setMode,paintCloseNotice,commitClosedCanvases,pendingCloseIds,get closeUndoMs(){return CLOSE_UNDO_MS;}};
  window.resolveNoteUI();delete window.resolveNoteUI;
})();
