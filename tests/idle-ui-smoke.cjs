require('./smoke-timeout.cjs').install();
// Regression for selectionchange/property refresh feedback; isolated synthetic data only.
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('Isolated output required');fs.mkdirSync(output,{recursive:true});
const data=fs.mkdtempSync(path.join(output,'idle-ui-'));app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
const ui=require('../src/note-ui-state').defaults();ui.textMode='split';ui.activeTool='text';ui.split.zh.font='Segoe UI';ui.split.en.font='Consolas';
fs.writeFileSync(path.join(data,'note-ui.json'),JSON.stringify(ui));
fs.writeFileSync(path.join(data,'sticky-note.json'),JSON.stringify({version:6,activeId:'a',canvases:[{id:'a',title:'闲置回归',blocks:[{id:'t',x:50,y:50,width:250,text:'粗体普通',runs:[{text:'粗体',bold:true},{text:'普通'}]}],shapes:[],view:{x:0,y:0,zoom:1}}]}));
let win,stage='startup';const delay=ms=>new Promise(r=>setTimeout(r,ms)),run=s=>win.webContents.executeJavaScript(s);
async function until(check){for(let i=0;i<200;i++){if(await check())return;await delay(20);}throw Error(stage+' timeout');}
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});win=service.show();await until(()=>run(`typeof ready!=='undefined'&&ready&&!locked&&!!window.NoteUI`));
 await run('document.fonts.ready.then(()=>true)');await delay(150);const before=await run('snapshot()');
 await run(`(()=>{window.idleRefreshes=0;const update=updateControls;updateControls=function(){idleRefreshes++;return update();};window.fontValueWrites=[];const field=el('font-zh'),native=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');Object.defineProperty(field,'value',{configurable:true,get(){return native.get.call(this);},set(v){fontValueWrites.push(String(v));native.set.call(this,v);}});})()`);
 stage='font defaults stay stable';
 await run(`canvas.focus();selected.clear();for(let i=0;i<20;i++)updateControls();null`);await delay(100);
 assert.equal(await run(`el('font-zh').value`),'Segoe UI');assert.equal(await run(`el('font-en').value`),'Consolas');
 assert.deepEqual(await run('fontValueWrites'),[],'unchanged defaults do not rewrite the input or alternate with canvas fonts');
 stage='toolbar selection events do not refresh canvas';
 await run(`idleRefreshes=0;for(let i=0;i<20;i++){el('font-zh').dispatchEvent(new Event('selectionchange',{bubbles:true}));document.dispatchEvent(new Event('selectionchange'));}null`);await delay(250);
 assert.equal(await run('idleRefreshes'),0,'UI/non-editor selection events must not restart property updates');
 stage='genuine rich text selection still updates properties';
 await run(`selected=new Set(['t']);input=holders.get('t').querySelector('.rich-text');input.contentEditable='true';holders.get('t').classList.add('editing');input.focus();applyView();rich.select(input,0,2);null`);
 await until(()=>run(`textSelection?.start===0&&textSelection?.end===2&&el('text-bold').getAttribute('aria-pressed')==='true'`));
 stage='identical logical range does not refresh again';
 await run(`idleRefreshes=0;for(let i=0;i<20;i++)document.dispatchEvent(new Event('selectionchange'));null`);await delay(250);
 assert.equal(await run('idleRefreshes'),0);
 stage='new range and backward selection';
 await run(`rich.select(input,2,4);null`);await until(()=>run(`textSelection?.start===2&&textSelection?.end===4&&el('text-bold').getAttribute('aria-pressed')==='false'`));
 await run(`rich.select(input,0,2,true);null`);await until(()=>run(`textSelection?.backward&&el('text-bold').getAttribute('aria-pressed')==='true'`));
 stage='toolbar focus preserves selection';
 await run(`el('font-zh').focus();null`);await delay(100);assert.equal(await run('textSelection.backward'),true);
 await run(`canvas.focus();null`);await run('document.fonts.ready.then(()=>true)');await delay(150);const start=await run('idleRefreshes');await delay(1200);assert.equal(await run('idleRefreshes'),start,'idle state must settle without recurrent property refreshes');
 assert.equal(await run('snapshot()'),before,'selection/idle checks leave canvas content unchanged');
 fs.writeFileSync(path.join(output,'idle-ui-verification.json'),JSON.stringify({passed:true,fontDefaultsStable:true,toolbarSelectionIgnored:true,identicalRangeIgnored:true,genuineForwardAndBackwardSelections:true,toolbarSelectionPreserved:true,idleSettled:true,canvasUnchanged:true},null,2));
 await service.prepareExit();win.destroy();console.log('IDLE_UI_PASS');app.exit(0);
 }catch(e){console.error(stage,e);app.exit(1);}});
