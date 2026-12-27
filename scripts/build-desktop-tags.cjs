const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
function buildDesktopTags(output=path.resolve(__dirname,'../out/native-desktop-tags')){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('桌面组件构建仅支持 Windows x64');
  const source=path.resolve(__dirname,'../native/desktop-tags');
  const digest=crypto.createHash('sha256');
  for(const name of ['Native.cs','TagWindow.cs','StackArtwork.cs','WallpaperBackdrop.cs','SeelenWallpaper.cs','FrostPanels.cs','Host.cs','app.manifest','build.ps1'])digest.update(fs.readFileSync(path.join(source,name))).update(Buffer.from([0]));
  const target=path.join(output,'QingXuanMu.DesktopTags-'+digest.digest('hex').slice(0,16)+'.exe');
  if(fs.existsSync(target))return target;
  const compiler=path.join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
  if(!fs.existsSync(compiler))throw Error('缺少 .NET Framework 4.x C# 编译器，无法构建桌面便签组件');
  fs.mkdirSync(output,{recursive:true});
  const temporary=path.join(output,'build-'+crypto.randomUUID()+'.exe');
  try{
    execFileSync(compiler,['/nologo','/codepage:65001','/target:exe','/platform:x64','/optimize+','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/r:Accessibility.dll','/win32manifest:'+path.join(source,'app.manifest'),'/out:'+temporary,...['Native.cs','TagWindow.cs','StackArtwork.cs','WallpaperBackdrop.cs','SeelenWallpaper.cs','FrostPanels.cs','Host.cs'].map(name=>path.join(source,name))],{windowsHide:true,stdio:'pipe',timeout:30000,maxBuffer:2*1024*1024});
    if(!fs.existsSync(target))fs.renameSync(temporary,target);
    return target;
  }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
if(require.main===module){try{console.log(buildDesktopTags());console.log(require('./build-focus-helper.cjs').buildFocusHelper());}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={buildDesktopTags};
