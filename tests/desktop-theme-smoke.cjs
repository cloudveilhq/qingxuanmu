require('./smoke-timeout.cjs').install();
// Real current-card cache + real Explorer child. All data is synthetic and isolated.
const {app,BrowserWindow,nativeTheme,nativeImage}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const out=process.env.ACHE_TEST_OUTPUT;if(!out)throw Error('isolated output required');fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(out,'theme-data-'));process.env.CANVAS_DATA_DIR=data;process.env.CANVAS_DISABLE_STARTUP='1';process.env.CANVAS_DISABLE_DESKTOP_WAKE='1';
app.setPath('userData',data);const file=path.join(data,'sticky-note.json'),root=path.join(data,'desktop-tags');fs.mkdirSync(root);
const fixture={version:6,activeId:'c',canvases:[{id:'c',title:'主题响应验证',blocks:[{id:'t',text:'跟随系统的桌面便签',x:20,y:90,width:210,fontSize:22}],shapes:[],view:{x:0,y:0,zoom:1}}]};fs.writeFileSync(file,JSON.stringify(fixture));fs.writeFileSync(path.join(data,'note-ui.json'),JSON.stringify({...require('../src/note-ui-state').defaults(),theme:'system',openIds:['c']}));fs.writeFileSync(path.join(data,'note-guide.json'),JSON.stringify({skipAll:true}));
const image=path.join(root,'theme.png');fs.writeFileSync(image,nativeImage.createFromBitmap(Buffer.alloc(320*180*4),{width:320,height:180}).toPNG());
const store=require('../src/desktop-tag-store').createStore({file:path.join(root,'tags.json'),canvasFile:file});store.prepare({id:'theme',canvasId:'c',items:fixture.canvases[0],copy:true,image:'theme.png',imageScale:2,x:1300,y:780});store.transfer('theme');
// Capture a reference to the real native helper without replacing its behavior.
const hostModule=require('../src/desktop-tag-host'),startHost=hostModule.startHost;let host;hostModule.startHost=async options=>(host=await startHost(options));
require('../src/main');let win,settings,stage='startup';const checks=[],delay=ms=>new Promise(r=>setTimeout(r,ms)),hash=()=>crypto.createHash('sha256').update(fs.readFileSync(image)).digest('hex');
const run=code=>win.webContents.executeJavaScript(code);async function until(fn){for(let i=0;i<600;i++){if(await fn())return;await delay(40);}throw Error(stage+' timeout');}
const timer=setTimeout(()=>{console.error(stage+' watchdog');app.exit(1);},process.env.THEME_LIVE?'600000':110000);
app.whenReady().then(async()=>{try{
 await until(()=>{win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return win;});await until(()=>run("typeof ready!=='undefined'&&ready&&!locked"));await run("noteApi.desktop('state')");await until(()=>!!host);await until(async()=>{const p=await host.command('probe');return p.windows.length===1;});
 const journal=fs.readFileSync(path.join(root,'tags.json')),source=fs.readFileSync(file);
 await run('noteApi.settings()');await until(()=>{settings=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/settings.html'));return settings;});await delay(400);settings.hide();
 async function mode(value){stage='mode '+value;
  await settings.webContents.executeJavaScript(`window.canvasSettings.preferences('set',{theme:${JSON.stringify(value)}})`);
  await until(()=>run(`document.documentElement.dataset.theme===${JSON.stringify(nativeTheme.shouldUseDarkColors?'dark':'light')}`));
  const probe=await host.command('probe'),card=probe.windows[0],shadow=probe.shadows[0].detail;
  assert(shadow&&shadow.visiblePixels>0);assert(Number(shadow.window.extendedStyle)&0x20);assert(!(Number(shadow.window.extendedStyle)&8));assert.equal(shadow.window.parent,card.parent);assert.equal(shadow.window.bounds.X,card.bounds.X-shadow.padding);assert.equal(shadow.window.bounds.Y,card.bounds.Y-shadow.padding+shadow.drop);assert(shadow.window.bounds.Width>card.bounds.Width);assert.equal(card.bounds.X,1300);assert.equal(card.bounds.Y,780);
  assert(fs.readFileSync(path.join(root,'tags.json')).equals(journal));assert(fs.readFileSync(file).equals(source));
  const sample=nativeImage.createFromPath(image),size=sample.getSize();const mainStyles=await run("({theme:document.documentElement.dataset.theme,rootBackground:getComputedStyle(document.documentElement).getPropertyValue('--bg0').trim(),glass:getComputedStyle(document.querySelector('.glass')).backgroundImage,canvas:getComputedStyle(canvas).backgroundColor,toolbar:getComputedStyle(document.querySelector('.main-toolbar')).backgroundColor})");assert.equal(mainStyles.rootBackground,nativeTheme.shouldUseDarkColors?'#0B1620':'#E9F4F6');checks.push({mode:value,effectiveTheme:nativeTheme.shouldUseDarkColors?'dark':'light',hash:hash(),size,card,shadow,mainStyles});
  fs.copyFileSync(image,path.join(out,'theme-card-'+value+'.png'));fs.writeFileSync(path.join(out,'theme-main-'+value+'.png'),(await win.webContents.capturePage()).toPNG());
 }
 await mode('dark');await mode('light');assert.equal(checks[0].hash,checks[1].hash,'fixed note skin does not follow app theme');assert.deepEqual(checks[0].size,checks[1].size);await mode('system');
 if(process.env.THEME_LIVE){
  let last=nativeTheme.shouldUseDarkColors?'dark':'light',count=0;const live=[];const interval=setInterval(async()=>{try{const current=hash(),theme=nativeTheme.shouldUseDarkColors?'dark':'light';if(theme!==last){last=theme;const p=await host.command('probe');live.push({time:new Date().toISOString(),theme,main:await run('document.documentElement.dataset.theme'),hash:current,windows:p.windows,shadows:p.shadows});fs.copyFileSync(image,path.join(out,'system-card-'+(++count)+'-'+theme+'.png'));fs.writeFileSync(path.join(out,'system-main-'+count+'-'+theme+'.png'),(await win.webContents.capturePage()).toPNG());fs.writeFileSync(path.join(out,'system-live.json'),JSON.stringify({data,checks,live},null,2));console.log('SYSTEM_THEME_CAPTURE '+theme+' '+count);}}catch(e){console.error(e);}},300);
  fs.writeFileSync(path.join(out,'system-ready.json'),JSON.stringify({data,initialTheme:nativeTheme.shouldUseDarkColors?'dark':'light',originalJournalHash:crypto.createHash('sha256').update(journal).digest('hex')}));console.log('SYSTEM_THEME_READY');
  await until(async()=>{if(!fs.existsSync(path.join(out,'finish-system-test')))return false;return true;}).catch(async e=>{ // Live test is driven by an explicit local stop marker, not a fixed theme event count.
   while(!fs.existsSync(path.join(out,'finish-system-test')))await delay(300);
  });clearInterval(interval);assert(live.some(x=>x.theme==='light'&&x.main==='light'));assert(live.some(x=>x.theme==='dark'&&x.main==='dark'));assert(fs.readFileSync(path.join(root,'tags.json')).equals(journal));assert(fs.readFileSync(file).equals(source));
 }
 fs.writeFileSync(path.join(out,'desktop-theme-verification.json'),JSON.stringify({passed:true,data,checks,sourceAndCoordinatesUnchanged:true,realNativeHelper:true},null,2));clearTimeout(timer);console.log('DESKTOP_THEME_PASS');app.quit();
 }catch(e){console.error(stage,e.stack);clearTimeout(timer);app.exit(1);}});
