require('./smoke-timeout.cjs').install();
// Production renderer and settings, with synthetic data in an isolated directory.
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.env.ACHE_TEST_OUTPUT;if(!out)throw Error('Isolated output required');
const dir=fs.mkdtempSync(path.join(out,'disclosure-'));process.env.CANVAS_DATA_DIR=dir;process.env.CANVAS_DISABLE_STARTUP='1';process.env.CANVAS_DISABLE_DESKTOP_WAKE='1';
fs.writeFileSync(path.join(dir,'note-guide.json'),JSON.stringify({seen:{},skipAll:true}));
fs.writeFileSync(path.join(dir,'note-bookmark-skin.json'),JSON.stringify({version:1,skinId:'cyber-origami',motionEnabled:false,audio:{enabled:false,volume:.23,hoverEnabled:false}}));
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:6,activeId:'c',canvases:[{id:'c',title:'隔离画布',blocks:[{id:'t',x:35,y:140,width:140,text:'合成测试文字'},{id:'u',x:180,y:220,width:100,text:'第二段'}],shapes:[{id:'r',type:'rect',x:50,y:260,width:100,height:60,color:'#9deaff'}],view:{x:0,y:0,zoom:1}}]}));
app.disableHardwareAcceleration();require('../src/main');
let win,settings,stage='startup';const wait=ms=>new Promise(r=>setTimeout(r,ms)),run=s=>win.webContents.executeJavaScript(s);
async function until(fn){for(let i=0;i<300;i++){if(await fn())return;await wait(20);}throw Error(stage+' timed out');}
const timer=setTimeout(()=>app.exit(1),90000);
app.whenReady().then(async()=>{try{
 await until(()=>{win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return win;});
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked"));await run('document.fonts.ready');
 const visible=`n=>!!(n.getBoundingClientRect().width&&n.getBoundingClientRect().height)`;
 stage='defaults';assert.equal(await run('selectionMode'),'touch');assert.equal(await run("el('status').parentElement.hidden"),true);
 stage='restored opacity';await run("el('opacity-entry').click()");assert(await run("NoteOpacity.open&&el('canvas-opacity-cap').getBoundingClientRect().width>0"));assert.equal(await run('NoteOpacity.value'),.22);
 assert(await run("(()=>{const color=getComputedStyle(canvas).backgroundColor;return color.includes('0.22')})()"),'actual canvas alpha');await run('NoteOpacity.close()');
 assert.equal(await run('NoteBookmarkSkins.ready.then(()=>NoteBookmarkSkins.current.id)'),'origami-crane');
 for(const width of [360,440,800,1200]){
  stage='layout '+width;win.setSize(width,width===360?420:700);win.show();await wait(180);
  assert.deepEqual(await run(`[...document.querySelectorAll('.window-actions button')].filter(${visible}).map(n=>n.id)`),['hide']);
  assert.deepEqual(await run(`[...document.querySelectorAll('.main-toolbar button')].filter(${visible}).map(n=>n.id)`),['app-menu','','mindmap-create','draw-menu','opacity-entry']);
  assert(await run(`(()=>{const brand=document.querySelector('.brand'),logo=brand.querySelector('img'),name=brand.querySelector('.brand-name'),a=brand.getBoundingClientRect(),b=el('canvas-menu').getBoundingClientRect(),h=el('hide').getBoundingClientRect();return getComputedStyle(brand).display!=='none'&&getComputedStyle(brand).flexWrap==='nowrap'&&logo.getBoundingClientRect().width>0&&(innerWidth>420||getComputedStyle(name).display==='none')&&a.right<=b.left&&b.width>0&&b.right<h.left&&h.right<=innerWidth&&a.top<=b.top&&a.bottom>=b.bottom;})()`),'brand, canvas menu and collapse fit one title row');
  for(const ids of [[],['t'],['r'],['t','u']]){
   await run(`selected=new Set(${JSON.stringify(ids)});applyView()`);await wait(50);
   assert.equal(await run("el('properties').hidden"),!ids.length);
   if(ids.length)assert(await run(`(()=>{const p=el('properties').getBoundingClientRect();return p.width>0&&p.left>=0&&p.right<=innerWidth&&p.top>=document.querySelector('.main-toolbar').getBoundingClientRect().bottom&&p.bottom<=innerHeight})()`),'floating property bounds');
   if(ids[0]==='t')assert(await run(`['toolbar-font-size','toolbar-text-color','toolbar-text-bold','toolbar-text-italic','toolbar-text-underline'].every(id=>el(id).getBoundingClientRect().width>0)`),'all common text controls');
   if(ids.length===2){assert.equal(await run("el('multi-properties').getBoundingClientRect().width"),0);await run("el('properties-more').click()");await wait(80);assert(await run("el('property-popover').contains(el('multi-properties'))&&el('key-object').getBoundingClientRect().width>0"));await run("el('property-popover').hidePopover();NoteUI.settlePropertySheet()");}
  }
  assert(await run(`document.querySelector('.main-toolbar').scrollWidth<=document.querySelector('.main-toolbar').clientWidth`),'toolbar fits');
  assert(await run(`(()=>{const hint=el('hint');hint.hidden=false;const h=hint.getBoundingClientRect(),bar=document.querySelector('.main-toolbar').getBoundingClientRect();hint.hidden=true;return !h.height||h.top>=bar.bottom;})()`),'empty hint clears the toolbar');
  fs.writeFileSync(path.join(out,'disclosure-'+width+'.png'),(await win.webContents.capturePage()).toPNG());
 }
 stage='title management';await run("el('canvas-menu').click()");assert(await run("el('canvas-popover').textContent.includes('新建画布')&&el('canvas-popover').textContent.includes('关闭当前画布')"));await run("el('canvas-popover').hidePopover()");
 stage='drawing disclosure';await run("el('draw-menu').click()");assert.equal(await run("el('draw-popover').querySelector('[data-tool=ellipse]').getBoundingClientRect().width"),0);await run("el('draw-popover').querySelector('details').open=true");assert(await run("el('draw-popover').querySelector('[data-tool=ellipse]').getBoundingClientRect().width>0"));await run("el('draw-popover').hidePopover()");
 stage='mind map direct entry';await run("selected=new Set(['t']);applyView();el('mindmap-create').click()");assert(await run("!!NoteMindMap.member('t')"));await run("selected.clear();applyView();el('mindmap-create').click()");assert.equal(await run('active().mindMaps.length'),2);
 stage='settings';await run('noteApi.settings()');await until(()=>{settings=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/settings.html'));return settings;});
 const sr=s=>settings.webContents.executeJavaScript(s);await until(()=>sr("!document.getElementById('startup-status').textContent.includes('正在读取')"));
 await sr("document.getElementById('bookmark-tab').click()");await until(()=>sr("document.getElementById('bookmark-current-skin').textContent.includes('折纸鹤')"));assert(await sr("document.getElementById('bookmark-skin-grid').hidden"));
 await sr("document.getElementById('unit-tab').click()");assert.equal(await sr("document.getElementById('experimental-settings').open"),false);
 await sr("document.getElementById('show-statusbar').click()");await until(()=>run('NoteUI.getState().showStatusBar'));assert.equal(await run("el('status').parentElement.hidden"),false);
 await sr("document.getElementById('selection-choice').value='contain';document.getElementById('selection-choice').dispatchEvent(new Event('change'))");await until(()=>run("selectionMode==='contain'"));
 await sr("document.getElementById('show-statusbar').click()");await until(()=>run('!NoteUI.getState().showStatusBar'));
 stage='error notice';await run("status.textContent='合成错误提示：保存失败'");await wait(40);assert.equal(await run("el('status').parentElement.hidden"),false);
 await run("status.textContent='已保存'");await wait(40);assert.equal(await run("el('status').parentElement.hidden"),true);
 await run('NoteUI.flush()');assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'note-ui.json'))).selectionMode,'contain');
 fs.writeFileSync(path.join(out,'disclosure-results.json'),JSON.stringify({passed:true,widths:[360,440,800,1200],productionDataAccess:false},null,2));
 clearTimeout(timer);console.log('DISCLOSURE_PASS');app.quit();
}catch(e){console.error(stage,e.stack);if(win)fs.writeFileSync(path.join(out,'disclosure-failure.png'),(await win.webContents.capturePage()).toPNG());clearTimeout(timer);app.exit(1);}});
