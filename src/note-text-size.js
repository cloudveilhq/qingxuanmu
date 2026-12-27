// Measure the same rich DOM/font runs as the editor, without touching its selection.
(()=>{
 let probe;
 function update(node,block){
  node.style.height='auto';node.style.textAlign=block.textAlign||'left';
  if(block.sizeMode!=='auto'||node.dataset.composing==='true')return false;
  if(!probe){probe=document.createElement('div');probe.className='text-block text-size-probe';document.body.append(probe);}
  const copy=node.cloneNode(true);copy.removeAttribute('contenteditable');copy.removeAttribute('tabindex');
  Object.assign(copy.style,{width:'max-content',maxWidth:'none',whiteSpace:'pre',overflowWrap:'normal',height:'auto',textAlign:'left'});
  if(!copy.textContent)copy.textContent='汉';probe.replaceChildren(copy);
  const width=Math.max(18,Math.min(360,Math.ceil(copy.getBoundingClientRect().width*100)/100));
  const changed=Math.abs(block.width-width)>.01;block.width=width;node.parentElement.style.width=width+'px';return changed;
 }
 window.NoteTextSize={update};
})();
