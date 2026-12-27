// Text fields stay in the sheet. Toolbar controls share the original commands and model.
(()=>{
 const panel=el('text-properties'),sheet=el('property-popover'),bar=el('properties');
 const toolbar=panel.cloneNode(true);toolbar.id='text-toolbar';toolbar.querySelector('#mind-properties')?.remove();
 const pairs=[];
 for(const node of toolbar.querySelectorAll('[id]')){
  const source=el(node.id);node.id='toolbar-'+node.id;
  if(source.matches('input,button,select'))pairs.push([source,node]);
  for(const attr of ['aria-controls'])if(node.hasAttribute(attr))node.setAttribute(attr,'toolbar-'+node.getAttribute(attr));
 }
 // A separate English-family field is always available in the widest bar.
 // Reuse the same controls and handlers; size/colour remain in the full sheet.
 const english=toolbar.querySelector('.split-props .prop-font-en'),englishSlot=document.createElement('div');
 englishSlot.className='prop-section prop-font-en toolbar-en-font';englishSlot.append(english.querySelector('.font-field-group'));english.hidden=true;
 toolbar.insertBefore(englishSlot,toolbar.querySelector('.prop-styles'));
 el('property-content').prepend(toolbar);sheet.append(panel);
 for(const button of toolbar.querySelectorAll('[data-text-mode]')){button.onpointerdown=e=>{e.preventDefault();rememberTextSelection();};button.onclick=()=>NoteUI.setMode(button.dataset.textMode);}
 for(const button of toolbar.querySelectorAll('[data-text-align]')){button.onpointerdown=e=>{e.preventDefault();rememberTextSelection();};button.onclick=()=>{panel.querySelector('[data-text-align="'+button.dataset.textAlign+'"]').click();sync();};}
 const menus=new Map();
 for(const [prefix,language] of [['font-unified','unified'],['font-zh','zh'],['font-en','en']]){
  const menu=fontPicker.mount({input:el('toolbar-'+prefix),list:el('toolbar-'+prefix+'-list'),ghost:el('toolbar-'+prefix+'-ghost'),toggle:el('toolbar-'+prefix+'-toggle'),getFonts:()=>fontCatalog,onConfirm:value=>NoteUI.configure(language,'font',value),onError:message=>status.textContent=message});
  menus.set(prefix,menu);fontMenus['toolbar-'+prefix]=menu;
 }
 for(const [source,node] of pairs){
  if(source.closest('.font-combo'))continue;
  if(source.tagName==='BUTTON'){
   node.onpointerdown=event=>{event.preventDefault();rememberTextSelection();};
   node.onclick=()=>{source.click();sync();};
  }else{
   const type=source.type==='color'?'input':'change';
   node.addEventListener(type,()=>{source.value=node.value;source.dispatchEvent(new Event(type,{bubbles:true}));sync();});
   node.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();node.blur();if(!focusTextContext())canvas.focus();}};
  }
 }
 function sync(){
  for(const button of toolbar.querySelectorAll('[data-text-mode]'))button.setAttribute('aria-pressed',String(button.dataset.textMode===NoteUI.mode));
  for(const button of toolbar.querySelectorAll('[data-text-align]')){const source=panel.querySelector('[data-text-align="'+button.dataset.textAlign+'"]');button.disabled=source.disabled;button.setAttribute('aria-pressed',source.getAttribute('aria-pressed'));}
  for(const [source,node] of pairs){
   node.disabled=source.disabled;
   if(source.hasAttribute('aria-pressed'))node.setAttribute('aria-pressed',source.getAttribute('aria-pressed'));
   if(source.tagName==='INPUT'&&!source.closest('.font-combo')&&document.activeElement!==node){node.value=source.value;node.placeholder=source.placeholder;}
  }
  for(const [prefix,menu] of menus){const source=el(prefix);const value=source.value;const family=fontCatalog.find(f=>f.label===value||f.family===value)?.family||value;menu.set(family,source.placeholder==='多种字体'&&!value);}
 }
 function fit(){
  if(bar.hidden||toolbar.hidden)return;
  const compact=bar.classList.contains('compact');bar.classList.add('measuring-text');
  const style=getComputedStyle(bar),needed=toolbar.scrollWidth+el('properties-more').offsetWidth+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+parseFloat(style.columnGap);
  bar.classList.remove('measuring-text');
  const host=bar.closest('.glass'),available=host?host.clientWidth-20:bar.clientWidth;
  bar.classList.toggle('compact',compact?available<needed+16:available<needed);
 }
 function update(){toolbar.hidden=panel.hidden;sync();fit();}
 new ResizeObserver(fit).observe(bar);
 window.NoteTextToolbar={update,sync};
 update();
})();
