require('./smoke-timeout.cjs').install();
// UI-only check: empty isolated canvas; no text editing or shape operations.
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('Isolated output required');
const data=fs.mkdtempSync(path.join(output,'property-controls-'));
app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
const file=path.join(data,'sticky-note.json');
const original=JSON.stringify({version:4,activeId:'one',canvases:[{id:'one',title:'界面检查',blocks:[{id:'t',text:'界面文字',x:80,y:80,width:140,fontSize:18}],shapes:[],view:{x:0,y:0,zoom:1}}]});
fs.writeFileSync(file,original);
let win;const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const run=code=>win.webContents.executeJavaScript(code);
async function ready(){for(let i=0;i<200;i++){if(await run("typeof ready!=='undefined'&&ready&&!locked"))return;await delay(25);}throw Error('UI startup timed out');}
async function click(selector){const p=await run(`(()=>{const r=([...document.querySelectorAll(${JSON.stringify(selector)})].find(n=>n.getClientRects().length&&el('property-popover')?.matches(':popover-open')&&el('property-popover').contains(n))||[...document.querySelectorAll(${JSON.stringify(selector)})].find(n=>n.getClientRects().length)).getBoundingClientRect();if(!r.width||!r.height)throw Error('Hidden control');return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,button:'left',clickCount:1,...p});await delay(70);}
app.whenReady().then(async()=>{try{
  const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[{family:'Arial'},{family:'Microsoft YaHei'}]});
  win=service.show();await ready();await run("setTool('text')");
  for(const [width,height] of [[360,420],[1200,780],[800,650],[440,540]]){
    win.setBounds({x:40,y:40,width,height});win.show();win.focus();await delay(250);
    if(width<=420){assert.equal(await run("el('properties').getClientRects().length"),0);assert(await run("el('hide').getClientRects().length>0"));continue;}
    for(const mode of ['unified','split']){
      await run(`NoteUI.setMode('${mode}');selected=new Set(['t']);applyView();NoteUI.settlePropertySheet()`);
      const compact=await run("el('properties').classList.contains('compact')");
      if(width<=700)assert.equal(await run("el('toolbar-font-unified').getBoundingClientRect().width"),0);
      if(width===1200)assert(!compact);
      assert(await run("el('property-popover').contains(el('font-unified'))"),'sheet fields remain fixed');
      assert(await run("(()=>{const p=el('properties').getBoundingClientRect();return (innerWidth<=700?['toolbar-text-bold']:['toolbar-text-bold','toolbar-text-italic','toolbar-text-underline']).every(id=>{const r=el(id).getBoundingClientRect();return r.width>0&&r.left>=p.left&&r.right<=p.right})})()"));
      await click('#properties-more');
      assert(await run("el('property-popover').matches(':popover-open')"));
      assert(await run("(()=>{const n=el(NoteUI.mode==='split'?'font-en':'font-unified');n.focus();return n.getBoundingClientRect().width>0&&document.activeElement===n})()"));
      await click('#properties-done');assert.equal(await run('tool'),'text');
      assert.equal(await run("el('property-popover').matches(':popover-open')"),false);
    }
    fs.writeFileSync(path.join(output,`property-controls-${width}.png`),(await win.webContents.capturePage()).toPNG());
  }
  await click('#properties-more');await click('[data-text-mode="unified"]');assert.equal(await run("el('property-popover').querySelector('h3').firstChild.textContent"),'统一文字设置');assert.equal(await run('tool'),'text');await click('[data-text-mode="split"]');assert.equal(await run("el('property-popover').querySelector('h3').firstChild.textContent"),'中英分别设置');await run("el('properties-done').focus()");win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await delay(70);
  assert.equal(await run("el('property-popover').matches(':popover-open')"),false);assert.equal(await run('tool'),'text');
  await click('#properties-more');await click('#canvas');assert.equal(await run('tool'),'text');assert.equal(await run('blocks.length+shapes.length'),1);
  await service.prepareExit();win.destroy();win=service.show();await ready();assert.equal(await run('tool'),'text');
  assert.equal(fs.readFileSync(file,'utf8'),original,'UI changes leave isolated canvas untouched');
  console.log('PASS: four widths, both modes, visible controls, named settings, Done/Escape/outside dismissal, current tool restoration. No text/shape tests.');
  win.destroy();app.exit(0);
}catch(error){console.error(error.stack);app.exit(1);}});
