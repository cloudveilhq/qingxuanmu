// One reusable media element; no animation loop, polling or parallel players.
(function(root){
 function create({makeAudio=()=>new Audio(),now=()=>performance.now(),schedule=setTimeout,unschedule=clearTimeout}={}){
  let media=null,sounds={},preferences={enabled:true,volume:.6,hoverEnabled:true},inside=false,hoverTimer=null,playTimer=null,pendingPlay=null,serial=0,active=null,lastAction=null,lastActionAt=-Infinity,lastHoverAt=-Infinity,disposed=false;
  const failed=new Set();
  function cancelHover(){if(hoverTimer!==null)unschedule(hoverTimer);hoverTimer=null;}
  function stop(){cancelHover();serial++;if(playTimer!==null)unschedule(playTimer);playTimer=null;if(pendingPlay){const finish=pendingPlay;pendingPlay=null;finish(false);}active=null;if(media){media.onended=media.onerror=null;media.pause();try{media.currentTime=0;}catch{}}}
  function setPreferences(value={}){
   const wasEnabled=preferences.enabled;preferences={enabled:value.enabled!==false,volume:Number.isFinite(value.volume)?Math.max(0,Math.min(1,value.volume)):.6,hoverEnabled:value.hoverEnabled!==false};if(!wasEnabled&&preferences.enabled)failed.clear();
   if(media)media.volume=preferences.volume;
   if(!preferences.enabled||!preferences.volume)stop();else if(!preferences.hoverEnabled){cancelHover();if(active==='hover')stop();}
  }
  function configure(skin){stop();sounds={...(skin?.sounds||{})};failed.clear();lastAction=null;lastActionAt=-Infinity;setPreferences(skin?.audio);}
  async function play(action){
   const url=sounds[action],time=now();
   if(disposed||!['hover','expand','collapse'].includes(action)||!preferences.enabled||!preferences.volume||!url||failed.has(url))return false;
   if(action==='hover'&&(!preferences.hoverEnabled||active||time-lastHoverAt<1500))return false;
   if(action===lastAction&&time-lastActionAt<300)return false;
   stop();const token=serial;
   try{
    media=media||makeAudio();media.volume=preferences.volume;media.preload='auto';
    if(media.src!==url)media.src=url;
    active=action;lastAction=action;lastActionAt=time;if(action==='hover')lastHoverAt=time;
    return await new Promise(resolve=>{
     const finish=value=>{if(pendingPlay===finish){pendingPlay=null;if(playTimer!==null)unschedule(playTimer);playTimer=null;}resolve(value);};pendingPlay=finish;
     const fail=()=>{if(token===serial){failed.add(url);active=null;media.pause();}finish(false);};
     media.onended=()=>{if(token===serial)active=null;finish(false);};media.onerror=fail;
     playTimer=schedule(fail,3000);
     try{Promise.resolve(media.play()).then(()=>finish(token===serial&&active===action),fail);}catch{fail();}
    });
   }catch{if(token===serial){failed.add(url);active=null;}return false;}
  }
  function hover(value){
   value=!!value;if(inside===value)return;inside=value;cancelHover();
   if(value&&!disposed&&preferences.enabled&&preferences.hoverEnabled&&preferences.volume){const token=serial;hoverTimer=schedule(()=>{hoverTimer=null;if(inside&&token===serial)void play('hover');},120);}
  }
  function dispose(){disposed=true;inside=false;stop();if(media){media.removeAttribute('src');media.load();}media=null;}
  return {configure,setPreferences,play,hover,cancelHover,stop,dispose,get state(){return {playing:active,lastAction,lastStartedAt:lastActionAt,inside,pendingHover:hoverTimer!==null,preferences:{...preferences},failed:failed.size,media:media?{volume:media.volume,paused:media.paused,duration:media.duration,currentTime:media.currentTime}:null};}};
 }
 const api={create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BookmarkAudio=api;
})(typeof window!=='undefined'?window:globalThis);
