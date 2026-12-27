// Offline vector master and multi-size Electron / Windows icons.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const folder=path.resolve(__dirname,'../assets/branding');
fs.mkdirSync(folder,{recursive:true});
const mark=`<defs><linearGradient id="cyan" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#04c7ee"/><stop offset="1" stop-color="#00b9e8"/></linearGradient><linearGradient id="purple" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9867ff"/><stop offset="1" stop-color="#8054f3"/></linearGradient></defs><g transform="translate(-130 -60)"><path fill="url(#cyan)" d="M498 348 C476 352 479 330 490 307 C526 231 469 238 413 273 C338 319 302 386 328 434 C352 480 427 504 495 499 C558 496 581 470 613 446 C658 410 689 417 710 457 C727 490 728 529 710 552 C673 605 556 612 468 606 C350 601 223 574 189 505 C155 435 209 330 275 268 C339 204 422 164 483 162 C554 159 590 197 592 242 C594 298 563 321 516 345 C507 349 502 351 498 348 Z"/><path fill="url(#purple)" d="M495 459 C471 445 477 417 495 396 C520 365 573 329 597 327 C622 324 641 342 638 365 C637 382 626 392 611 402 L541 455 C527 466 509 470 495 459 Z"/></g>`;
const svg=background=>`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">${background?'<rect x="8" y="8" width="624" height="624" rx="144" fill="#0b1d38"/>':''}${background?'<g transform="translate(45 45) scale(.86)">':''}${mark}${background?'</g>':''}</svg>`;
const logo=svg(false),icon=svg(true);
fs.writeFileSync(path.join(folder,'logo.svg'),logo);fs.writeFileSync(path.join(folder,'icon.svg'),icon);
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{let win;try{
 win=new BrowserWindow({show:false,width:640,height:640,frame:false,transparent:true,webPreferences:{offscreen:true,sandbox:true,contextIsolation:true,nodeIntegration:false}});
 await win.loadURL('data:text/html,<html><body style="margin:0;background:transparent"><img id="icon"></body></html>');
 win.webContents.debugger.attach('1.3');
 for(const [prefix,source,sizes] of [['icon',icon,[16,20,24,32,40,48,64,128,256,512]],['tray',logo,[16,20,24,32,40,48]]])for(const size of sizes){
  await win.webContents.executeJavaScript(`(async()=>{const im=document.getElementById('icon');im.width=${size};im.height=${size};im.src=${JSON.stringify('data:image/svg+xml;base64,'+Buffer.from(source).toString('base64'))};await im.decode();})()`);
  await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:size,height:size,deviceScaleFactor:1,mobile:false});
  await win.webContents.debugger.sendCommand('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
  const shot=await win.webContents.debugger.sendCommand('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:size,height:size,scale:1}});
  fs.writeFileSync(path.join(folder,`${prefix}-${size}.png`),Buffer.from(shot.data,'base64'));
 }
 // ICO with PNG entries preserves alpha and all Windows display sizes.
 const entries=[16,20,24,32,40,48,64,128,256].map(size=>({size,data:fs.readFileSync(path.join(folder,`icon-${size}.png`))}));
 const header=Buffer.alloc(6+16*entries.length);header.writeUInt16LE(1,2);header.writeUInt16LE(entries.length,4);let offset=header.length;
 entries.forEach(({size,data},i)=>{const p=6+i*16;header[p]=header[p+1]=size===256?0:size;header.writeUInt16LE(1,p+4);header.writeUInt16LE(32,p+6);header.writeUInt32LE(data.length,p+8);header.writeUInt32LE(offset,p+12);offset+=data.length;});
 fs.writeFileSync(path.join(folder,'app.ico'),Buffer.concat([header,...entries.map(e=>e.data)]));
 win.destroy();app.exit(0);
 }catch(error){console.error(error);win?.destroy();app.exit(1);}});
