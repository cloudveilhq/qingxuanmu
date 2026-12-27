require('./smoke-timeout.cjs').install();
const {app,BrowserWindow,ipcMain,screen}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=process.env.ACHE_TEST_OUTPUT;if(!output)throw Error('isolated output required');
const dir=fs.mkdtempSync(path.join(output,'layout-rows-'));app.setPath('userData',dir);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
fs.writeFileSync(path.join(dir,'sticky-note.json'),JSON.stringify({version:6,activeId:'c',canvases:[{id:'c',title:'画布1',blocks:[{id:'a',x:30,y:40,width:120,text:'甲',fontSize:22},{id:'b',x:180,y:90,width:120,text:'乙',fontSize:22}],shapes:[{id:'s',type:'rect',x:40,y:200,width:80,height:50,color:'#9deaff'}],view:{x:0,y:0,zoom:1}}]}));
let win,stage='boot';const sleep=ms=>new Promise(r=>setTimeout(r,ms)),timer=setTimeout(()=>app.exit(1),60000);
app.whenReady().then(async()=>{try{
 const service=require('../src/sticky-note').installStickyNote({app,BrowserWindow,ipcMain,screen,fontProvider:async()=>[]});
 win=service.show();const run=c=>win.webContents.executeJavaScript(c);
 async function until(check){for(let i=0;i<300;i++){if(await check())return;await sleep(20);}throw Error(stage+' timeout');}
 async function size(w,h){win.setBounds({x:30,y:30,width:w,height:h});await sleep(250);}
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked"));
 stage='two rows';await run('selected.clear();applyView()');await size(440,540);
 const rows=await run(`(()=>{const above=[...document.querySelectorAll('header.titlebar,.main-toolbar,#properties')].filter(n=>n.getClientRects().length);return{count:above.length,tabs:!!document.querySelector('header.titlebar .tabs-row'),properties:el('properties').hidden,redo:el('redo').getClientRects().length>0,more:el('tools-more').hidden,draw:el('draw-menu').getClientRects().length>0};})()`);
 assert.equal(rows.count,2);assert.equal(rows.tabs,true);assert.equal(rows.properties,true);assert.equal(rows.redo,true);assert.equal(rows.draw,true);
 stage='mini restores common tools';await size(360,420);assert.equal(await run("el('tools-more').getClientRects().length>0"),true);assert.equal(await run("el('hide').getClientRects().length>0"),true);stage='more when narrow';await size(440,540);const more=await run(`(()=>{const button=el('tools-more');if(button.hidden)return{open:false,labels:[],visible:[]};button.click();const labels=[...el('tools-popover').querySelectorAll('button')].map(b=>b.dataset.command);return{open:el('tools-popover').matches(':popover-open'),labels,visible:labels.filter(id=>el(id).getClientRects().length)};})()`);
 assert.equal(more.open,await run("!el('tools-more').hidden"));assert.equal(more.visible.length,0);assert.equal(more.labels.includes('redo'),false);assert.equal(await run("el('redo').getClientRects().length>0&&el('draw-menu').getClientRects().length>0"),true);
 stage='wide hides more';await size(1100,700);assert.equal(await run("el('tools-more').hidden"),true);assert.equal(await run("el('home').getClientRects().length>0"),true);
 stage='property bar';await size(440,540);await run('selected.clear();applyView()');const before=await run('canvas.getBoundingClientRect().top');
 await run("selected=new Set(['a']);applyView()");const shown=await run(`(()=>{const bar=el('properties'),align=[...document.querySelectorAll('#text-toolbar [data-text-align]')].map(b=>b.getClientRects().length>0);return{hidden:bar.hidden,align,top:canvas.getBoundingClientRect().top};})()`);
 assert.equal(shown.hidden,false);assert.deepEqual(shown.align,[true,false,false]);assert.equal(await run("document.body.innerHTML.includes('选区边缘')"),false);
 await run("selected=new Set(['a','b']);applyView()");assert.match(await run("el('key-object').options[0].text"),/整体外框/);assert.match(await run("[...el('key-object').options].map(o=>o.text).join('|')"),/某一项/);
 await run("selected=new Set(['s']);applyView()");assert.equal(await run("[...document.querySelectorAll('[data-text-align]')].some(b=>b.getClientRects().length)"),false);
 await run('selected.clear();applyView()');assert.equal(await run('el("properties").hidden'),true);
 assert.equal(await run('canvas.getBoundingClientRect().top'),before);
 await service.prepareExit();win.destroy();clearTimeout(timer);console.log('LAYOUT_ROWS_PASS');app.exit(0);
}catch(error){console.error(stage,error.stack);clearTimeout(timer);app.exit(1);}});
