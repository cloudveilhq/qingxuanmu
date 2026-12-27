// Standalone layout prototype. Never loads the production main process or data path.
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const model=require('../src/note-model.js');
const root=path.resolve(__dirname,'..');
const presets={large:[1200,780],medium:[800,650],small:[440,540],mini:[360,420]};
function validate(value){
  const library=model.normalizeLibrary(value.library);
  const ids=new Set(library.canvases.map(c=>c.id));
  if(!Array.isArray(value.openIds)||value.openIds.some(id=>!ids.has(id))||new Set(value.openIds).size!==value.openIds.length)throw Error('Invalid preview tabs');
  if(value.activeId!==null&&!value.openIds.includes(value.activeId))throw Error('Invalid preview active tab');
  return {...value,library};
}
function createPreviewWindow(directory,options={}){
  fs.mkdirSync(directory,{recursive:true});
  const file=path.join(directory,'preview-session.json');
  function save(value){const data=JSON.stringify(validate(value),null,2);const tmp=file+'.tmp';fs.writeFileSync(tmp,data);fs.renameSync(tmp,file);return true;}
  let win=new BrowserWindow({width:440,height:540,minWidth:300,minHeight:300,frame:false,backgroundColor:'#080f1b',show:options.show!==false,title:'界面预览 · 随手记',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.once('ready-to-show',()=>{if(options.show!==false){win.show();win.focus();}});
  const area=screen.getPrimaryDisplay().workArea;win.setPosition(area.x+area.width-468,area.y+28);
  ipcMain.handle('layout-preview:load',()=>fs.existsSync(file)?validate(JSON.parse(fs.readFileSync(file,'utf8'))):null);
  ipcMain.handle('layout-preview:save',(_event,value)=>save(value));
  ipcMain.on('layout-preview:resize',(_event,name)=>{const size=presets[name];if(!size)return;const bounds=screen.getDisplayMatching(win.getBounds()).workArea;const width=Math.min(size[0],bounds.width),height=Math.min(size[1],bounds.height);win.setBounds({x:bounds.x+bounds.width-width-20,y:bounds.y+20,width,height});});
  ipcMain.on('layout-preview:minimize',()=>win.minimize());
  ipcMain.on('layout-preview:close',()=>win.close());
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  let closing=false;
  win.on('close',event=>{
    if(closing)return;event.preventDefault();
    win.webContents.executeJavaScript('window.LayoutPreview?.getState()').then(value=>{if(value)save(value);closing=true;win.close();}).catch(error=>{console.error('Preview save failed:',error.message);});
  });
  win.on('closed',()=>{for(const name of ['load','save'])ipcMain.removeHandler('layout-preview:'+name);for(const name of ['resize','minimize','close'])ipcMain.removeAllListeners('layout-preview:'+name);});
  win.loadFile(path.join(__dirname,'index.html'));
  return {win,file,save};
}
function configure(directory){const profile=path.join(directory,'electron-profile');fs.mkdirSync(profile,{recursive:true});app.disableHardwareAcceleration();app.setName('QingXuanMu Layout Preview');app.setPath('userData',profile);}
module.exports={createPreviewWindow,configure,presets,validate};
// Electron 42 can load its main entry through an ESM wrapper, leaving require.main unset.
if(process.argv[1]&&path.resolve(process.argv[1])===__filename){const directory=path.join(root,'out','ui-preview','session-'+Date.now());configure(directory);app.whenReady().then(()=>createPreviewWindow(directory));app.on('window-all-closed',()=>app.quit());}
