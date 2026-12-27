require('./smoke-timeout.cjs').install();
// Replaces the retired Edit-menu entry. Original edit-menu-smoke.cjs is retained as historical evidence.
require('./round11-harness.cjs')({id:'a',title:'剪贴板合成测试',blocks:[{id:'t',text:'你好世界',x:50,y:70,width:200,fontSize:22},{id:'q',text:'另一个',x:350,y:150,width:100}],shapes:[],view:{x:0,y:0,zoom:1}},async({run,click,key,delay,win,assert,clipboard,setFailure,gate,release})=>{
 assert(await run("!document.querySelector('.edit-command-menu')&&[...el('app-popover').querySelectorAll('.command-label')].every(n=>n.textContent!=='编辑')"));
 await run("canvas.focus();selected=new Set(['t']);applyView()");await key('a',['control']);assert.equal(await run('selected.size'),2);
 await key('c',['control']);assert(clipboard().html.includes('ache-note-items'));await key('x',['control']);assert.equal(await run('blocks.length'),0);await click('#undo');assert.equal(await run('blocks.length'),2);await click('#redo');assert.equal(await run('blocks.length'),0);await click('#undo');
 await run("canvas.focus();selected=new Set(['t']);applyView()");await key('v',['control']);assert.equal(await run('blocks.length'),4);await click('#undo');assert.equal(await run('blocks.length'),2);
 async function edit(){await run("selected=new Set(['t']);input=holders.get('t').querySelector('.rich-text');input.contentEditable='true';holders.get('t').classList.add('editing');input.focus();rich.select(input,0,2);rememberTextSelection();applyView()");}
 await edit();await run("NoteEditMenu.execute('copy',NoteEditMenu.capture())");assert.equal(clipboard().text,'你好');await run("NoteEditMenu.execute('cut',NoteEditMenu.capture())");assert.equal(await run("blocks.find(b=>b.id==='t').text"),'世界');await run("NoteEditMenu.execute('paste',NoteEditMenu.capture())");assert.equal(await run("blocks.find(b=>b.id==='t').text"),'你好世界');
 await edit();await key('a',['control']);assert.deepEqual(await run('rich.range(input)'),{start:0,end:4,backward:false});
 await edit();setFailure(true);await run("NoteEditMenu.execute('cut',NoteEditMenu.capture()).catch(error=>{window.expectedClipboardFailure=error.message})");assert.match(await run('expectedClipboardFailure'),/synthetic failure/);assert.equal(await run("blocks.find(b=>b.id==='t').text"),'你好世界');setFailure(false);
 for(const width of [440,600,1000]){
  win.setSize(width,700);await delay(180);await edit();await click('#properties-more');await click('#font-unified');await run("el('font-unified').value='ABCDE';el('font-unified').setSelectionRange(1,3);window.stableParent=el('text-properties').parentElement");
  await run("NoteEditMenu.execute('copy',NoteEditMenu.capture())");assert.equal(clipboard().text,'BC');assert.equal(await run("el('font-unified').value"),'ABCDE');
  setFailure(true);await run("NoteEditMenu.execute('cut',NoteEditMenu.capture()).catch(()=>{})");assert.equal(await run("el('font-unified').value"),'ABCDE');setFailure(false);
  gate(true);await run("window.pendingFieldCut=NoteEditMenu.execute('cut',NoteEditMenu.capture());true");await delay(80);win.setSize(width+10,700);await delay(180);assert(await run("el('text-properties').parentElement===stableParent"));assert.equal(await run("el('font-unified').value"),'ABCDE');release();await run('pendingFieldCut');gate(false);
  // Resize may blur the target; a pending cut must either apply to the same target or keep its draft.
  assert(['ABCDE','ADE'].includes(await run("el('font-unified').value")));assert.equal(await run("blocks.find(b=>b.id==='t').text"),'你好世界');assert(await run("el('text-properties').parentElement===stableParent"));
 }
});
