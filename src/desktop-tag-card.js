// Presentation only. The journal retains unscaled editable originals.
(function(){
 async function materialize(data,fitWidth=false){
  const sample=document.createElement('div'),text={},faces=new Map(),loading=[];
  const language=(font,part)=>{font||='NoteHandwriting';const key=part+':'+font;if(faces.has(key))return faces.get(key);const alias='NoteCardFont'+faces.size,face=new FontFace(alias,font==='Noto Serif CJK SC'?'url("../assets/fonts/NotoSerifSC-VF.ttf")':font==='Noto Sans CJK SC'?'url("../assets/fonts/NotoSansSC-VF.ttf")':font==='NoteHandwriting'?'url("../assets/fonts/MaShanZheng-Regular.ttf")':'local('+JSON.stringify(font)+')',{unicodeRange:part==='en'?'U+0000-024F,U+1E00-1EFF,U+2000-206F':'U+2E80-9FFF,U+F900-FAFF,U+FE10-FE6F,U+FF00-FFEF,U+20000-323AF'});faces.set(key,alias);document.fonts.add(face);loading.push(face.load().catch(()=>{}));return alias;};sample.className='export-text';sample.style.cssText='position:absolute;left:-10000px;top:0';document.getElementById('card-content').append(sample);
  try{for(const block of data.canvas.blocks){const node=document.createElement('div');node.className='rich-text';node.style.cssText=`box-sizing:border-box;width:${block.width}px;min-height:1.7em;padding:0;border:0 solid transparent;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;font-size:${block.fontSize||22}px;color:${block.color||'#e4f8ff'};text-align:${block.textAlign||'left'}`;
   const family=style=>language(style.fontEn,'en')+','+language(style.fontZh,'zh')+',NoteHandwriting,cursive';node.style.fontFamily=family(block);NoteRichText.render(node,block,family);sample.append(node);await Promise.all(loading);await document.fonts.ready;if(fitWidth){const maximum=block.width;Object.assign(node.style,{width:'max-content',whiteSpace:'pre',overflowWrap:'normal'});block.width=Math.min(maximum,Math.max(64,Math.ceil(node.getBoundingClientRect().width)));Object.assign(node.style,{width:block.width+'px',whiteSpace:'pre-wrap',overflowWrap:'anywhere'});}text[block.id]={height:node.offsetHeight,node:NotePNGText.capture(node)};node.remove();}
   return {...data,text,fonts:[]};
  }finally{sample.remove();}
 }
 window.setDesktopCardPinned=value=>document.getElementById('desktop-card').classList.toggle('is-pinned',!!value);
 window.renderDesktopCard=async function(data,layout,appearance='decorative',limits={maxWidth:320,maxHeight:420}){
  data=JSON.parse(JSON.stringify(data));for(const block of data.canvas.blocks){block.fontSize=18;block.fontZh=block.fontEn='Noto Serif CJK SC';for(const run of block.runs||[]){run.fontSize=18;run.fontZh=run.fontEn='Noto Serif CJK SC';}}
  const skin=window.NoteTagSkins?.get(appearance)||window.NoteTagSkins?.get('a-day');if(skin){document.getElementById('desktop-card').dataset.skin=skin.id;document.documentElement.dataset.theme=skin.mode==='night'?'dark':'light';}
  document.getElementById('export-world').replaceChildren();document.getElementById('desktop-card').dataset.appearance=appearance;
  const compact=data.canvas.blocks.length===1&&!data.canvas.shapes.length;document.getElementById('desktop-card').classList.toggle('is-compact-text',compact);
  let cardWidth=Math.min(limits.width||320,limits.maxWidth,320);const bodyTop=48,bottom=16;
  const textOnly=data.canvas.blocks.length>0&&!data.canvas.shapes.length;
  if(textOnly){
   data=JSON.parse(JSON.stringify(data));let top=0;
   data.canvas.blocks.sort((a,b)=>a.y-b.y||a.x-b.x);
   for(const block of data.canvas.blocks){block.x=0;block.y=0;block.width=cardWidth-32;block.rotation=0;block.fontSize=18;block.textAlign='left';block.background='none';block.borderTransparency=100;for(const run of block.runs||[])run.fontSize=18;}
   data=await materialize(data,compact&&!limits.width);
   if(compact&&!limits.width)cardWidth=Math.max(128,data.canvas.blocks[0].width+32);
   for(const block of data.canvas.blocks){block.y=top;top+=data.text[block.id].height+8;}
   layout=NotePNGPlan.plan(data,{range:'all',scale:1,background:'transparent'});
  }
  if(!layout){data=await materialize(data);layout=NotePNGPlan.plan(data,{range:'all',scale:1,background:'transparent'});}
  // Remove PNG's sharing margin; the card supplies its own content padding.
  const box={x:layout.box.x+24,y:layout.box.y+24,width:Math.max(1,layout.box.width-48),height:Math.max(1,layout.box.height-48)};
  if(textOnly){box.x=0;box.y=0;box.width=Math.max(...data.canvas.blocks.map(block=>block.width));box.height=Math.max(...data.canvas.blocks.map(block=>block.y+data.text[block.id].height));}
  await window.renderPNG(data,{...layout,box});
  for(const holder of document.querySelectorAll('.export-text')){const block=data.canvas.blocks.find(b=>b.id===holder.dataset.id);holder.firstElementChild.style.textAlign=block?.textAlign||'left';}
  // Skin contrast is presentation-only; editable originals retain their colours.
  if(skin)for(const node of document.querySelectorAll('#card-content .export-text > *,#card-content .export-text span'))node.style.color=skin.text;
  const width=cardWidth-32,onlyShapes=!data.canvas.blocks.length;
  const scale=textOnly?1:Math.min(1,width/box.width,onlyShapes?172/box.height:1),x=onlyShapes?(width-box.width*scale)/2:0;
  const contentHeight=Math.ceil(box.height*scale),height=Math.max(compact?96:144,Math.min(limits.maxHeight,420,contentHeight+bodyTop+bottom)),bodyHeight=height-bodyTop-bottom,y=onlyShapes?(bodyHeight-box.height*scale)/2:0;
  document.getElementById('card-scale').style.cssText=`width:${box.width}px;height:${box.height}px;transform:translate(${x}px,${y}px) scale(${scale})`;
  document.getElementById('card-title').textContent=data.canvas.title||'轻悬幕';
  window.setDesktopCardPinned(false);
  document.documentElement.style.setProperty('--card-width',cardWidth+'px');document.documentElement.style.setProperty('--body-width',width+'px');document.documentElement.style.setProperty('--body-top',bodyTop+'px');document.documentElement.style.setProperty('--card-height',height+'px');document.documentElement.style.setProperty('--body-height',bodyHeight+'px');Object.assign(document.documentElement.style,{width:cardWidth+'px',height:height+'px',background:'transparent'});document.body.style.height=height+'px';document.body.style.background='transparent';
  await Promise.all([...document.querySelectorAll('#desktop-card img')].map(img=>img.decode()));
  if(contentHeight>16000)throw Error('便签正文过长，请分段后拖出；原始内容保留');
  void document.body.offsetHeight;return {width:cardWidth,height,viewport:{cardWidth,x:16,y:bodyTop,width,height:bodyHeight},scrollHeight:contentHeight>bodyHeight?contentHeight:0,content:{x:16+x,y:bodyTop+y,width:box.width*scale,height:Math.min(bodyHeight-y,box.height*scale),scale},glassMode:skin?.letter==='E'||appearance==='transparent'?'wallpaper-underlay':'decorative'};
 };
})();
