using System;
using System.Runtime.InteropServices;
class FocusReturn {
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
 [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
 static int Main(string[] args){
  uint pid;
  if(args.Length==2&&args[0]=="capture"){
   var hwnd=GetForegroundWindow();GetWindowThreadProcessId(hwnd,out pid);
   Console.WriteLine(pid==uint.Parse(args[1])?"0:0":hwnd.ToInt64()+":"+pid);return 0;
  }
  if(args.Length==3&&args[0]=="restore"){
   var hwnd=new IntPtr(long.Parse(args[1]));
   if(!IsWindow(hwnd))return 0;
   GetWindowThreadProcessId(hwnd,out pid);if(pid!=uint.Parse(args[2]))return 0;
   return SetForegroundWindow(hwnd)?0:1;
  }
  return 2;
 }
}
