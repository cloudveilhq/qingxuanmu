require('./smoke-timeout.cjs').install();
// Actual settings DOM, IPC, skin decoder and media playback; synthetic isolated data.
const {app,BrowserWindow,ipcMain,screen,nativeImage}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT,phase=process.env.BOOKMARK_AUDIO_PHASE||'initial';if(!output)throw Error('Isolated output required');fs.mkdirSync(output,{recursive:true});
const marker=path.join(output,'bookmark-audio-fixture.json');const dir=phase==='initial'?fs.mkdtempSync(path.join(output,'bookmark-audio-')):JSON.parse(fs.readFileSync(marker)).dir;
if(phase==='initial'){fs.writeFileSync(marker,JSON.stringify({dir}));fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:6,activeId:'a',canvases:[{id:'a',title:'书签专项',blocks:[{id:'t',x:40,y:50,width:220,text:'隔离专项原有内容'}],shapes:[],view:{x:0,y:0,zoom:1}}]}));}
app.setPath('userData',dir);app.disableHardwareAcceleration();app.commandLine.appendSwitch('mute-audio');app.on('window-all-closed',()=>{});
let win,settings,service,stage='startup',pointer={x:-10000,y:-10000};const delay=ms=>new Promise(r=>setTimeout(r,ms));
function bounded(promise){return Promise.race([promise,delay(8000).then(()=>{throw Error(stage+' renderer response timeout');})]);}
const run=s=>bounded(win.webContents.executeJavaScript(s)),ui=s=>bounded(settings.webContents.executeJavaScript(s));
const testScreen={getPrimaryDisplay:()=>screen.getPrimaryDisplay(),getDisplayMatching:b=>screen.getDisplayMatching(b),getDisplayNearestPoint:p=>screen.getDisplayNearestPoint(p),getCursorScreenPoint:()=>pointer,on:(e,f)=>screen.on(e,f),removeListener:(e,f)=>screen.removeListener(e,f)};
async function until(fn){for(let i=0;i<300;i++){if(await fn())return;await delay(20);}throw Error(stage+' timeout');}
async function choose(id){await ui(`document.querySelector('[data-skin="${id}"]').click()`);await ui('window.flushBookmarkSettings()');await until(()=>run(`NoteBookmarkSkins.current.id===${JSON.stringify(id)}`));}
async function audioSetting(code){await ui(code);await ui('window.flushBookmarkSettings()');await delay(80);}
async function dock(){await run(`window.noteApi.windowDrag('collapse')`);await until(()=>run('NoteBookmark.compact&&!NoteBookmark.recovering'));await delay(100);}
async function settle(){await until(()=>run('NoteBookmarkAudio.state.playing===null'));}
async function capture(name){try{await delay(150);fs.writeFileSync(path.join(output,name),(await settings.webContents.capturePage()).toPNG());}catch(e){console.warn('Optional screenshot skipped:',name,e.message);}}
app.whenReady().then(async()=>{try{
 service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen:testScreen,fontProvider:async()=>[],onBookmarkSettingsChanged:state=>{if(settings&&!settings.isDestroyed())settings.webContents.send('bookmarks-updated',state);}});win=service.show();
 await until(()=>run(`typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteBookmarkAudio`));await run('NoteBookmarkSkins.ready');win.setBounds({x:300,y:300,width:465,height:500});await delay(250);
 const canvasSnapshot=await run('snapshot()');
 settings=new BrowserWindow({title:'书签设置专项',x:900,y:220,width:540,height:720,show:true,webPreferences:{preload:path.join(__dirname,'../src/settings-preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 ipcMain.handle('bookmark-settings',(event,action,value)=>{if(event.sender!==settings.webContents)throw Error('Invalid settings owner');return service.bookmarkSettings(action,value);});
 ipcMain.handle('shortcuts-control',(event,action)=>{if(event.sender!==settings.webContents)throw Error('Invalid settings owner');return {config:require('../src/shortcut-model').defaults(),warnings:[]};});
 await settings.loadFile(path.join(__dirname,'../src/settings.html'));await ui(`document.getElementById('bookmark-tab').click()`);await until(()=>ui(`document.querySelectorAll('.skin-card').length===16&&[...document.querySelectorAll('.skin-card img')].every(i=>i.complete&&i.naturalWidth>0)`));
 assert.equal(await ui('document.documentElement.scrollWidth<=innerWidth'),true);await capture('书签皮肤设置-540.png');
 if(phase==='restore'){
  stage='fresh process restore';assert.equal(await run('NoteBookmarkSkins.current.id'),'14-bell');assert.deepEqual(await run('NoteBookmarkAudio.state.preferences'),{enabled:true,volume:.23,hoverEnabled:false});
  assert.equal(await run('NoteBookmarkAudio.state.lastAction'),null,'startup does not play a cue');
  assert.equal(await ui(`document.querySelector('.skin-card[aria-pressed="true"]').dataset.skin`),'14-bell');assert.equal(await ui(`document.getElementById('bookmark-volume').value`),'23');assert.equal(await ui(`document.getElementById('bookmark-hover-enabled').checked`),false);
  await service.prepareExit();settings.destroy();win.destroy();fs.writeFileSync(path.join(output,'bookmark-audio-restore.json'),JSON.stringify({passed:true,newProcess:true,skin:true,volume:true,enabled:true,hoverPreference:true,noStartupSound:true},null,2));console.log('BOOKMARK_AUDIO_RESTORE_PASS');app.exit(0);return;
 }
 stage='all 16 selections without bundled audio';const ids=(await run('NoteBookmarkSkins.list()')).map(s=>s.id),matrix=[];
 for(const id of ids){
  await choose(id);assert.equal(await run(`document.getElementById('top-bookmark').dataset.skin`),id);assert.equal(await ui(`document.querySelector('.skin-card[aria-pressed="true"]').dataset.skin`),id);
  assert.deepEqual(await run('NoteBookmarkSkins.current.sounds'),{});assert.deepEqual(await run('NoteBookmarkSkins.current.soundErrors'),[]);
  assert.equal(await ui("document.body.textContent.includes('个别音效无法读取')"),false);matrix.push({id,sounds:0,soundErrors:0});
 }
 stage='small settings layout';settings.setSize(440,600);await delay(150);assert.equal(await ui('document.documentElement.scrollWidth<=innerWidth'),true);await capture('书签皮肤设置-440.png');settings.setSize(540,720);
 stage='silent collapse and hover';await choose('origami-crane');await dock();win.webContents.send('note-bookmark-state',{hover:{inside:true,x:36,y:69}});await delay(300);assert.equal(await run('NoteBookmarkAudio.state.lastAction'),null);assert.equal(await run('NoteBookmarkAudio.state.failed'),0);
 stage='volume and independent hover mute';await audioSetting(`document.getElementById('bookmark-volume').value='23';document.getElementById('bookmark-volume').dispatchEvent(new Event('change'));document.getElementById('bookmark-hover-enabled').click()`);assert.deepEqual(await run('NoteBookmarkAudio.state.preferences'),{enabled:true,volume:.23,hoverEnabled:false});
 stage='silent expand';await run(`window.noteApi.windowDrag('expand')`);await until(()=>run('!NoteBookmark.compact'));assert.equal(await run('NoteBookmarkAudio.state.lastAction'),null);
 stage='global mute';await audioSetting(`document.getElementById('bookmark-sound-enabled').click()`);await dock();assert.equal(await run('NoteBookmarkAudio.state.playing'),null);
 stage='all 16 compact window sizes';for(const id of ids){await choose(id);assert.equal(await run('NoteBookmark.compact'),true);const expected=await run('NoteBookmarkSkins.current.size');assert.equal(win.getBounds().width,expected.width);assert.equal(win.getBounds().height,expected.height);}await choose('origami-crane');
 stage='volume zero and cancel';await audioSetting(`document.getElementById('bookmark-sound-enabled').click();document.getElementById('bookmark-volume').value='0';document.getElementById('bookmark-volume').dispatchEvent(new Event('change'))`);await run(`window.noteApi.windowDrag('expand')`);await delay(150);assert.equal(await run('NoteBookmarkAudio.state.lastAction'),null);
 stage='switch stops previous resources';await audioSetting(`document.getElementById('bookmark-volume').value='23';document.getElementById('bookmark-volume').dispatchEvent(new Event('change'))`);await run(`NoteBookmarkAudio.play('expand')`);await choose('14-bell');assert.equal(await run('NoteBookmarkAudio.state.playing'),null);assert.equal(await run('NoteBookmarkSkins.current.id'),'14-bell');
 stage='absent audio preserves art';const resources=path.join(dir,'broken-audio');fs.mkdirSync(path.join(resources,'14-bell'),{recursive:true});fs.writeFileSync(path.join(resources,'skins.json'),JSON.stringify({schemaVersion:1,defaultSkin:'14-bell',skins:[{id:'14-bell',manifest:'14-bell/skin.json'}]}));for(const name of ['skin.json','top.png','body.png','pendant.png','preview.png'])fs.copyFileSync(path.join(__dirname,'../bookmark-skins/14-bell',name),path.join(resources,'14-bell',name));
 const partial=require('../src/bookmark-skins').loadSkin(resources,'14-bell',nativeImage);assert.equal(partial.id,'14-bell');assert.equal(partial.layers.length,3);assert.equal(partial.soundErrors.length,0);
 const normalSkin=await run('NoteBookmarkSkins.current');await run(`NoteBookmarkAudio.configure({sounds:{hover:'data:audio/wav;base64,aW52YWxpZA=='},audio:{enabled:true,volume:.23,hoverEnabled:true}});null`);await run(`NoteBookmarkAudio.play('hover')`);await until(()=>run('NoteBookmarkAudio.state.failed>0'));await run(`NoteBookmarkAudio.configure(${JSON.stringify(normalSkin)});null`);
 assert.equal(await run('snapshot()'),canvasSnapshot);await ui('window.flushBookmarkSettings()');await service.prepareExit();
 const saved=JSON.parse(fs.readFileSync(path.join(dir,'note-bookmark-skin.json')));assert.equal(saved.skinId,'14-bell');assert.deepEqual(saved.audio,{enabled:true,volume:.23,hoverEnabled:false});
 fs.writeFileSync(path.join(output,'bookmark-audio-settings-verification.json'),JSON.stringify({passed:true,matrix,settingsGallery16:true,noBundledAudio16:true,noErrorHint:true,silentHoverAndTransitions:true,volume:true,hoverMuteSeparate:true,motionPreserved:true,globalMute:true,volumeZero:true,switchStopsPrevious:true,missingAudioArtPreserved:true,invalidMediaSafe:true,canvasUnchanged:true,persisted:saved},null,2));
 settings.destroy();win.destroy();console.log('BOOKMARK_AUDIO_SETTINGS_PASS');app.exit(0);
 }catch(e){console.error(stage,e);if(settings&&!settings.isDestroyed())await capture('bookmark-settings-failure.png');app.exit(1);}});
