// Text-only DOM snapshots. Keep the browser's measured typography without
// serializing HTML, event handlers, URLs, editor controls or selection styling.
(function(){
  const tags=new Set(['DIV','SPAN','BR','B','STRONG','I','EM','U','P']);
  const properties=new Set(['display','box-sizing','width','height','min-height','padding-top','padding-right','padding-bottom','padding-left','border-top-width','border-right-width','border-bottom-width','border-left-width','border-style','border-color','border-radius','font-family','font-size','font-weight','font-style','font-stretch','font-kerning','font-feature-settings','font-variation-settings','font-synthesis','line-height','letter-spacing','word-spacing','white-space','tab-size','overflow-wrap','word-break','text-align','text-indent','direction','text-decoration-line','text-decoration-color','text-decoration-style','text-decoration-thickness','text-underline-offset','text-shadow','color','opacity','vertical-align','overflow','margin-top','margin-right','margin-bottom','margin-left']);
  function capture(node,depth=0){
    if(depth>40)throw Error('文字结构过深，请简化后导出');
    if(node.nodeType===Node.TEXT_NODE)return node.textContent;
    if(node.nodeType!==Node.ELEMENT_NODE)return '';
    const computed=getComputedStyle(node),styles={};
    for(const key of properties)styles[key]=computed.getPropertyValue(key);
    return {tag:tags.has(node.tagName)?node.tagName:'SPAN',styles,children:[...node.childNodes].map(n=>capture(n,depth+1))};
  }
  function restore(data,depth=0){
    if(depth>40)throw Error('文字结构过深，请简化后导出');
    if(typeof data==='string')return document.createTextNode(data);
    if(!data||!tags.has(data.tag))throw Error('文字快照格式不正确');
    const node=document.createElement(data.tag);
    for(const [key,value]of Object.entries(data.styles||{}))if(properties.has(key)&&typeof value==='string'&&!/url\s*\(|[{}]/i.test(value))node.style.setProperty(key,value);
    for(const child of data.children||[])node.append(restore(child,depth+1));return node;
  }
  window.NotePNGText={capture,restore};
})();
