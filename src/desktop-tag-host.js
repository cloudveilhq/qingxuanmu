const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),readline=require('node:readline'),crypto=require('node:crypto');
async function startHost({onEvent=()=>{},onExit=()=>{},onError=()=>{}}={}){
 let exe=path.join(__dirname,'../native/DesktopTags.exe');
 if(!require('electron').app.isPackaged){
 const source=path.join(__dirname,'../native/desktop-tags');
 const digest=crypto.createHash('sha256');for(const name of ['Native.cs','TagWindow.cs','StackArtwork.cs','WallpaperBackdrop.cs','SeelenWallpaper.cs','FrostPanels.cs','Host.cs','app.manifest','build.ps1'])digest.update(fs.readFileSync(path.join(source,name))).update(Buffer.from([0]));
 exe=path.join(__dirname,'../out/native-desktop-tags/QingXuanMu.DesktopTags-'+digest.digest('hex').slice(0,16)+'.exe');
 if(!fs.existsSync(exe))throw Error('开发版桌面组件尚未构建，请先运行 npm run build:desktop-tags；便签数据已保留。');
 }
 if(!fs.existsSync(exe))throw Error('桌面便签组件缺失，请重新解压完整程序包；便签数据已保留。');
 const child=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','pipe']}),pending=new Map();let stopped=false;
 child.stdin.on('error',error=>{if(!stopped)onError(error);});
 const lines=readline.createInterface({input:child.stdout});lines.on('line',line=>{try{const value=JSON.parse(line);if(value.requestId){const p=pending.get(value.requestId);if(p){pending.delete(value.requestId);clearTimeout(p.timer);value.ok?p.resolve(value.result):p.reject(Error(value.error));}}else if(value.eventName)onEvent(value);}catch(error){onError(error);}});child.stderr.on('data',b=>onError(Error(b.toString().trim())));
 child.on('error',error=>onError(error));child.on('exit',()=>{stopped=true;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('桌面辅助进程已退出，标签数据已保留'));}pending.clear();onExit();});
 const command=(op,data={})=>new Promise((resolve,reject)=>{if(stopped)return reject(Error('桌面组件未运行'));const requestId=crypto.randomUUID(),timer=setTimeout(()=>{pending.delete(requestId);reject(Error('桌面组件响应超时'));},12000);pending.set(requestId,{resolve,reject,timer});child.stdin.write(JSON.stringify({requestId,op,...data})+'\n',error=>{if(error){clearTimeout(timer);pending.delete(requestId);reject(error);}});});
 return {command,stop(){stopped=true;child.stdin.end();const timer=setTimeout(()=>child.kill(),1500);timer.unref();},pid:child.pid};
}
module.exports={startHost};
