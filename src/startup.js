const path=require('node:path'),fs=require('node:fs');
function createStartup({app,platform=process.platform,executable=process.execPath,project=path.resolve(__dirname,'..'),name='QingXuanMu',io=fs,directory,windowsDirectory=process.env.SystemRoot||'C:\\Windows'}){
  if(!/^[a-zA-Z0-9_-]{1,60}$/.test(name))throw Error('无效的启动项名称');
  const folder=directory||path.join(app.getPath('userData'),'startup'),preference=path.join(folder,'settings.json');
  const positionalArgs=app.isPackaged?[]:[project];
  const options={path:executable,args:[...positionalArgs,'--autostart']};
  const {legacyName}=require('./data-directory');
  const candidates=[options,{path:path.join(windowsDirectory,'System32','wscript.exe')},{path:path.join(windowsDirectory,'System32','WindowsPowerShell','v1.0','powershell.exe')},{path:path.join(path.dirname(executable),'轻悬幕.exe')}];
  function entries(){
    const found=new Map();
    for(const candidate of candidates){
      // Electron 42 parses the lookup path as a Windows command line.
      const lookupPath=/\s/.test(candidate.path)?`"${candidate.path}"`:candidate.path;
      for(const entry of app.getLoginItemSettings({...candidate,path:lookupPath}).launchItems||[]){
        if([name,legacyName].includes(entry.name)&&entry.scope==='user')found.set(entry.name,entry);
      }
    }
    return [...found.values()];
  }
  function matches(entry){
    // Electron's Windows launchItems returns positional arguments only.
    return entry?.path.toLowerCase()===options.path.toLowerCase()&&entry.args.length===positionalArgs.length&&
      entry.args.every((arg,index)=>path.normalize(arg).toLowerCase()===path.normalize(positionalArgs[index]).toLowerCase());
  }
  function get(){
    if(platform!=='win32')return {supported:false,enabled:false};
    try{const all=entries(),entry=all.find(e=>e.name===name)||all[0];return {supported:true,enabled:!!entry?.enabled};}
    catch(error){return {supported:true,enabled:false,error:'开机启动状态读取失败：'+error.message};}
  }
  function set(enabled){
    if(platform!=='win32')throw Error('此开机启动选项用于Windows。');
    app.setLoginItemSettings({...options,name,openAtLogin:!!enabled,enabled:!!enabled});
    const entry=entries().find(e=>e.name===name),result={supported:true,enabled:!!entry?.enabled};
    if(enabled?!result.enabled||!matches(entry):!!entry)throw Error('开机启动设置未生效，请检查 Windows 的启动应用设置。');
    io.mkdirSync(folder,{recursive:true});io.writeFileSync(preference+'.tmp',JSON.stringify({enabled:!!enabled}));io.renameSync(preference+'.tmp',preference);
    return result;
  }
  function initialize(){
    if(platform!=='win32')return;
    const before=entries(),current=before.find(e=>e.name===name),legacy=before.find(e=>e.name===legacyName);
    // Older disabled installations removed their Run entry, but left launcher files.
    const files=[name,legacyName].flatMap(n=>[path.join(folder,n+'.ps1'),path.join(folder,n+'.vbs')]);
    for(const old of before)for(const arg of old.args||[])if(path.isAbsolute(arg)&&path.basename(path.dirname(arg))==='startup'&&[name,legacyName].some(n=>[n+'.vbs',n+'.ps1'].includes(path.basename(arg)))){for(const ext of ['.vbs','.ps1'])files.push(path.join(path.dirname(arg),path.basename(arg,path.extname(arg))+ext));}
    if(!matches(current)){
      const entry=current||legacy;
      if(entry){set(entry.enabled);}
      else{
        let saved;
        try{saved=JSON.parse(io.readFileSync(preference,'utf8'));if(typeof saved?.enabled!=='boolean')throw Error('开机启动设置格式不正确');}
        catch(error){if(error.code!=='ENOENT')throw error;}
        if(saved?.enabled!==false)set(saved?.enabled??!files.some(file=>io.existsSync(file)));
      }
    }
    if(legacy){
      app.setLoginItemSettings({name:legacyName,openAtLogin:false});
      if(entries().some(entry=>entry.name===legacyName))throw Error('旧开机启动项删除失败，请检查 Windows 的启动应用设置。');
    }
    for(const file of files)for(const target of [file,file+'.tmp'])if(io.existsSync(target))io.unlinkSync(target);
  }
  return {get,set,initialize,options,name};
}
module.exports={createStartup};
