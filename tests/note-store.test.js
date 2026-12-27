const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {loadNote,saveNote}=require('../src/note-store');

test('sticky note persists Unicode and line breaks, including clearing the note',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ache-note-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'note.json');
  assert.equal(loadNote(file).text,'');
  saveNote(file,'记一个想法 ✨\n明天再看');
  assert.equal(loadNote(file).text,'记一个想法 ✨\n明天再看');
  saveNote(file,'');
  assert.equal(loadNote(file).text,'');
});
test('malformed note data is reported without overwriting the original',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ache-note-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'note.json');
  fs.writeFileSync(file,'broken');
  assert.throws(()=>loadNote(file));
  assert.equal(fs.readFileSync(file,'utf8'),'broken');
});

test('canvas migration backs up legacy text once and preserves blocks and viewport',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ache-canvas-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'note.json');saveNote(file,'原有文字\n第二行');
  const original=fs.readFileSync(file,'utf8');
  const record={version:2,blocks:[{id:'one',x:-400,y:12000,width:220,text:'原有文字\n第二行'},{id:'two',x:20,y:60,width:180,text:'另一段'}],view:{x:150,y:-300,zoom:.75}};
  saveNote(file,record);
  assert.equal(fs.readFileSync(file+'.before-canvas.bak','utf8'),original);
  assert.deepEqual(loadNote(file).blocks,record.blocks);assert.deepEqual(loadNote(file).view,record.view);
  assert.equal(loadNote(file).text,'原有文字\n第二行\n另一段');
  saveNote(file,{...record,blocks:[]});assert.equal(loadNote(file).text,'');
  assert.equal(fs.readFileSync(file+'.before-canvas.bak','utf8'),original);
});

test('invalid canvas never overwrites the saved file',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ache-canvas-invalid-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'note.json');saveNote(file,'保留');const original=fs.readFileSync(file,'utf8');
  const block={id:'a',x:0,y:0,width:120,text:'文字'};
  for(const record of [
    {blocks:[block,block],view:{x:0,y:0,zoom:1}},
    {blocks:[{...block,x:NaN}],view:{x:0,y:0,zoom:1}},
    {blocks:[block],view:{x:0,y:0,zoom:0}},
    {blocks:[{...block,text:'字'.repeat(200001)}],view:{x:0,y:0,zoom:1}}
  ])assert.throws(()=>saveNote(file,record));
  assert.equal(fs.readFileSync(file,'utf8'),original);
});
