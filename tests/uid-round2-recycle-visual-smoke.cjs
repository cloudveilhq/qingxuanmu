require('./smoke-timeout.cjs').install();
// Actual recycle UI, isolated synthetic journal and offscreen windows; no desktop input.
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.env.ACHE_TEST_OUTPUT;if(!out)throw Error('isolated output required');
fs.mkdirSync(out,{recursive:true});const data=fs.mkdtempSync(path.join(out,'uid-recycle-'));
app.setPath('userData',data);app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
const canvasFile=path.join(data,'sticky-note.json'),tagFile=path.join(data,'desktop-tags/tags.json');
const blocks=Array.from({length:8},(_,i)=>({id:'t'+i,text:i?'便签内容 '+i+'：两行摘要与固定预览\n原始正文保持不变':'今天到期的便签',x:20,y:60+i*70,width:230,fontSize:18}));
require('../src/note-store').saveNote(canvasFile,{version:6,activeId:'c',canvases:[{id:'c',title:'回收站视觉核验',blocks,shapes:[],view:{x:0,y:0,zoom:1}}]});
const empty=(process.argv.includes('--empty')||process.env.UID_RECYCLE_EMPTY==='1');let clock=Date.now();const store=require('../src/desktop-tag-store').createStore({file:tagFile,canvasFile,now:()=>clock});
for(let i=0;i<(empty?0:8);i++){
 const id='t'+i;store.prepare({id,canvasId:'c',items:{blocks:[blocks[i]],shapes:[]},image:id+'.png',imageScale:2,width:300,x:800,y:600});store.transfer(id);
 clock=Date.now()-(i?i%5:6.5)*86400000;store.delete(id);clock=Date.now();store.update(id,{skin:i===0?'e-night':i===1?'e-day':'abcdefgh'[i]+'-day'});
}
let hostError;
require('../src/desktop-tag-host').startHost=async options=>{hostError=options.onError;return {command:async()=>({valid:true,available:true,windows:[]}),stop(){}};};
class VisualWindow extends BrowserWindow{
 constructor(options){super({...options,show:false,webPreferences:{...options.webPreferences,offscreen:true,backgroundThrottling:false}});}
 show(){}focus(){}moveTop(){}
}
ipcMain.handle('note-guide',()=>({seen:{s1:true,s2:true,t1:true,t2:true},skipAll:true}));
let win,service,stage='boot';const checks=[],wait=ms=>new Promise(r=>setTimeout(r,ms)),run=s=>win.webContents.executeJavaScript(s);
async function until(fn){for(let i=0;i<400;i++){if(await fn())return;await wait(20);}throw Error(stage+' timeout');}
async function shot(name){await run('document.fonts.ready');await wait(100);fs.writeFileSync(path.join(out,name+'.png'),(await win.webContents.capturePage({stayHidden:true})).toPNG());}
const timer=setTimeout(()=>{console.error(stage+' watchdog');app.exit(1);},120000);
app.whenReady().then(async()=>{try{
 // Seed real, scale-2 PNG assets using the production renderer, then leave only deleted records.
 const fixture={canvas:{title:'只读预览',blocks:[{id:'t',text:'便签只读预览\n原始内容 · 固定18号',x:0,y:0,width:230,fontSize:18}],shapes:[],view:{x:0,y:0,zoom:1}}};
 fs.mkdirSync(path.join(data,'desktop-tags'),{recursive:true});for(let i=0;i<8;i++){const card=await require('../src/desktop-tag-raster').renderTag(VisualWindow,fixture,i===0?'e-night':i===1?'e-day':'abcdefgh'[i]+'-day',{width:300,maxWidth:320,maxHeight:420});fs.writeFileSync(path.join(data,'desktop-tags','t'+i+'.png'),card.bytes);}
 service=require('../src/sticky-note').installStickyNote({app,BrowserWindow:VisualWindow,ipcMain,screen,fontProvider:async()=>[{family:'Noto Sans CJK SC'},{family:'Noto Serif CJK SC'}]});win=service.show();
 await until(()=>run(`typeof ready!=='undefined'&&ready&&!locked&&NoteDesktopTags.state.tags.length===${empty?0:8}`));
 const original=fs.readFileSync(canvasFile);
 for(const theme of ['dark','light'])for(const width of [900,600,440,360]){
  stage=theme+' '+width;win.setSize(width,700);await wait(150);await run(`NoteUI.applyPreference({theme:'${theme}'});document.documentElement.dataset.theme='${theme}';document.getElementById('desktop-tags-entry').click();true`);
  await until(()=>run("document.getElementById('desktop-tags-dialog').open"));await run("Promise.all(el('desktop-tags-dialog').getAnimations().map(a=>a.finished))");await run("document.fonts.ready");
  if(empty){const metrics=await run("(()=>{const d=el('desktop-tags-dialog'),e=d.querySelector('.recycle-empty');return {height:e.getBoundingClientRect().height,title:getComputedStyle(e.querySelector('strong')).fontSize,description:getComputedStyle(e.querySelector('p')).fontSize,disabled:[...d.querySelectorAll('.recycle-toolbar button')].every(b=>b.disabled)}})()");checks.push({theme,width,empty:metrics});assert.equal(metrics.height,230);assert.equal(metrics.title,'13px');assert.equal(metrics.description,'12px');assert(metrics.disabled);await shot('recycle-'+theme+'-'+width+'-empty');await run("el('desktop-tags-dialog').close();true");await wait(50);continue;}
  const metrics=await run("(()=>{const d=el('desktop-tags-dialog'),r=d.getBoundingClientRect(),p=el('desktop-trash-preview').getBoundingClientRect(),l=el('desktop-trash-list').getBoundingClientRect();return {overflow:d.scrollWidth>d.clientWidth+1,dialog:r.toJSON(),list:l.toJSON(),preview:p.toJSON(),rowHeight:document.querySelector('.recycle-row').getBoundingClientRect().height,buttons:[...d.querySelectorAll('.recycle-toolbar button')].map(b=>({id:b.id,rect:b.getBoundingClientRect().toJSON(),disabled:b.disabled})),font:getComputedStyle(d).fontFamily,due:document.querySelectorAll('.recycle-expiry.is-due').length}})()");
  checks.push({theme,width,metrics});assert(!metrics.overflow);assert.equal(metrics.rowHeight,52);assert.equal(metrics.due,1);assert(metrics.font.includes('Noto Sans CJK SC'));assert(metrics.dialog.left>=7&&metrics.dialog.right<=width-7);assert(metrics.buttons.every(b=>b.rect.left>=metrics.dialog.left&&b.rect.right<=metrics.dialog.right));
  if(metrics.dialog.width<600)assert(metrics.preview.top>=metrics.list.bottom);else assert.equal(metrics.preview.width,220);
  await shot('recycle-'+theme+'-'+width+'-unselected');
  for(const [id,mode,background] of [['t0','night','rgb(18, 32, 44)'],['t1','day','rgb(242, 247, 249)']]){
   await run("document.querySelector('[data-tag-id="+id+"]').click();true");await until(()=>run("!!document.querySelector('#desktop-trash-preview-content img')?.complete"));
   const preview=await run("(()=>{const i=document.querySelector('#desktop-trash-preview-content img'),p=i.parentElement,s=getComputedStyle(p);return {natural:i.naturalWidth,css:getComputedStyle(i).width,width:i.getBoundingClientRect().width,mode:p.dataset.mode,background:s.backgroundColor,padding:s.padding,radius:s.borderRadius,border:s.borderTopWidth,available:document.querySelector('#desktop-trash-preview-content').clientWidth,paperWidth:p.getBoundingClientRect().width,labelOutside:!p.contains(document.querySelector('.recycle-preview>span'))}})()");
   assert.equal(preview.natural,600);assert.equal(preview.width,Math.min(240,preview.available-18));assert(preview.paperWidth<=preview.available);assert.equal(preview.mode,mode);assert.equal(preview.background,background);assert.equal(preview.padding,'8px');assert.equal(preview.radius,'10px');assert.equal(preview.border,'1px');assert(preview.labelOutside);checks.push({theme,width,preview});await shot('recycle-'+theme+'-'+width+'-preview-'+mode);
  }
  await run("el('desktop-trash-all').click();true");assert.equal(await run("el('desktop-trash-selected').textContent"),'已选 8 张');assert(await run("(()=>{const d=el('desktop-tags-dialog'),bar=d.querySelector('.recycle-toolbar').getBoundingClientRect();return d.scrollWidth<=d.clientWidth+1&&[...d.querySelectorAll('.recycle-toolbar button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=bar.left&&r.right<=bar.right&&[[r.x+4,r.y+4],[r.right-4,r.bottom-4]].every(([x,y])=>b.contains(document.elementFromPoint(x,y)))})})()"));assert.equal(await run("document.querySelectorAll('.recycle-preview-paper').length"),0);await shot('recycle-'+theme+'-'+width+'-multi');
  await run("el('desktop-tags-dialog').close();true");await wait(50);
 }
 await service.prepareExit();win.destroy();
 fs.writeFileSync(path.join(out,'recycle-visual-results.json'),JSON.stringify({passed:true,offscreen:true,hostTestDouble:true,empty,canvasUnchanged:fs.readFileSync(canvasFile).equals(original),checks},null,2));
 assert(fs.readFileSync(canvasFile).equals(original));clearTimeout(timer);console.log('UID_ROUND2_RECYCLE_VISUAL_PASS');app.exit(0);
}catch(error){console.error(stage,error.stack);fs.writeFileSync(path.join(out,'recycle-visual-results.json'),JSON.stringify({passed:false,stage,error:error.stack,checks},null,2));if(win&&!win.isDestroyed())await shot('recycle-failure');clearTimeout(timer);app.exit(1);}});
