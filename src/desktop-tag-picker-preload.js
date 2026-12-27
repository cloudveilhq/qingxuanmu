const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('tagPicker',{run:(op,value)=>ipcRenderer.invoke('desktop-tag-picker',op,value)});
