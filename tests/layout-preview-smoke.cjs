require('./smoke-timeout.cjs').install();
const {app}=require('electron'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
process.on('uncaughtException',error=>{console.error(error.stack);app.exit(1);});
const {createPreviewWindow,configure,presets}=require('../preview/main.cjs');
const output=process.env.LAYOUT_PREVIEW_OUTPUT;assert(output,'Isolated output is required');configure(output);
console.log('Configured preview test');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let win;
async function js(source){try{return await win.webContents.executeJavaScript(source,true);}catch(error){console.error('Renderer command:',source);throw error;}}
async function ready(){for(let i=0;i<100;i++){if(await js('Boolean(window.LayoutPreview && !loading)'))return;await pause(50);}throw Error('Preview did not initialize');}
async function shot(name){await pause(120);fs.writeFileSync(path.join(output,name+'.png'),(await win.webContents.capturePage()).toPNG());}
async function click(selector){await js(`document.querySelector(${JSON.stringify(selector)}).click()`);}
async function size(name){win.setBounds({x:40,y:40,width:presets[name][0],height:presets[name][1]});win.show();win.focus();await pause(500);}
app.whenReady().then(async()=>{
 console.log('Electron ready');
 try{
  let preview=createPreviewWindow(output);win=preview.win;await new Promise(resolve=>win.webContents.once('did-finish-load',resolve));await ready();
  const initial=await js('LayoutPreview.getState()');
  for(const name of ['large','medium','small','mini']){
   await size(name);
   const metrics=await js(`(()=>{const r=document.querySelector('#canvas').getBoundingClientRect(),p=document.querySelector('#new-tab').getBoundingClientRect(),t=document.querySelector('.main-toolbar');return {layout:document.body.dataset.layout,height:r.height,ratio:r.height/innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,plusVisible:p.right<=innerWidth&&p.left>=0,toolbarOverflow:t.scrollWidth>t.clientWidth}})()`);
   assert.equal(metrics.layout,name);assert.equal(metrics.overflow,false);assert.equal(metrics.toolbarOverflow,false,name+' toolbar overflow');assert(metrics.plusVisible);assert(metrics.ratio>=.6,name+' canvas too small');
   await shot(name+'-text');
  }
  await size('large');
  // A genuine double click must survive the first click's selection update.
  const r=await js(`(()=>{const r=document.querySelector('.tab-name').getBoundingClientRect();return {x:Math.round(r.x+20),y:Math.round(r.y+10)}})()`);
  win.webContents.sendInputEvent({type:'mouseDown',...r,button:'left',clickCount:1});win.webContents.sendInputEvent({type:'mouseUp',...r,button:'left',clickCount:1});
  win.webContents.sendInputEvent({type:'mouseDown',...r,button:'left',clickCount:2});win.webContents.sendInputEvent({type:'mouseUp',...r,button:'left',clickCount:2});await pause(80);
  assert(await js(`Boolean(document.querySelector('.tab-name input'))`),'double click rename input');
  await js(`document.querySelector('.tab-name input').value='布局验收';document.querySelector('.tab-name input').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
  assert.equal((await js('LayoutPreview.getState()')).library.canvases[0].title,'布局验收');
  await click('.tab-close');let state=await js('LayoutPreview.getState()');assert.equal(state.library.canvases.length,3);assert(!state.openIds.includes('ideas'));
  await click('#canvas-menu');await click('#menu-popover button[title="布局验收"]');assert.equal((await js('LayoutPreview.getState()')).activeId,'ideas');
  await click('#new-tab');state=await js('LayoutPreview.getState()');assert.equal(state.library.canvases.length,4);assert.equal(state.activeId,state.openIds.at(-1));
  await js(`LayoutPreview.setActive('ideas');LayoutPreview.setContext('text')`);
  const libraryBefore=await js('JSON.stringify(LayoutPreview.getState().library)');
  await click('#property-content button[title="中文与英文分别设置属性"]');assert.equal(await js('JSON.stringify(LayoutPreview.getState().library)'),libraryBefore);
  await shot('large-split');
  await click('#property-content button[title="统一设置文字属性"]');assert.equal(await js('JSON.stringify(LayoutPreview.getState().library)'),libraryBefore);
  assert.deepEqual((await js('LayoutPreview.getState()')).configs,initial.configs);
  await js(`(()=>{selected=new Set(['body']);LayoutPreview.render();const input=document.querySelector('[aria-label="字体字号"]');input.value='19';input.dispatchEvent(new Event('change'))})()`);
  await click('#property-content button[title="中文与英文分别设置属性"]');
  await js(`(()=>{const input=document.querySelector('[aria-label="中文字号"]');input.value='22';input.dispatchEvent(new Event('change'))})()`);
  const formatted=await js('JSON.stringify(LayoutPreview.getState().library)');
  await click('#property-content button[title="统一设置文字属性"]');
  assert.equal(await js(`document.querySelector('[aria-label="字体字号"]').value`),'19');
  await click('#property-content button[title="中文与英文分别设置属性"]');
  assert.equal(await js(`document.querySelector('[aria-label="中文字号"]').value`),'22');
  assert.equal(await js('JSON.stringify(LayoutPreview.getState().library)'),formatted);
  await js(`LayoutPreview.setContext('multi')`);await shot('large-multi');
  assert.equal(await js(`document.querySelector('[title="水平空白等距分布"]').disabled`),false);
  await js(`selected=new Set(['headline','box-1']);LayoutPreview.render()`);
  assert.equal(await js(`document.querySelector('[title="水平空白等距分布"]').disabled`),true);
  assert.equal(await js(`document.querySelector('[title="水平居中对齐"]').disabled`),false);
  await click('[title="水平居中对齐"]');await click('#undo');
  await size('mini');await click('#properties-more');
  assert(await js(`(()=>{const p=document.querySelector('#property-popover'),s=p.querySelector('[aria-label="对齐到"]'),r=p.getBoundingClientRect();return getComputedStyle(s.parentElement).display!=='none'&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()`));
  await shot('mini-expanded');await js(`document.querySelector('#property-popover').hidePopover();LayoutPreview.setContext('shape')`);
  assert(!await js(`Boolean(document.querySelector('[aria-label="箭头样式"]'))`));
  await click('#selection-menu');await click('#menu-popover button[title="触碰选择"]');assert.equal((await js('LayoutPreview.getState()')).selectionMode,'touch');
  await click('#tools-more');await click('#menu-popover button[title="多边形"]');assert.equal(await js(`document.querySelector('[data-tool="polygon"]').getAttribute('aria-pressed')`),'true');
  await js(`for(let i=0;i<9;i++)LayoutPreview.newTab()`);assert(await js(`document.querySelector('#tabs').scrollWidth>document.querySelector('#tabs').clientWidth`));
  await js(`for(const id of [...LayoutPreview.getState().openIds])LayoutPreview.closeTab(id)`);assert(await js(`!document.querySelector('#empty-state').hidden`));
  const closed=await js('LayoutPreview.getState()');assert.equal(closed.library.canvases.length,13);assert.equal(closed.openIds.length,0);
  // Close synchronously after a last edit, without waiting for the debounce timer.
  await js('LayoutPreview.newTab()');const expected=await js('LayoutPreview.getState()');
  await new Promise(resolve=>{win.once('closed',resolve);win.close();});assert.deepEqual(JSON.parse(fs.readFileSync(preview.file,'utf8')).openIds,expected.openIds);
  preview=createPreviewWindow(output);win=preview.win;await new Promise(resolve=>win.webContents.once('did-finish-load',resolve));await ready();state=await js('LayoutPreview.getState()');assert.equal(state.activeId,expected.activeId);assert.equal(state.library.canvases.length,14);assert.deepEqual(state.configs,expected.configs);
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({passed:true,sizes:Object.keys(presets),checks:['layout bounds/canvas area','native double-click rename','close/reopen/new/overflow tabs','mode config and rich runs preservation','dynamic text/shape/multi properties','two-object alignment and three-object distribution availability','mini expanded properties/key object','selection modes and folded tools','close flush and session restore'],productionDataAccess:false},null,2));
  console.log('PASS: four window sizes, tabs, properties, tools and isolated session restoration');win.destroy();app.exit(0);
 }catch(error){console.error(error.stack);try{if(win&&!win.isDestroyed())await shot('failure');}catch(captureError){console.error(captureError.message);}app.exit(1);}
});
