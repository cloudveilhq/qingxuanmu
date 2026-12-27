(function(root){
  const DEFAULT='NoteHandwriting';
  function validFamily(value){return typeof value==='string'&&value.length<=120&&value===value.trim()&&/^[\p{L}\p{M}\p{N} ._()+&,'-]+$/u.test(value);}
  function normalizeFonts(values){
    const found=new Map([[DEFAULT.toLowerCase(),{family:DEFAULT,label:'马善政手写体',aliases:[DEFAULT,'Ma Shan Zheng','马善政手写体']}]]);
    for(const value of Array.isArray(values)?values:[]){if(!value||!validFamily(value.family)||value.family.startsWith('@'))continue;const aliases=[value.family,...(Array.isArray(value.aliases)?value.aliases:[])].filter(validFamily);const key=value.family.toLowerCase(),old=found.get(key);if(old){old.aliases=[...new Set([...old.aliases,...aliases])];continue;}const chinese=aliases.find(s=>/[\u3400-\u9fff]/.test(s));found.set(key,{family:value.family,label:chinese&&chinese!==value.family?chinese+' / '+value.family:value.family,aliases:[...new Set(aliases)]});}
    const [first,...rest]=[...found.values()];return [first,...rest.sort((a,b)=>a.label.localeCompare(b.label,'zh-CN'))];
  }
  const fold=value=>value.trim().toLocaleLowerCase();
  function matches(fonts,query){const key=fold(query);return fonts.filter(f=>!key||[f.label,...f.aliases].some(name=>fold(name).includes(key))).sort((a,b)=>Number(!a.aliases.some(s=>fold(s).startsWith(key)))-Number(!b.aliases.some(s=>fold(s).startsWith(key))));}
  function completion(font,query){if(!font||!query)return '';const match=font.aliases.find(s=>fold(s).startsWith(fold(query)));return match?query+match.slice(query.length):'';}
  function mount({input,list,ghost,toggle,getFonts,onConfirm,onError=()=>{}}){
    let current=DEFAULT,rows=[],index=0,open=false,composing=false,editing=false;
    list.setAttribute('popover','manual');
    const label=family=>getFonts().find(f=>f.family.toLowerCase()===family.toLowerCase())?.label||family;
    function close(){open=false;if(list.matches(':popover-open'))list.hidePopover();list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');ghost.textContent='';}
    function draw(){const handle=list.querySelector('.font-list-resize');list.replaceChildren();rows.forEach((font,i)=>{const option=document.createElement('div');option.id=list.id+'-'+i;option.setAttribute('role','option');option.setAttribute('aria-selected',String(i===index));option.className='font-option';option.textContent=font.label;option.onpointerdown=event=>{if(event.button!==0)return;event.preventDefault();confirm(font);};list.append(option);});if(!rows.length){const empty=document.createElement('div');empty.className='font-empty';empty.textContent='没有匹配字体';list.append(empty);}if(handle)list.append(handle);const text=completion(rows[index],input.value);ghost.textContent=text;input.setAttribute('aria-activedescendant',rows.length?list.id+'-'+index:'');list.children[index]?.scrollIntoView({block:'nearest'});}
    function show(all=false){
      if(input.disabled)return;open=true;list.hidden=false;if(!list.matches(':popover-open'))list.showPopover();input.setAttribute('aria-expanded','true');rows=matches(getFonts(),all?'':input.value);index=0;draw();
      const r=input.closest('.font-combo').getBoundingClientRect(),width=Math.min(Math.max(280,r.width),innerWidth-16);let below=innerHeight-r.bottom-12,above=r.top-12;for(const other of document.querySelectorAll('.font-combo input')){if(other===input)continue;const box=other.getBoundingClientRect();if(!box.height)continue;if(box.top>=r.bottom-1)below=Math.min(below,box.top-r.bottom-6);if(box.bottom<=r.top+1)above=Math.min(above,r.top-box.bottom-6);}const done=document.getElementById('properties-done');if(done){const box=done.getBoundingClientRect();if(box.height){if(box.top>=r.bottom-1)below=Math.min(below,box.top-r.bottom-6);if(box.bottom<=r.top+1)above=Math.min(above,r.top-box.bottom-6);}}below=Math.max(0,below);above=Math.max(0,above);const down=below>=120||below>=above,available=Math.max(32,down?below:above),height=Math.min(available,parseFloat(list.style.height)||360);
      Object.assign(list.style,{position:'fixed',margin:'0',left:Math.max(8,Math.min(r.left,innerWidth-width-8))+'px',right:'auto',bottom:'auto',top:(down?r.bottom+3:Math.max(8,r.top-height-3))+'px',width:width+'px',height:height+'px',maxHeight:available+'px',minHeight:Math.min(96,available)+'px'});
      list.querySelector('.font-list-resize')?.remove();const handle=document.createElement('div');handle.className='font-list-resize';handle.setAttribute('role','separator');handle.setAttribute('aria-label','拖动调整字体列表高度');handle.title='拖动底边调整列表高度';list.append(handle);
      handle.onpointerdown=event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();const y=event.clientY,h=list.getBoundingClientRect().height;handle.setPointerCapture(event.pointerId);
        handle.onpointermove=move=>{const top=parseFloat(list.style.top),max=Math.max(32,innerHeight-top-8);list.style.maxHeight=max+'px';list.style.height=Math.max(Math.min(96,max),Math.min(max,h+move.clientY-y))+'px';};
        handle.onpointerup=up=>{handle.onpointermove=null;handle.releasePointerCapture(up.pointerId);};handle.onlostpointercapture=()=>handle.onpointermove=null;
      };
    }
    function confirm(font){if(!font)return;current=font.family;input.value=font.label;editing=false;close();onConfirm(font.family);}
    input.addEventListener('focus',()=>{if(window.NoteEditMenuHolding===input)return;editing=false;input.select();show(true);});
    input.addEventListener('pointerdown',()=>{if(!open&&!input.disabled)show(true);});
    input.addEventListener('input',()=>{editing=true;if(!composing)show();});
    input.addEventListener('compositionstart',()=>{composing=true;ghost.textContent='';});input.addEventListener('compositionend',()=>{composing=false;editing=true;show();});
    input.addEventListener('keydown',event=>{
      if(composing||event.isComposing||event.keyCode===229)return;
      if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();event.stopPropagation();if(!open)show();else{index=(index+(event.key==='ArrowDown'?1:-1)+rows.length)%Math.max(1,rows.length);draw();}return;}
      if(event.key==='Tab'&&!event.shiftKey&&open&&editing&&rows.length){event.preventDefault();event.stopPropagation();input.value=rows[index].label;ghost.textContent='';editing=false;rows=matches(getFonts(),input.value);index=0;draw();return;}
      if(event.key==='Enter'){event.preventDefault();event.stopPropagation();if(!open){input.select();show(true);return;}const exact=getFonts().find(f=>[f.label,...f.aliases].some(s=>fold(s)===fold(input.value)));if(exact||rows[index])confirm(exact||rows[index]);else onError('未找到已安装字体，请修改输入或选择候选。');return;}
      if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();input.value=label(current);editing=false;close();}
    });
    input.addEventListener('blur',()=>{if(window.NoteEditMenuHolding===input){close();return;}input.value=label(current);editing=false;close();});
    toggle.addEventListener('pointerdown',event=>event.preventDefault());toggle.onclick=()=>{if(input.disabled)return;if(open){close();return;}input.focus();show(!editing);};
    document.addEventListener('pointerdown',event=>{if(!input.closest('.font-combo').contains(event.target))close();});
    return {set(family,mixed=false){current=family||DEFAULT;if(document.activeElement!==input&&window.NoteEditMenuHolding!==input){const value=mixed?'':label(current);if(input.value!==value)input.value=value;input.placeholder=mixed?'多种字体':'输入字体名';close();}},refresh(){if(open)show(!editing);else if(document.activeElement!==input&&window.NoteEditMenuHolding!==input){const value=label(current);if(input.value!==value)input.value=value;}},close};
  }
  const api={DEFAULT,validFamily,normalizeFonts,matches,completion,mount};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FontPicker=api;
})(typeof window!=='undefined'?window:globalThis);
