require('./smoke-timeout.cjs').install();
require('./round11-harness.cjs')({id:'one',title:'文字属性合成测试',blocks:[{id:'t',text:'中文 Hello',x:50,y:70,width:200,fontSize:22}],shapes:[],view:{x:0,y:0,zoom:1}},async({run,click,win,delay,assert,shot})=>{
 await run("selected=new Set(['t']);applyView();window.originalTextParent=el('text-properties').parentElement");
 for(const width of [440,600,1000])for(const mode of ['unified','split']){
  win.setSize(width,width===360?420:700);await delay(180);await run(`NoteUI.setMode('${mode}');applyView()`);
  if(width>700)assert.equal(await run("el('properties').classList.contains('compact')"),width<1000,`${width}/${mode}`);
  assert(await run("(()=>{const bar=el('properties').getBoundingClientRect();return [...el('text-toolbar').querySelectorAll('.prop-styles button,.prop-text-align button')].every(b=>{const r=b.getBoundingClientRect();const expected=innerWidth>700||b.id==='toolbar-text-bold'||b.dataset.textAlign==='left';return expected?r.width>0&&r.left>=bar.left&&r.right<=bar.right:r.width===0})&&el('property-content').clientWidth>0&&el('property-content').scrollWidth<=el('property-content').clientWidth+1})()"));
  const prefix=mode==='split'?'font-size-zh':'font-size';
  assert.equal(await run(`el('toolbar-${prefix}').getBoundingClientRect().width>0`),width===1000);
  await click('#properties-more');assert(await run("el('text-properties').parentElement===window.originalTextParent"));
  for(const id of [prefix,mode==='split'?'font-zh':'font-unified'])assert(await run(`(()=>{const n=el('${id}');n.focus();return n.getBoundingClientRect().width>0&&document.activeElement===n})()`));
  await run(`el('${prefix}').value='27';el('${prefix}').dispatchEvent(new Event('change',{bubbles:true}))`);
  assert.equal(await run(`el('toolbar-${prefix}').value`),'27');
  await click('#properties-done');assert(await run("el('text-properties').parentElement===window.originalTextParent"));await shot(`text-${width}-${mode}`);
 }
 await click('#toolbar-text-bold');assert(await run('blocks[0].bold'));
 await click('#text-toolbar [data-text-align=center]');assert.equal(await run('blocks[0].textAlign'),'center');
 await run("el('toolbar-font-size-zh').value='31';el('toolbar-font-size-zh').dispatchEvent(new Event('change',{bubbles:true}))");assert.equal(await run("el('font-size-zh').value"),'31');
});
