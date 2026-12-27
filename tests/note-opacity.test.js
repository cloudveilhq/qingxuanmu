const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const preferences=require('../src/note-ui-state');
// Exercise the actual gesture handlers without an Electron/GPU process or user files.
function fixture(){
 const nodes=new Map(),frames=new Map(),saved=[],timers=new Map();let timerId=0,frameId=0,now=0;
 class Element{
  constructor(){this.children=[];this.dataset={};this.attributes={};this.events={};this.style={setProperty:(k,v)=>this.style[k]=v};}
  set id(value){this.name=value;nodes.set(value,this);}get id(){return this.name;}
  append(...nodes){this.children.push(...nodes);}setAttribute(k,v){this.attributes[k]=String(v);}toggleAttribute(k,v){if(v)this.attributes[k]='';else delete this.attributes[k];}
  addEventListener(type,handler){(this.events[type]||=[]).push(handler);}contains(node){return this===node||this.children.some(c=>c.contains(node));}
  getBoundingClientRect(){return {height:100};}
  animate(){return {finished:Promise.resolve(),cancel(){}};}
  hasPointerCapture(){return false;}setPointerCapture(){}releasePointerCapture(){}
 }
 const canvas=new Element(),root=new Element(),window=new Element();window.NoteUIState=preferences;window.NoteUI={setCanvasOpacity:value=>saved.push(value),empty:false};window.noteApi={};
 const context={window,document:{createElement:()=>new Element(),documentElement:root,activeElement:null},canvas,status:{},ready:true,locked:false,innerHeight:500,performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId;},cancelAnimationFrame:id=>frames.delete(id),setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,at:now+delay});return timerId;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/note-opacity'),'utf8'),context);
 function send(node,type,patch={}){const event={preventDefault(){},stopImmediatePropagation(){},stopPropagation(){},...patch};for(const fn of node.events[type]||[])fn(event);}
 function finish(){now+=200;const callbacks=[...frames.values()];frames.clear();for(const fn of callbacks)fn(now);}
 async function tick(ms){now+=ms;for(const [id,timer] of [...timers])if(timer.at<=now){timers.delete(id);timer.fn();}await Promise.resolve();}
 return {tick,api:window.NoteOpacity,root,canvas,window,nodes,saved,send,finish};
}
test('restored slider preserves saved alpha, shows on demand, bounds gestures and resets to shared default',()=>{
 const t=fixture(),cap=t.nodes.get('canvas-opacity-cap'),control=t.nodes.get('canvas-opacity');
 t.api.init({canvasOpacity:.83});assert.equal(t.api.value,.83);assert.equal(t.root.style['--canvas-alpha'],.83);assert.equal(control.style['--opacity-position'],1);assert.equal(t.saved.length,0);
 t.api.show(true);assert.equal(t.api.open,true);assert.equal(control.hidden,false);
 t.send(cap,'dblclick');t.finish();assert.equal(t.api.value,.22);assert.equal(t.saved.at(-1),.22);
 t.send(t.canvas,'wheel',{ctrlKey:true,shiftKey:true,deltaY:-100000});t.finish();assert.equal(t.api.value,.55);
 t.send(t.canvas,'wheel',{ctrlKey:true,shiftKey:true,deltaY:100000});t.finish();assert.equal(t.api.value,.12);
 t.send(cap,'keydown',{key:'End'});t.finish();assert.equal(t.api.value,.55);
 t.send(t.window,'keydown',{key:'Escape'});assert.equal(t.api.open,false);
 t.send(t.canvas,'pointerdown',{button:1,pointerId:1,clientX:10,clientY:20});t.send(t.window,'pointerup',{button:1,pointerId:1});assert.equal(t.api.open,true);
});


test('middle-click, keyboard, wheel and reset all auto-hide after adjustment inactivity',async()=>{
 for(const mode of ['middle','keyboard','wheel','reset']){
  const t=fixture(),cap=t.nodes.get('canvas-opacity-cap');t.api.init({canvasOpacity:.22});
  t.send(t.canvas,'pointerdown',{button:1,pointerId:1,clientX:10,clientY:20});t.send(t.window,'pointerup',{button:1,pointerId:1});
  if(mode==='keyboard')t.send(cap,'keydown',{key:'ArrowUp'});
  if(mode==='wheel')t.send(t.canvas,'wheel',{ctrlKey:true,shiftKey:true,deltaY:10});
  if(mode==='reset')t.send(cap,'dblclick');
  await t.tick(1499);assert(t.api.open,mode);await t.tick(1);assert(!t.api.open,mode);
 }
});

test('a held drag stays visible; release, cancel, blur and lost capture restart the short timeout',async()=>{
 for(const end of ['pointerup','pointercancel','blur','lostpointercapture']){
  const t=fixture(),cap=t.nodes.get('canvas-opacity-cap'),control=t.nodes.get('canvas-opacity');t.api.init({canvasOpacity:.22});t.api.show();
  t.send(control,'pointerdown',{target:cap,button:0,pointerId:1,clientY:80});t.send(cap,'pointermove',{pointerId:1,clientY:60});await t.tick(5000);assert(t.api.open);
  t.send(['blur','pointercancel'].includes(end)?t.window:cap,end,{pointerId:1});await t.tick(1499);assert(t.api.open);await t.tick(1);assert(!t.api.open,end);
 }
});

test('new wheel input extends the timer; Escape during a drag closes immediately without reopening',async()=>{
 const t=fixture(),cap=t.nodes.get('canvas-opacity-cap'),control=t.nodes.get('canvas-opacity');t.api.init({canvasOpacity:.22});
 const wheel=()=>t.send(t.canvas,'wheel',{ctrlKey:true,shiftKey:true,deltaY:10});wheel();await t.tick(1000);wheel();await t.tick(1000);assert(t.api.open);await t.tick(500);assert(!t.api.open);
 t.api.show();t.send(control,'pointerdown',{target:cap,button:0,pointerId:1,clientY:80});t.send(t.window,'keydown',{key:'Escape'});assert(!t.api.open);await t.tick(5000);assert(!t.api.open);
});
