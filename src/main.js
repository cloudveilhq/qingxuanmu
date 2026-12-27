const {app,BrowserWindow,ipcMain,screen,Menu,Tray,nativeImage,globalShortcut,dialog,nativeTheme}=require('electron');
const path=require('node:path');
const iconFile=path.join(__dirname,'../assets/branding/app.ico');
app.setName('QingXuanMu');
const {dataPaths,migrateDataDirectory}=require('./data-directory');
const directories=dataPaths({packaged:app.isPackaged,project:path.resolve(__dirname,'..'),appData:app.getPath('appData'),explicit:process.env.CANVAS_DATA_DIR});
try{migrateDataDirectory(directories);}catch(error){dialog.showErrorBox('轻悬幕数据迁移失败',error.message);app.exit(1);throw error;}
require('node:fs').mkdirSync(directories.target,{recursive:true});
app.setPath('userData',directories.target);
app.disableHardwareAcceleration();
if(!app.requestSingleInstanceLock()){app.exit(0);}else{
 let canvas,shortcuts,settings,tray,startup,closingApp=false,settingsEpoch=0,wakeMethods;
 const {installQuitGuard}=require('./quit-guard');
 installQuitGuard({app,async flushAll(){if(settings&&!settings.isDestroyed()){const dirty=await settings.webContents.executeJavaScript('!!(window.shortcutDraftDirty||window.shortcutDraftBusy)');if(dirty){const result=await dialog.showMessageBox(settings,{type:'question',message:'快捷键修改尚未应用',detail:'返回设置保存，或放弃这次快捷键修改后退出。',buttons:['返回设置','放弃修改并退出'],cancelId:0,defaultId:0});if(result.response!==1){const error=Error('已取消退出');error.cancelled=true;throw error;}await settings.webContents.executeJavaScript('window.allowSettingsDiscard=true');}await settings.webContents.executeJavaScript('window.flushBookmarkSettings?.()');}await canvas?.prepareExit();closingApp=true;},onFailure(error){closingApp=false;canvas?.cancelExit();if(error.cancelled){settings?.show();settings?.focus();return;}dialog.showErrorBox('尚未退出，内容已保留',error.message);}});
 function showSettings(){
  settingsEpoch++;
  if(settings&&!settings.isDestroyed()){if(settings.isMinimized())settings.restore();settings.webContents.executeJavaScript('window.NotePopupMotion?.resetWindow()').catch(error=>console.error('设置显示恢复失败：',error.message));settings.show();settings.moveTop();settings.focus();return;}
  settings=new BrowserWindow({title:'轻悬幕设置',icon:iconFile,width:540,height:720,minWidth:440,minHeight:440,webPreferences:{preload:path.join(__dirname,'settings-preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  settings.setMenu(null);settings.webContents.setWindowOpenHandler(()=>({action:'deny'}));settings.webContents.on('will-navigate',e=>e.preventDefault());
  settings.setAlwaysOnTop(true,'screen-saver');
  const target=settings;let allowClose=false,closePending=false;
  target.on('close',event=>{if(allowClose||closingApp)return;event.preventDefault();if(closePending)return;closePending=true;const request=settingsEpoch;
   target.webContents.executeJavaScript('window.flushBookmarkSettings?.()').then(async()=>{
    if(target.isDestroyed()||request!==settingsEpoch)return;
    await target.webContents.executeJavaScript('window.NotePopupMotion?.exitWindow()');
    if(target.isDestroyed())return;
    if(request!==settingsEpoch){await target.webContents.executeJavaScript('window.NotePopupMotion?.resetWindow()');target.show();target.moveTop();target.focus();return;}
    allowClose=true;target.close();
   }).catch(error=>dialog.showErrorBox('书签设置尚未保存',error.message)).finally(()=>closePending=false);
  });
  target.once('ready-to-show',()=>{if(!target.isDestroyed()){target.show();target.moveTop();target.focus();}});
  target.webContents.on('will-prevent-unload',()=>{allowClose=false;target.webContents.executeJavaScript('window.NotePopupMotion?.resetWindow()').catch(()=>{});});
  settings.on('blur',()=>shortcuts.resume());settings.on('closed',()=>shortcuts.resume());settings.loadFile(path.join(__dirname,'settings.html'));
 }
 function storedTheme(){try{const theme=JSON.parse(require('node:fs').readFileSync(path.join(app.getPath('userData'),'note-ui.json'),'utf8')).theme;return ['system','light','dark'].includes(theme)?theme:'system';}catch{return 'system';}}
 function applyThemeSource(theme){nativeTheme.themeSource=['light','dark'].includes(theme)?theme:'system';}
 function paintTheme(win){if(!win||win.isDestroyed())return;const dark=nativeTheme.shouldUseDarkColors;win.webContents.executeJavaScript(`document.documentElement.dataset.theme=${dark?'"dark"':'"light"'}`,true).catch(()=>{});}
 function paintThemes(){for(const win of BrowserWindow.getAllWindows())paintTheme(win);}
 nativeTheme.on('updated',paintThemes);
 app.on('browser-window-created',(_event,win)=>{win.webContents.on('did-finish-load',()=>paintTheme(win));win.webContents.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.control&&!input.alt&&!input.shift&&input.key.toLowerCase()==='q'){event.preventDefault();app.quit();}});});
 app.on('window-all-closed',()=>{});
 app.on('second-instance',()=>canvas?.show());
 app.whenReady().then(async()=>{
  startup=require('./startup').createStartup({app,platform:process.env.CANVAS_DISABLE_STARTUP==='1'?'test':process.platform});try{startup.initialize();}catch(error){dialog.showErrorBox('开机启动检查未完成',error.message);}
  applyThemeSource(storedTheme());
  Menu.setApplicationMenu(null);
  canvas=require('./sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,openSettings:showSettings,getWakeMethods:()=>wakeMethods?.get()||{desktopDoubleClick:true,bookmarkClick:true,trayClick:true},getShortcuts:()=>shortcuts?.state().config||require('./shortcut-model').defaults(),onPassthroughChanged:()=>tray?.setContextMenu(trayMenu()),onBookmarkSettingsChanged:state=>{if(settings&&!settings.isDestroyed())settings.webContents.send('bookmarks-updated',state);}});
  wakeMethods=require('./wake-methods').createWakeMethods({file:path.join(app.getPath('userData'),'wake-methods.json'),hasShortcut:()=>shortcuts.state().config.global.note,onChange:notifyPreferences});
  shortcuts=require('./shortcuts').createShortcuts({file:path.join(app.getPath('userData'),'shortcuts.json'),globalShortcut,actions:{note:()=>canvas.shortcutToggle(),passthrough:()=>canvas.togglePassthrough().catch(error=>canvas.reportPassthroughError(error)),desktopTag:()=>canvas.newDesktopTag().catch(error=>dialog.showErrorBox('新建桌面便签未完成',error.message))},onChange(state){canvas.updateShortcuts();if(settings&&!settings.isDestroyed())settings.webContents.send('shortcuts-updated',state);}});
  if(shortcuts.state().warnings.length)dialog.showErrorBox('全局快捷键未能启用',shortcuts.state().warnings.join('\n'));
  ipcMain.handle('shortcuts-control',(event,action,value)=>{if(event.sender!==settings?.webContents)throw Error('无效的设置窗口');if(action==='state')return shortcuts.state();if(action==='save'){wakeMethods.ensureShortcut(require('./shortcut-model').normalize(value).global.note);return shortcuts.save(value);}if(action==='capture-start'){if(settings.isFocused())shortcuts.pause();return shortcuts.state();}if(action==='capture-end'){shortcuts.resume();return shortcuts.state();}throw Error('无效操作');});
  ipcMain.handle('bookmark-settings',(event,action,value)=>{if(event.sender!==settings?.webContents)throw Error('无效的设置窗口');return canvas.bookmarkSettings(action,value);});
  const fs=require('node:fs'),guide=require('./note-guide-store').createGuideStore(path.join(app.getPath('userData'),'note-guide.json'));
  ipcMain.handle('note-guide',(event,action,value)=>{const owner=canvas.noteWindow();if(!owner||event.sender!==owner.webContents)throw Error('无效的便签窗口');if(action==='load')return guide.load();if(action==='save')return guide.save(value);throw Error('无效的引导操作');});
  ipcMain.handle('note-guide-startup',(event,action,value)=>{const owner=canvas.noteWindow();if(!owner||event.sender!==owner.webContents)throw Error('无效的便签窗口');if(action==='get')return startup.get();if(action==='set'&&typeof value==='boolean'){const result=startup.set(value);tray?.setContextMenu(trayMenu());notifyPreferences();return result;}throw Error('无效的开机启动操作');});
  async function readPreferences(){const login=startup.get();let ui={unit:'px',closeAction:'bookmark',theme:storedTheme()};const win=canvas.noteWindow();if(win){try{ui=await win.webContents.executeJavaScript('({unit:NoteUI.unit,closeAction:NoteUI.getState().closeAction,theme:NoteUI.getState().theme,selectionMode:NoteUI.getState().selectionMode,showStatusBar:NoteUI.getState().showStatusBar})');}catch(error){console.warn('界面设置读取失败：',error.message);}}else{try{const raw=JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'note-ui.json'),'utf8'));ui={showStatusBar:raw.showStatusBar===true,selectionMode:raw.selectionMode||'touch',unit:raw.unit||'px',closeAction:raw.closeAction===undefined?'bookmark':raw.closeAction||null,theme:['system','light','dark'].includes(raw.theme)?raw.theme:'system'};}catch(error){if(error.code!=='ENOENT')console.warn('界面设置文件读取失败：',error.message);}}let tags=false;try{tags=!!(await canvas.desktopTags('state')).enabled;}catch(error){console.warn('桌面便签状态读取失败：',error.message);}return {wakeMethods:wakeMethods.get(),selectionMode:ui.selectionMode||'touch',showStatusBar:ui.showStatusBar===true,startup:!!login.enabled,startupSupported:login.supported!==false,desktopTags:tags,unit:ui.unit||'px',closeAction:ui.closeAction||null,theme:ui.theme||'system'};}
  async function writePreferences(value){if(value?.wakeMethods)wakeMethods.set(value.wakeMethods);if(typeof value?.startup==='boolean'){startup.set(value.startup);tray?.setContextMenu(trayMenu());}if(typeof value?.desktopTags==='boolean')await canvas.desktopTags('toggle',value.desktopTags);if(value&&(Object.hasOwn(value,'showStatusBar')||value.selectionMode||value.experimentalTool||value.unit||Object.hasOwn(value,'closeAction')||Object.hasOwn(value,'theme'))){const payload={};if(Object.hasOwn(value,'showStatusBar')){if(typeof value.showStatusBar!=='boolean')throw Error('状态栏设置不正确');payload.showStatusBar=value.showStatusBar;}if(value.selectionMode){if(!['touch','contain'].includes(value.selectionMode))throw Error('框选模式不正确');payload.selectionMode=value.selectionMode;}if(value.experimentalTool){if(!['polygon','polyline'].includes(value.experimentalTool))throw Error('实验工具不正确');payload.experimentalTool=value.experimentalTool;}if(value.unit)payload.unit=value.unit;if(Object.hasOwn(value,'closeAction'))payload.closeAction=value.closeAction||null;if(Object.hasOwn(value,'theme')){if(!['system','light','dark'].includes(value.theme))throw Error('外观模式不正确');payload.theme=value.theme;applyThemeSource(value.theme);paintThemes();await canvas.desktopTags('refresh-theme');}const win=canvas.noteWindow();if(win&&(Object.hasOwn(payload,'showStatusBar')||payload.selectionMode||payload.experimentalTool||payload.unit||Object.hasOwn(payload,'closeAction')||payload.theme))await win.webContents.executeJavaScript('NoteUI.applyPreference('+JSON.stringify(payload)+');NoteUI.flush()');}if(value.experimentalTool){canvas.show();settings?.hide();}return readPreferences();}
  ipcMain.handle('preferences-control',async(event,action,value)=>{if(event.sender!==settings?.webContents)throw Error('无效的设置窗口');if(action==='state')return readPreferences();if(action==='set')return writePreferences(value);throw Error('无效操作');});
  function notifyPreferences(){if(settings&&!settings.isDestroyed())settings.webContents.send('preferences-updated');}
  function trayMenu(){return Menu.buildFromTemplate([{label:'展开／收起轻悬幕',click:()=>canvas.toggle()},{label:'退出穿透',enabled:canvas.passthroughActive,click:()=>canvas.exitPassthrough()},{label:'设置',click:showSettings},{label:'开机启动',type:'checkbox',checked:!!startup.get().enabled,click:item=>{try{startup.set(item.checked);notifyPreferences();}catch(error){item.checked=!!startup.get().enabled;dialog.showErrorBox('开机启动设置未生效',error.message);}}},{type:'separator'},{label:'退出轻悬幕',click:()=>app.quit()}]);}
  const wake=process.env.CANVAS_DISABLE_DESKTOP_WAKE==='1'?null:require('./desktop-wake').installDesktopWake({app,onWake:()=>{if(wakeMethods.get().desktopDoubleClick)canvas.toggle();}});
  if(process.argv.includes('--enable-autostart'))startup.set(true);
  const trayIcon=nativeImage.createFromPath(path.join(__dirname,'../assets/branding/tray-16.png'));
  for(const size of [20,24,32,40,48])trayIcon.addRepresentation({scaleFactor:size/16,buffer:require('node:fs').readFileSync(path.join(__dirname,`../assets/branding/tray-${size}.png`))});
  tray=new Tray(trayIcon);tray.setToolTip('轻悬幕 · 无限画布');tray.setContextMenu(trayMenu());tray.on('click',()=>{if(wakeMethods.get().trayClick)canvas.toggle();});
  app.on('will-quit',()=>{shortcuts.dispose();tray.destroy();});
  const loginLaunch=process.argv.includes('--autostart');
  if(loginLaunch)canvas.autostart();else canvas.show();
  if(process.argv.includes('--settings'))showSettings();
  if(loginLaunch){
   const bookmarkReveal=canvas.whenRevealed;
   try{await bookmarkReveal;}catch(error){
    console.warn('开机书签未能显示，改为打开画布：',error.message);
    if(canvas.whenRevealed===bookmarkReveal)canvas.show({inactive:true});
   }
  }
  await canvas.whenRevealed;
  console.info('CANVAS_READY',JSON.stringify({shortcuts:shortcuts.state().warnings,desktopWake:!!wake}));
 }).catch(error=>{console.error(error);dialog.showErrorBox('轻悬幕启动失败',error.message);app.quit();});
}
