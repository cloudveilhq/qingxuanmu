require('./smoke-timeout.cjs').install();
const board={id:'one',title:'更多菜单合成测试',blocks:[{id:'t',text:'文字',x:60,y:80,width:110},{id:'r',text:'根节点',x:300,y:100,width:110},{id:'c',text:'子节点',x:530,y:100,width:110},{id:'d',text:'孙节点',x:750,y:120,width:110}],shapes:[{id:'s',type:'rect',x:80,y:300,width:130,height:70,color:'#99ddff'}],view:{x:0,y:0,zoom:1}};
const graph=require('../src/mindmap-model');graph.attach(board,'r','c',()=> 'm');graph.attach(board,'c','d',()=> 'm');
require('./round11-harness.cjs')(board,async({run,click,assert,shot})=>{
 async function open(ids){console.error('OPEN',ids);await run(`document.activeElement?.blur();textSelection=null;tool='select';selected=new Set(${JSON.stringify(ids)});applyView()`);await click(ids[0]==='s'?'[data-item=s]':'.text-block[data-id='+ids[0]+'] .rich-text','right');assert(await run("el('object-menu').matches(':popover-open')"));await click('[data-menu=more]');}
 async function sub(label){const selector=await run(`(()=>{const b=[...el('object-menu').querySelectorAll('button[aria-haspopup]')].find(b=>b.querySelector('.command-label').textContent===${JSON.stringify(label)});return '[aria-controls='+b.getAttribute('aria-controls')+']'})()`);await click(selector);assert(await run(`document.querySelector(document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-controls').replace(/^/,'#')).matches(':popover-open')`));}
 for(const ids of [['t'],['t','s'],['c']]){
  await run(`model.reorder(allItems(),new Set(${JSON.stringify(ids)}),'bottom');applyView()`);await open(ids);await sub('对象层级');await click('[data-order=top]');
  assert(await run(`(()=>{const order=model.stackOrder(allItems()).map(x=>x.id);return ${JSON.stringify(ids)}.every(id=>order.slice(-${ids.length}).includes(id));})()`));
  assert(await run("!el('object-menu').matches(':popover-open')"));
 }
 await run("model.reorder(allItems(),new Set(['s']),'bottom');applyView()");await open(['s']);assert(await run("[...el('object-menu').querySelectorAll('[data-order=forward],[data-order=backward]')].length===2"));await click('[data-order=forward]');assert(await run("!el('object-menu').matches(':popover-open')"));
 await run("NoteMindMap.collapse('c','right')");await open(['c']);await sub('分支管理');await click('[data-mind-action=expand-map]');assert.equal(await run('NoteMindMap.hidden.size'),0);
 await open(['c']);await sub('文字设置');await click('[data-mind-action=align-center]');assert.equal(await run("blocks.find(b=>b.id==='c').textAlign"),'center');
 await open(['t']);await click('[data-object-clipboard=cut]');assert(await run("!blocks.some(b=>b.id==='t')&&!el('object-menu').matches(':popover-open')"));await run("restoreHistory('undo')");
 await open(['c']);await sub('对象层级');await shot('nested-layers');
});
