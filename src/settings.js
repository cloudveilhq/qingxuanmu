window.addEventListener('beforeunload',event=>{if(!window.allowSettingsDiscard&&(window.shortcutDraftDirty||window.shortcutDraftBusy)&&!window.confirm('快捷键尚未应用，仍然关闭设置？')){event.preventDefault();event.returnValue=false;}});
// Bookmark changes save through the same manager used by the canvas window.
(()=>{
 const $=id=>document.getElementById(id),tabs=[...document.querySelectorAll('.settings-tabs [role=tab]')],status=$('bookmark-status'),grid=$('bookmark-skin-grid'),enabled=$('bookmark-sound-enabled'),volume=$('bookmark-volume'),hover=$('bookmark-hover-enabled'),output=$('bookmark-volume-value');
 let state=null,loading=null,queue=Promise.resolve(),saving=0,skinBusy=false,lastError=null;
 function message(text){if(status.textContent!==text)status.textContent=text;}
 function render(){
  for(const card of grid.children){card.setAttribute('aria-pressed',String(card.dataset.skin===state?.activeSkinId));card.disabled=skinBusy||card.dataset.available==='false';}
  enabled.disabled=volume.disabled=hover.disabled=!state;
  if(!state||saving)return;
  enabled.checked=state.audio.enabled;hover.checked=state.audio.hoverEnabled;
  if(document.activeElement!==volume)volume.value=String(Math.round(state.audio.volume*100));output.value=volume.value+'%';
 }
 function apply(value){
  state={...state,...value};
  if(value.skins){grid.hidden=value.skins.length===1;$('bookmark-current-skin').hidden=value.skins.length!==1;$('bookmark-current-skin').textContent=value.skins.length===1?'当前书签：'+value.skins[0].name:'';grid.replaceChildren();for(const skin of value.skins){
   const card=document.createElement('button');card.type='button';card.className='skin-card';card.dataset.skin=skin.id;card.dataset.available=String(skin.available!==false);card.setAttribute('aria-pressed','false');card.setAttribute('aria-label',skin.name);
   if(skin.preview){const image=document.createElement('img');image.src=skin.preview;image.alt='';card.append(image);}else{const placeholder=document.createElement('span');placeholder.className='skin-placeholder';placeholder.textContent='暂无预览';card.append(placeholder);}
   const name=document.createElement('span');name.className='skin-name';name.textContent=skin.name;const check=document.createElement('span');check.className='skin-check';check.textContent='当前';card.append(name,check);
   card.onclick=()=>{if(skinBusy||skin.id===state?.activeSkinId)return;skinBusy=true;render();void submit('select',skin.id).finally(()=>{skinBusy=false;render();}).catch(()=>{});};grid.append(card);
  }}render();
 }
 function submit(action,value){
  saving++;message('正在保存…');
  const job=queue.catch(()=>{}).then(()=>window.canvasSettings.bookmarks(action,value)).then(result=>{lastError=null;apply(result);}).catch(error=>{lastError=error;message('保存未完成：'+String(error.message||error).replace(/^Error invoking remote method '[^']+': Error: /,''));throw error;}).finally(()=>{saving--;render();if(!saving&&!lastError)message(state?.soundErrors?.length?'已保存；个别音效无法读取，书签仍可正常使用。':'已自动保存');});
  queue=job;job.catch(()=>{});return job;
 }
 window.flushBookmarkSettings=async()=>{await queue;if(lastError)throw lastError;};
 async function load(){
  if(loading)return loading;
  loading=window.canvasSettings.bookmarks('state').then(value=>{apply(value);message(value.soundErrors?.length?'个别音效无法读取，书签仍可正常使用。':'书签沿用默认皮肤；音效设置自动保存');}).catch(error=>{loading=null;message('书签设置读取失败：'+(error.message||error));});return loading;
 }
 function selectTab(tab){tabs.forEach(button=>{const chosen=button===tab;button.setAttribute('aria-selected',String(chosen));button.tabIndex=chosen?0:-1;$(button.getAttribute('aria-controls')).hidden=!chosen;});if(tab.id==='bookmark-tab')void load();}
 tabs.forEach((tab,index)=>{tab.onclick=()=>selectTab(tab);tab.onkeydown=event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const next=tabs[(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];next.focus();selectTab(next);};});
 enabled.onchange=()=>{void submit('audio',{enabled:enabled.checked}).catch(()=>{});};
 hover.onchange=()=>{void submit('audio',{hoverEnabled:hover.checked}).catch(()=>{});};
 volume.oninput=()=>output.value=volume.value+'%';volume.onchange=()=>{void submit('audio',{volume:Number(volume.value)/100}).catch(()=>{});};
 window.canvasSettings.onBookmarksUpdated?.(value=>{apply(value);if(!saving&&!lastError)message('已自动保存');});
})();
