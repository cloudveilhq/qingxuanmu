const fs=require('node:fs'),path=require('node:path');
const defaults=()=>({desktopDoubleClick:true,bookmarkClick:true,trayClick:true});
function normalize(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('唤出方式设置不正确');
 const next=defaults();for(const key of Object.keys(next)){if(raw[key]!==undefined){if(typeof raw[key]!=='boolean')throw Error('唤出方式设置不正确');next[key]=raw[key];}}return next;
}
function ensureReachable(methods,noteShortcut){if(!noteShortcut&&!methods.desktopDoubleClick)throw Error('至少保留一种唤出方式：全局快捷键或双击桌面唤出');}
function createWakeMethods({file,hasShortcut,onChange=()=>{}}){
 let state=defaults();try{state=normalize(JSON.parse(fs.readFileSync(file,'utf8')));}catch(error){if(error.code!=='ENOENT')throw error;}
 return {get:()=>({...state}),ensureShortcut:key=>ensureReachable(state,key),set(patch){if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('唤出方式设置不正确');const next=normalize({...state,...patch});ensureReachable(next,hasShortcut());fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(next,null,2));fs.renameSync(file+'.tmp',file);state=next;onChange({...state});return {...state};}};
}
module.exports={createWakeMethods,ensureReachable};
