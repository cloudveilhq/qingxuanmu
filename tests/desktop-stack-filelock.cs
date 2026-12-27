using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Windows.Forms;
using QingXuanMu.DesktopTags;
internal static class StackFileLockTest {
 [STAThread]static int Main(string[] args){string dir=Path.Combine(args[0],"native-lock-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(dir);try{Application.EnableVisualStyles();var host=DesktopHost.Find();if(host==null)throw new Exception("Explorer unavailable");string a=Path.Combine(dir,"a.png"),b=Path.Combine(dir,"b.png");foreach(string f in new[]{a,b})using(var image=new Bitmap(220,140)){using(var g=Graphics.FromImage(image))g.Clear(Color.CadetBlue);image.Save(f,ImageFormat.Png);}var record=new TagRecord{Id="lock-a",ImagePath=a,ImageScale=1,X=-25000,Y=-25000,StackId="lock-stack",Members=new[]{new StackMember{Id="lock-a",ImagePath=a,ImageScale=1},new StackMember{Id="lock-b",ImagePath=b,ImageScale=1}}};using(var window=new TagWindow(record,host,new Point(-25000,-25000),(w,p)=>{},w=>{})){for(int n=0;n<5;n++){foreach(string f in new[]{a,b}){File.Copy(f,f+".new",true);File.Replace(f+".new",f,null);}window.ReloadArtwork();}Console.WriteLine("PASS: front and hidden member files replaced 5 times while real native stack window alive; no GDI file locks");}return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}finally{Directory.Delete(dir,true);}}
}

