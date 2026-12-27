require('./smoke-timeout.cjs').install();
// Only brand surfaces and icon loading, against isolated data.
const {app,BrowserWindow,dialog,nativeImage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const output=path.resolve(__dirname,'../out/branding-20261025');fs.mkdirSync(output,{recursive:true});
const data=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-brand-'));
process.env.CANVAS_DATA_DIR=data;process.env.CANVAS_DISABLE_DESKTOP_WAKE='1';
fs.writeFileSync(path.join(data,'shortcuts.json'),JSON.stringify({...require('../src/shortcut-model').defaults(),global:{note:''}}));
require('../src/startup').createStartup=()=>({get:()=>({enabled:false}),set:()=>{},migrateName:()=>false});
app.commandLine.appendSwitch('mute-audio');process.argv.push('--settings');
const errors=[];dialog.showErrorBox=(title,message)=>errors.push({title,message});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<300;i++){const value=await fn();if(value)return value;await delay(25);}throw Error('Brand surface timeout');}
const timer=setTimeout(()=>app.exit(1),45000);
require('../src/main');
app.whenReady().then(async()=>{try{
 const win=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html')));
 const settings=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/settings.html')));
 await until(()=>win.webContents.executeJavaScript("typeof ready!=='undefined'&&ready&&!locked"));
 await until(()=>settings.webContents.executeJavaScript("typeof window.flushBookmarkSettings==='function'"));
 assert.equal(app.getName(),'QingXuanMu');assert.equal(app.getPath('userData'),data);assert.equal(win.getTitle(),'轻悬幕 · 无限画布');assert.equal(settings.getTitle(),'轻悬幕设置');
 const brand=await win.webContents.executeJavaScript(`(()=>{const im=document.querySelector('.brand-logo');return {name:document.querySelector('.brand').textContent,loaded:im.complete&&im.naturalWidth>0,width:im.getBoundingClientRect().width,background:getComputedStyle(document.body).backgroundColor};})()`);
 assert(brand.name.includes('轻悬幕'));assert(brand.loaded);assert.equal(brand.width,22);assert.equal(brand.background,'rgba(0, 0, 0, 0)');
 assert.equal(app.getPath('userData'),data);
 for(const prefix of ['icon','tray'])for(const size of [16,20,24,32,40,48]){const image=nativeImage.createFromPath(path.resolve(__dirname,`../assets/branding/${prefix}-${size}.png`));assert(!image.isEmpty());assert.deepEqual(image.getSize(),{width:size,height:size});}
 assert(!nativeImage.createFromPath(path.resolve(__dirname,'../assets/branding/app.ico')).isEmpty());
 fs.writeFileSync(path.join(output,'titlebar.png'),(await win.webContents.capturePage({x:0,y:0,width:win.getContentBounds().width,height:45})).toPNG());
 assert.equal(errors.length,0);const report={passed:true,isolatedData:data,brand,windowTitle:win.getTitle(),settingsTitle:settings.getTitle(),icons:'PNG sizes 16/20/24/32/40/48 and Windows ICO decoded',realUserDataUsed:false};
 fs.writeFileSync(path.join(output,'verification.json'),JSON.stringify(report,null,2));console.log('BRANDING_PASS');clearTimeout(timer);app.quit();
 }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}});
