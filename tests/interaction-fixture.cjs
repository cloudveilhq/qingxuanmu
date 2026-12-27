// Non-onboarding smoke fixtures must not let a first-use guide cover their targets.
// Guide behavior and persistence are exercised by guide-settings/ui-v03 using main.js.
exports.install=ipcMain=>ipcMain.handle('note-guide',()=>({seen:{s1:true,s2:true,t1:true,t2:true},skipAll:true}));
exports.settle=async win=>{
 for(let i=0;i<400;i++){
  if(win.isVisible()&&await win.webContents.executeJavaScript("typeof ready!=='undefined'&&ready&&!locked")){
   await win.webContents.executeJavaScript("Promise.all(document.querySelector('.glass').getAnimations().map(a=>a.finished)).then(()=>document.fonts.ready).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))");return;
  }
  await new Promise(resolve=>setTimeout(resolve,20));
 }
 throw Error('Fixture window did not finish its initial reveal');
};
exports.focus=async win=>{
 win.focus();win.webContents.focus();
 for(let i=0;i<100;i++){
  if(win.isFocused()&&await win.webContents.executeJavaScript('document.hasFocus()'))return;
  await new Promise(resolve=>setTimeout(resolve,20));
 }
 throw Error('Synthetic interaction window did not receive focus');
};
const lastPointer=new WeakMap();
exports.mouse=async(win,event)=>{
 const last=lastPointer.get(win),same=last&&last.x===event.x&&last.y===event.y&&JSON.stringify(last.modifiers||[])===JSON.stringify(event.modifiers||[]);
 // Chromium may coalesce an unchanged hover position; no move needs sending then.
 if(event.type==='mouseMove'&&same)return;
 const type={mouseDown:'pointerdown',mouseUp:'pointerup',mouseMove:'pointermove'}[event.type];
 if(type)await win.webContents.executeJavaScript(`window.__smokeInput=new Promise((resolve,reject)=>{const receive=e=>{if(Math.abs(e.clientX-${event.x})>.5||Math.abs(e.clientY-${event.y})>.5)return;clearTimeout(timer);window.removeEventListener('${type}',receive,true);resolve(true);};const timer=setTimeout(()=>{window.removeEventListener('${type}',receive,true);reject(Error('Input not delivered: ${type} at ${event.x},${event.y}'));},2000);window.addEventListener('${type}',receive,true);});true`);
 win.webContents.sendInputEvent(event);
 if(type)await win.webContents.executeJavaScript('window.__smokeInput');
 lastPointer.set(win,event);
 await win.webContents.executeJavaScript('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
};
exports.key=async(win,keyCode,modifiers=[])=>{
 await win.webContents.executeJavaScript(`window.__smokeKey=new Promise((resolve,reject)=>{const receive=e=>{if(e.key.toLowerCase()!==${JSON.stringify(keyCode.toLowerCase())})return;clearTimeout(timer);window.removeEventListener('keyup',receive,true);resolve(true);};const timer=setTimeout(()=>{window.removeEventListener('keyup',receive,true);reject(Error('Key not delivered: ${keyCode}'));},2000);window.addEventListener('keyup',receive,true);});true`);
 win.webContents.sendInputEvent({type:'keyDown',keyCode,modifiers});win.webContents.sendInputEvent({type:'keyUp',keyCode,modifiers});
 await win.webContents.executeJavaScript('window.__smokeKey');
 await win.webContents.executeJavaScript('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
};
