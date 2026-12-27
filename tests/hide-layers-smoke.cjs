require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output||!process.env.CANVAS_DATA_DIR)throw Error('isolated paths required');
const data=path.join(output,'hide-layers-data');fs.mkdirSync(data,{recursive:true});app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
fs.writeFileSync(path.join(data,'sticky-note.json'),JSON.stringify({version:6,activeId:'c',canvases:[{id:'c',title:'HIDE TEST',blocks:[{id:'b',x:20,y:60,width:200,text:'START',fontSize:22}],shapes:[],view:{x:0,y:0,zoom:1}}]}));
let win,stage='boot';const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check){for(let i=0;i<500;i++){if(await check())return;await delay(20);}throw Error('timed out');}
const run=code=>win.webContents.executeJavaScript(code);
function key(name){win.webContents.sendInputEvent({type:'keyDown',keyCode:name});win.webContents.sendInputEvent({type:'keyUp',keyCode:name});}
async function click(selector){
  const point=await run(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n.getBoundingClientRect();if(!r.width||!r.height)throw Error('Menu entry is not visible');return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,button:'left',clickCount:1,...point});
}
async function collapse(label,trigger){
  await run(`blocks[0].text=${JSON.stringify(label)};renderAll();changed();true`);
  await trigger();
  await until(()=>run('NoteBookmark.compact&&!NoteBookmark.recovering'));
  assert(win.isVisible(),label+' must keep bookmark window visible');
  assert.equal(JSON.parse(fs.readFileSync(path.join(data,'sticky-note.json'))).canvases[0].blocks[0].text,label);
  await run("noteApi.windowDrag('expand')");
  await until(()=>run('!NoteBookmark.compact&&!NoteBookmark.recovering'));
}
const timer=setTimeout(()=>app.exit(1),90000);
app.whenReady().then(async()=>{try{
  const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen});win=service.show();
  await until(()=>run("typeof ready!=='undefined'&&ready&&!locked&&!!NoteBookmark"));await until(()=>win.isVisible());
  stage='close';await collapse('CLOSE_PATH',async()=>{await run("el('close').click()");await run("const card=document.getElementById('guide-card');if(card&&!card.hidden)card.querySelector('button').click()");await run("el('close-bookmark').click()");});
  stage='title minus';await collapse('TITLE_MINUS_PATH',()=>run("el('hide').click()"));
  stage='menu';await collapse('MENU_PATH',async()=>{
    await click('#app-menu');await until(()=>run("el('app-popover').matches(':popover-open')"));await run("Promise.all(el('app-popover').getAnimations().map(a=>a.finished)).then(()=>true)");
    await click('[aria-controls=global-view-menu]');await until(()=>run("el('global-view-menu').matches(':popover-open')"));await run("Promise.all(el('global-view-menu').getAnimations().map(a=>a.finished)).then(()=>true)");
    assert.equal(await run("el('global-view-menu').lastElementChild.textContent"),'收纳到顶部书签');await click('#global-view-menu button:last-child');
  });
  stage='tool Escape';await run("canvas.focus();setTool('rect')");key('Escape');await until(()=>run("tool==='select'"));assert.equal(await run('NoteBookmark.compact'),false);
  // The approved idle-Esc condition excludes a visible guide. Acknowledge it first.
  await run("const guide=document.getElementById('guide-card');if(guide.getClientRects().length)guide.querySelector('button').click();true");
  stage='popover Escape';
  await run("el('app-popover').showPopover();canvas.focus()");key('Escape');await until(()=>run("!el('app-popover').matches(':popover-open')"));assert.equal(await run('NoteBookmark.compact'),false);
  stage='editor Escape';await run("const node=holders.get(blocks[0].id).querySelector('.rich-text');node.contentEditable='true';node.focus()");key('Escape');await until(()=>run("!document.activeElement.isContentEditable&&selected.has(blocks[0].id)"));assert.equal(await run('NoteBookmark.compact'),false);
  await run("canvas.focus();canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true}))");assert.equal(await run('NoteBookmark.compact'),false);
  stage='idle Escape';await collapse('ESC_PATH',async()=>{await run('selected.clear();textSelection=null;applyView();canvas.focus()');key('Escape');});
  await service.prepareExit();win.destroy();clearTimeout(timer);console.log('HIDE_LAYERS_PASS');app.exit(0);
}catch(error){console.error(stage,error.stack);clearTimeout(timer);app.exit(1);}});
