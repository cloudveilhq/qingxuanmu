const fs = require('node:fs');
const path = require('node:path');
const MAX_TEXT_LENGTH = 200000;

function normalizeCanvas(record) {
  if (!Array.isArray(record.blocks) || record.blocks.length > 2000) throw new Error('画布格式不正确。');
  const ids = new Set();
  const blocks = record.blocks.map(block => {
    if (typeof block.id !== 'string' || !block.id || block.id.length > 100 || ids.has(block.id) ||
        typeof block.text !== 'string' || ![block.x, block.y, block.width].every(Number.isFinite) ||
        Math.abs(block.x) > 1e9 || Math.abs(block.y) > 1e9 || block.width < 80 || block.width > 4000) throw new Error('画布文字格式不正确。');
    ids.add(block.id);
    return {id:block.id, x:block.x, y:block.y, width:block.width, text:block.text};
  });
  const text = blocks.map(block => block.text).join('\n');
  if (text.length > MAX_TEXT_LENGTH) throw new Error('便签内容过长。');
  const view = record.view;
  if (!view || ![view.x, view.y, view.zoom].every(Number.isFinite) || Math.abs(view.x)>1e9 || Math.abs(view.y)>1e9 || view.zoom < .25 || view.zoom > 3) throw new Error('画布位置不正确。');
  return {version:2, text, blocks, view:{x:view.x,y:view.y,zoom:view.zoom}};
}

const model=require('./note-model');
function loadNote(file) {
  if (!fs.existsSync(file)) return {text:'', updatedAt:null};
  const record = JSON.parse(fs.readFileSync(file,'utf8'));
  if([3,4,5,6].includes(record.version))return {...model.normalizeLibrary(record),updatedAt:record.updatedAt||null};
  if(record.version&&![1,2].includes(record.version))throw Error('便签版本较新，已保留原文件');
  if (record.version === 2) return {...normalizeCanvas(record), updatedAt:record.updatedAt || null};
  if (typeof record.text !== 'string' || record.text.length > MAX_TEXT_LENGTH) {
    throw new Error('便签文件格式异常，已保留原文件。');
  }
  return {text:record.text, updatedAt:record.updatedAt || null};
}

function saveNote(file, text) {
  const library=[3,4,5,6].includes(text?.version)?model.normalizeLibrary(text):null;
  const canvas = !library&&typeof text === 'object' && text !== null ? normalizeCanvas(text) : null;
  if (!library&&!canvas && (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH)) throw new Error('便签内容过长或格式不正确。');
  const record = {...(library||canvas || {text}), updatedAt:new Date().toISOString()};
  fs.mkdirSync(path.dirname(file), {recursive:true});
  if(fs.existsSync(file)){
    const previous=JSON.parse(fs.readFileSync(file,'utf8'));
    if(library?.canvases.some(c=>c.view.zoom<.25)&&!fs.existsSync(file+'.before-wide-view.bak'))fs.copyFileSync(file,file+'.before-wide-view.bak',fs.constants.COPYFILE_EXCL);
    if(library?.canvases.some(c=>c.mindMaps?.some(m=>m.nodes.some(n=>n.closedChildren?.length)))&&!fs.existsSync(file+'.before-progressive-edges.bak'))fs.copyFileSync(file,file+'.before-progressive-edges.bak',fs.constants.COPYFILE_EXCL);
    if(library?.canvases.some(c=>c.mindMaps?.some(m=>m.nodes.some(n=>n.parents?.length||n.folded?.length||n.closedChildren?.length||n.visibilityMode)))&&!fs.existsSync(file+'.before-shared-relations.bak'))fs.copyFileSync(file,file+'.before-shared-relations.bak',fs.constants.COPYFILE_EXCL);
    if(library?.version===6&&previous.version!==6&&!fs.existsSync(file+'.before-interaction-v6.bak'))fs.copyFileSync(file,file+'.before-interaction-v6.bak',fs.constants.COPYFILE_EXCL);
    if(library?.version===5&&previous.version!==5&&!fs.existsSync(file+'.before-mindmap-v5.bak'))fs.copyFileSync(file,file+'.before-mindmap-v5.bak',fs.constants.COPYFILE_EXCL);
    if(library?.canvases.some(c=>[...c.blocks,...c.shapes].some(i=>i.zOrder!==undefined))&&!fs.existsSync(file+'.before-stacking.bak'))fs.copyFileSync(file,file+'.before-stacking.bak',fs.constants.COPYFILE_EXCL);
    if(library?.version===4&&previous.version!==4&&!fs.existsSync(file+'.before-drawing-v4.bak'))fs.copyFileSync(file,file+'.before-drawing-v4.bak',fs.constants.COPYFILE_EXCL);
    if(library&&!fs.existsSync(file+'.before-rotation.bak'))fs.copyFileSync(file,file+'.before-rotation.bak',fs.constants.COPYFILE_EXCL);
    if(library&&!fs.existsSync(file+'.before-layout-richtext.bak'))fs.copyFileSync(file,file+'.before-layout-richtext.bak',fs.constants.COPYFILE_EXCL);
    if(previous.version&&![1,2,3,4,5,6].includes(previous.version))throw Error('便签版本较新，已保留原文件');
    if([3,4,5,6].includes(previous.version)&&(!library||library.version<previous.version))throw Error('不能用旧格式覆盖多画布，请先读取新版画布');
    if(library&&![3,4,5,6].includes(previous.version)&&!fs.existsSync(file+'.before-multi-canvas.bak'))fs.copyFileSync(file,file+'.before-multi-canvas.bak',fs.constants.COPYFILE_EXCL);
  }
  if ((canvas||library) && fs.existsSync(file) && !fs.existsSync(file+'.before-canvas.bak')) {
    const previous = JSON.parse(fs.readFileSync(file,'utf8'));
    if (![2,3,4,5,6].includes(previous.version)) fs.copyFileSync(file, file+'.before-canvas.bak', fs.constants.COPYFILE_EXCL);
  }
  const fd=fs.openSync(file+'.tmp','w',0o600);try{fs.writeFileSync(fd,JSON.stringify(record),'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fs.renameSync(file+'.tmp', file);
  return record;
}
module.exports = {loadNote, saveNote};
