using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using QingXuanMu.DesktopTags;
internal static class DesktopTagMenuSmoke {
 [STAThread] static int Main(){try{
  Application.EnableVisualStyles();
  using(var controller=new Controller()){
   var handle=controller.Handle;
   var field=typeof(Controller).GetField("tagMenu",BindingFlags.Instance|BindingFlags.NonPublic);
   var id=typeof(Controller).GetField("menuTagId",BindingFlags.Instance|BindingFlags.NonPublic);
   var menu=(ContextMenuStrip)field.GetValue(controller);menu.Opacity=0;
   var output=new StringWriter();var previous=Console.Out;Console.SetOut(output);
   try{
    for(int i=0;i<30;i++){
     id.SetValue(controller,"fixture-"+i);
     menu.Show(new Point(40000,40000));Application.DoEvents();
     if(i%3==0)menu.Close(ToolStripDropDownCloseReason.AppFocusChange);
     else if(i%3==1)menu.Close(ToolStripDropDownCloseReason.AppClicked);
     else menu.Close(ToolStripDropDownCloseReason.Keyboard);
     Application.DoEvents();
     if(menu.IsDisposed)throw new Exception("Menu disposed before activation filter finished");
     ((ToolStripMenuItem)menu.Items[i%2]).PerformClick();Application.DoEvents();
    }
   }finally{Console.SetOut(previous);}
   var lines=output.ToString().Split(new[]{'\n'},StringSplitOptions.RemoveEmptyEntries);
   if(lines.Length!=30)throw new Exception("Expected exactly one event per command");
   for(int i=0;i<30;i++)if(!lines[i].Contains("fixture-"+i+"\""))throw new Exception("Menu routed to stale label");
   controller.Close();Application.DoEvents();
   if(!menu.IsDisposed)throw new Exception("Menu not released on controller exit");
  }
  Console.WriteLine("PASS: menu close/reopen/focus/cancel x30, command routing, exit disposal");return 0;
 }catch(Exception e){Console.Error.WriteLine(e);return 1;}}
}
