(()=>{
 const $=id=>document.getElementById(id);
 const startup=$('startup-enabled'),startupStatus=$('startup-status'),tagsStatus=$('tags-status'),close=$('close-action'),closeStatus=$('close-status'),unit=$('unit-choice'),unitStatus=$('unit-status'),appearanceStatus=$('appearance-status');
 let state=null,busy=false;
 function text(node,value){if(node.textContent!==value)node.textContent=value;}
 function paint(){
  if(!state)return;$('selection-choice').value=state.selectionMode||'touch';$('show-statusbar').checked=state.showStatusBar===true;$('selection-choice').disabled=$('show-statusbar').disabled=busy;
  $('wake-desktopDoubleClick').checked=state.wakeMethods.desktopDoubleClick;$('wake-desktopDoubleClick').disabled=busy;
  startup.checked=!!state.startup;startup.disabled=busy||!state.startupSupported;
  if(document.activeElement!==close)close.value=state.closeAction||'';
  if(document.activeElement!==unit)unit.value=state.unit||'px';
  for(const button of document.querySelectorAll('#close-segments button'))button.setAttribute('aria-pressed',String(button.dataset.close===(state.closeAction||'')));
  for(const button of document.querySelectorAll('#appearance-choice button'))button.setAttribute('aria-pressed',String(button.dataset.theme===(state.theme||'system')));
  close.disabled=unit.disabled=busy;
  for(const button of document.querySelectorAll('#close-segments button,#appearance-choice button'))button.disabled=busy;
  text(startupStatus,state.startupSupported?'与托盘菜单「开机启动」保持一致。':'当前环境不能修改开机启动。');
  text(tagsStatus,'桌面便签始终开启。右键便签可换皮肤，删除的便签在便签回收站保留7天。');
  text(closeStatus,'选「每次询问」时，关闭按钮会弹出收起或退出。按住 Shift 再点关闭，会重新询问。');
  text(unitStatus,'属性栏里的宽高会按这个单位显示。');
  text(appearanceStatus,'跟随系统会在系统切换深浅色时立刻更换界面颜色。画布上的文字和图形不变。');
 }
 async function load(){try{state=await window.canvasSettings.preferences('state');paint();}catch(error){text(startupStatus,'设置读取失败：'+String(error.message||error).replace(/^Error invoking remote method '[^']+': Error: /,''));}}
 async function save(patch){if(busy)return;busy=true;paint();let failure;try{state=await window.canvasSettings.preferences('set',patch);}catch(error){failure=error;}finally{busy=false;paint();}const target=Object.hasOwn(patch,'startup')?startupStatus:Object.hasOwn(patch,'wakeMethods')?$('shortcuts-status'):Object.hasOwn(patch,'closeAction')?closeStatus:Object.hasOwn(patch,'theme')?appearanceStatus:$('canvas-settings-status');if(failure)text(target,'保存未完成：'+String(failure.message||failure).replace(/^Error invoking remote method '[^']+': Error: /,''));else if(Object.hasOwn(patch,'wakeMethods'))text(target,window.shortcutDraftDirty?'尚未应用，点击“应用快捷键”保存。':'已保存');else if(target===$('canvas-settings-status'))text(target,'已保存');}
 $('wake-desktopDoubleClick').onchange=()=>save({wakeMethods:{desktopDoubleClick:$('wake-desktopDoubleClick').checked}});
 $('selection-choice').onchange=()=>save({selectionMode:$('selection-choice').value});$('show-statusbar').onchange=()=>save({showStatusBar:$('show-statusbar').checked});for(const button of document.querySelectorAll('[data-experimental-tool]'))button.onclick=()=>save({experimentalTool:button.dataset.experimentalTool});
 startup.onchange=()=>save({startup:startup.checked});
 close.onchange=()=>save({closeAction:close.value});
 unit.onchange=()=>save({unit:unit.value});
 for(const button of document.querySelectorAll('#close-segments button'))button.onclick=()=>{close.value=button.dataset.close;close.dispatchEvent(new Event('change'));};
 for(const button of document.querySelectorAll('#appearance-choice button'))button.onclick=()=>save({theme:button.dataset.theme});
 window.canvasSettings.onPreferencesUpdated(()=>{if(!busy)void load();});
 void load();
})();
