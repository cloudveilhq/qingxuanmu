const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
test('native stack paints only six pixels of the second card and none of later cards',{skip:process.platform!=='win32'},t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'stack-artwork-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const source=path.join(root,'Check.cs'),exe=path.join(root,'Check.exe');
 fs.writeFileSync(source,`using System;using System.Drawing;using QingXuanMu.DesktopTags;
class Check{static int Main(){using(var second=new Bitmap(128,160))using(var third=new Bitmap(128,160))using(var fourth=new Bitmap(128,160))using(var result=new Bitmap(128,180)){
 using(var g=Graphics.FromImage(second))g.Clear(Color.Red);using(var g=Graphics.FromImage(third))g.Clear(Color.Lime);using(var g=Graphics.FromImage(fourth))g.Clear(Color.Blue);
 using(var g=Graphics.FromImage(result))StackArtwork.PaintBacks(g,new[]{second,third,fourth},new[]{"#ff0000","#00ff00","#0000ff"},-1,1,12,16,128,160);
 int pixels=0;for(int y=0;y<result.Height;y++)for(int x=0;x<result.Width;x++){var p=result.GetPixel(x,y);if(p.A==0)continue;if(y<6||y>=12||p.G>0||p.B>0)return 1;pixels++;}if(pixels==0)return 2;
 using(var g=Graphics.FromImage(result)){g.Clear(Color.Transparent);StackArtwork.PaintBacks(g,new[]{second,third,fourth},new[]{"#ff0000","#00ff00","#0000ff"},2,1,12,16,128,160);}
 var chosen=result.GetPixel(64,8);return chosen.G>chosen.R&&chosen.G>chosen.B?0:3;}}}`);
 const compiler=path.join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
 const build=spawnSync(compiler,['/nologo','/r:System.Drawing.dll','/out:'+exe,path.resolve(__dirname,'../native/desktop-tags/StackArtwork.cs'),source],{windowsHide:true,encoding:'utf8',timeout:30000});assert.equal(build.status,0,build.stdout+build.stderr);const run=spawnSync(exe,[],{windowsHide:true,encoding:'utf8',timeout:10000});assert.equal(run.status,0,run.stderr);
});
