// Dynamic shape properties; stable controls are reused in the compact property popup.
(() => {
  const $=id=>document.getElementById(id),geometry=window.NoteShapeGeometry;
  const defaults={fill:'none',strokeWidth:2,mode:'regular',count:5,radius:60,innerRatio:.5,startAngle:-90,bottomHorizontal:true};
  let keepRatio=false,updating=false;
  const panel=$('shape-properties');
  function section(className){const node=document.createElement('div');node.className='prop-section '+className;panel.append(node);return node;}
  function number(parent,id,label,value,min,max,step='any'){
    const wrap=document.createElement('label');wrap.className='prop-section';const text=document.createElement('span');text.className='prop-label';text.textContent=label;
    const input=document.createElement('input');Object.assign(input,{id,type:'number',value,min,max,step});input.setAttribute('aria-label',label);input.title=label;wrap.append(text,input);parent.append(wrap);return input;
  }
  function checkbox(parent,id,label){const wrap=document.createElement('label');wrap.className='prop-section shape-checkbox';const input=document.createElement('input');input.id=id;input.type='checkbox';input.setAttribute('aria-label',label);wrap.append(input,document.createTextNode(label));parent.append(wrap);return input;}
  function button(parent,id,label,action){const b=document.createElement('button');b.id=id;b.textContent=label;b.title=label;b.onclick=()=>guard(action);parent.append(b);return b;}
  function guard(action){if(locked)return;try{action();}catch(error){status.textContent=error.message;update();}}
  const modeSection=section('shape-mode-controls'),mode=document.createElement('select');mode.id='polygon-mode';mode.setAttribute('aria-label','多边形模式');for(const [key,label] of [['regular','正多边形'],['star','星形']])mode.add(new Option(label,key));modeSection.append(mode);
  const fillSection=section('shape-fill-controls'),filled=checkbox(fillSection,'shape-filled','填充'),fill=document.createElement('input');Object.assign(fill,{id:'shape-fill',type:'color',value:'#225570'});fill.setAttribute('aria-label','填充颜色');fillSection.append(fill);
  const stroke=number(section('shape-stroke-controls'),'shape-stroke-width','线宽',2,.25,100,.25);
  const sizeSection=section('shape-size-controls'),width=number(sizeSection,'shape-width','宽',100,1,1e7),height=number(sizeSection,'shape-height','高',100,1,1e7),ratio=checkbox(sizeSection,'shape-keep-ratio','等比');
  const params=section('shape-param-controls'),count=number(params,'shape-count','边数',5,3,200,1),radius=number(params,'shape-radius','外半径',60,1,1e6),innerRatio=number(params,'shape-inner-ratio','内外比',.5,.001,.999,.01),innerRadius=number(params,'shape-inner-radius','内半径',30,.001,1e6),phase=number(params,'shape-start-angle','起始角度',-90,-36000,36000);
  const bottomHorizontal=checkbox(params,'shape-bottom-horizontal','底边水平');bottomHorizontal.checked=true;bottomHorizontal.title='预览时自动将正多边形的底边摆平；取消后可自定义起始角度';
  const lengths=new Set([stroke,width,height,radius,innerRadius]);
  const numberValue=input=>lengths.has(input)?NoteUnits.toPixels(input.value,NoteUI.unit):Number(input.value);
  const confirm=button(params,'shape-preview','进入放置',()=>drawing.arm());
  const typeLabel=document.createElement('span');typeLabel.className='shape-type-label';typeLabel.textContent='类型';modeSection.prepend(typeLabel);
  let sheetLayout=null;
  function restoreSettings(){
    if(!sheetLayout)return;
    params.append(confirm);panel.replaceChildren(...sheetLayout.original);sheetLayout=null;
  }
  function settings(sheet,done){
    restoreSettings();const original=[...panel.children];
    const group=(title,nodes)=>{const field=document.createElement('fieldset');field.className='shape-settings-group';const legend=document.createElement('legend');legend.textContent=title;field.append(legend,...nodes);panel.append(field);return field;};
    const type=group('图形类型',[modeSection]);
    group('外观属性',[$('line-color').closest('label'),stroke.closest('.shape-stroke-controls'),fillSection]);
    const geometryGroup=group('几何参数',[sizeSection,params]);
    const actions=document.createElement('div');actions.className='settings-actions';actions.append(done,confirm);sheet.append(actions);
    sheetLayout={original,type,geometryGroup};update();
  }
  const precisionFloat=document.createElement('div');precisionFloat.id='line-precision-float';precisionFloat.popover='manual';
  const precisionInput=document.createElement('input');Object.assign(precisionInput,{id:'line-precision',type:'text',maxLength:80,autocomplete:'off',spellcheck:false});precisionInput.setAttribute('aria-label','长度或[长度,角度]');precisionInput.title='长度或[长度,角度]，回车确认当前线段';precisionFloat.append(precisionInput);document.body.append(precisionFloat);
  const precisionUnit=document.createElement('span');precisionUnit.className='unit-suffix';precisionFloat.append(precisionUnit);
  let pointer={x:innerWidth/2,y:innerHeight/2};
  function positionPrecision(){precisionInput.style.width=Math.max(3,precisionInput.value.length)+'ch';precisionFloat.style.left=Math.max(8,Math.min(pointer.x-precisionFloat.offsetWidth/2,innerWidth-precisionFloat.offsetWidth-8))+'px';precisionFloat.style.top=Math.max(8,pointer.y-precisionFloat.offsetHeight-14)+'px';}
  function resetPrecision(){if(document.activeElement===precisionInput)canvas.focus();precisionInput.value='';precisionInput.removeAttribute('aria-invalid');if(precisionFloat.matches(':popover-open'))precisionFloat.hidePopover();}
  function focusPrecision(value){precisionInput.value=value;precisionInput.removeAttribute('aria-invalid');precisionFloat.showPopover();positionPrecision();precisionInput.focus();precisionInput.setSelectionRange(value.length,value.length);drawing.refresh();}
  function openParameters(event){window.NoteUI.expandAt(event);$('property-popover').dataset.drawingParameters='true';$('properties-done').textContent='取消';count.focus();count.select();}
  function chosen(){return shapes.filter(i=>selected.has(i.id));}
  function source(){return draft?.kind==='stamp'?draft.item:chosen()[0];}
  function patchStyle(patch){
    const list=chosen();for(const item of list){const candidate={...item,...patch};geometry.normalize(candidate);}
    Object.assign(defaults,patch);for(const item of list)Object.assign(item,patch);
    if(draft?.kind==='shape'||draft?.kind==='stamp')Object.assign(draft.item,patch);
    if(draft?.kind==='polyline')Object.assign(draft,patch);
    applyView();if(list.length)changed();
  }
  function patchParameter(key,value){
    const item=source(),config=item&&geometry.parametric(item)?item:defaults;
    const patch=key==='innerRadius'?{innerRatio:value/config.radius}:{[key]:value};
    const candidate={...config,...patch,type:item?.type||defaults.mode,x:item?.x||0,y:item?.y||0,scaleX:item?.scaleX??1,scaleY:item?.scaleY??1};
    geometry.normalize(candidate);Object.assign(config,patch);if(draft?.kind==='stamp'&&draft.bottomHorizontal)config.startAngle=geometry.bottomEdgeAngle(config.count);if(item&&draft?.kind!=='stamp')changed();applyView();
  }
  function resize(key,value){const list=chosen();const result=list.map(item=>{const size=geometry.dimensions(item,model.outline),factor=key==='width'?value/(size.width||1):value/(size.height||1);return geometry.size(item,key==='width'?value:keepRatio?Math.max(1,size.width*factor):Math.max(1,size.width),key==='height'?value:keepRatio?Math.max(1,size.height*factor):Math.max(1,size.height),model.outline);});result.forEach((value,index)=>Object.assign(list[index],value));applyView();if(list.length)changed();}
  filled.onchange=()=>guard(()=>patchStyle({fill:filled.checked?fill.value:'none'}));fill.oninput=()=>guard(()=>patchStyle({fill:filled.checked?fill.value:'none'}));stroke.onchange=()=>guard(()=>patchStyle({strokeWidth:numberValue(stroke)}));
  width.onchange=()=>guard(()=>resize('width',numberValue(width)));height.onchange=()=>guard(()=>resize('height',numberValue(height)));ratio.onchange=()=>keepRatio=ratio.checked;
  mode.onchange=()=>guard(()=>{drawing.finish();defaults.mode=mode.value;if(defaults.mode==='star')defaults.count=Math.min(100,Math.max(2,defaults.count));else if(defaults.mode==='regular')defaults.count=Math.max(3,defaults.count);selected.clear();tool='polygon';applyView();if(!$('property-popover').matches(':popover-open'))canvas.focus();});
  bottomHorizontal.onchange=()=>guard(()=>{defaults.bottomHorizontal=bottomHorizontal.checked;if(draft?.kind==='stamp'&&draft.item.type==='regular'){draft.bottomHorizontal=bottomHorizontal.checked;draft.item.startAngle=bottomHorizontal.checked?geometry.bottomEdgeAngle(draft.item.count):defaults.startAngle;}applyView();});
  for(const [input,key] of [[count,'count'],[radius,'radius'],[innerRatio,'innerRatio'],[innerRadius,'innerRadius'],[phase,'startAngle']])input.onchange=()=>guard(()=>patchParameter(key,numberValue(input)));
  precisionInput.oninput=()=>{try{geometry.parsePrecision(precisionInput.value,NoteUnits.factor(NoteUI.unit));precisionInput.removeAttribute('aria-invalid');}catch{precisionInput.setAttribute('aria-invalid','true');}positionPrecision();drawing.refresh();};
  precisionInput.onkeydown=event=>{if(event.isComposing)return;if(event.key==='Enter'){event.preventDefault();event.stopPropagation();guard(()=>drawing.precision());}else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();resetPrecision();drawing.refresh();}};
  $('property-popover').addEventListener('keydown',event=>{if(!$('property-popover').dataset.drawingParameters||event.isComposing)return;if(event.key==='Escape'){event.preventDefault();event.stopPropagation();$('property-popover').hidePopover();canvas.focus();}else if(event.key==='Enter'&&event.target.tagName!=='BUTTON'&&event.target.tagName!=='SELECT'){event.preventDefault();event.stopPropagation();if(event.target.checkValidity&&!event.target.checkValidity()){event.target.reportValidity();return;}event.target.blur();confirm.click();}});
  $('property-popover').addEventListener('toggle',()=>{if(!$('property-popover').matches(':popover-open'))delete $('property-popover').dataset.drawingParameters;});
  function put(input,value){if(lengths.has(input)){NoteUnits.field(input,NoteUI.unit);value=NoteUnits.fromPixels(value,NoteUI.unit);}if(document.activeElement!==input)input.value=value;}
  function update(){
    if(updating)return;updating=true;
    precisionUnit.textContent=NoteUI.unit;
    try{
      const item=source(),kind=item?.type||tool,polygonTool=tool==='polygon',showParams=geometry.parametric(item||{})||polygonTool;
      $('shape-label').textContent={rect:'矩形',ellipse:'椭圆',arrow:'箭头',polyline:'折线',polygon:'多边形',regular:'正多边形',star:'星形'}[kind]||'图形';
      modeSection.hidden=!polygonTool;put(mode,defaults.mode);
      const closed=geometry.closed(item||{type:polygonTool?defaults.mode:kind}),fillValue=item?.fill??defaults.fill;
      filled.disabled=locked||!closed;fill.disabled=locked||!closed||fillValue==='none';filled.checked=fillValue!=='none';put(fill,fillValue==='none'?fill.value:fillValue);put(stroke,item?.strokeWidth??defaults.strokeWidth);
      sizeSection.hidden=!item||!!draft;for(const control of [width,height,ratio])control.disabled=locked||!item;
      if(item){const dimensions=geometry.dimensions(item,model.outline);put(width,Math.round(dimensions.width*1000)/1000);put(height,Math.round(dimensions.height*1000)/1000);}
      params.hidden=!showParams;const p=item&&geometry.parametric(item)?item:defaults,isStar=(item?.type||defaults.mode)==='star';
      count.min=isStar?2:3;count.max=isStar?100:200;count.setAttribute('aria-label',isStar?'尖角数量':'边数');count.closest('label').querySelector('span').textContent=isStar?'尖角':'边数';
      const newRegular=!isStar&&(!item||draft?.kind==='stamp'),autoBottom=newRegular&&(draft?.kind==='stamp'?draft.bottomHorizontal:defaults.bottomHorizontal);
      bottomHorizontal.closest('label').hidden=!newRegular;bottomHorizontal.checked=!!autoBottom;bottomHorizontal.disabled=locked;phase.disabled=locked||autoBottom;
      for(const [input,value] of [[count,p.count],[radius,p.radius],[innerRatio,p.innerRatio??.5],[innerRadius,p.radius*(p.innerRatio??.5)],[phase,autoBottom?geometry.bottomEdgeAngle(p.count):p.startAngle]])put(input,value);
      innerRatio.closest('label').hidden=innerRadius.closest('label').hidden=!isStar;
      confirm.hidden=!!item&&draft?.kind!=='stamp';confirm.disabled=locked||draft?.kind==='stamp';
      if(sheetLayout){sheetLayout.type.hidden=modeSection.hidden;sheetLayout.geometryGroup.hidden=sizeSection.hidden&&params.hidden;}
      if(draft?.kind!=='polyline')resetPrecision();
      if(polygonTool&&!draft)$('tool-help').textContent='单击画布空白处设置正多边形／星形；确认后↑↓调整数量，←→缩放，左键放置。';
    }finally{updating=false;}
  }
  window.NoteShapeUI={update,settings,restoreSettings,resetPrecision,focusPrecision,openParameters,pointer:event=>{if(!canvas.contains(event.target))return;pointer={x:event.clientX,y:event.clientY};if(precisionFloat.matches(':popover-open'))positionPrecision();},style:()=>({color:lineColor,fill:defaults.fill,strokeWidth:defaults.strokeWidth}),parameters:()=>({...defaults}),unitChanged:(from,to)=>{if(precisionInput.value&&precisionInput.getAttribute("aria-invalid")!=="true"){const value=geometry.parsePrecision(precisionInput.value,NoteUnits.factor(from));precisionInput.value="["+NoteUnits.fromPixels(value.length,to)+(value.angle===undefined?"":","+value.angle)+"]";}},precision:()=>geometry.parsePrecision(precisionInput.value,NoteUnits.factor(NoteUI.unit)),committed:item=>{if(geometry.parametric(item))for(const key of ['count','radius','innerRatio','startAngle'])if(item[key]!==undefined)defaults[key]=item[key];}};
  updateControls();
})();
