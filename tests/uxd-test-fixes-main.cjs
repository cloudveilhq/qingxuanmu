const fs=require('node:fs'),path=require('node:path'),{app,BrowserWindow}=require('electron');
const data=process.env.CANVAS_DATA_DIR;if(!data||!path.resolve(data).startsWith(path.resolve(__dirname,'../out')+path.sep))throw Error('out isolated data required');
fs.mkdirSync(data,{recursive:true});
if(!fs.existsSync(path.join(data,'sticky-note.json'))){
 const notes=require('../src/note-store'),canvasFile=path.join(data,'sticky-note.json');
 notes.saveNote(canvasFile,{version:6,activeId:'other',canvases:[{id:'source',title:'UXD返回定位测试',blocks:['a','b'].map((id,i)=>({id:'text-'+id,text:'UXD桌面便签 '+id,x:-3500+i*500,y:-3400,width:220,color:'#334455'})),shapes:[],view:{x:0,y:0,zoom:.05}},{id:'other',title:'当前不同画布',blocks:[],shapes:[],view:{x:0,y:0,zoom:1}}]});
 const store=require('../src/desktop-tag-store').createStore({file:path.join(data,'desktop-tags/tags.json'),canvasFile});
 for(const id of ['a','b']){store.prepare({id,canvasId:'source',items:{blocks:notes.loadNote(canvasFile).canvases[0].blocks.filter(b=>b.id==='text-'+id),shapes:[]},image:id+'.png',imageScale:1,x:1100,y:450});store.transfer(id);}
 store.setTags(store.get().tags.map((t,i)=>({...t,skin:'e-night',stackId:'uxd-stack',stackOrder:i})));
 const previews=['e-night','e-day'].map((skin,i)=>({id:'uid-'+skin,image:'uid-'+skin+'.png',skin,state:'deleted',deletedFrom:'desktop',deletedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+7*86400000).toISOString(),title:i?'UID日间清透预览':'UID夜间清透预览',x:1400,y:500,imageScale:1,original:{blocks:[{id:'preview-'+i,text:i?'UID日间清透预览':'UID夜间清透预览',x:0,y:0,width:220}],shapes:[]}}));store.setTags([...store.get().tags,...previews]);
 fs.writeFileSync(path.join(data,'shortcuts.json'),JSON.stringify({...require('../src/shortcut-model').defaults(),global:{note:''}}));
 fs.writeFileSync(path.join(data,'note-guide.json'),JSON.stringify({skipAll:true,seen:{}}));
}
let nativeHost,nativeEvents;const hostModule=require('../src/desktop-tag-host'),startHost=hostModule.startHost;hostModule.startHost=async options=>{nativeEvents=options.onEvent;nativeHost=await startHost(options);return nativeHost;};
require('../src/main');
let win;app.whenReady().then(async()=>{const tags=JSON.parse(fs.readFileSync(path.join(data,'desktop-tags/tags.json'))).tags;for(const tag of tags.filter(t=>t.state==='deleted'&&!fs.existsSync(path.join(data,'desktop-tags',t.image)))){const image=await require('../src/desktop-tag-raster').renderTag(BrowserWindow,{canvas:{...tag.original,title:tag.title,view:{x:0,y:0,zoom:1}},selected:[]},tag.skin,{imageScale:1,maxWidth:320,maxHeight:420});require('../src/note-png').writePNG(path.join(data,'desktop-tags',tag.image),image.pinnedBytes||image.bytes);}for(let i=0;i<400;i++){win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));if(win&&await win.webContents.executeJavaScript("typeof ready!=='undefined'&&ready&&!locked"))break;await new Promise(r=>setTimeout(r,50));}console.log('UXD_MAIN_READY',JSON.stringify({pid:process.pid,handle:win.getNativeWindowHandle().readBigUInt64LE().toString(),data}));});
async function command(line){try{const c=JSON.parse(line);let result;if(c.op==='eval')result=await (c.target?BrowserWindow.getAllWindows().find(w=>w.getTitle()===c.target):win).webContents.executeJavaScript(c.code);else if(c.op==='native-probe')result=nativeHost?await nativeHost.command('probe'):null;else if(c.op==='native-event')result=await nativeEvents(c.value);else if(c.op==='capture'){fs.writeFileSync(c.file,(await win.webContents.capturePage()).toPNG());result=c.file;}else if(c.op==='minimize'){win.minimize();result=win.isMinimized();}else if(c.op==='bounds'){win.setBounds(c.value);result=win.getBounds();}else if(c.op==='close'){win.close();return;}else if(c.op==='quit'){app.quit();return;}else if(c.op==='windows')result=BrowserWindow.getAllWindows().map(w=>({title:w.getTitle(),visible:w.isVisible(),minimized:w.isMinimized()}));fs.writeFileSync(path.join(data,'test-reply.json'),JSON.stringify({id:c.id,result}));console.log('UXD_REPLY',JSON.stringify({id:c.id,result}));}catch(error){fs.writeFileSync(path.join(data,'test-reply.json'),JSON.stringify({id:JSON.parse(line).id,error:error.stack}));console.log('UXD_ERROR',JSON.stringify({id:JSON.parse(line).id,error:error.stack}));}}
let processing=false;const control=path.join(data,'test-command.json');setInterval(async()=>{if(processing||!fs.existsSync(control)||!win)return;processing=true;const line=fs.readFileSync(control,'utf8');fs.unlinkSync(control);try{await command(line);}finally{processing=false;}},100).unref();
app.on('will-quit',()=>console.log('UXD_MAIN_NORMAL_QUIT'));
const assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));async function until(check,label){for(let i=0;i<240;i++){if(await check())return;await delay(50);}throw Error('timeout '+label);}
async function verifyMain(){const phase=process.env.UXD_FIX_AUTORUN,run=code=>win.webContents.executeJavaScript(code),out=path.resolve(__dirname,'../out/uxd-test-fixes'),journal=()=>JSON.parse(fs.readFileSync(path.join(data,'desktop-tags/tags.json')));
 await until(()=>nativeHost,'native host');await until(async()=>{const p=await nativeHost.command('probe');return p.available&&p.windows.length===1;},'native stack shown');
 if(phase==='initial'){
  for(let n=0;n<3;n++){
   await run("noteApi.desktop('skin','a')");const picker=BrowserWindow.getAllWindows().find(w=>w.getTitle()==='皮肤');await until(()=>picker.webContents.executeJavaScript("document.querySelectorAll('.skin-option').length===18"),'skin picker');
   await picker.webContents.executeJavaScript("document.querySelector('[data-skin=\"b-day\"]').click();document.querySelector('#skin-all').checked=true;document.querySelector('#skin-confirm').click();true");
   await until(()=>picker.isDestroyed(),'all apply closes picker');assert(journal().tags.filter(t=>t.state==='desktop').every(t=>t.skin==='b-day'));
   await run("noteApi.desktop('undo')");assert(journal().tags.filter(t=>t.state==='desktop').every(t=>t.skin==='e-night'));
  }
  win.minimize();assert(win.isMinimized());await nativeEvents({eventName:'return',id:'a'});
  await until(()=>!win.isMinimized()&&win.isVisible(),'return restores main');await until(()=>run("activeId==='source'&&selected.size===1&&!locked"),'target canvas selected');
  const visible=await run("(()=>{const id=[...selected][0],r=holders.get(id).getBoundingClientRect(),c=canvas.getBoundingClientRect();return r.width>80&&r.left>=c.left&&r.right<=c.right&&r.top>=c.top&&r.bottom<=c.bottom;})()");assert(visible,'returned content must be readable and visible');
  const p=await nativeHost.command('probe');assert.equal(p.windows.length,1);assert.equal(p.stacks[0].id,'b');assert.equal(journal().tags.find(t=>t.id==='a').state,'returned');
  await run('flush()');fs.writeFileSync(path.join(out,'main-return-visible.png'),(await win.webContents.capturePage()).toPNG());
  await run("noteApi.desktop('skin','b')");await until(()=>BrowserWindow.getAllWindows().some(w=>w.getTitle()==='皮肤'),'picker before OS close');
  app.once('will-quit',()=>{fs.writeFileSync(path.join(out,'main-initial-result.json'),JSON.stringify({passed:true,productionMain:true,realNativeHost:true,allApplyUndoCycles:3,returnFromMinimized:true,returnContentVisible:true,remainingStackMemberVisible:true,windowCloseWithPicker:true,physicalKeyboardTest:false},null,2));console.log('UXD_MAIN_INITIAL_PASS');});
  win.close();
 }else{
  const p=await nativeHost.command('probe');assert.equal(p.windows.length,1);assert.equal(p.stacks[0].id,'b');assert.equal(journal().tags.find(t=>t.id==='a').state,'returned');assert.equal(await run("activeId==='source'&&blocks.some(b=>b.text==='UXD桌面便签 a')"),true);
  app.once('will-quit',()=>{fs.writeFileSync(path.join(out,'main-restart-result.json'),JSON.stringify({passed:true,productionMain:true,realNativeHost:true,returnedContentPersisted:true,remainingDesktopMemberRecreated:true,normalExit:true},null,2));console.log('UXD_MAIN_RESTART_PASS');});app.quit();
 }
}
if(process.env.UXD_FIX_AUTORUN)app.whenReady().then(async()=>{await until(()=>win,'main window');await until(()=>win.webContents.executeJavaScript("typeof ready!=='undefined'&&ready&&!locked"),'renderer');await verifyMain();}).catch(error=>{fs.writeFileSync(path.resolve(__dirname,'../out/uxd-test-fixes/main-regression-error.txt'),error.stack);console.error(error);app.exit(1);});
