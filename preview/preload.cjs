const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('previewApi',{
  load:()=>ipcRenderer.invoke('layout-preview:load'),
  save:value=>ipcRenderer.invoke('layout-preview:save',value),
  resize:name=>ipcRenderer.send('layout-preview:resize',name),
  minimize:()=>ipcRenderer.send('layout-preview:minimize'),
  close:()=>ipcRenderer.send('layout-preview:close')
});
