// Runtime-only native input mode; never written to user preferences.
function createPassthrough({win,prepare,restoreFocus,onChange=()=>{}}){
 let active=false,busy=false;
 function exit(){
  if(!active)return false;
  win.setIgnoreMouseEvents(false);win.setFocusable(true);win.setSkipTaskbar(true);active=false;
  win.webContents.send('note-passthrough',{active:false});onChange(false);return true;
 }
 return {get active(){return active;},get busy(){return busy;},exit,
  async toggle(){
   if(busy)return;
   if(active){exit();win.show();win.moveTop();win.focus();if(!win.isFocused())throw Error('窗口未获得键盘焦点，请先点击轻悬幕再打字');win.webContents.send('note-passthrough-focus');return;}
   busy=true;
   try{
    await prepare();
    win.setIgnoreMouseEvents(true,{forward:true});
    try{win.setFocusable(false);}catch(error){win.setIgnoreMouseEvents(false);throw error;}
    active=true;win.setAlwaysOnTop(true,'screen-saver');win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});win.moveTop();
    win.webContents.send('note-passthrough',{active:true});onChange(true);win.blur();restoreFocus();
   }finally{busy=false;}
  }
 };
}
module.exports={createPassthrough};
