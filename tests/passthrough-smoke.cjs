require('./smoke-timeout.cjs').install();
// Production Settings + quick-note + passthrough, using synthetic isolated data.
const {app,BrowserWindow,ipcMain,globalShortcut,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT,data=process.env.CANVAS_DATA_DIR;
process.env.CANVAS_DISABLE_STARTUP='1';process.env.CANVAS_DISABLE_DESKTOP_WAKE='1';
fs.writeFileSync(path.join(data,'note-guide.json'),JSON.stringify({skipAll:true}));
const keys=new Map(),errors=[];globalShortcut.register=(key,fn)=>{keys.set(key,fn);return true;};globalShortcut.unregister=key=>keys.delete(key);
dialog.showErrorBox=(...args)=>{errors.push(args);console.error('Unexpected blocking error box:',...args);};
const sticky=require('../src/sticky-note'),install=sticky.installStickyNote;let service,win,stage='startup';
sticky.installStickyNote=options=>service=install({...options,focusReturn:{capture:()=>null,restore(){}}});
const delay=ms=>new Promise(r=>setTimeout(r,ms)),run=s=>win.webContents.executeJavaScript(s);
async function until(fn){for(let i=0;i<300;i++){if(await fn())return;await delay(20);}throw Error(stage+' timed out');}
const state=()=>run(`({ready,exiting,locked,drag:drag?.kind,draft:draft?.kind,composing:!!document.querySelector('[data-composing="true"]'),dialog:document.querySelector('dialog[open]')?.id,recovering:NoteBookmark.recovering,phase:NoteBookmark.visualPhase,quickNoteActive,blockCount:blocks.length})`);
require('../src/main');
app.whenReady().then(async()=>{try{
 await until(()=>{win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return win;});
 win.webContents.on('console-message',(_event,details)=>console.log('Canvas:',details.message));
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked&&!NoteBookmark.recovering"));
 stage='collapse before settings';await run('saveAndHide()');await until(()=>run('NoteBookmark.compact&&!NoteBookmark.recovering'));
 ipcMain.emit('note-open-settings',{sender:win.webContents});
 let settings;await until(()=>{settings=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/settings.html'));return settings;});
 await until(()=>settings.webContents.executeJavaScript("!document.getElementById('startup-status').textContent.includes('正在读取')"));
 stage='wake with settings open';keys.get('Alt+`')();await until(()=>run('quickNoteActive'));await delay(2000);
 const before=await state();fs.writeFileSync(path.join(output,'passthrough-before.json'),JSON.stringify(before,null,2));
 stage='enter with empty quick note';await keys.get('Control+Alt+`')();assert(service.passthroughActive,JSON.stringify(before));assert.equal(await run('blocks.length'),0);assert.equal(errors.length,0);assert(!settings.isDestroyed());
 stage='exit without empty residue';await keys.get('Control+Alt+`')();assert(!service.passthroughActive);assert.equal(await run('blocks.length'),0);
 stage='failed preparation is nonmodal';await run('locked=true');await keys.get('Control+Alt+`')();assert(!service.passthroughActive);assert.equal(errors.length,0);assert(await run("!el('passthrough-notice').hidden&&el('passthrough-notice').textContent.includes('请先完成')"));
 stage='subsequent shortcut';await run('locked=false');await keys.get('Control+Alt+`')();assert(service.passthroughActive);service.exitPassthrough();assert(!service.passthroughActive);
 fs.writeFileSync(path.join(output,'passthrough-results.json'),JSON.stringify({passed:true,settingsStayedOpen:true,emptyQuickNoteDiscarded:true,blockingDialogs:errors.length},null,2));console.log('PASSTHROUGH_PASS');app.quit();
 }catch(error){console.error(stage,error.stack);if(win&&!win.isDestroyed())console.error('Preparation state:',await state());app.exit(1);}});
