require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('Isolated output required');fs.mkdirSync(output,{recursive:true});
const dir=fs.mkdtempSync(path.join(output,'ui-defects-'));app.setPath('userData',dir);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:4,activeId:'one',canvases:[{id:'one',title:'局部缺陷验证',blocks:[{id:'r',x:40,y:40,width:140,text:'中心节点'},{id:'c',x:300,y:40,width:140,text:'子节点'}],shapes:[],view:{x:0,y:0,zoom:1}}]}));
let win,stage='startup';const delay=ms=>new Promise(r=>setTimeout(r,ms)),run=code=>win.webContents.executeJavaScript(code),q=JSON.stringify;
const point=selector=>run(`(()=>{const r=document.querySelector(${q(selector)}).getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
async function mouse(type,p){win.webContents.sendInputEvent({type,button:'left',clickCount:1,...p});await delay(25);}
async function click(selector){const p=typeof selector==='string'?await point(selector):selector;await mouse('mouseMove',p);await mouse('mouseDown',p);await mouse('mouseUp',p);await delay(70);}
async function key(keyCode){const modifiers=keyCode.startsWith('Ctrl+')?['control']:[];keyCode=keyCode.replace('Ctrl+','');win.webContents.sendInputEvent({type:'keyDown',keyCode,modifiers});win.webContents.sendInputEvent({type:'keyUp',keyCode,modifiers});await delay(60);}
async function remains(){assert(await run("el('property-popover').matches(':popover-open')"),stage+' remains open');assert(await run("el('shape-properties').closest('#property-popover')!==null"),'controls remain in popup');}
app.whenReady().then(async()=>{try{
 require('./interaction-fixture.cjs').install(ipcMain);
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});win=service.show();await require('./interaction-fixture.cjs').settle(win);
 for(let i=0;i<250&&!await run("typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteMindMap");i++)await delay(30);
 win.show();win.focus();await run("NoteMindMap.attach('r','c','right')");
 const original=await run('JSON.stringify(active())');
 for(const [width,height]of [[1100,780],[440,540],[600,650]]){
  stage='settings '+width;win.setBounds({x:40,y:40,width,height});await delay(180);await run("NoteMindMap.openSettings('r')");
  const m=await run(`(()=>{const d=el('mindmap-settings'),r=d.getBoundingClientRect(),check=el('mind-transparent').getBoundingClientRect(),label=el('mind-transparent').nextElementSibling.getBoundingClientRect();return {inside:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,horizontal:d.scrollWidth>d.clientWidth+1,vertical:d.scrollHeight>d.clientHeight+1,checkAligned:Math.abs(check.y+check.height/2-label.y-label.height/2)<2,buttons:[...d.querySelectorAll('button')].map(b=>({width:b.getBoundingClientRect().width,nowrap:getComputedStyle(b).whiteSpace,fits:b.scrollWidth<=b.clientWidth+1})),font:getComputedStyle(d.querySelector('label')).fontSize}})()`);
  assert(m.inside&&!m.horizontal,JSON.stringify(m));assert(m.checkAligned);assert(m.buttons.every(b=>b.width>=70&&b.nowrap==='nowrap'&&b.fits),JSON.stringify(m));assert.equal(m.font,'13px');if(height>=540)assert.equal(m.vertical,false,'no unnecessary scroll');
  fs.writeFileSync(path.join(output,'settings-'+width+'.png'),(await win.webContents.capturePage()).toPNG());await run("el('mindmap-settings').close()");
 }
 assert.equal(await run('JSON.stringify(active())'),original,'settings open/close leaves objects unchanged');
 stage='polygon opens from real canvas click';win.setBounds({x:40,y:40,width:1000,height:780});await delay(180);await run("setTool('polygon')");await click({x:500,y:320});await remains();
 assert.equal(await run("el('property-popover').popover"),'manual');
 stage='number edit and focus transfer';await click('#shape-count');await key('Ctrl+A');await win.webContents.insertText('8');await key('Tab');await remains();assert.equal(await run('NoteShapeUI.parameters().count'),8);
 stage='native number stepper';const spinner=await run("(()=>{const r=el('shape-count').getBoundingClientRect();return{x:Math.round(r.right-7),y:Math.round(r.top+7)}})()");await click(spinner);await remains();
 stage='checkboxes';await click('#shape-bottom-horizontal');await remains();await click('#shape-filled');await remains();
 stage='native select';await click('#polygon-mode');await key('End');await key('Enter');await key('Tab');await remains();assert.equal(await run('NoteShapeUI.parameters().mode'),'star');
 stage='blur and selection refresh';await run("el('shape-radius').focus();el('shape-radius').select();updateControls();window.dispatchEvent(new Event('blur'))");await remains();
 stage='outside pointer and resizing';await click({x:850,y:650});await remains();win.setBounds({x:40,y:40,width:440,height:540});await delay(180);await remains();
 stage='explicit close';await click('#properties-done');assert.equal(await run("el('property-popover').matches(':popover-open')"),false);assert.equal(await run('draft'),null);
 stage='confirm preview';await run("NoteShapeUI.openParameters({clientX:100,clientY:170})");await remains();await click('#shape-preview');assert.equal(await run("el('property-popover').matches(':popover-open')"),false);assert.equal(await run('draft.kind'),'stamp');await key('Escape');assert.equal(await run('shapes.length'),0);
 stage='existing polygon properties';await run("NoteShapeUI.openParameters({clientX:30,clientY:150})");await click('#shape-preview');await click({x:220,y:220});assert.equal(await run('shapes.length'),1);await run("setTool('select');selected=new Set([shapes[0].id]);applyView()");await click('#properties-more');await remains();await click('#shape-count');await key('ArrowUp');await key('Tab');await remains();await key('Escape');assert.equal(await run("el('property-popover').matches(':popover-open')"),false);
 stage='selection styles and menu alpha';await run("setTool('polygon');selected=new Set(['r']);NoteObjectMenu.open({clientX:30,clientY:170},blocks[0])");
 await run("Promise.all(el('object-menu').getAnimations().map(a=>a.finished))");
 const styles=await run(`(()=>{const menu=el('object-menu'),tool=document.querySelector('#draw-popover [data-tool=polygon]'),tab=document.querySelector('.tab[aria-selected=true]');return {bg:getComputedStyle(menu).backgroundColor,opacity:getComputedStyle(menu).opacity,shadow:getComputedStyle(tool).boxShadow,tabShadow:getComputedStyle(tab).boxShadow,tabBorder:getComputedStyle(tab).borderBottomColor,blur:getComputedStyle(menu).backdropFilter}})()`);
 assert.match(styles.bg,/rgba?\((22,\s*40,\s*56|255,\s*255,\s*255)/);assert.equal(styles.opacity,'1');assert.equal(styles.shadow,'none');assert(styles.tabShadow.includes('inset')&&styles.tabShadow.includes('-2px'),'approved current-tab underline');assert.equal(styles.tabBorder,'rgba(0, 0, 0, 0)');assert.equal(styles.blur,'none');assert.equal(await run("getComputedStyle(el('app-popover')).backgroundColor"),styles.bg,'shared round-1 menu surface');
 fs.writeFileSync(path.join(output,'PASS.json'),JSON.stringify({passed:true,settingsWidths:[1100,440,600],nativeControls:true,explicitDismissal:true,preview:true,menuAlpha:.85,styles},null,2));
 await service.prepareExit();win.destroy();console.log('PASS: responsive settings, single-line actions, polygon input/stepper/checkbox/select/focus/resize persistence, explicit close and preview, no selected underlines, menu-only 85% background.');app.exit(0);
 }catch(error){console.error(stage,error);if(win&&!win.isDestroyed())fs.writeFileSync(path.join(output,'failure.png'),(await win.webContents.capturePage()).toPNG());app.exit(1);}});
