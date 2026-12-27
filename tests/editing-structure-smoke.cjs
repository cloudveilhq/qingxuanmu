require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');
const dir=fs.mkdtempSync(path.join(output,'editing-structure-'));app.setPath('userData',dir);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
const fixture={version:6,activeId:'c',canvases:[{id:'c',title:'画布1',blocks:[{id:'root',x:40,y:70,width:140,text:'中心',fontSize:22},{id:'child',x:240,y:70,width:140,text:'分支',fontSize:22},{id:'plain',x:40,y:280,width:140,text:'普通',fontSize:22},{id:'edge',x:300,y:70,width:120,text:'靠边',fontSize:22}],shapes:[],mindMaps:[{id:'m',rootId:'root',layout:'right',lineStyle:'curve',nodes:[{id:'root',parentId:null},{id:'child',parentId:'root',direction:'right',directionMode:'inherited'},{id:'edge',parentId:'root',direction:'right',directionMode:'inherited'}]}],view:{x:0,y:0,zoom:1}}]};
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify(fixture));
let win,stage='boot';const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),timer=setTimeout(()=>app.exit(1),70000);
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});
 win=service.show();const run=code=>win.webContents.executeJavaScript(code);
 async function until(check){for(let i=0;i<300;i++){if(await check())return;await sleep(20);}throw Error(stage+' timeout');}
 async function chord(id,modifier,key){
  return run(`(()=>{ShortcutModel.resetModifiers();if(${JSON.stringify(modifier)})ShortcutModel.observe({type:'keydown',code:${JSON.stringify(modifier)},key:${JSON.stringify(modifier.startsWith('Shift')?'Shift':'Alt')}});const node=holders.get(${JSON.stringify(id)}).querySelector('.rich-text');node.contentEditable='true';holders.get(${JSON.stringify(id)}).classList.add('editing');node.focus();const before=blocks.length;const event=new KeyboardEvent('keydown',{key:${JSON.stringify(key)},code:${JSON.stringify(key==='Tab'?'Tab':'Enter')},bubbles:true,cancelable:true,shiftKey:${modifier.startsWith('Shift')},altKey:${modifier.startsWith('Alt')}});node.dispatchEvent(event);return{before,after:blocks.length,text:blocks.find(b=>b.id===${JSON.stringify(id)}).text,active:document.activeElement.closest('.text-block')?.dataset.id||'',editing:document.activeElement.isContentEditable===true};})()`);
 }
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked&&!!NoteMindMap"));win.setBounds({x:20,y:20,width:440,height:540});await sleep(200);
 stage='child from edited node';const child=await chord('child','ShiftLeft','Tab');
 assert.equal(child.text,'分支');assert.equal(child.after,child.before+1);assert.notEqual(child.active,'child');assert.equal(child.editing,true);
 assert.equal(await run("NoteMindMap.member(document.activeElement.closest('.text-block').dataset.id).node.parentId"),'child');
 stage='undo child';await run("restoreHistory('undo')");assert.equal(await run('blocks.length'),4);
 stage='sibling';const sibling=await chord('child','AltRight','Enter');
 assert.equal(sibling.after,sibling.before+1);assert.equal(sibling.editing,true);
 assert.equal(await run("NoteMindMap.member(document.activeElement.closest('.text-block').dataset.id).node.parentId"),'root');
 await run("restoreHistory('undo')");
 stage='center sibling ignored';const center=await chord('root','AltRight','Enter');
 assert.equal(center.after,center.before);assert.equal(center.text,'中心');
 stage='plain text becomes map';const plain=await chord('plain','ShiftLeft','Tab');
 assert.equal(plain.text,'普通');assert.equal(plain.after,plain.before+1);
 assert.equal(await run("NoteMindMap.member('plain').map.rootId"),'plain');
 assert.equal(await run("NoteMindMap.member(document.activeElement.closest('.text-block').dataset.id).node.parentId"),'plain');
 await run("restoreHistory('undo')");
 stage='plain sibling ignored';const plainSibling=await chord('plain','AltRight','Enter');
 assert.equal(plainSibling.after,plainSibling.before);assert.equal(plainSibling.text,'普通');
 stage='other side does nothing';const rightShift=await chord('child','ShiftRight','Tab');
 assert.equal(rightShift.after,rightShift.before);assert.equal(rightShift.text,'分支');
 const leftAlt=await chord('child','AltLeft','Enter');
 assert.equal(leftAlt.after,leftAlt.before);assert.equal(leftAlt.text,'分支');
 stage='repeat and composition';const repeat=await run(`(()=>{ShortcutModel.resetModifiers();ShortcutModel.observe({type:'keydown',code:'ShiftLeft',key:'Shift'});const node=holders.get('child').querySelector('.rich-text');node.contentEditable='true';node.focus();const before=blocks.length;node.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',code:'Tab',shiftKey:true,repeat:true,bubbles:true,cancelable:true}));node.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',code:'Tab',shiftKey:true,isComposing:true,bubbles:true,cancelable:true}));return blocks.length-before;})()`);
 assert.equal(repeat,0);
 stage='new node stays visible';win.setBounds({x:20,y:20,width:440,height:540});await sleep(100);await chord('edge','ShiftLeft','Tab');
 const visible=await run(`(()=>{const id=document.activeElement.closest('.text-block').dataset.id,node=holders.get(id).getBoundingClientRect(),frame=canvas.getBoundingClientRect();return node.left>=frame.left-1&&node.right<=frame.right+1&&node.top>=frame.top-1&&node.bottom<=frame.bottom+1;})()`);
 assert.equal(visible,true);
 await service.prepareExit();win.destroy();clearTimeout(timer);console.log('EDITING_STRUCTURE_PASS');app.exit(0);
}catch(error){console.error(stage,error.stack);clearTimeout(timer);app.exit(1);}});
