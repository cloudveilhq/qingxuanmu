const path = require('node:path');
const {loadNote, saveNote} = require('./note-store');
const {requestRendererFlush}=require('./quit-guard');

function installStickyNote({app, BrowserWindow, ipcMain, screen,dialog=require('electron').dialog,getShortcuts=()=>require('./shortcut-model').defaults(),getWakeMethods=()=>({bookmarkClick:true}),fontProvider=require('./note-fonts').listFonts,openSettings=()=>{},onBookmarkSettingsChanged=()=>{},onPassthroughChanged=()=>{},clipboard=require('electron').clipboard,focusReturn=require('./focus-return').createFocusReturn(app)}) {
  let note,bookmark,loaded=Promise.resolve(),revealed=Promise.resolve(),generation=0,desired=false,quitting=false,boundsTimer,saveBounds=()=>{},lastImportDirectory=null,trayFront=false,trayTimer,focusWatch=false;
  let quickSession=false,previousForeground=null,pinnedForeground=null,passthrough,passthroughToggling=false,waitForBookmarkRecovery=false;
  const purgeConfirmations=new Map();
  function confirmPurge(options){
    const target=note;if(!target||target.isDestroyed())return Promise.resolve({response:0});
    return new Promise((resolve,reject)=>{
      const token=require('node:crypto').randomUUID();
      const finish=result=>{purgeConfirmations.delete(token);options.signal?.removeEventListener('abort',abort);target.removeListener('closed',closed);resolve(result);};
      const closed=()=>finish({response:0}),abort=()=>{if(!target.isDestroyed())target.webContents.send('note-desktop-confirm-cancel',token);finish({response:0});};
      if(options.signal?.aborted){resolve({response:0});return;}
      purgeConfirmations.set(token,finish);options.signal?.addEventListener('abort',abort,{once:true});target.once('closed',closed);
      try{target.webContents.send('note-desktop-confirm',{token,title:options.title,message:options.message,buttons:options.buttons});}catch(error){purgeConfirmations.delete(token);options.signal?.removeEventListener('abort',abort);target.removeListener('closed',closed);reject(error);}
    });
  }
  ipcMain.on('note-desktop-confirm-done',(event,value)=>{if(!note||note.isDestroyed()||event.sender!==note.webContents)return;const finish=purgeConfirmations.get(value?.token);if(finish)finish({response:value.response===1?1:0});});
  const skins=require('./bookmark-skins').createSkinManager({root:path.join(__dirname,'..','bookmark-skins'),file:path.join(app.getPath('userData'),'note-bookmark-skin.json'),nativeImage:require('electron').nativeImage,onError:error=>console.warn('书签配置或素材读取失败：',error.message)});
  const desktop=require('./desktop-tags').installDesktopTags({app,BrowserWindow,screen,dialog,confirmPurge,preloadComposer:true,nativeTheme:require('electron').nativeTheme,getDialogOwner:()=>note,prepare:()=>requestRendererFlush({win:note,ipcMain,channel:'note-desktop-prepare'}),onLibrary:async value=>{if(value.targetId){show();await revealed;}if(note&&!note.isDestroyed())note.webContents.send('note-desktop-library',value);},onState:value=>{if(note&&!note.isDestroyed())note.webContents.send('note-desktop-state',value);}});
  const file = () => path.join(app.getPath('userData'),'sticky-note.json');
  const requireOwner = event => {
    if (!note || note.isDestroyed() || event.sender !== note.webContents) throw new Error('无效的便签窗口');
  };
  const skinState=()=>{const current=skins.current;return {skinId:skins.requestedId,activeSkinId:current.id,name:current.name,motionEnabled:current.motionEnabled,audio:skins.audio,soundErrors:current.soundErrors||[]};};
  function selectSkin(id){if(quitting||bookmark?.busy)throw Error('请等待当前书签操作完成');const value=skins.select(id);bookmark?.setSkin(skins.current);onBookmarkSettingsChanged(skinState());return value;}
  function setAudio(value){if(quitting)throw Error('程序正在退出');const result=skins.setAudioSettings(value);bookmark?.setAudioSettings(result);onBookmarkSettingsChanged(skinState());return result;}
  function activateNote(){note.setSkipTaskbar(true);note.show();note.moveTop();note.focus();}
  const show = (options={}) => {
    passthrough?.exit();
    if(!options.autostart&&!note?.isFocused()){try{const value=options.quick&&previousForeground?previousForeground:focusReturn.capture();if(value)pinnedForeground=value;}catch(error){console.warn('原窗口记录失败：',error.message);}}
    quickSession=options.quick===true;if(!quickSession)previousForeground=null;
    if(quitting)return note;
    const current=++generation;desired=true;
    const existing=note&&!note.isDestroyed();
    if(!existing){
    let initial;const windowFile=path.join(app.getPath('userData'),'note-window.json'),uiStore=require('./note-ui-store');
    try{initial=uiStore.loadWindow(windowFile);}catch(error){console.warn('窗口设置读取失败，使用默认小窗口：',error.message);}
    const area = (initial?screen.getDisplayMatching(initial):screen.getPrimaryDisplay()).workArea;
    const width=Math.min(initial?.width||440,Math.max(360,area.width)),height=Math.min(initial?.height||540,Math.max(420,area.height));
    const x=Math.max(area.x,Math.min(initial?.x??area.x+area.width-width-28,area.x+Math.max(0,area.width-width))),y=Math.max(area.y,Math.min(initial?.y??area.y+28,area.y+Math.max(0,area.height-height)));
    note = new BrowserWindow({
      title:'轻悬幕 · 无限画布', icon:path.join(__dirname,'../assets/branding/app.ico'), x,y,
      width,height, minWidth:360, minHeight:420,
      frame:false, transparent:true, backgroundColor:'#00000000',
      backgroundMaterial:'none', roundedCorners:false,
      hasShadow:false, resizable:true, skipTaskbar:true,
      alwaysOnTop:true, show:false, focusable:!options.autostart,
      // Bookmark recovery waits for animation frames even when Settings covers us.
      webPreferences:{preload:path.join(__dirname,'note-preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}
    });
    passthrough=require('./note-passthrough').createPassthrough({win:note,prepare:()=>requestRendererFlush({win:note,ipcMain,channel:'note-passthrough-prepare',purpose:'穿透切换',payload:{waitForBookmarkRecovery}}),restoreFocus:()=>focusReturn.restore(pinnedForeground),onChange:onPassthroughChanged});
    const boundsWindow=note;
    saveBounds=()=>{clearTimeout(boundsTimer);if(!boundsWindow.isDestroyed())uiStore.saveWindow(windowFile,bookmark?.normalBounds()||boundsWindow.getBounds());};
    const scheduleBounds=()=>{clearTimeout(boundsTimer);boundsTimer=setTimeout(()=>{try{saveBounds();}catch(error){console.error('窗口设置保存失败：',error.message);}},350);};
    for(const event of ['maximize','unmaximize'])note.on(event,()=>note.webContents.send('note-window-state',{maximized:note.isMaximized()}));
    note.on('close',event=>{if(!quitting){event.preventDefault();app.quit();}});
    note.on('resize',scheduleBounds);note.on('move',scheduleBounds);note.on('closed',()=>{clearTimeout(boundsTimer);clearTimeout(trayTimer);focusWatch=false;trayFront=false;});
    bookmark=require('./note-bookmark').createBookmark({win:note,screen,skin:skins.current,transition:require('./bookmark-transition').createTransition({win:note,ipcMain}),file:path.join(app.getPath('userData'),'note-bookmark.json'),prepare:()=>requestRendererFlush({win:note,ipcMain,channel:'note-bookmark-prepare'}),onSaved:saveBounds,onError:error=>{console.error('书签操作未完成：',error.message);if(!note.isDestroyed())note.webContents.send('note-bookmark-state',{error:error.message});}});
    note.setAlwaysOnTop(true,'screen-saver');
    note.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
    note.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    note.webContents.on('will-navigate',event=>event.preventDefault());
    const firstPaint=new Promise(resolve=>note.once('ready-to-show',resolve));
    // The first Chromium paint can precede the page's bookmark IPC listeners.
    loaded=Promise.all([firstPaint,note.loadFile(path.join(__dirname,'note.html'))]);
    note.on('blur',()=>{if(!note.isDestroyed()) note.webContents.send('note-flush');});
    if(!focusWatch){focusWatch=true;note.on('focus',()=>{trayFront=true;clearTimeout(trayTimer);});note.on('blur',()=>{clearTimeout(trayTimer);trayTimer=setTimeout(()=>{trayFront=false;},500);});}
    }
    const target=note;
    revealed=loaded.then(async()=>{
      if(quitting||current!==generation||!desired||target.isDestroyed())return;
      if(options.autostart){
        bookmark.showInitial();
        await requestRendererFlush({win:target,ipcMain,channel:'note-bookmark-ready',purpose:'书签首次绘制'});
        if(quitting||current!==generation||!desired||target.isDestroyed())return;
        // Commit the resized transparent surface before exposing it on the desktop.
        let frame,timer;
        try{frame=await Promise.race([target.webContents.capturePage(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('书签首次绘制超时，请重新唤出轻悬幕')),6000);})]);}finally{clearTimeout(timer);}
        if(frame.isEmpty())throw Error('书签首次绘制为空，请重新唤出轻悬幕');
        if(quitting||current!==generation||!desired||target.isDestroyed())return;
        target.showInactive();return;
      }
      const wasVisible=target.isVisible();if(target.isMinimized())target.restore();bookmark.cancel();await bookmark.idle;const expanded=await bookmark.expand();if(quitting||current!==generation||!desired||target.isDestroyed())return;if(options.inactive)target.showInactive();else activateNote();const focused=target.isFocused();if(options.quick&&!focused)dialog.showErrorBox('未获得键盘焦点','请先点击轻悬幕再打字；当前没有进入速记输入框。');target.webContents.send('note-reveal',{preserveFocus:expanded||options.inactive===true,bookmarkTransition:wasVisible,quickNote:options.quick===true&&focused});
    });
    revealed.catch(error=>{console.error('轻悬幕显示未完成：',error.message);if(!target.isDestroyed())target.webContents.send('note-bookmark-state',{error:error.message});});
    return note;
  };
  const nativeTheme=require('electron').nativeTheme;
  const transparency=()=>({reduced:nativeTheme.prefersReducedTransparency});
  ipcMain.handle('note-transparency',event=>{requireOwner(event);return transparency();});
  const transparencyChanged=()=>{if(note&&!note.isDestroyed())note.webContents.send('note-transparency',transparency());};
  nativeTheme.on('updated',transparencyChanged);app.once('will-quit',()=>nativeTheme.removeListener('updated',transparencyChanged));
  ipcMain.handle('note-load',event=>{requireOwner(event); return loadNote(file());});
  ipcMain.handle('note-desktop',(event,op,value,data)=>{requireOwner(event);if(quitting)throw Error('程序正在退出');if(op==='preview')return desktop.preview(value,data);if(op==='drop')return desktop.drop(value);if(op==='cancel')return desktop.cancel();return desktop.action(op,value);});
  ipcMain.handle('note-bookmark-skin',(event,action,id)=>{requireOwner(event);if(action==='list')return skins.list();if(action==='get')return skins.get();if(action==='load')return skins.load(id);if(action==='motion'){const enabled=skins.setMotionEnabled(id);bookmark?.setMotionEnabled(enabled);return enabled;}if(action==='audio')return setAudio(id);if(action==='select')return selectSkin(id);throw Error('无效的皮肤操作');});
  ipcMain.handle('note-window-drag',async(event,action,kind,origin)=>{
    requireOwner(event);if(quitting)return {accepted:false};
    if(['window-state','maximize','toggle-maximize'].includes(action)){
      if(action==='window-state')return {maximized:note.isMaximized()};
      if(bookmark.compact||bookmark.busy)throw Error('请先完成书签操作');
      const maximize=action==='maximize'||!note.isMaximized();
      if(maximize!==note.isMaximized())await new Promise((resolve,reject)=>{
        const nativeEvent=maximize?'maximize':'unmaximize',done=()=>{clearTimeout(timeout);resolve();},timeout=setTimeout(()=>{note.removeListener(nativeEvent,done);reject(Error('窗口大小调整未完成，请重试'));},2000);
        note.once(nativeEvent,done);if(maximize)note.maximize();else note.unmaximize();
      });
      return {maximized:note.isMaximized()};
    }
    if(passthrough?.active)return {accepted:false};
    if(bookmark.compact&&!getWakeMethods().bookmarkClick&&['start','expand'].includes(action))return {accepted:false};
    if(action==='start'){if(bookmark.compact){const value=focusReturn.capture();if(value)pinnedForeground=value;}return bookmark.start(kind,origin);}
    if(action==='move'){bookmark.move();return {};}
    if(action==='end'){const result=await bookmark.end();if(result.mode==='normal'&&!note.isDestroyed()&&!quitting){desired=true;activateNote();}return result;}
    if(action==='collapse')return bookmark.collapse();
    if(action==='cancel'){bookmark.cancel();await bookmark.idle;return {mode:bookmark.compact?'bookmark':'normal'};}
    if(action==='expand'){await bookmark.expand();if(!note.isDestroyed()&&!quitting){desired=true;activateNote();}return {};}
    throw Error('无效的窗口拖动操作');
  });
  const uiFile=()=>path.join(app.getPath('userData'),'note-ui.json');
  ipcMain.handle('note-ui-load',event=>{requireOwner(event);return require('./note-ui-store').load(uiFile(),({error,backup})=>{
    console.warn('界面设置损坏，已备份后恢复默认设置：',error.message,backup);
    dialog.showMessageBox(note,{type:'warning',message:'界面设置损坏，已恢复默认设置',detail:'画布内容未受影响。原设置已保留在：\n'+backup,buttons:['知道了']}).catch(error=>console.error('设置恢复提示未显示：',error.message));
  });});
  ipcMain.handle('note-ui-save',(event,value)=>{requireOwner(event);return require('./note-ui-store').save(uiFile(),value);});
  ipcMain.on('note-open-settings',event=>{requireOwner(event);openSettings();});
  ipcMain.handle('note-shortcuts',event=>{requireOwner(event);return getShortcuts();});
  ipcMain.handle('note-fonts',event=>{requireOwner(event);return fontProvider();});
  ipcMain.handle('note-copy',(event,record)=>{requireOwner(event);return require('./note-clipboard').copy(clipboard,record);});
  ipcMain.handle('note-paste',event=>{requireOwner(event);return require('./note-clipboard').paste(clipboard);});
  ipcMain.handle('note-text-clipboard',async(event,action,value)=>{requireOwner(event);if(action==='read'){const text=await clipboard.readText(),html=await clipboard.readHTML();if(text.length>200000||html.length>4*1024*1024)throw Error('剪贴板内容过大');return {text,html};}if(action==='write'&&typeof value?.text==='string'&&typeof value?.html==='string'&&value.text.length<=200000&&value.html.length<=4*1024*1024){await clipboard.write(value.html?{text:value.text,html:value.html}:{text:value.text});return;}throw Error('剪贴板操作无效');});
  ipcMain.handle('note-save',(event,text)=>{requireOwner(event); return saveNote(file(),text);});
  const exportDocument=require('./note-document-export').createExporter({BrowserWindow,dialog});
  ipcMain.handle('note-export-document',(event,data)=>{requireOwner(event);return exportDocument(note,data);});
  const exportMindMap=require('./mindmap-export').createExporter({BrowserWindow,dialog});
  ipcMain.handle('note-export-mindmap',(event,data)=>{requireOwner(event);return exportMindMap(note,data);});
  const exportPNG=require('./note-png').createExporter({BrowserWindow,dialog});
  ipcMain.handle('note-export-png',(event,data)=>{requireOwner(event);return exportPNG(note,data);});
  ipcMain.handle('note-export',async(event,record)=>{
    requireOwner(event);const target=note,data=require('./note-files').exportCanvas(record);
    const directory=lastImportDirectory||path.join(app.getPath('documents'),'轻悬幕画布');require('node:fs').mkdirSync(directory,{recursive:true});
    const result=await dialog.showSaveDialog(target,{title:'保存当前画布为文件',defaultPath:path.join(directory,data.canvas.title.replace(/[<>:"/\\|?*]/g,'_')+'.json'),filters:[{name:'轻悬幕画布',extensions:['json']}]});
    if(result.canceled||target.isDestroyed())return {cancelled:true};
    if(path.resolve(result.filePath).toLowerCase()===path.resolve(file()).toLowerCase())throw Error('请另选文件名，不能覆盖正在使用的画布集');
    require('./note-files').writeCanvasFile(result.filePath,data.canvas);lastImportDirectory=path.dirname(result.filePath);return {saved:true};
  });
  ipcMain.handle('note-import',async event=>{
    requireOwner(event);const directory=path.join(app.getPath('documents'),'轻悬幕画布'),target=note,result=await dialog.showOpenDialog(target,{title:'读取画布文件（添加为新画布）',defaultPath:lastImportDirectory||(require('node:fs').existsSync(directory)?directory:app.getPath('documents')),properties:['openFile'],filters:[{name:'轻悬幕画布',extensions:['json']}]});
    if(result.canceled||target.isDestroyed())return {cancelled:true};
    const canvases=require('./note-files').readCanvasFile(result.filePaths[0]);lastImportDirectory=path.dirname(result.filePaths[0]);return {canvases};
  });
  ipcMain.handle('note-before-collapse',async(event,request)=>{
    requireOwner(event);
    bookmark.cancel();
    saveBounds();
    if(request?.generation&&request.generation!==generation)return {allowed:false};
    desired=false;const current=++generation;
    return {allowed:!quitting&&current===generation&&!desired};
  });
  ipcMain.on('note-quick-collapsed',event=>{requireOwner(event);if(!quickSession||!bookmark?.compact)return;quickSession=false;note.blur();try{focusReturn.restore(previousForeground);}catch(error){console.warn('原窗口焦点恢复失败：',error.message);}previousForeground=null;});
  ipcMain.on('note-quit',event=>{requireOwner(event);app.quit();});
  ipcMain.on('note-hide',event=>{requireOwner(event);if(!desired)note.hide();});
  ipcMain.on('note-collapse-failed',(event,request)=>{requireOwner(event);if(request?.generation===generation&&note.isVisible())desired=true;});
  ipcMain.on('open-sticky-note',show);
  app.on('before-quit',event=>{if(event.defaultPrevented)return;quitting=true;desired=false;generation++;desktop.stop();if(note&&!note.isDestroyed())note.destroy();});
  return {show,
    async togglePassthrough(){
      if(quitting||bookmark?.busy||passthrough?.busy||passthroughToggling)return;
      passthroughToggling=true;
      try{
        if(!passthrough?.active){
          if(!note?.isFocused()){const value=focusReturn.capture();if(value)pinnedForeground=value;}
          if(bookmark?.compact||!desired||!note?.isVisible()){waitForBookmarkRecovery=true;show({inactive:true});await revealed;}
        }
        await passthrough.toggle();
      }finally{waitForBookmarkRecovery=false;passthroughToggling=false;}
    },
    exitPassthrough(){if(passthrough?.active)show();},
    reportPassthroughError(error){console.error('穿透切换未完成：',error.message);if(note&&!note.isDestroyed())note.webContents.send('note-passthrough',{error:error.message});},
    get passthroughActive(){return !!passthrough?.active;},
    newDesktopTag:()=>desktop.openComposer(),autostart:()=>show({autostart:true}),
    shortcutToggle(){if(passthrough?.busy||bookmark?.busy)return;if(passthrough?.active){try{previousForeground=focusReturn.capture();}catch(error){previousForeground=null;dialog.showErrorBox('无法记住原窗口',error.message);}show({quick:true});return;}if(bookmark?.compact||!desired||!note?.isVisible()){try{previousForeground=focusReturn.capture();}catch(error){previousForeground=null;dialog.showErrorBox('无法记住原窗口',error.message);}show({quick:true});return;}note.webContents.send('note-save-and-hide');},
    bookmarkSettings(action,value){if(action==='state')return {...skinState(),skins:skins.list()};if(action==='select'){selectSkin(value);return skinState();}if(action==='audio'){setAudio(value);return skinState();}throw Error('无效的书签设置操作');},
    updateShortcuts(){if(note&&!note.isDestroyed())note.webContents.send('note-shortcuts-updated',getShortcuts());},
    raise(){if(note&&!note.isDestroyed()&&note.isVisible())note.moveTop();},
    async prepareExit(){desktop.cancelConfirmations();await desktop.closePicker();if(desktop.busy)throw Error('正在转移桌面标签，请完成后再退出');bookmark?.cancel();await bookmark?.idle;await requestRendererFlush({win:note,ipcMain,channel:'note-prepare-exit'});bookmark?.savePosition();saveBounds();},
    cancelExit(){if(note&&!note.isDestroyed()){note.webContents.send('note-cancel-exit');show();}},
    toggle(){if(passthrough?.active){show();return;}if(bookmark?.busy)return;if(bookmark?.compact||!desired||!note?.isVisible()){show();return;}note.webContents.send('note-save-and-hide');},
    trayActivate(){if(passthrough?.active){show();return;}if(bookmark?.busy)return;if(bookmark?.compact||!desired||!note?.isVisible()){show();return;}if(!trayFront){activateNote();return;}note.webContents.send('note-save-and-hide');},
    get whenRevealed(){return revealed;},
    noteWindow(){return note&&!note.isDestroyed()?note:null;},
    desktopTags(op,value){return desktop.action(op,value);}
  };
}
module.exports = {installStickyNote};
