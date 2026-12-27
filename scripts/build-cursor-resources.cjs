// Original geometric cursor artwork. No third-party pointer assets are used.
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'out/cursor-render'),assets=path.join(root,'assets/cursors/infinite');
fs.mkdirSync(out,{recursive:true});fs.mkdirSync(assets,{recursive:true});app.setPath('userData',path.join(out,'isolated-data'));app.disableHardwareAcceleration();
// Hand-authored vector equivalents of the approved rounded preview, not a crop.
const arrow='M6 4 C3.8 3.2 3.2 4.7 3.6 7.4 C4.4 15 5.5 23.7 10 27 C13.6 29.6 17 27.3 19.1 24 C21.7 19.9 27.8 20.2 27.8 15.9 C27.8 12 16.1 6.7 6 4 Z';
const selection='M6 4 C4 3.5 3.5 4.5 3.8 6.5 C4.5 14.5 5.8 23 10.5 26.5 C14.2 29.2 17.4 27.3 18.4 24.5 C19.3 22 18.1 20.9 20.8 19.6 C23.5 18.3 27.8 18.7 27.7 15.6 C28.1 10.2 15.8 5 6 4 Z';
const edged=d=>`<path d="${d}" fill="#0b1525" stroke="#d9f4ff" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>`;
const line=d=>`<path d="${d}" fill="none" stroke="#d9f4ff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
const accent='';
const hand='M11.5 16 V5.5 C11.5 2 16.5 2 16.5 5.5 V12 C16.5 8.8 21 8.8 21 12 V13 C21 10 25 10 25 13 V15 C25 12.5 28.5 13 28.5 16 V21 C28.5 26 25 29 20 29 H15 C11 29 8 25 5 21 C2 17 5 14.5 8 17 L11.5 20 Z';
// Draw for the actual 32px grid: spaced finger contours, no coincident backtracks.
const openHand='M8 17 V9 C8 6.5 12 6.5 12 9 V14 H14 V5.5 C14 3 18 3 18 5.5 V13 H20 V7 C20 4.5 24 4.5 24 7 V14 H26 V11 C26 8.7 29 8.7 29 11 V21 C29 26 25.5 29 20.5 29 H15 C12 29 10 27 8 24.5 L3.5 20 C1.5 18 4 15 6 17 L9 20';
const closedHand='M7 14 C7 11 10 10 12 12 C12 8.5 16 8 18 11 C19 8.5 22.5 9 23.5 12 C26 10.8 28 12.8 28 16 V21 C28 26 25 29 20 29 H14 C11 29 9 26.5 6.5 24 L3.5 20.5 C1.5 18.2 4 15.8 6.2 17.2 L10.5 20 V17 C10.5 14.5 9 14 7 14 Z';
const handEdge=d=>edged(d).replace('stroke-width="2.1"','stroke-width="1.8"');
const roles=[
 ['default','Arrow','选择',[4,3],edged(selection)],
 ['help','Help','帮助',[4,3],edged(arrow)+accent+'<circle cx="24" cy="8" r="6" fill="#163247" stroke="#b89ae8"/><text x="24" y="12" text-anchor="middle" font-family="Segoe UI" font-size="11" fill="#ecfaff">?</text>'],
 ['progress','AppStarting','后台忙碌',[4,3],edged(arrow)+'<circle cx="25" cy="25" r="5" fill="#0b1525" stroke="#7788c8" stroke-width="2"/>'+line('M20 25 A5 5 0 0 1 27 20.5')],
 ['wait','Wait','等待',[16,16],'<circle cx="16" cy="16" r="10" fill="#0b1525" stroke="#7788c8" stroke-width="2.6"/>'+line('M7 20 A10 10 0 0 1 20 7')],
 ['crosshair','Crosshair','精确定位',[16,16],line('M16 3 V11 M16 21 V29 M3 16 H11 M21 16 H29')+'<circle cx="16" cy="16" r="2" fill="#b89ae8" stroke="#092336"/>'],
 ['text','IBeam','文字定位',[16,16],edged('M11 4 H21 Q23 4 23 6 Q23 8 21 8 H18 V24 H21 Q23 24 23 26 Q23 28 21 28 H11 Q9 28 9 26 Q9 24 11 24 H14 V8 H11 Q9 8 9 6 Q9 4 11 4 Z')],
 ['pen','NWPen','手写',[6,27],edged('M6 27 L8 19 L23 4 L28 9 L13 24 Z')+'<path d="M9 20 L13 24 M22 7 L25 10" stroke="#65dde9" stroke-width="1.6"/>'],
 ['not-allowed','No','不可操作',[16,16],'<circle cx="16" cy="16" r="11" fill="#0b1525" stroke="#d9f4ff" stroke-width="2.1"/>'+line('M9 9 L23 23')],
 ['ns-resize','SizeNS','上下缩放',[16,16],edged('M16 2 L10 9 H14 V23 H10 L16 30 L22 23 H18 V9 H22 Z')],
 ['ew-resize','SizeWE','左右缩放',[16,16],edged('M2 16 L9 10 V14 H23 V10 L30 16 L23 22 V18 H9 V22 Z')],
 ['nwse-resize','SizeNWSE','左上右下缩放',[16,16],edged('M4 4 H14 L11 7 L25 21 L28 18 V28 H18 L21 25 L7 11 L4 14 Z')],
 ['nesw-resize','SizeNESW','右上左下缩放',[16,16],edged('M28 4 V14 L25 11 L11 25 L14 28 H4 V18 L7 21 L21 7 L18 4 Z')],
 ['move','SizeAll','移动对象',[16,16],edged('M16 2 L10 8 H14 V14 H8 V10 L2 16 L8 22 V18 H14 V24 H10 L16 30 L22 24 H18 V18 H24 V22 L30 16 L24 10 V14 H18 V8 H22 Z')],
 ['up-arrow','UpArrow','候选选择',[16,3],edged('M16 3 L5 16 H12 V29 H20 V16 H27 Z')],
 ['pointer','Hand','可点击',[14,3],edged(hand)],
 ['pin','Pin','位置选择',[16,29],edged('M16 29 L7 15 Q2 2 16 2 Q30 2 25 15 Z')+'<circle cx="16" cy="10" r="4" fill="#af97ed"/>'],
 ['person','Person','人员选择',[16,16],'<circle cx="16" cy="9" r="6" fill="#102c3f" stroke="#c4edfc" stroke-width="1.8"/>'+edged('M5 28 V23 Q6 17 16 17 Q26 17 27 23 V28 Z')],
 ['grab',null,'平移准备',[16,16],handEdge(openHand+' L9 18 C9 17 8.5 17 8 17 Z')],
 ['grabbing',null,'正在平移',[16,16],handEdge(closedHand)],
 ['copy',null,'复制对象',[4,3],edged(arrow)+accent+'<rect x="20" y="20" width="11" height="11" rx="2" fill="#163247" stroke="#a8edfa"/><path d="M25.5 22 V29 M22 25.5 H29" stroke="#c7b0f4" stroke-width="1.5"/>']
];
app.whenReady().then(async()=>{let win;try{
 win=new BrowserWindow({width:96,height:96,show:false,frame:false,transparent:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true,backgroundThrottling:false}});
 await win.loadURL('data:text/html,<html><body style="margin:0;background:transparent"><img id="cursor"></body></html>');win.webContents.debugger.attach('1.3');
 const manifest=[];for(const [name,role,label,hotspot,art]of roles){
  const artwork=`<defs><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1"/></filter></defs><g opacity=".2" filter="url(#soft)">${art}</g>${art}`;
  const wrap=(pressed=false)=>`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><g${pressed?` transform="translate(${hotspot}) scale(.88) translate(${-hotspot[0]} ${-hotspot[1]})"`:''}>${artwork}</g></svg>`;
  const svg=wrap();fs.writeFileSync(path.join(assets,name+'.svg'),svg);fs.writeFileSync(path.join(assets,name+'-pressed.svg'),wrap(true));
  const sizes=[];for(const size of [32,48,64,96]){await win.webContents.executeJavaScript(`(async()=>{const im=document.getElementById('cursor');im.width=${size};im.height=${size};im.src=${JSON.stringify('data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'))};await im.decode();void im.offsetWidth;})()`);await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:size,height:size,deviceScaleFactor:1,mobile:false});await win.webContents.debugger.sendCommand('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});const png=await win.webContents.debugger.sendCommand('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:size,height:size,scale:1}});const file=name+'-'+size+'.png';fs.writeFileSync(path.join(out,file),Buffer.from(png.data,'base64'));sizes.push({size,file,hotspot:hotspot.map(v=>Math.round(v*size/32))});}
  manifest.push({name,role,label,hotspot,sizes});
 }fs.writeFileSync(path.join(assets,'manifest.json'),JSON.stringify(manifest.map(({sizes,...rest})=>rest),null,2));fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2));console.log('Original cursor SVG/PNG resources rendered:',roles.length);win.destroy();app.exit(0);
 }catch(e){console.error(e);if(win&&!win.isDestroyed())win.destroy();app.exit(1);}});
