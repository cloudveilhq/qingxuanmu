const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('empty hint clears the floating toolbar at minimum and larger window sizes',()=>{
 const hint=read('src/note.css').match(/#hint\s*\{([^}]+)\}/)[1],top=Number(hint.match(/top:(\d+)px/)[1]);
 const toolbarTop=Number(read('src/note-round2.css').match(/\.main-toolbar\.toolbar\{top:(\d+)px/)[1]);
 // #canvas starts after the 44px titlebar. Toolbar island: 32px + 8px padding + 2px border.
 for(const [width,height] of [[360,420],[440,540],[800,700],[1200,900]]){
  assert(top+44>toolbarTop+32+8+2,`${width}x${height}: hint below toolbar`);assert(top+44+72<height);
 }
 assert.match(hint,/left:18px/);assert.match(hint,/font-size:20px/);assert.match(hint,/opacity:\.7/);
});
test('current close instructions consistently use the window menu',()=>{
 for(const file of ['README.md','docs/使用指南.md','src/help-copy.js']){
  const text=read(file);assert(text.includes('☰ → 窗口 → 关闭'),file);assert(!/首次点关闭按钮|点击关闭按钮|Shift再点击×|Shift点击关闭按钮|标题栏关闭按钮|点标题栏\s*×/.test(text),file);
 }
});
