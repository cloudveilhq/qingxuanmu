require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');
const dir=fs.mkdtempSync(path.join(output,'right-click-'));app.setPath('userData',dir);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:6,activeId:'c',canvases:[{id:'c',title:'右键规则',blocks:[{id:'t',x:40,y:80,width:160,text:'对象文字',fontSize:22}],shapes:[{id:'r',type:'rect',x:280,y:80,width:120,height:70,color:'#9deaff',strokeWidth:2,fill:'none'}],view:{x:0,y:0,zoom:1}}]}));
let win,stage='boot';const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),timer=setTimeout(()=>app.exit(1),60000);
app.whenReady().then(async()=>{try{
 ipcMain.handle('note-guide',()=>({seen:{s1:true,s2:true,t1:true,t2:true},skipAll:true}));
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});
 win=service.show();const run=code=>win.webContents.executeJavaScript(code);
 async function until(check){for(let i=0;i<300;i++){if(await check())return;await sleep(20);}throw Error(stage+' timeout');}
 const point=selector=>run(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n.getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
 async function click(selector,button){const p=await point(selector);win.webContents.sendInputEvent({type:'mouseDown',button,clickCount:1,...p});win.webContents.sendInputEvent({type:'mouseUp',button,clickCount:1,...p});await sleep(80);}
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked"));win.setBounds({x:40,y:40,width:900,height:700});await sleep(200);
 stage='blank drawing tap';await run("setTool('rect');selected.clear();applyView()");const blank=await run("(()=>{const r=canvas.getBoundingClientRect();return{x:Math.round(r.right-80),y:Math.round(r.bottom-80)}})()");
 win.webContents.sendInputEvent({type:'mouseDown',button:'right',clickCount:1,...blank});win.webContents.sendInputEvent({type:'mouseUp',button:'right',clickCount:1,...blank});await sleep(80);
 assert.equal(await run('tool'),'select');assert.equal(await run("el('object-menu').matches(':popover-open')||el('text-edit-menu').matches(':popover-open')"),false);
 stage='right drag';await run("view={x:0,y:0,zoom:1};applyView()");const start=await run('({...view})');
 win.webContents.sendInputEvent({type:'mouseDown',button:'right',clickCount:1,...blank});win.webContents.sendInputEvent({type:'mouseMove',button:'right',x:blank.x+40,y:blank.y+24});win.webContents.sendInputEvent({type:'mouseUp',button:'right',x:blank.x+40,y:blank.y+24});await sleep(80);
 assert.equal(await run('view.x'),start.x+40);assert.equal(await run('view.y'),start.y+24);assert.equal(await run("el('object-menu').matches(':popover-open')"),false);
 stage='object menu';await run("setTool('select');selected=new Set(['r']);applyView()");await click('[data-item=r]','right');
 await until(()=>run("el('object-menu').matches(':popover-open')"));assert.equal(await run("el('text-edit-menu').matches(':popover-open')"),false);
 stage='text menu';await run("el('object-menu').hidePopover();const node=holders.get('t').querySelector('.rich-text');tool='text';node.contentEditable='true';holders.get('t').classList.add('editing');node.focus();rich.select(node,0,2)");
 await click('[data-id=t] .rich-text','right');await until(()=>run("el('text-edit-menu').matches(':popover-open')"));
 assert.equal(await run("[...el('text-edit-menu').querySelectorAll('button')].map(b=>b.dataset.textEdit).join(',')"),'cut,copy,paste,selectAll,delete');
 await service.prepareExit();win.destroy();clearTimeout(timer);console.log('RIGHT_CLICK_RULES_PASS');app.exit(0);
}catch(error){console.error(stage,error.stack);clearTimeout(timer);app.exit(1);}});
