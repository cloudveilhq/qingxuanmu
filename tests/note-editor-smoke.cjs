require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('ACHE_TEST_OUTPUT required');
const data=fs.mkdtempSync(path.join(output,'editor-data-'));app.setPath('userData',data);
const file=path.join(data,'sticky-note.json'),exported=path.join(data,'export.json');
const original={version:2,blocks:[{id:'original',x:25,y:30,width:150,text:'旧便签完整保留，调整宽度后会自动换行。'}],view:{x:0,y:0,zoom:1}};
fs.writeFileSync(file,JSON.stringify(original));
const delay=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn){for(let i=0;i<300;i++){if(await fn())return;await delay(20);}throw Error('Editor test timed out');}
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{let win;try{
 let openPath=exported,cancel=false;
 require('./interaction-fixture.cjs').install(ipcMain);
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,dialog:{showSaveDialog:async()=>({canceled:cancel,filePath:exported}),showOpenDialog:async()=>({canceled:cancel,filePaths:[openPath]})}});
 win=service.show();await require('./interaction-fixture.cjs').settle(win);win.webContents.on('console-message',event=>{if(event.level==='error'||event.level===2)console.error('RENDER',event.message);});const run=code=>win.webContents.executeJavaScript(code);
 await until(()=>run(`typeof ready!=='undefined'&&ready&&!locked`));await until(()=>win.isVisible());await delay(300);win.setSize(760,820);await delay(100);await until(()=>run("!NoteBookmark.transitioning&&!NoteBookmark.recovering"));
 const mouse=(type,button,p,extra={})=>win.webContents.sendInputEvent({type,button,x:Math.round(p.x),y:Math.round(p.y),clickCount:1,...extra});
 const point=async(x,y)=>run(`(()=>{const r=canvas.getBoundingClientRect();return{x:r.left+view.x+${x}*view.zoom,y:r.top+view.y+${y}*view.zoom}})()`);
 async function click(p,extra={}){mouse('mouseDown','left',p,extra);mouse('mouseUp','left',p,extra);await delay(40);}
 async function doubleClick(p){await click(p);mouse('mouseDown','left',p,{clickCount:2});mouse('mouseUp','left',p,{clickCount:2});await delay(50);}
 async function drag(from,to,button='left'){mouse('mouseDown',button,from);await delay(20);mouse('mouseMove',button,to);await delay(40);mouse('mouseUp',button,to);await delay(50);}
 const button=id=>run(`document.getElementById(${JSON.stringify(id)}).click()`);
 const selectTool=name=>run(`(document.querySelector('[data-tool="${name}"]')||document.querySelector('[data-selection="contain"]')).click()`);
 assert.equal(await run('blocks[0].text'),original.blocks[0].text);
 // A real handle drag changes width, not just the DOM's style.
 await run(`holders.get('original').querySelector('.rich-text').focus()`);
 let handle=await run(`(()=>{const r=document.querySelector('.block-resize').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await drag(handle,{x:handle.x+110,y:handle.y});assert.equal(await run('Math.round(blocks[0].width)'),260);
 // Unmodified wheel zooms around the pointer; right drag pans over editable text.
 let p=await point(75,65),before=await run(`worldPoint({clientX:${p.x},clientY:${p.y}})`);
 win.webContents.sendInputEvent({type:'mouseWheel',x:Math.round(p.x),y:Math.round(p.y),deltaY:100,deltaX:0});
 await until(()=>run('view.zoom!==1'));let after=await run(`worldPoint({clientX:${p.x},clientY:${p.y}})`);assert.ok(Math.abs(before.x-after.x)<1&&Math.abs(before.y-after.y)<1);
 const zoom=await run('view.zoom');handle=await run(`(()=>{const r=document.querySelector('.block-resize').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await drag(handle,{x:handle.x+80*zoom,y:handle.y});assert.ok(Math.abs((await run('blocks[0].width'))-340)<2);
 await run(`blocks[0].width=260;holders.get('original').style.width='260px';fit(holders.get('original').querySelector('.rich-text'));changed()`);
 const v=await run('({...view})');p=await point(75,65);await drag(p,{x:p.x+45,y:p.y+25},'right');
 assert.equal(await run('Math.round(view.x)'),Math.round(v.x+45));assert.equal(await run('blocks.length'),1);
 await run('view={x:0,y:0,zoom:1};applyView();changed()');
 // Shape tools, including point-by-point closure.
 for(const [type,a,b] of [['arrow',[320,60],[520,90]],['rect',[300,150],[450,230]],['ellipse',[490,160],[640,240]]]){await selectTool(type);await drag(await point(...a),await point(...b));}
 assert.deepEqual(await run('shapes.map(s=>s.type)'),['arrow','rect','ellipse']);
 await run(`shapes.push({id:'frame',type:'rect',x:12,y:12,width:273,height:128,fill:'none',color:'#9deaff'});renderAll();changed()`);
 assert.equal(await run('shapes[3].type'),'rect');
 // Extend the arrow with an actual endpoint handle drag.
 await run(`setTool('select');selected=new Set([shapes[0].id]);applyView()`);const end=await point(520,90);await drag(end,await point(570,110));assert.equal(await run('Math.round(shapes[0].points[1].x)'),570);
 // Marquee includes the frame and its text, then keyboard grouping moves both.
 await selectTool('select');await drag(await point(2,2),await point(294,145));assert.equal(await run('selected.size'),2);
 win.webContents.sendInputEvent({type:'keyDown',keyCode:'G',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'G',modifiers:['control']});
 await until(()=>run('!!blocks[0].groupId'));assert.equal(await run('blocks[0].groupId===shapes[3].groupId'),true);
 await run('view.y=100;applyView()');await drag(await point(180,12),await point(205,37));assert.equal(await run('Math.round(blocks[0].x)'),50);assert.equal(await run('Math.round(shapes[3].x)'),37);
 await run('flush()');const firstId=await run('activeId');
 await button('board-new');await until(()=>run('canvases.length===2&&!locked'));assert.equal(await run('blocks.length'),0);
 // Add text using the actual input route, then switch back without losing either canvas.
 await run('view.y=100;applyView()');await selectTool('text');await click(await point(30,40));assert.equal(await run('blocks.length'),0);await doubleClick(await point(30,40));win.webContents.insertText('第二张画布');await until(()=>run(`blocks[0]?.text==='第二张画布'`));
 await click(await point(420,280));assert.equal(await run('selected.size'),0);assert.equal(await run(`document.activeElement===canvas`),true);await run('flush()');assert.equal(JSON.parse(fs.readFileSync(file)).text,'第二张画布');
 await click(await point(50,60));assert.equal(await run(`(input.contentEditable!=='true')`),true);await doubleClick(await point(50,60));assert.equal(await run(`(input.contentEditable!=='true')`),false);await run('rich.select(input,blocks[0].text.length)');win.webContents.insertText('补充');await until(()=>run(`blocks[0].text==='第二张画布补充'`));assert.equal(await run('blocks.length'),1);await click(await point(420,280));assert.equal(await run(`(input.contentEditable!=='true')`),true);
 await run(`el('board-list').value=${JSON.stringify(firstId)};el('board-list').dispatchEvent(new Event('change'))`);await until(()=>run(`activeId===${JSON.stringify(firstId)}&&!locked`));assert.equal(await run('shapes.length'),4);
 await button('board-export');await until(()=>run('!locked'));assert.ok(fs.existsSync(exported));const exportedContent=JSON.parse(fs.readFileSync(exported));assert.equal(exportedContent.canvas.shapes.length,4);
 await button('board-import');await until(()=>run('canvases.length===3&&!locked'));assert.equal(await run('blocks[0].groupId===shapes[3].groupId'),true);assert.notEqual(await run('activeId'),firstId);
 cancel=true;await button('board-import');await until(()=>run('!locked'));assert.equal(await run('canvases.length'),3);cancel=false;
 const bad=path.join(data,'invalid.json');fs.writeFileSync(bad,'bad');openPath=bad;await button('board-import');await until(()=>run('!locked'));assert.equal(await run('canvases.length'),3);assert.ok(await run(`status.textContent.startsWith('操作未完成')`));
 // Ungroup, undo and redo retain usable object identities after a rerender.
 await run(`selected=new Set(allItems().filter(i=>i.groupId).map(i=>i.id));groupSelection(true)`);assert.equal(await run('blocks[0].groupId'),undefined);await button('undo');assert.ok(await run('blocks[0].groupId'));await button('redo');assert.equal(await run('blocks[0].groupId'),undefined);
 // Number entry adjusts only the font; color inputs style selected items.
 await run(`canvas.focus();textSelection=null;selected.clear();choose(blocks[0]);el('font-size').focus();el('font-size').select()`);win.webContents.insertText('36');await until(()=>run("el('font-size').value==='36'"));
 win.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});await until(()=>run('blocks[0].fontSize===36'));assert.equal(await run('Math.round(blocks[0].width)'),260);
 await run(`el('text-color').value='#ffd080';el('text-color').dispatchEvent(new Event('input'));selected.clear();choose(shapes[0]);el('line-color').value='#ff88bb';el('line-color').dispatchEvent(new Event('input'));selected.clear();choose(blocks[0]);view={x:20,y:20,zoom:1.2};applyView()`);
 assert.equal(await run('blocks[0].color'),'#ffd080');assert.equal(await run('shapes[0].color'),'#ff88bb');
 // Each of the four corners works at non-unit canvas zoom, keeping the opposite corner fixed.
 for(let corner=0;corner<4;corner++){
  const oldFont=await run('blocks[0].fontSize');const points=await run(`(()=>{const h=holders.get(blocks[0].id),r=h.getBoundingClientRect(),p=h.querySelector('[data-corner="${corner}"]').getBoundingClientRect(),from={x:p.x+p.width/2,y:p.y+p.height/2},anchor={x:${corner===1||corner===2} ? r.left:r.right,y:${corner>=2} ? r.top:r.bottom};return{from,to:{x:anchor.x+(from.x-anchor.x)*1.1,y:anchor.y+(from.y-anchor.y)*1.1},anchor}})()`);
  await drag(points.from,points.to);const newFont=await run('blocks[0].fontSize');assert.ok(newFont>oldFont*1.07&&newFont<oldFont*1.14,`corner ${corner}: ${oldFont} -> ${newFont}`);
  const anchorAfter=await run(`(()=>{const r=holders.get(blocks[0].id).getBoundingClientRect();return{x:${corner===1||corner===2} ? r.left:r.right,y:${corner>=2} ? r.top:r.bottom}})()`);assert.ok(Math.abs(anchorAfter.x-points.anchor.x)<2&&Math.abs(anchorAfter.y-points.anchor.y)<2);
 }
 await run('flush()');await service.prepareExit();const record=JSON.parse(fs.readFileSync(file));assert.equal(record.version,6);assert.equal(record.canvases.length,3);assert.deepEqual(JSON.parse(fs.readFileSync(file+'.before-multi-canvas.bak')),original);
 service.cancelExit();await until(()=>run('!locked'));await delay(300);await run('document.fonts.ready');
 fs.writeFileSync(path.join(output,'editor-preview.png'),(await win.webContents.capturePage()).toPNG());
 win.setSize(440,540);await delay(100);fs.writeFileSync(path.join(output,'editor-default-preview.png'),(await win.webContents.capturePage()).toPNG());
 win.destroy();win=service.show();await until(()=>run(`typeof ready!=='undefined'&&ready&&!locked`));assert.equal(await run('canvases.length'),3);assert.equal(await run('shapes.length'),4);assert.equal(await run('blocks[0].color'),'#ffd080');assert.equal(await run('shapes[0].color'),'#ff88bb');assert.equal(await run('blocks[0].fontSize'),record.blocks[0].fontSize);
 const result={passed:true,textWidth:true,wheelZoomAnchored:true,rightPanOverText:true,allShapes:true,polygonClosure:true,arrowEndpoint:true,marqueeGroupingAndMove:true,multiCanvas:true,exportImport:true,cancelInvalidImportPreserves:true,undoRedo:true,numericFontSize:true,fourCornerFontScaleAtZoom:true,textAndLineColors:true,appearanceReload:true,exitFlushReload:true,legacyBackup:true};
 fs.writeFileSync(path.join(output,'editor-verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));win.destroy();app.exit(0);
 }catch(error){console.error(error);if(win&&!win.isDestroyed()){fs.writeFileSync(path.join(output,'editor-failure.png'),(await win.webContents.capturePage()).toPNG());}app.exit(1);}
});
