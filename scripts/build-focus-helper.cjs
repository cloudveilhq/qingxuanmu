const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
function buildFocusHelper(){
 const source=path.resolve(__dirname,'../native/FocusReturn.cs'),folder=path.resolve(__dirname,'../out/native-focus');fs.mkdirSync(folder,{recursive:true});
 const target=path.join(folder,'QingXuanMu.FocusReturn.exe');
 execFileSync(path.join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe'),['/nologo','/target:exe','/out:'+target,source],{windowsHide:true,stdio:'pipe'});
 return target;
}
if(require.main===module)console.log(buildFocusHelper());
module.exports={buildFocusHelper};
