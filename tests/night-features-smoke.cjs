require('./smoke-timeout.cjs').install();
﻿const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');fs.mkdirSync(output,{recursive:true});const dir=fs.mkdtempSync(path.join(output,'night-data-'));app.setPath('userData',dir);app.disableHardwareAcceleration();
const delay=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn){for(let n=0;n<300;n++){if(await fn())return;await delay(25);}throw Error('night smoke timeout');}
let service,host;app.on('window-all-closed',()=>{});const timer=setTimeout(()=>{console.error('night smoke deadline');host?.stop();app.exit(1);},45000);
app.whenReady().then(async()=>{try{
 const {createComposer}=require('../src/desktop-tag-composer');let composer,restores=0,hostEvent;
 service=require('../src/desktop-tags').installDesktopTags({app,BrowserWindow,screen,dialog:require('electron').dialog,prepare:async()=>{},focusReturn:{capture:()=> 'fixture',restore:()=>restores++},composerFactory:async options=>composer=await createComposer(options),hostFactory:async options=>{hostEvent=options.onEvent;host=await require('../src/desktop-tag-host').startHost(options);return host;}});
 await service.openComposer();let win=composer.window;await until(()=>win.webContents.executeJavaScript("document.activeElement?.id==='tag-text'"));
 await win.webContents.executeJavaScript("document.getElementById('tag-text').value='临时便签';document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");await until(()=>win.isDestroyed());assert.equal(service.state().tags.length,0);assert.equal(restores,1);
 await service.openComposer();win=composer.window;await until(()=>win.webContents.executeJavaScript("document.activeElement?.id==='tag-text'"));
 await win.webContents.executeJavaScript("document.getElementById('tag-text').value='夜间隔离测试';document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true}))");await delay(100);assert(!win.isDestroyed());assert.equal(service.state().tags.length,0);
 await win.webContents.executeJavaScript("document.getElementById('tag-text').value='夜间隔离测试\\n第二行';document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))");assert.equal(service.state().tags.length,0);
 fs.writeFileSync(path.join(output,'composer.png'),(await win.capturePage()).toPNG());
 await win.webContents.executeJavaScript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");await until(()=>win.isDestroyed()||win.webContents.executeJavaScript("document.getElementById('skin-error').textContent!==''"));
 if(!win.isDestroyed())throw Error(await win.webContents.executeJavaScript("document.getElementById('skin-error').textContent"));
 assert.equal(restores,2);const first=service.state().tags[0];assert.equal(first.text,'夜间隔离测试\n第二行');assert.equal(first.state,'desktop');
 const second=await service.createText('第二张'),third=await service.createText('第三张');const probe=await host.command('probe');assert.equal(probe.windows.length,3);
 for(const w of probe.windows){assert(Number(w.style)&0x40000000);assert(!(Number(w.extendedStyle)&8));}
 const bounds=probe.windows.map(w=>w.bounds);for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++)assert(bounds[i].X+bounds[i].Width<=bounds[j].X||bounds[j].X+bounds[j].Width<=bounds[i].X||bounds[i].Y+bounds[i].Height<=bounds[j].Y||bounds[j].Y+bounds[j].Height<=bounds[i].Y);
 await hostEvent({eventName:'move',id:second.id,x:first.x,y:first.y,oldX:0,oldY:0,targetId:first.id});await hostEvent({eventName:'move',id:third.id,x:first.x,y:first.y,oldX:0,oldY:0,targetId:second.id});const stack=await host.command('probe');assert.equal(stack.windows.length,1);assert.equal(stack.stacks[0].detail.count,3);assert(stack.stacks[0].detail.topInset<=24);
 fs.writeFileSync(path.join(output,'native-results.json'),JSON.stringify({probe,stack},null,2));await service.stop();service=null;host=null;
 require('./interaction-fixture.cjs').install(ipcMain);const canvas=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,focusReturn:{capture:()=>null,restore(){}}});const note=canvas.autostart();await until(()=>note.isVisible());await until(()=>note.webContents.executeJavaScript("typeof ready!=='undefined'&&ready&&NoteBookmark.compact"));assert(!note.isFocused());assert(note.getBounds().width<360);canvas.show();await until(()=>note.webContents.executeJavaScript('!NoteBookmark.compact'));assert(note.getBounds().width>=360);
 console.log('NIGHT_FEATURES_PASS');clearTimeout(timer);app.exit(0);
 }catch(error){console.error(error.stack);await service?.stop();host?.stop();clearTimeout(timer);app.exit(1);}});
