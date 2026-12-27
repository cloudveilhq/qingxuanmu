require('./smoke-timeout.cjs').install();
// Exercise the real settings owner IPC and close/quit flush, with isolated data.
const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('Isolated output required');const data=fs.mkdtempSync(path.join(output,'bookmark-settings-main-'));
process.env.CANVAS_DATA_DIR=data;process.env.CANVAS_DISABLE_DESKTOP_WAKE='1';app.commandLine.appendSwitch('mute-audio');process.argv.push('--settings');
fs.writeFileSync(path.join(data,'shortcuts.json'),JSON.stringify({...require('../src/shortcut-model').defaults(),global:{note:''}}));
require('../src/startup').createStartup=()=>({get:()=>({enabled:false}),set:()=>{}});
let errors=[],stage='startup';dialog.showErrorBox=(title,message)=>errors.push({title,message});const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<400;i++){const value=await fn();if(value)return value;await delay(20);}throw Error(stage+' timeout');}
require('../src/main');
app.whenReady().then(async()=>{try{
 const win=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html')));let settings=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/settings.html')));
 const run=s=>win.webContents.executeJavaScript(s);let ui=s=>settings.webContents.executeJavaScript(s);
 await until(()=>run(`typeof ready!=='undefined'&&ready&&!locked`));await until(()=>ui(`typeof window.flushBookmarkSettings==='function'`));await ui(`document.getElementById('bookmark-tab').click()`);await until(()=>ui(`document.querySelectorAll('.skin-card').length===16`));
 stage='close immediately after volume change';await ui(`document.getElementById('bookmark-volume').value='37';document.getElementById('bookmark-volume').dispatchEvent(new Event('change'));null`);settings.close();await until(()=>settings.isDestroyed());
 const preference=path.join(data,'note-bookmark-skin.json');assert.equal(JSON.parse(fs.readFileSync(preference)).audio.volume,.37);assert.equal(errors.length,0);
 stage='reopen settings';await run('window.noteApi.settings()');settings=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/settings.html')));ui=s=>settings.webContents.executeJavaScript(s);await until(()=>ui(`typeof window.flushBookmarkSettings==='function'`));await ui(`document.getElementById('bookmark-tab').click()`);await until(()=>ui(`document.getElementById('bookmark-volume').value==='37'`));
 stage='quit immediately after queued skin and sound changes';await ui(`document.querySelector('[data-skin="14-bell"]').click();document.getElementById('bookmark-volume').value='51';document.getElementById('bookmark-volume').dispatchEvent(new Event('change'));document.getElementById('bookmark-hover-enabled').click();null`);
 app.once('will-quit',()=>{const saved=JSON.parse(fs.readFileSync(preference));assert.equal(saved.skinId,'14-bell');assert.deepEqual(saved.audio,{enabled:true,volume:.51,hoverEnabled:false});assert.equal(errors.length,0);fs.writeFileSync(path.join(output,'bookmark-settings-main-verification.json'),JSON.stringify({passed:true,realMainIpc:true,windowCloseFlush:true,reopenRestored:true,appQuitFlush:true,persisted:saved},null,2));console.log('BOOKMARK_SETTINGS_MAIN_PASS');});app.quit();
 setTimeout(()=>{console.error('Quit did not finish',errors);app.exit(1);},10000).unref();
 }catch(e){console.error(stage,e,errors);app.exit(1);}});
