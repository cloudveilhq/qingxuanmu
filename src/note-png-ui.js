// Export is read-only: never rebuild the editor, change view, or enter its undo queue.
(function(){
  const dialog=document.createElement('dialog');dialog.id='png-dialog';dialog.setAttribute('aria-labelledby','png-title');
  dialog.innerHTML='<form method="dialog"><h3 id="png-title">导出 PNG 图片</h3><label>导出范围<select id="png-range"><option value="all">全部内容</option><option value="selected">仅选中对象</option><option value="viewport">当前可视区域</option></select></label><label>背景<select id="png-background"><option value="transparent">透明背景</option><option value="solid">纯色背景</option></select></label><label id="png-color-row" hidden>背景颜色<input id="png-color" type="color" value="#ffffff"></label><label>图片倍率<select id="png-scale"><option value="1">1 倍</option><option value="2" selected>2 倍 · 更清晰</option></select></label><p id="png-estimate" role="status" aria-live="polite"></p><div class="png-actions"><button id="png-cancel" value="cancel">取消</button><button id="png-export" type="button">导出</button></div></form>';
  document.body.append(dialog);
  const entry=el('board-export-png'),estimate=el('png-estimate'),button=el('png-export');let data,busy=false,opening=false,focusState,composing=false;
  document.addEventListener('compositionstart',()=>composing=true);document.addEventListener('compositionend',()=>composing=false);
  function capture(){
    const text=Object.create(null);for(const block of blocks){const holder=holders.get(block.id),node=holder?.querySelector('.rich-text');if(!node)throw Error('文字仍在加载，请稍后重试');text[block.id]={height:holder.offsetHeight,node:NotePNGText.capture(node)};}
    return {canvas:clone({...active(),blocks,shapes,view}),text,selected:[...selected],viewport:{width:canvas.clientWidth,height:canvas.clientHeight},fonts:[...fontFaces].map(([key,alias])=>({alias,language:key.slice(0,2),family:key.slice(3),bundled:key.slice(3)===fontPicker.DEFAULT}))};
  }
  function rememberFocus(){const node=document.activeElement;focusState={node,range:node?.isContentEditable?rich.range(node):null,textSelection:textSelection?clone(textSelection):null,editable:node?.isContentEditable,selected:[...selected]};}
  // Capture before the menu takes focus; opening export must retain the text caret/range.
  window.addEventListener('pointerdown',event=>{if(event.target.closest('#app-menu')){rememberFocus();event.preventDefault();}else if(event.target.closest('#board-export-png'))event.preventDefault();},true);
  function options(){return {range:el('png-range').value,background:el('png-background').value,color:el('png-color').value,scale:Number(el('png-scale').value)};}
  function update(){
    el('png-color-row').hidden=el('png-background').value!=='solid';
    try{const p=NotePNGPlan.plan(data,options());estimate.textContent=`${p.width} × ${p.height} 像素 · 预计工作内存约 ${Math.ceil(p.bytes/1048576)} MB`;button.disabled=busy;}
    catch(error){estimate.textContent=error.message;button.disabled=true;}
  }
  async function open(){
    if(locked||opening||busy||dialog.open||!active()||window.NoteUI?.empty)return;
    if(drag||composing){status.textContent='请先完成当前拖动或文字输入，再导出图片';return;}
    if(!focusState)rememberFocus();
    opening=true;try{
      await document.fonts.ready;data=capture();
      el('png-range').value='all';el('png-background').value='transparent';el('png-scale').value='2';el('png-range').querySelector('[value=selected]').disabled=!selected.size;
      document.querySelectorAll('[popover]:popover-open').forEach(p=>p.hidePopover());update();dialog.showModal();
    }catch(error){status.textContent='无法导出：'+error.message;}finally{opening=false;}
  }
  dialog.addEventListener('close',()=>{
    const saved=focusState;focusState=null;if(!saved?.node?.isConnected)return;if(document.activeElement?.isContentEditable&&document.activeElement!==saved.node||selected.size&&(selected.size!==saved.selected.length||saved.selected.some(id=>!selected.has(id))))return;if(saved.editable){saved.node.contentEditable='true';saved.node.closest('.text-block')?.classList.add('editing');}saved.node.focus({preventScroll:true});if(saved.range&&saved.node.isContentEditable)rich.select(saved.node,saved.range.start,saved.range.end,saved.range.backward);selected=new Set(saved.selected);textSelection=saved.textSelection;applyView();
  });
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  for(const id of ['png-range','png-background','png-color','png-scale'])el(id).addEventListener('change',update);
  entry.onclick=open;
  button.onclick=async()=>{
    if(busy)return;busy=true;update();el('png-cancel').disabled=true;button.textContent='导出中…';dialog.querySelectorAll('select,input').forEach(node=>node.disabled=true);
    try{const settings=options(),ids=new Set(NotePNGPlan.plan(data,settings).ids),request={...data,options:settings,canvas:{...data.canvas,blocks:data.canvas.blocks.filter(i=>ids.has(i.id)),shapes:data.canvas.shapes.filter(i=>ids.has(i.id)),...(data.canvas.mindMaps?.length?{mindMaps:MindMapModel.selectedMaps(data.canvas.mindMaps,ids,()=>crypto.randomUUID())}:{})},text:Object.fromEntries(Object.entries(data.text).filter(([id])=>ids.has(id)))};const result=await window.noteApi.exportPNG(request);if(result.saved){status.textContent=`PNG 已导出 · ${result.width} × ${result.height}`;dialog.close();}else estimate.textContent='已取消保存，可修改设置后重新导出';}
    catch(error){estimate.textContent='导出失败：'+error.message;}
    finally{busy=false;button.disabled=false;button.textContent='导出';el('png-cancel').disabled=false;dialog.querySelectorAll('select,input').forEach(node=>node.disabled=false);}
  };
  window.NotePNG={open,capture,takeFocusState(){const saved=focusState;focusState=null;return saved;},preservesText:node=>dialog.open&&focusState?.node===node};
})();
