(()=>{
 const card=document.createElement('div');card.id='guide-card';card.hidden=true;card.setAttribute('role','status');document.body.append(card);
 let step=0,record={started:false,completed:false},startup=null,config=null,loading=false;
 const failure=error=>{status.textContent='引导未完成：'+error.message;};
 async function finish(){try{record=await window.noteApi.guideSave({started:true,completed:true});card.hidden=true;}catch(error){failure(error);}}
 function show(index){
  step=index;card.hidden=false;card.replaceChildren();
  Object.assign(card.style,{width:'320px',left:'50%',top:'50%',bottom:'auto',right:'auto',transform:'translate(-50%,-50%)'});
  const label=document.createElement('p');label.className='guide-step';label.textContent=`第 ${index+1} / 共 3 步`;card.append(label);
  const text=document.createElement('p'),key=config.global.note;
  text.textContent=[key?`随时按 ${ShortcutModel.display(key)} 叫我出来，再按一次收起`:'唤出快捷键已停用，可以在设置的「快捷键」里开启','鼠标党：双击桌面空白处也能叫我','顶部这个书签点一下就能展开'][index];card.append(text);
  const option=document.createElement('label'),checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=startup.enabled;checkbox.disabled=startup.supported===false;checkbox.id='guide-startup';
  checkbox.onchange=async()=>{checkbox.disabled=true;try{startup=await window.noteApi.guideStartup('set',checkbox.checked);}catch(error){checkbox.checked=startup.enabled;failure(error);}finally{checkbox.disabled=startup.supported===false;}};
  option.append(checkbox,document.createTextNode('开机启动'));card.append(option);
  const bar=document.createElement('div');bar.className='guide-actions';
  const skip=document.createElement('button');skip.type='button';skip.className='guide-quiet';skip.textContent='全部跳过';skip.onclick=()=>void finish();
  const next=document.createElement('button');next.type='button';next.className='guide-primary';next.textContent=index===2?'知道了':'下一步';next.onclick=()=>{if(step===2)void finish();else show(step+1);};bar.append(skip,next);card.append(bar);
 }
 async function load(replay=false){
  if(loading)return;loading=true;
  try{[record,config,startup]=await Promise.all([window.noteApi.guideLoad(),window.noteApi.shortcuts(),window.noteApi.guideStartup('get')]);if(replay||!record.started){record=await window.noteApi.guideSave({started:true,completed:record.completed});show(0);}}
  catch(error){failure(error);}finally{loading=false;}
 }
 window.NoteGuide={replay:()=>void load(true),gesture(){},onTool(){},interceptClose(){return false;}};
 void load();
})();
