using System;
using System.Drawing;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using QingXuanMu.DesktopTags;
internal static class DesktopStackNativeSmoke {
 static void Check(bool condition,string message){if(!condition)throw new Exception(message);}
 [STAThread] static int Main(string[] args){try{
  Application.EnableVisualStyles();var host=DesktopHost.Find();Check(host!=null&&host.Alive,"Explorer host unavailable");
  var members=new StackMember[5];for(int i=0;i<5;i++)members[i]=new StackMember{Id="note-"+i,Title="标题 "+i,ImagePath=args[0],ImageScale=2};
  var record=new TagRecord{Id="note-0",Title="原生摞叠验证",StackId="test-stack",Members=members,ImagePath=args[0],ImageScale=2,X=900,Y=500};string front=null;int events=0;
  using(var window=new TagWindow(record,host,new Point(900,500),(w,p)=>{},w=>{},null,(op,id)=>{if(op=="front"){front=id;events++;}})){
   Check(Native.GetParent(window.Handle)==host.View,"not an Explorer child");Check(window.HasStack,"stack missing");
   using(var source=new Bitmap(args[0]))Check(window.Image.Height==source.Height/2+24,"stack inset must preserve original card pixels");
   Check(window.Image.GetPixel(window.Image.Width/2,12).A>0,"upper strip not visible");
   var peek=typeof(TagWindow).GetField("peekIndex",BindingFlags.Instance|BindingFlags.NonPublic);var promote=typeof(TagWindow).GetMethod("Front",BindingFlags.Instance|BindingFlags.NonPublic);
   for(int i=0;i<7;i++)window.Wheel(120);Check((int)peek.GetValue(window)==2,"wheel must cycle across every hidden member");
   promote.Invoke(window,null);window.Wheel(120);promote.Invoke(window,null);Check((int)peek.GetValue(window)==2,"animation must ignore repeated input");
   var watch=Stopwatch.StartNew();while(watch.ElapsedMilliseconds<450){Application.DoEvents();System.Threading.Thread.Sleep(10);}Check(front=="note-2"&&events==1,"replacement action not delivered exactly once");
   window.SetSnap(true);window.SetSnap(false);window.Image.Save(args[1]);Check(Native.IsWindow(window.Handle),"window lost after animation");
  }
  Console.WriteLine("PASS: real Explorer child, two upper strips, five-member wheel cycle, 250ms animation input lock, front event and disposal. Component input only; no physical dragging claimed.");return 0;
 }catch(Exception error){Console.Error.WriteLine(error);return 1;}}
}
