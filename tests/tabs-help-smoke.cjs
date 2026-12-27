require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');
const dir=fs.mkdtempSync(path.join(output,'tabs-help-'));app.setPath('userData',dir);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
process.env.CANVAS_DISABLE_DESKTOP_WAKE='1';process.env.CANVAS_DISABLE_STARTUP='1';
const board=(id,title,text)=>({id,title,blocks:text?[{id:id+'-t',x:30,y:40,width:120,text}]:[],shapes:[],view:{x:0,y:0,zoom:1}});
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:6,activeId:'a',canvases:[board('a','画布1','甲'),board('b','画布2',''),board('c','画布3','乙')]}));
let win,stage='boot';const sleep=ms=>new Promise(r=>setTimeout(r,ms)),timer=setTimeout(()=>app.exit(1),90000);
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});
 win=service.show();const run=code=>win.webContents.executeJavaScript(code);
 async function until(check){for(let i=0;i<300;i++){if(await check())return;await sleep(20);}throw Error(stage+' timeout');}
 async function size(w,h){win.setBounds({x:20,y:20,width:w,height:h});await sleep(280);}
 async function shot(name){fs.writeFileSync(path.join(output,name+'.png'),(await win.webContents.capturePage()).toPNG());}
 async function click(selector){const point=await run(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});const rect=node?.getBoundingClientRect();if(!node||node.disabled||!rect?.width||!rect.height)throw Error('unavailable '+${JSON.stringify(selector)});return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)};})()`);for(const type of ['mouseMove','mouseDown','mouseUp'])win.webContents.sendInputEvent({type,button:'left',clickCount:1,...point});await sleep(80);}
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteUI"));
 stage='wide tabs';await size(1000,700);
 const wide=await run(`(()=>{const tabs=[...document.querySelectorAll('#tabs .tab')];return {visible:tabs.filter(tab=>tab.getClientRects().length).length,single:document.body.classList.contains('tabs-single')};})()`);
 assert.equal(wide.single,false);assert.equal(wide.visible,3);
 await shot('标签-1000x700');
 stage='hidden close is not hit';
 win.webContents.sendInputEvent({type:'mouseMove',x:40,y:500});await sleep(40);
 const hiddenClose=await run(`(()=>{const tab=[...document.querySelectorAll('#tabs .tab')].find(item=>item.getAttribute('aria-selected')!=='true');const button=tab.querySelector('.tab-close');const style=getComputedStyle(button);const rect=button.getBoundingClientRect();const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);const hit=document.elementFromPoint(x,y);hit?.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y}));return {id:tab.dataset.id,close:hit===button||!!hit?.closest?.('.tab-close'),pointer:style.pointerEvents,visibility:style.visibility};})()`);
 assert.equal(hiddenClose.close,false);
 assert.equal(hiddenClose.pointer,'none');
 assert.equal(hiddenClose.visibility,'hidden');
 assert.equal(await run(`NoteUI.getState().openIds.includes(${JSON.stringify(hiddenClose.id)})`),true);
 stage='delete does not close';
 const beforeDelete=await run('NoteUI.getState().openIds.join(",")');
 await run(`(()=>{const tab=document.querySelector('#tabs [aria-selected=true]');tab.focus();tab.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}));})()`);
 await sleep(40);assert.equal(await run('NoteUI.getState().openIds.join(",")'),beforeDelete);
 await run("useCanvas('a')");await until(()=>run("activeId==='a'&&!locked"));
 stage='narrow single tab';
 for(const [w,h,file] of [[440,540,'标签-440x540'],[360,420,'标签-360x420']]){
  await size(w,h);
  const narrow=await run(`(()=>{const tabs=[...document.querySelectorAll('#tabs .tab')],visible=tabs.filter(tab=>tab.getClientRects().length),close=document.querySelector('#tabs [aria-selected=true] .tab-close').getBoundingClientRect(),menu=document.getElementById('canvas-menu').getBoundingClientRect();return {single:document.body.classList.contains('tabs-single'),visible:visible.length,selected:visible.filter(tab=>tab.getAttribute('aria-selected')==='true').length,closeWidth:close.width,closeHeight:close.height,menu:menu.width>0};})()`);
  if(w===360){assert.equal(narrow.visible,1);assert.equal(narrow.closeWidth,0);assert.equal(narrow.menu,true);await shot(file);continue;}assert.equal(narrow.single,true,String(w));assert.equal(narrow.visible,1,String(w));assert.equal(narrow.selected,1,String(w));assert.equal(narrow.menu,true,String(w));
  assert.ok(narrow.closeWidth>=24&&narrow.closeHeight>=24,JSON.stringify(narrow));
  await shot(file);
 }
 stage='open list switches';await size(440,540);await click('#canvas-menu');
 await sleep(200);
 const listed=await run(`(()=>{const buttons=[...document.querySelectorAll('#canvas-popover button')];return {open:document.getElementById('canvas-popover').matches(':popover-open'),titles:buttons.map(button=>button.title),checked:buttons.filter(button=>button.getAttribute('aria-checked')==='true').map(button=>button.title),heights:buttons.map(button=>button.offsetHeight),borders:buttons.slice(0,-1).map(button=>getComputedStyle(button).borderBottomWidth)};})()`);
 assert.equal(listed.open,true);assert.deepEqual(listed.titles.sort(),['画布1','画布2','画布3']);assert.deepEqual(listed.checked,['画布1']);
 assert.ok(listed.heights.every(height=>height>=40),JSON.stringify(listed.heights));assert.ok(listed.borders.every(width=>parseFloat(width)>=1),JSON.stringify(listed.borders));
 await click('#canvas-popover button[title="画布3"]');await until(()=>run("activeId==='c'&&!locked"));
 await size(440,540);stage='reopen menu excludes open canvases';await run("NoteUI.closeTab('c')");await until(()=>run('!locked'));
 await click('#canvas-menu');
 assert.equal(await run(`[...document.querySelectorAll('#canvas-popover button')].some(button=>button.title==='画布3')`),false);
 await run("document.getElementById('canvas-popover').hidePopover()");
 await click('#app-menu');await click('[aria-controls=global-board-menu]');await click('#board-reopen');
 const reopen=await run(`(()=>{const buttons=[...document.querySelectorAll('#canvas-popover button')];return {titles:buttons.map(button=>button.title),openMixed:buttons.some(button=>NoteUI.getState().openIds.includes(button.title)&&false)};})()`);
 assert.deepEqual(reopen.titles,['画布3']);
 await run("document.getElementById('canvas-popover').hidePopover()");
 stage='undo blank and content';
 assert.equal(await run("canvases.some(c=>c.id==='c')"),true);
 assert.match(await run("document.getElementById('status').textContent"),/已关闭 画布3 · 撤销/);
 await click('#tab-undo');await until(()=>run("activeId==='c'&&NoteUI.getState().openIds.includes('c')&&!locked"));
 await run("NoteUI.closeTab('b')");await until(()=>run('!locked'));
 assert.equal(await run("canvases.some(c=>c.id==='b')"),true);
 assert.match(await run("document.getElementById('status').textContent"),/已关闭 画布2 · /);
 await click('#tab-undo');await until(()=>run("NoteUI.getState().openIds.includes('b')&&!locked"));
 await run("NoteUI.closeTab('b')");await until(()=>run('!locked'));
 await run(`new Promise(r=>setTimeout(r, NoteUI.closeUndoMs+900))`);
 await until(()=>run("!canvases.some(c=>c.id==='b')"));
 stage='help layout';
 for(const [w,h,file] of [[440,540,'帮助-440x540'],[800,650,'帮助-800x650'],[1000,700,'帮助-1000x700']]){
  await size(w,h);await click('#app-menu');await click('#global-help');
  await until(()=>run("document.querySelector('.global-help').open"));
  const layout=await run(`(()=>{const dialog=document.querySelector('.global-help'),body=dialog.querySelector('.help-body'),actions=dialog.querySelector('.help-actions'),replay=dialog.querySelector('[data-help=replay]'),box=dialog.getBoundingClientRect(),actionBox=actions.getBoundingClientRect();body.scrollTop=body.scrollHeight;const target=dialog.querySelector('#help-s8');dialog.querySelector('a[href="#help-s8"]').click();return {left:box.left,right:innerWidth-box.right,overflow:replay.scrollWidth>replay.clientWidth+1,actionsAtBottom:Math.abs(actionBox.bottom-box.bottom)<3,scrolled:body.scrollTop>20,jumped:target.getBoundingClientRect().top<dialog.getBoundingClientRect().top+dialog.clientHeight};})()`);
  assert.ok(layout.left>=8&&layout.right>=8,JSON.stringify(layout));
  assert.equal(layout.overflow,false,file);
  assert.equal(layout.actionsAtBottom,true,file);
  assert.equal(layout.scrolled,true,file);
  assert.equal(layout.jumped,true,file);
  await shot(file);
  if(w===440){await click('.global-help .help-dismiss');await until(()=>run("!document.querySelector('.global-help').open"));await click('#app-menu');await click('#global-help');await until(()=>run("document.querySelector('.global-help').open"));win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await sleep(120);assert.equal(await run("document.querySelector('.global-help').open"),false);assert.equal(win.isVisible(),true);}
  else await run("document.querySelector('.global-help').close()");
 }
 await service.prepareExit();win.destroy();clearTimeout(timer);console.log('TABS_HELP_PASS');app.exit(0);
}catch(error){console.error(stage,error.stack);try{if(win&&!win.isDestroyed())fs.writeFileSync(path.join(output,'tabs-help-failure.png'),(await win.webContents.capturePage()).toPNG());}catch{}clearTimeout(timer);app.exit(1);}});
