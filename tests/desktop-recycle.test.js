const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStore,validate,RETENTION_DAYS}=require('../src/desktop-tag-store'),notes=require('../src/note-store');
const DAY=86400000,output=process.env.ACHE_TEST_OUTPUT||os.tmpdir();fs.mkdirSync(output,{recursive:true});
test('scroll body images survive active maintenance and are purged with their note',()=>{const t=setup();try{
 const body=path.join(t.root,'a.png.content.png'),orphan=path.join(t.root,'orphan.png.content.png');const layout=path.join(t.root,'a.png.layout.json');fs.writeFileSync(layout,'{}');fs.writeFileSync(body,'scroll body');fs.writeFileSync(orphan,'orphan');fs.utimesSync(orphan,new Date(0),new Date(0));t.store.maintain();assert(fs.existsSync(body));assert(fs.existsSync(layout));assert(!fs.existsSync(orphan));t.store.delete('a');t.store.purge(['a']);assert(!fs.existsSync(body));assert(!fs.existsSync(layout));assert(!fs.existsSync(path.join(t.root,'a.png')));
}finally{t.cleanup();}});
function setup(){
 const dir=fs.mkdtempSync(path.join(output,'data-')),root=path.join(dir,'desktop-tags'),file=path.join(root,'tags.json'),canvasFile=path.join(dir,'sticky-note.json');let time=Date.UTC(2026,9,23);
 notes.saveNote(canvasFile,{version:6,activeId:'c',canvases:[{id:'c',title:'回收验证',blocks:['a','b','c'].map((id,n)=>({id,text:'独立内容'+id,x:n*150,y:0,width:100})),shapes:[],view:{x:0,y:0,zoom:1}}]});
 const options={file,canvasFile,now:()=>time},store=createStore(options);store.setEnabled(true);
 for(const id of ['a','b','c']){store.prepare({id,canvasId:'c',items:{blocks:notes.loadNote(canvasFile).canvases[0].blocks.filter(b=>b.id===id),shapes:[]},image:id+'.png',x:500,y:200});fs.writeFileSync(path.join(root,id+'.png'),'fixture-'+id);store.transfer(id);}
 return {dir,root,file,canvasFile,options,store,advance:days=>time+=days*DAY,now:()=>time,cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
test('delete retains for 7 days, repeated delete cannot extend expiry, restore returns editable content once',()=>{const t=setup();try{
 assert.equal(RETENTION_DAYS,7);t.store.delete('a');const tag=t.store.get().tags.find(t=>t.id==='a');assert.equal(Date.parse(tag.expiresAt)-Date.parse(tag.deletedAt),7*DAY);t.advance(1);t.store.delete('a');assert.equal(t.store.get().tags.find(t=>t.id==='a').expiresAt,tag.expiresAt);
 t.store.returnToCanvas('a');t.store.returnToCanvas('a');assert.deepEqual(notes.loadNote(t.canvasFile).canvases[0].blocks.map(b=>b.text),['独立内容a']);assert.equal(t.store.get().tags.find(t=>t.id==='a').state,'returned');
}finally{t.cleanup();}});
test('exact expiry purges record, picture and rolling backup, preserving active notes and canvas',()=>{const t=setup();try{
 t.store.delete('a');const canvas=fs.readFileSync(t.canvasFile);t.advance(6);t.store.maintain();assert(t.store.get().tags.some(t=>t.id==='a'));t.advance(1);t.store.maintain();assert(!t.store.get().tags.some(t=>t.id==='a'));assert(!fs.existsSync(path.join(t.root,'a.png')));assert(fs.existsSync(path.join(t.root,'b.png')));assert(!fs.readFileSync(t.file+'.bak','utf8').includes('独立内容a'));assert(fs.readFileSync(t.canvasFile).equals(canvas));
}finally{t.cleanup();}});
test('permanent deletion is restricted to trash and does not erase active or unresolved records',()=>{const t=setup();try{
 assert.throws(()=>t.store.purge(['b']),/只能彻底删除/);assert(fs.existsSync(path.join(t.root,'b.png')));t.store.delete('a');assert.equal(t.store.purge(['a']),1);assert(!fs.existsSync(path.join(t.root,'a.png')));assert(!fs.readFileSync(t.file+'.bak','utf8').includes('独立内容a'));assert(t.store.get().tags.some(t=>t.id==='b'&&t.state==='desktop'));
}finally{t.cleanup();}});
test('interrupted asset removal retains durable purge intent and resumes after reopening',()=>{const t=setup();try{
 t.store.delete('a');const broken=createStore({...t.options,removeFile:()=>{const error=Error('image locked');error.code='EACCES';throw error;}});assert.throws(()=>broken.purge(['a']),/待重试/);assert.deepEqual(broken.get().pendingPurge,['a']);assert(!fs.readFileSync(t.file+'.bak','utf8').includes('独立内容a'));assert(fs.existsSync(path.join(t.root,'a.png')));
 const resumed=createStore(t.options);resumed.recover();resumed.maintain();assert.equal(resumed.get().pendingPurge,undefined);assert(!fs.existsSync(path.join(t.root,'a.png')));
}finally{t.cleanup();}});
test('legacy deleted/finished records get a 7-day period when deletion time is missing, and finished records eventually release assets',()=>{const t=setup();try{
 t.store.update('a',{state:'deleted'});t.store.returnToCanvas('b');const data=JSON.parse(fs.readFileSync(t.file));delete data.tags.find(t=>t.id==='b').retiredAt;fs.writeFileSync(t.file,JSON.stringify(data));const upgraded=createStore(t.options);upgraded.maintain();assert.equal(Date.parse(upgraded.get().tags.find(t=>t.id==='a').expiresAt),t.now()+7*DAY);assert(fs.existsSync(path.join(t.root,'a.png')));t.advance(7);upgraded.maintain();assert.deepEqual(upgraded.get().tags.map(t=>t.id),['c']);assert(!fs.existsSync(path.join(t.root,'b.png')));assert.equal(notes.loadNote(t.canvasFile).canvases[0].blocks[0].text,'独立内容b');
}finally{t.cleanup();}});
test('failed journal write leaves trash and image untouched; malformed cleanup paths are rejected',()=>{const t=setup();try{
 t.store.delete('a');const broken=createStore({...t.options,write:()=>{throw Error('disk full');}});assert.throws(()=>broken.purge(['a']),/disk full/);assert(t.store.get().tags.some(t=>t.id==='a'));assert(fs.existsSync(path.join(t.root,'a.png')));
 assert.throws(()=>validate({...t.store.get(),pendingPurge:['../outside']}),/清理记录/);assert.throws(()=>validate({...t.store.get(),pendingPurge:['b']}),/冲突/);
}finally{t.cleanup();}});
test('expired orphan previews/images are released, referenced images and unrelated files are preserved',()=>{const t=setup();try{
 for(const name of ['orphan.png','.preview-old.png','keep.txt']){const file=path.join(t.root,name);fs.writeFileSync(file,'fixture');fs.utimesSync(file,new Date(t.now()-2*DAY),new Date(t.now()-2*DAY));}t.store.maintain();assert(!fs.existsSync(path.join(t.root,'orphan.png')));assert(!fs.existsSync(path.join(t.root,'.preview-old.png')));assert(fs.existsSync(path.join(t.root,'keep.txt')));assert(fs.existsSync(path.join(t.root,'a.png')));
}finally{t.cleanup();}});
