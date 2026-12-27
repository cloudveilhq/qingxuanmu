const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('tagComposer',{run:(op,text)=>ipcRenderer.invoke('desktop-tag-compose',op,text)});
