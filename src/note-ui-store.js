const fs=require('node:fs'),state=require('./note-ui-state');
function load(file,onRecovery=()=>{}){
 if(!fs.existsSync(file))return null;
 const contents=fs.readFileSync(file,'utf8');
 try{return state.normalize(JSON.parse(contents));}
 catch(error){
  const backup=file+'.corrupt-'+require('node:crypto').randomUUID()+'.bak';
  fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL);
  onRecovery({error,backup});return state.defaults();
 }
}
function save(file,value){const validated=state.normalize(value);if(fs.existsSync(file)&&!fs.existsSync(file+'.before-ui.bak'))fs.copyFileSync(file,file+'.before-ui.bak',fs.constants.COPYFILE_EXCL);const fd=fs.openSync(file+'.tmp','w',0o600);try{fs.writeFileSync(fd,JSON.stringify(validated));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(file+'.tmp',file);return validated;}
function windowBounds(value){if(value?.version!==1||!['x','y','width','height'].every(key=>Number.isFinite(value[key]))||Math.abs(value.x)>1e6||Math.abs(value.y)>1e6||value.width<360||value.width>20000||value.height<420||value.height>20000)throw Error('窗口位置或尺寸不正确');return {x:Math.round(value.x),y:Math.round(value.y),width:Math.round(value.width),height:Math.round(value.height)};}
function loadWindow(file){return fs.existsSync(file)?windowBounds(JSON.parse(fs.readFileSync(file,'utf8'))):null;}
function saveWindow(file,bounds){const value={version:1,...windowBounds({version:1,...bounds})};if(fs.existsSync(file)&&!fs.existsSync(file+'.before-ui.bak'))fs.copyFileSync(file,file+'.before-ui.bak',fs.constants.COPYFILE_EXCL);const fd=fs.openSync(file+'.tmp','w',0o600);try{fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(file+'.tmp',file);return value;}
module.exports={load,save,loadWindow,saveWindow};
