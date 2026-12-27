const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function renderer(){
 const frames=[],images=[],hooks={},errors=[];let resolveSkin,rejectSkin,layoutReads=0;
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={add(){},remove(){},toggle(){}};if(tag==='img'){images.push(this);this.decoded=new Promise((resolve,reject)=>{this.decodeDone=resolve;this.decodeFail=reject;});}}
  append(node){this.children.push(node);}replaceChildren(){this.children=[];}setAttribute(){}addEventListener(){}querySelectorAll(tag){return this.children.flatMap(child=>[...(child.tag===tag?[child]:[]),...child.querySelectorAll(tag)]);}decode(){return this.decoded;}
  getBoundingClientRect(){layoutReads++;return {width:73};}
 }
 const body=new Node('body'),document={body,createElement:tag=>new Node(tag),querySelector:()=>new Node('glass'),addEventListener(){}},window={addEventListener(){},noteApi:{bookmarkSkin:()=>new Promise((resolve,reject)=>{resolveSkin=resolve;rejectSkin=reject;}),onBookmarkReady:fn=>hooks.ready=fn,onBookmarkTransition:fn=>hooks.transition=fn,onBookmarkPrepare(){},onBookmarkState(){}}};
 const context={window,document,BookmarkAudio:{create:()=>({configure(){}})},BookmarkMotion:require('../src/bookmark-motion'),BookmarkTransition:{create:()=>({})},matchMedia:()=>({matches:false,addEventListener(){}}),cancelAnimationFrame(){},requestAnimationFrame:fn=>{frames.push(fn);return frames.length;},status:{textContent:''},console:{error:(...value)=>errors.push(value)}};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../src/note-bookmark-ui.js'),'utf8'),context);
 const skin={id:'fixture',canvas:{width:10,height:10},scale:1,layers:[{id:'top',width:10,height:10,offsetX:0,offsetY:0,pivot:{x:5,y:0},dataUrl:'data:image/png;base64,fixture'}]};
 return {window,hooks,frames,images,errors,context,load:()=>resolveSkin(skin),fail:rejectSkin,get layoutReads(){return layoutReads;}};
}
test('initial bookmark acknowledgement waits for decoded images and layout without animation frames',async()=>{
 const r=renderer();let acknowledged=false;const ready=r.hooks.ready().then(()=>acknowledged=true);await settle();assert.equal(acknowledged,false);r.load();await settle();assert.equal(r.images.length,1);assert.equal(r.frames.length,0);assert.equal(acknowledged,false);
 r.images[0].decodeDone();await ready;assert(acknowledged);assert.equal(r.layoutReads,1);assert.equal(r.frames.length,0);
});
test('image decode failure rejects readiness and reports the original error',async()=>{
 const r=renderer();r.load();await settle();const error=Error('bad PNG');r.images[0].decodeFail(error);await assert.rejects(r.hooks.ready(),/bad PNG/);assert.equal(r.frames.length,0);assert.equal(r.errors.length,1);assert.match(r.context.status.textContent,/bad PNG/);
});
test('skin IPC failure rejects readiness instead of silently succeeding with empty artwork',async()=>{
 const r=renderer();r.fail(Error('skin unavailable'));await assert.rejects(r.hooks.ready(),/skin unavailable/);assert.equal(r.images.length,0);assert.equal(r.errors.length,1);
});
