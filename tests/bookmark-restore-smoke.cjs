require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');require('./smoke-prerequisite.cjs').ensure(output,'bookmark-restart-info.json','bookmark');const info=JSON.parse(fs.readFileSync(path.join(output,'bookmark-restart-info.json'),'utf8'));
app.setPath('userData',info.data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
const delay=ms=>new Promise(r=>setTimeout(r,ms));setTimeout(()=>{console.error('Bookmark restart timeout');app.exit(1);},20000);
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]}),win=service.show();
 let ready=false;for(let i=0;i<250;i++){ready=await win.webContents.executeJavaScript(`typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteBookmark`);if(ready)break;await delay(25);}assert(ready);
 for(let i=0;i<250&&!win.isVisible();i++)await delay(20);assert(win.isVisible());assert.equal(win.getBounds().width,info.width);assert.equal(win.getBounds().height,info.height);assert(win.isResizable());
 assert.equal(await win.webContents.executeJavaScript(`NoteBookmark.compact`),false);
 const state=await win.webContents.executeJavaScript(`({id:activeId,text:blocks[0].text,view,runs:blocks[0].runs,shapes})`);
 assert.equal(state.id,'one');assert(state.text.endsWith('未保存'));assert.equal(state.runs[0].bold,true);assert.equal(state.shapes[0].rotation,30);assert.equal(state.shapes[0].groupId,'g');assert.deepEqual(state.view,info.view);
 const area=screen.getDisplayMatching(win.getBounds()).workArea,b=win.getBounds();assert(b.x>=area.x&&b.y>=area.y&&b.x+b.width<=area.x+area.width&&b.y+b.height<=area.y+area.height);
 await service.prepareExit();console.log('Bookmark: independent restart from compact exit restores full visible window, saved content/style/view and on-screen bounds PASS');app.exit(0);
 }catch(error){console.error(error.stack);app.exit(1);}});
