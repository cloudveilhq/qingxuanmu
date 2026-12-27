require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');fs.mkdirSync(output,{recursive:true});app.setPath('userData',fs.mkdtempSync(path.join(output,'quick-data-')));
const delay=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn){for(let i=0;i<400;i++){if(await fn())return;await delay(25);}throw Error('quick note timeout');}
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{try{
 require('./interaction-fixture.cjs').install(ipcMain);let captures=0,returns=0;
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,focusReturn:{capture(){captures++;return 'fixture';},restore(value){assert.equal(value,'fixture');returns++;}}});
 const win=service.show(),run=code=>win.webContents.executeJavaScript(code);await require('./interaction-fixture.cjs').settle(win);await until(()=>run('ready&&!locked'));
 await run('saveAndHide()');await until(()=>run('NoteBookmark.compact'));
 service.shortcutToggle();await until(()=>run('quickNoteActive&&document.activeElement===input&&input.isContentEditable'));
 const id=await run('quickNoteLastId');await run('beginQuickNote()');assert.equal(await run('quickNoteLastId'),id);assert.equal(captures,1);
 await run("input.textContent='速记中文 Hello';input.dispatchEvent(new Event('input',{bubbles:true}))");
 await require('./interaction-fixture.cjs').focus(win);await require('./interaction-fixture.cjs').key(win,'Escape');await until(()=>returns===1);assert(await run('NoteBookmark.compact'));
 service.shortcutToggle();await until(()=>run('quickNoteActive&&document.activeElement===input'));assert.notEqual(await run('quickNoteLastId'),id);
 await run("input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));input.textContent='输入中的中文'");service.shortcutToggle();await delay(150);assert.equal(await run('NoteBookmark.compact'),false);
 await run("input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true}));input.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'输入中的中文'}))");assert.equal(await run('NoteBookmark.compact'),false);
 service.shortcutToggle();await until(()=>returns===2);
 service.shortcutToggle();await until(()=>run('quickNoteActive'));win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await until(()=>returns===3);
 const saved=JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'sticky-note.json')));assert.equal(saved.canvases.flatMap(c=>c.blocks).filter(b=>b.text.trim()).length,2);assert(!saved.canvases.flatMap(c=>c.blocks).some(b=>!b.text.trim()));
 service.show();await until(()=>run('!NoteBookmark.compact&&!quickNoteActive&&!NoteBookmark.recovering'));await run("holders.get(blocks[0].id).dispatchEvent(new MouseEvent('dblclick',{button:0,bubbles:true}));");await require('./interaction-fixture.cjs').focus(win);await require('./interaction-fixture.cjs').key(win,'Escape');assert.equal(await run('NoteBookmark.compact'),false);assert.equal(returns,3);console.log('QUICK_NOTE_PASS');app.quit();
 }catch(error){console.error(error);app.exit(1);}});
