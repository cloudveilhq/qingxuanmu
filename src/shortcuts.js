const fs=require('node:fs'),path=require('node:path'),model=require('./shortcut-model');
function createShortcuts({file,globalShortcut,actions,onChange=()=>{}}){
 let config=model.defaults(),registered=[],warnings=[],loadError='',paused=false,migrateDefault=false;
 try{if(fs.existsSync(file)){const raw=JSON.parse(fs.readFileSync(file,'utf8'));config=model.normalize(raw);migrateDefault=raw?.global?.note==='Control+Alt+N';}}catch{loadError='快捷键文件无法读取，临时使用默认值；原文件已保留。';}
 function release(){for(const key of registered)globalShortcut.unregister(key);registered=[];}
 function register(values,strict){const missed=[];for(const [action,key] of Object.entries(values.global)){if(!key)continue;let ok=false;try{ok=globalShortcut.register(key,actions[action]||(()=>{}));}catch{}if(ok)registered.push(key);else{missed.push(model.definitions.global[action][0]+'：'+model.display(key));if(strict)throw Error('快捷键已被占用或系统不支持：'+missed.at(-1));}}return missed;}
 warnings=register(config,false);
 function state(){return {config:structuredClone(config),warnings:[...(loadError?[loadError]:[]),...warnings.map(s=>'未注册：'+s)]};}
 function save(raw){const next=model.normalize(raw),previous=config;paused=false;release();try{register(next,true);fs.mkdirSync(path.dirname(file),{recursive:true});const fd=fs.openSync(file+'.tmp','w',0o600);try{fs.writeFileSync(fd,JSON.stringify(next,null,2));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(file+'.tmp',file);}catch(error){release();warnings=register(previous,false);throw Error(String(error.message||'快捷键保存失败')+(warnings.length?'；部分旧组合未能恢复，请查看状态':''));}config=next;warnings=[];loadError='';try{onChange(state());}catch{}return state();}
 if(migrateDefault&&!warnings.length){try{save(config);}catch(error){loadError='默认快捷键迁移未保存：'+error.message;}}
 return {state,save,pause(){if(!paused){release();paused=true;}},resume(){if(paused){paused=false;warnings=register(config,false);}},dispose(){paused=false;release();}};
}
module.exports={createShortcuts};
