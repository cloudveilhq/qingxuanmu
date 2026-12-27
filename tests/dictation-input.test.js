const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {saveNote,loadNote}=require('../src/note-store');
test('text editor accepts standard dictation text and composition events, persists text, and does not intercept Win+H',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-dictation-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'note.json'),listeners={};
 const block={id:'b',x:10,y:10,width:180,text:''},canvas={id:'c',title:'SYNTHETIC INPUT',blocks:[block],shapes:[],view:{x:0,y:0,zoom:1}},node={dataset:{},parts:[],addEventListener:(name,fn)=>listeners[name]=fn};
 let changes=0;const context={locked:false,typingStyle:null,shortcutModel:require('../src/shortcut-model'),rich:{range:()=>({start:block.text.length,end:block.text.length}),read:()=>node.parts},beforeTextChange(){},formatInsertedText:(_block,list)=>list,fit(){},rememberTextSelection(){},applyView(){},changed(){changes++;saveNote(file,{version:6,activeId:'c',canvases:[canvas]});}};
 const source=fs.readFileSync(path.join(__dirname,'../src/note.js'),'utf8');vm.runInNewContext(source.slice(source.indexOf('function mountTextEditor('),source.indexOf('let lastControlSelection=')),context);context.mountTextEditor(node,block);
 let prevented=false;listeners.keydown({key:'h',code:'KeyH',metaKey:true,preventDefault:()=>prevented=true});assert.equal(prevented,false);
 for(const inputType of ['insertText','insertReplacementText']){node.onbeforeinput({inputType,preventDefault:()=>prevented=true});assert.equal(prevented,false);node.parts=[{text:'SYNTHETIC 语音文字🙂'}];node.oninput();assert.equal(loadNote(file).blocks[0].text,'SYNTHETIC 语音文字🙂');}
 listeners.compositionstart();node.parts=[{text:'SYNTHETIC 中文组词'}];node.oninput();assert.equal(changes,2);listeners.compositionend();assert.equal(loadNote(file).blocks[0].text,'SYNTHETIC 中文组词');
});
