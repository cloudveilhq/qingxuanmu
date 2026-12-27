(function(root){
  const rich=typeof module!=='undefined'&&module.exports?require('./note-rich-text'):root.NoteRichText;
  const transform=typeof module!=='undefined'&&module.exports?require('./note-transform'):root.NoteTransform;
  const geometry=typeof module!=='undefined'&&module.exports?require('./note-shape-geometry'):root.NoteShapeGeometry;
  const mind=typeof module!=='undefined'&&module.exports?require('./mindmap-model'):root.MindMapModel;
  const MIN_ZOOM=1e-9;
  const finite=value=>Number.isFinite(value)&&Math.abs(value)<=1e9;
  function id(value){if(typeof value!=='string'||!value||value.length>100)throw Error('画布标识不正确');return value;}
  function group(item){return item.groupId?{groupId:id(item.groupId)}:{};}
  function appearance(item,text=false){const result={};if(item.color!==undefined){if(typeof item.color!=='string'||!/^#[0-9a-f]{6}$/i.test(item.color))throw Error('颜色格式不正确');result.color=item.color;}if(text&&item.fontSize!==undefined){if(!Number.isFinite(item.fontSize)||item.fontSize<8||item.fontSize>200)throw Error('字号应为8至200');result.fontSize=item.fontSize;}return result;}
  function layer(item){if(item.zOrder===undefined)return {};if(!Number.isSafeInteger(item.zOrder)||item.zOrder<0||item.zOrder>1000000)throw Error('对象层叠顺序不正确');return {zOrder:item.zOrder};}
  function textBox(item){const result={};if(item.sizeMode!==undefined){if(!['auto','manual'].includes(item.sizeMode))throw Error('文字尺寸模式不正确');result.sizeMode=item.sizeMode;}if(item.textAlign!==undefined){if(!['left','center','right'].includes(item.textAlign))throw Error('文字对齐方式不正确');result.textAlign=item.textAlign;}return result;}
  function fonts(item){const result={};for(const key of ['fontZh','fontEn'])if(item[key]!==undefined){if(typeof item[key]!=='string'||item[key].length>120||!item[key]||item[key]!==item[key].trim()||!/^[\p{L}\p{M}\p{N} ._()+&,'-]+$/u.test(item[key]))throw Error('字体名称格式不正确');result[key]=item[key];}return result;}
  function point(value){if(!value||!finite(value.x)||!finite(value.y))throw Error('图形坐标不正确');return {x:value.x,y:value.y};}
  function normalizeCanvas(record){
    if(!record||!Array.isArray(record.blocks)||record.blocks.length>2000)throw Error('画布文字格式不正确');
    const ids=new Set(),check=value=>{id(value);if(ids.has(value))throw Error('画布元素标识重复');ids.add(value);return value;};
    const blocks=record.blocks.map(b=>{
      if(typeof b.text!=='string'||![b.x,b.y,b.width].every(finite)||b.width<18||b.width>4000)throw Error('画布文字格式不正确');
      return {id:check(b.id),x:b.x,y:b.y,width:b.width,text:b.text,...textBox(b),...mind.style(b),...transform.metadata(b),...layer(b),...group(b),...appearance(b,true),...fonts(b),...rich.style(b),...(b.runs!==undefined?{runs:rich.normalize(b.runs,b.text)}:{})};
    });
    const text=blocks.map(b=>b.text).join('\n');if(text.length>200000)throw Error('单张画布文字超过20万字');
    if(record.shapes!==undefined&&!Array.isArray(record.shapes))throw Error('图形格式不正确');
    if((record.shapes||[]).length>2000)throw Error('图形超过2000个');
    const shapes=(record.shapes||[]).map(s=>{
      const base={id:check(s.id),type:s.type,...transform.metadata(s),...layer(s),...group(s),...appearance(s)};
      return {...base,...geometry.normalize(s)};
    });
    const v=record.view;if(!v||![v.x,v.y,v.zoom].every(finite)||v.zoom<MIN_ZOOM||v.zoom>3)throw Error('画布位置不正确');
    if(record.textStyle!==undefined&&(!record.textStyle||typeof record.textStyle!=='object'||Array.isArray(record.textStyle)))throw Error('画布默认文字样式不正确');
    return {...(record.mindMaps!==undefined?{mindMaps:mind.normalize(record.mindMaps,blocks)}:{}),blocks,shapes,view:{x:v.x,y:v.y,zoom:v.zoom},text,...(record.textStyle?{textStyle:fonts(record.textStyle)}:{})};
  }
  const hasTextContent=text=>/[^\s\u200b-\u200d\ufeff]/u.test(text||'');
  const hasCanvasContent=canvas=>(canvas?.shapes?.length||0)>0||(canvas?.mindMaps?.length||0)>0||(canvas?.blocks||[]).some(b=>hasTextContent(b.text));
  function nextCanvasTitle(canvases,openIds=[]){const open=new Set(openIds),used=new Set();for(const c of canvases){const match=/^画布\s*([1-9]\d*)$/.exec(c.title);if(match&&(hasCanvasContent(c)||open.has(c.id)))used.add(Number(match[1]));}let n=1;while(used.has(n))n++;return '画布'+n;}
  function normalizeLibrary(record){
    if(![3,4,5,6].includes(record?.version)||!Array.isArray(record.canvases)||(record.canvases.length===0&&record.version<6)||record.canvases.length>100)throw Error('画布集格式不正确（最多100张）');
    if(!record.canvases.length){if(record.activeId!=='')throw Error('当前画布不存在');return {version:6,activeId:'',canvases:[],text:'',blocks:[],shapes:[],view:{x:0,y:0,zoom:1}};}
    const ids=new Set();let chars=0,objects=0,vertices=0;
    const canvases=record.canvases.map(c=>{
      if(ids.has(id(c.id)))throw Error('画布标识重复');ids.add(c.id);
      if(typeof c.title!=='string'||!c.title.trim()||c.title.length>60)throw Error('画布名称应为1至60字');
      const data=normalizeCanvas(c);if(record.version<6&&data.blocks.some(b=>b.width<80))throw Error('紧凑文字需要新版画布格式');if(record.version<5&&data.mindMaps?.length)throw Error('思维导图需要新版画布格式');chars+=data.text.length;objects+=data.blocks.length+data.shapes.length;vertices+=data.shapes.reduce((n,s)=>n+(s.points?.length||(geometry.parametric(s)?s.count*(s.type==='star'?2:1):0)),0);
      return {...(data.mindMaps!==undefined?{mindMaps:data.mindMaps}:{}),id:c.id,title:c.title.trim(),blocks:data.blocks,shapes:data.shapes,view:data.view,...(data.textStyle?{textStyle:data.textStyle}:{})};
    });
    if(chars>2000000)throw Error('画布集文字超过总量限制');
    if(objects>20000||vertices>100000)throw Error('画布集元素超过总量限制，请分文件保存');
    const active=canvases.find(c=>c.id===record.activeId);if(!active)throw Error('当前画布不存在');
    return {version:record.version,activeId:active.id,canvases,text:active.blocks.map(b=>b.text).join('\n'),blocks:active.blocks,shapes:active.shapes,view:active.view};
  }
  function outline(item,textHeight=44,zoom=1){
    if(item.type==='arrow'&&item.arrowStyle==='tapered')return arrowPoints(item);
    if(item.type==='arrow'){const [a,b]=item.points,angle=Math.atan2(b.y-a.y,b.x-a.x),size=Math.min((item.arrowSize||14)/zoom,Math.hypot(b.x-a.x,b.y-a.y)*.4);return [a,b,...[-.5,.5].map(offset=>({x:b.x-size*Math.cos(angle+offset),y:b.y-size*Math.sin(angle+offset)}))];}
    if(geometry.parametric(item))return geometry.vertices(item);
    if(item.points)return item.points;
    const corners=transform.corners({x:item.x,y:item.y,width:item.width,height:item.height||textHeight});return item.rotation?corners.map(p=>transform.rotate(p,item.rotation,{x:item.x,y:item.y})):corners;
  }
  function bounds(item,textHeight=44,zoom=1){return transform.aabb(outline(item,textHeight,zoom));}
  function box(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)};}
  function move(item,dx,dy){if(item.points)item.points=item.points.map(p=>({x:p.x+dx,y:p.y+dy}));else{item.x+=dx;item.y+=dy;}}
  function duplicate(items,dx,dy,newId){const groups=new Map();return items.map(item=>{const copy=JSON.parse(JSON.stringify(item));copy.id=newId();if(copy.groupId){if(!groups.has(copy.groupId))groups.set(copy.groupId,newId());copy.groupId=groups.get(copy.groupId);}move(copy,dx,dy);return copy;});}
  function constrain(dx,dy,shift,axis){if(!shift)return {dx,dy,axis:null};const chosen=axis||(dx||dy?Math.abs(dx)>=Math.abs(dy)?'x':'y':null);return {dx:chosen==='y'?0:dx,dy:chosen==='x'?0:dy,axis:chosen};}
  function arrowPoints(item){const [a,b]=item.points,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);if(!length)return [a,b];const ux=dx/length,uy=dy/length,size=Math.min(item.arrowSize||24,length*.6),neck={x:b.x-ux*size,y:b.y-uy*size};const side=(p,w)=>({x:p.x-uy*w,y:p.y+ux*w});return [a,side(neck,size*.24),side(neck,size*.5),b,side(neck,-size*.5),side(neck,-size*.24)];}
  function units(items,getBounds=bounds){const map=new Map();for(const item of items){const key=item.groupId?'g:'+item.groupId:'i:'+item.id;if(!map.has(key))map.set(key,{id:key,items:[]});map.get(key).items.push(item);}return [...map.values()].map(unit=>{const boxes=unit.items.map(item=>getBounds(item)),x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return {...unit,bounds:{x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y}};});}
  function marquee(items,box,mode='contain',getBounds=bounds){const contains=b=>b.x>=box.x&&b.y>=box.y&&b.x+b.width<=box.x+box.width&&b.y+b.height<=box.y+box.height,intersects=b=>b.x<=box.x+box.width&&b.x+b.width>=box.x&&b.y<=box.y+box.height&&b.y+b.height>=box.y;return units(items,getBounds).filter(u=>mode==='touch'?u.items.some(i=>intersects(getBounds(i))):contains(u.bounds)).flatMap(u=>u.items.map(i=>i.id));}
  function align(items,edge,keyId=null,getBounds=bounds){const list=units(items,getBounds);if(list.length<2)return false;const axis=['left','right','centerX'].includes(edge)?'x':'y',size=axis==='x'?'width':'height',far=['right','bottom'].includes(edge),center=['centerX','centerY'].includes(edge),factor=center?.5:far?1:0,key=list.find(u=>u.id===keyId||u.items.some(i=>i.id===keyId));const values=list.map(u=>u.bounds[axis]+factor*u.bounds[size]),target=key?key.bounds[axis]+factor*key.bounds[size]:center?(Math.min(...list.map(u=>u.bounds[axis]))+Math.max(...list.map(u=>u.bounds[axis]+u.bounds[size])))/2:far?Math.max(...values):Math.min(...values);for(const unit of list){if(unit===key)continue;const delta=target-unit.bounds[axis]-factor*unit.bounds[size];unit.items.forEach(i=>move(i,axis==='x'?delta:0,axis==='y'?delta:0));}return true;}
  function distribute(items,axis,getBounds=bounds){const size=axis==='x'?'width':'height',list=units(items,getBounds).sort((a,b)=>a.bounds[axis]-b.bounds[axis]||a.id.localeCompare(b.id));if(list.length<3)return false;const first=list[0].bounds,last=list.at(-1).bounds,gap=(last[axis]+last[size]-first[axis]-list.reduce((n,u)=>n+u.bounds[size],0))/(list.length-1);let cursor=first[axis]+first[size]+gap;for(const unit of list.slice(1,-1)){const delta=cursor-unit.bounds[axis];unit.items.forEach(i=>move(i,axis==='x'?delta:0,axis==='y'?delta:0));cursor+=unit.bounds[size]+gap;}return true;}
  // Missing fields keep legacy SVG-below-text order. New unranked objects go on top
  // once ordering has been explicitly edited, without rewriting on load.
  function stackOrder(items){const legacy=[...items.filter(i=>i.type),...items.filter(i=>!i.type)],max=Math.max(-1,...legacy.map(i=>i.zOrder??-1));return legacy.map((item,index)=>({item,index,key:item.zOrder??(max<0?index:max+1+index)})).sort((a,b)=>a.key-b.key||a.index-b.index).map(v=>v.item);}
  function reorder(items,ids,action){
    if(!['top','bottom','forward','backward'].includes(action))throw Error('不支持的层叠操作');
    const ordered=stackOrder(items),map=new Map(),selectedKeys=new Set();
    ordered.forEach((item,index)=>{const key=item.groupId?'g:'+item.groupId:'i:'+item.id;if(!map.has(key))map.set(key,{key,items:[],index});const unit=map.get(key);unit.items.push(item);unit.index=index;if(ids.has(item.id))selectedKeys.add(key);});
    if(!selectedKeys.size)return false;const list=[...map.values()].sort((a,b)=>a.index-b.index),chosen=u=>selectedKeys.has(u.key);let next=[...list];
    if(action==='top')next=[...list.filter(u=>!chosen(u)),...list.filter(chosen)];
    else if(action==='bottom')next=[...list.filter(chosen),...list.filter(u=>!chosen(u))];
    else if(action==='forward'){for(let i=next.length-2;i>=0;i--)if(chosen(next[i])&&!chosen(next[i+1]))[next[i],next[i+1]]=[next[i+1],next[i]];}
    else for(let i=1;i<next.length;i++)if(chosen(next[i])&&!chosen(next[i-1]))[next[i-1],next[i]]=[next[i],next[i-1]];
    const flat=next.flatMap(u=>u.items);if(flat.every((item,index)=>item===ordered[index]))return false;flat.forEach((item,index)=>item.zOrder=index);return true;
  }
  function fitView(boxes,width,height,padding=32){
    if(!boxes.length)return {x:0,y:0,zoom:1};
    const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y)),right=Math.max(...boxes.map(b=>b.x+b.width)),bottom=Math.max(...boxes.map(b=>b.y+b.height)),gap=Math.min(padding,width*.2,height*.2),zoom=Math.max(MIN_ZOOM,Math.min(1,(width-gap*2)/Math.max(1,right-x),(height-gap*2)/Math.max(1,bottom-y)));
    return {x:Math.max(-1e9,Math.min(1e9,width/2-(x+(right-x)/2)*zoom)),y:Math.max(-1e9,Math.min(1e9,height/2-(y+(bottom-y)/2)*zoom)),zoom};
  }
  const zoomLabel=zoom=>(zoom*100).toLocaleString('zh-CN',{maximumSignificantDigits:3,useGrouping:false})+'%';
  const api={MIN_ZOOM,fitView,zoomLabel,hasTextContent,hasCanvasContent,nextCanvasTitle,stackOrder,reorder,outline,align,distribute,arrowPoints,units,marquee,normalizeCanvas,normalizeLibrary,bounds,box,move,duplicate,constrain};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NoteModel=api;
})(typeof window!=='undefined'?window:globalThis);
