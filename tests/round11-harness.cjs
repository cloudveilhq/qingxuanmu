const {app,BrowserWindow,ipcMain,screen}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async function(board,test){
 const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');
 fs.mkdirSync(output,{recursive:true});const data=fs.mkdtempSync(path.join(output,'round11-'));
 app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
 fs.writeFileSync(path.join(data,'sticky-note.json'),JSON.stringify({version:6,activeId:board.id,canvases:[board]}));
 let win,service;const errors=[];let clipboard={text:'',html:''},failClipboard=false,releaseClipboard=null,gateClipboard=false;const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const timer=setTimeout(()=>{console.error('round11 timeout');app.exit(1);},90000);
 await app.whenReady();
 ipcMain.handle('note-guide',()=>({seen:{s1:true,s2:true,t1:true,t2:true},skipAll:true}));
 try{
  service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[{family:'Arial'},{family:'Microsoft YaHei'}],clipboard:{write:v=>{if(failClipboard)throw Error('synthetic failure');clipboard=v;if(gateClipboard)return new Promise(resolve=>releaseClipboard=resolve);},readText:()=>clipboard.text||'',readHTML:()=>clipboard.html||''}});
  win=service.show();win.webContents.on('console-message',(_e,level,message)=>{if(level>=3&&!message.includes('note-guide')&&!message.includes('Content Security Policy')){errors.push(message);console.error('RENDERER',message);}});
  const run=async code=>{try{return await win.webContents.executeJavaScript(code);}catch(e){console.error('COMMAND',code);throw e;}};
  async function until(fn){for(let i=0;i<300;i++){if(await fn())return;await delay(20);}throw Error('condition timeout');}
  await until(()=>run("typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteTextToolbar"));
  win.setBounds({x:40,y:40,width:1000,height:780});win.show();win.focus();await delay(250);await run('document.fonts.ready');
  async function click(selector,button='left'){
   await run("Promise.all([...document.querySelectorAll(':popover-open')].flatMap(p=>p.getAnimations().map(a=>a.finished)))");
   const p=await run(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});n?.scrollIntoView({block:'nearest'});const r=n?.getBoundingClientRect();if(!r?.width||!r.height||(n.matches('button,input,select')&&n.disabled))throw Error('unavailable '+${JSON.stringify(selector)}+' node='+!!n+' rect='+JSON.stringify(r?.toJSON()));return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
   for(const type of ['mouseMove','mouseDown','mouseUp'])win.webContents.sendInputEvent({type,button,clickCount:1,...p});await delay(120);
  }
  const key=async(keyCode,modifiers=[])=>{for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode,modifiers});await delay(100);};
  const shot=async name=>fs.writeFileSync(path.join(output,name+'.png'),(await win.webContents.capturePage()).toPNG());
  await test({run,click,key,delay,until,win,shot,assert,clipboard:()=>clipboard,setFailure:value=>failClipboard=value,gate:value=>gateClipboard=value,release:()=>releaseClipboard?.()});
  assert.deepEqual(errors,[],'no renderer errors');await service.prepareExit();win.destroy();clearTimeout(timer);console.log('ROUND11_PASS');app.exit(0);
 }catch(error){console.error(error.stack);if(win&&!win.isDestroyed()){fs.writeFileSync(path.join(output,'round11-failure.png'),(await win.webContents.capturePage()).toPNG());win.destroy();}clearTimeout(timer);app.exit(1);}
};
