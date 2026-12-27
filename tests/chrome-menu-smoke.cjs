require('./smoke-timeout.cjs').install();
// Focused UI validation with isolated editable data; never loads the production library.
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('Isolated output required');fs.mkdirSync(output,{recursive:true});
const data=fs.mkdtempSync(path.join(output,'chrome-menu-'));app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});app.on('web-contents-created',(_,contents)=>contents.on('console-message',(_,level,message)=>{if(level>=2)console.error('renderer:',message);}));
const board={id:'one',title:'精修验证',blocks:[{id:'r',x:150,y:130,width:160,text:'项目记录'},{id:'c',x:440,y:150,width:150,text:'资料分类'},{id:'plain',x:160,y:350,width:150,text:'独立文字'}],shapes:[{id:'rect',type:'rect',x:40,y:40,width:80,height:50},{id:'ellipse',type:'ellipse',x:300,y:300,width:90,height:60}],view:{x:0,y:0,zoom:1}};
fs.writeFileSync(path.join(data,'sticky-note.json'),JSON.stringify({version:4,activeId:'one',canvases:[board]}));
let win,stage='startup';const delay=ms=>new Promise(r=>setTimeout(r,ms));const run=code=>win.webContents.executeJavaScript(code);
const move=async(x,y)=>{win.webContents.sendInputEvent({type:'mouseMove',x,y});await delay(220);};
const paint=()=>run(`(()=>{const rows=[...document.querySelectorAll('.titlebar,.tabs-row,.main-toolbar,.properties')];return {bg:rows.map(n=>getComputedStyle(n).backgroundColor),rect:rows.map(n=>{const r=n.getBoundingClientRect();return[r.x,r.y,r.width,r.height]}),opacity:getComputedStyle(rows[0].firstElementChild).opacity,glass:getComputedStyle(document.querySelector('.glass')).backgroundImage}})()`);
async function bounds(){assert(await run(`(()=>{return [...document.querySelectorAll(':popover-open')].every(p=>{const r=p.getBoundingClientRect();return r.left>=7&&r.top>=7&&r.right<=innerWidth-7&&r.bottom<=innerHeight-7})})()`),'popup within viewport');}
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});win=service.show();
 for(let i=0;i<250&&!await run("typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteMindMap");i++)await delay(30);
 win.setBounds({x:40,y:40,width:1100,height:780});win.show();win.focus();await delay(200);await run("setTool('text');canvas.focus()");
 stage='idle and hover';await move(800,600);const idle=await paint();assert(idle.bg[0]!=='rgba(0, 0, 0, 0)');assert.equal(+idle.opacity,1);
 const hover=await run("(()=>{const r=document.querySelector('.float-island').getBoundingClientRect();return{x:Math.round(r.left+20),y:Math.round(r.top+r.height/2)}})()");await move(hover.x,hover.y);const active=await paint();assert.equal(+active.opacity,1);assert.deepEqual(active.rect,idle.rect);assert.equal(active.glass,idle.glass);
 stage='focus and popup holds';await run("selected=new Set(['plain']);applyView();el('toolbar-font-size').focus()");await move(800,600);assert.equal(+(await paint()).opacity,1);
 await run("canvas.focus();el('property-popover').showPopover()");assert.equal(+(await paint()).opacity,1);await run("el('property-popover').hidePopover();el('toolbar-text-color').focus()");await delay(220);assert.equal(+(await paint()).opacity,1);
 await run('canvas.focus()');await delay(220);assert.equal(+(await paint()).opacity,1);
 stage='tab and grouped menus';assert.equal(await run("getComputedStyle(document.querySelector('.tab[aria-selected=true]')).borderBottomColor"),'rgba(0, 0, 0, 0)');
 await run("NoteMindMap.attach('r','c','right')");
 const content=await run('JSON.stringify(active())');
 for(const [width,height]of [[1100,780],[600,650]]){
  win.setBounds({x:40,y:40,width,height});await delay(160);
  for(const id of ['r','c','plain','rect','ellipse']){
   await run(`selected=new Set(['${id}']);NoteObjectMenu.open({clientX:innerWidth-9,clientY:innerHeight-9},allItems().find(i=>i.id==='${id}'))`);await delay(220);await bounds();
   assert.equal(+(await paint()).opacity,1);
   const labels=await run(`(()=>{const m=el('object-menu');return [...m.querySelectorAll('button')].map(b=>({label:b.textContent,nowrap:getComputedStyle(b).whiteSpace}))})()`);assert(labels.every(x=>x.nowrap==='nowrap'),JSON.stringify(labels));
   for(const index of await run("[...el('object-menu').querySelectorAll('button[aria-haspopup]')].map((_,i)=>i)")){
    await run(`el('object-menu').querySelectorAll('button[aria-haspopup]')[${index}].click()`);await delay(35);await bounds();
    assert(await run("[...document.querySelectorAll('.command-menu:popover-open')].every(m=>m.scrollWidth<=m.clientWidth+1)"),'commands fit without horizontal clipping');
   }
   if(id==='c'){assert.equal(await run("el('object-menu').querySelector('[data-mind-action=child] .command-shortcut').textContent"),'Tab');assert.equal(await run("el('object-menu').querySelector('[data-mind-action=sibling] .command-shortcut').textContent"),'Enter');}
   await run("NoteMenus.close(el('object-menu'))");
  }
 }
 stage='submenu keyboard and existing action';await run("selected=new Set(['c']);NoteObjectMenu.open({clientX:20,clientY:180},blocks.find(b=>b.id==='c'));el('object-menu').querySelector('[aria-haspopup]').focus()");
 for(const keyCode of ['ArrowRight','ArrowLeft','Escape']){win.webContents.sendInputEvent({type:'keyDown',keyCode});win.webContents.sendInputEvent({type:'keyUp',keyCode});await delay(40);}
 assert.equal(await run("el('object-menu').matches(':popover-open')"),false);
 await run("NoteObjectMenu.open({clientX:20,clientY:180},blocks.find(b=>b.id==='c'));el('object-menu').querySelector('[data-mind-action=branch]').click()");assert.deepEqual(await run('[...selected]'),['c']);assert.equal(await run("document.querySelectorAll(':popover-open').length"),0);
 assert.equal(await run('JSON.stringify(active())'),content,'presentation leaves editable objects and relationships unchanged');
 stage='fold menu and other popups';await run("NoteMindMap.collapse('r','right');document.querySelector('[data-id=r] .mind-expand').dispatchEvent(new MouseEvent('contextmenu',{clientX:innerWidth-8,clientY:innerHeight-8,bubbles:true,cancelable:true}))");await bounds();assert.equal(await run("el('mind-expand-menu').querySelectorAll('button').length"),3);await run("NoteMenus.close(el('mind-expand-menu'));NoteMindMap.expand('r','right','all')");
 for(const id of ['app-popover','canvas-popover','selection-popover','tools-popover']){await run(`el('${id}').showPopover();NoteMenus.place(el('${id}'),innerWidth-8,innerHeight-8)`);await bounds();assert(await run(`el('${id}').scrollWidth<=el('${id}').clientWidth+1`));await run(`el('${id}').hidePopover()`);}
 win.setBounds({x:40,y:40,width:1100,height:780});await run("NoteObjectMenu.open({clientX:600,clientY:200},blocks.find(b=>b.id==='c'))");await delay(220);fs.writeFileSync(path.join(output,'菜单分组.png'),(await win.webContents.capturePage()).toPNG());
 console.log('PASS: idle/hover/focus/color/popup holds; stable geometry and transparency; flat tabs; five object types at two sizes; edge-aware submenus; keyboard dismissal; existing command; data unchanged.');win.destroy();app.exit(0);
 }catch(error){console.error(stage,error);if(win&&!win.isDestroyed())fs.writeFileSync(path.join(output,'failure.png'),(await win.webContents.capturePage()).toPNG());app.exit(1);}});
