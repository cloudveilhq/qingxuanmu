// Desktop-only double clicks. No keyboard hook, click suppression or input log.
// Win32 hook callback only queues points; accessibility work runs off that thread.
using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Accessibility;

class DesktopWake {
  [StructLayout(LayoutKind.Sequential)] struct Point {public int x,y;public Point(int a,int b){x=a;y=b;}}
  [StructLayout(LayoutKind.Sequential)] struct Mouse {public Point pt;public uint data,flags,time;public UIntPtr extra;}
  [StructLayout(LayoutKind.Sequential)] struct Msg {public IntPtr hwnd;public uint message;public UIntPtr w;public IntPtr l;public uint time;public Point pt;public uint unused;}
  struct Click {public Point pt;public uint time;public IntPtr target;public bool left;}
  delegate IntPtr Hook(int code,IntPtr w,IntPtr l);
  static readonly Hook callback=OnMouse;
  static readonly BlockingCollection<Click> clicks=new BlockingCollection<Click>(32);
  static IntPtr hook;
  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id,Hook fn,IntPtr module,uint thread);
  [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h,int code,IntPtr w,IntPtr l);
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr GetModuleHandle(string name);
  [DllImport("user32.dll")] static extern int GetMessage(out Msg message,IntPtr hwnd,uint min,uint max);
  [DllImport("user32.dll")] static extern bool TranslateMessage(ref Msg message);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref Msg message);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd,uint flag);
  [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder name,int count);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
  [DllImport("user32.dll")] static extern uint GetDoubleClickTime();
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(uint pid);
  [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd,uint objectId,ref Guid iid,[MarshalAs(UnmanagedType.Interface)] out IAccessible accessible);
  static uint parentId;
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  delegate bool EnumWindow(IntPtr hwnd,IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindow fn,IntPtr l);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string name,string title);
  [StructLayout(LayoutKind.Sequential)] struct Rect {public int left,top,right,bottom;}
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out Rect r);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  static bool Outside(Point p,Rect r){return p.x<r.left||p.x>=r.right||p.y<r.top||p.y>=r.bottom;}
  static string Class(IntPtr hwnd){var name=new StringBuilder(256);GetClassName(hwnd,name,name.Capacity);return name.ToString();}
  static bool EmptyDesktop(Click c,bool verifyTop=true){
    // An Explorer folder also contains SysListView32: verify the shell root first.
    if(verifyTop&&WindowFromPoint(c.pt)!=c.target)return false;
    IntPtr root=GetAncestor(c.target,2);string rootName=Class(root);
    if(rootName!="Progman"&&rootName!="WorkerW")return false;
    uint owner,shellOwner;GetWindowThreadProcessId(c.target,out owner);GetWindowThreadProcessId(GetShellWindow(),out shellOwner);
    if(owner==0||owner!=shellOwner)return false;
    string name=Class(c.target);
    if(name=="Progman"||name=="WorkerW"||name=="SHELLDLL_DefView")return true;
    if(name!="SysListView32")return false;
    IAccessible accessible=null;
    try{
      Guid iid=new Guid("618736E0-3C3D-11CF-810C-00AA00389B71");
      if(AccessibleObjectFromWindow(c.target,0xFFFFFFFC,ref iid,out accessible)!=0||accessible==null)return false;
      object hit=accessible.accHitTest(c.pt.x,c.pt.y);
      return hit is int && (int)hit==0; // CHILDID_SELF is the blank list surface.
    }catch{return false;}finally{if(accessible!=null&&Marshal.IsComObject(accessible))Marshal.ReleaseComObject(accessible);}
  }
  class Pair {
    public bool armed;public uint time;public int x,y;public IntPtr target;
    public bool Feed(bool empty,Click c,uint interval,int dx,int dy){
      if(!empty){armed=false;return false;}
      bool match=armed&&target==c.target&&unchecked(c.time-time)<=interval&&Math.Abs(c.pt.x-x)<=dx&&Math.Abs(c.pt.y-y)<=dy;
      armed=!match;time=c.time;x=c.pt.x;y=c.pt.y;target=c.target;return match;
    }
  }
  static IntPtr OnMouse(int code,IntPtr w,IntPtr l){
    long message=w.ToInt64();
    if(code>=0&&(message==0x0201||message==0x0204||message==0x0207)){
      Mouse m=(Mouse)Marshal.PtrToStructure(l,typeof(Mouse));
      clicks.TryAdd(new Click{pt=m.pt,time=m.time,target=WindowFromPoint(m.pt),left=message==0x0201});
    }
    return CallNextHookEx(hook,code,w,l);
  }
  static void Work(){
    var pair=new Pair();
    foreach(Click c in clicks.GetConsumingEnumerable()){
      if(!c.left)continue;
      if(pair.Feed(EmptyDesktop(c),c,GetDoubleClickTime(),Math.Max(1,GetSystemMetrics(36)/2),Math.Max(1,GetSystemMetrics(37)/2))){
        AllowSetForegroundWindow(parentId);
        try{Console.WriteLine("DESKTOP_DOUBLE_CLICK");Console.Out.Flush();}catch{Environment.Exit(0);}
      }
    }
  }
  static Click C(uint time,int x,int y){return new Click{time=time,pt=new Point(x,y),target=new IntPtr(1)};}
  static int SelfTest(){
    var p=new Pair();
    if(p.Feed(true,C(1,1,1),500,4,4)||!p.Feed(true,C(250,2,2),500,4,4))return 1;
    if(p.Feed(true,C(300,1,1),500,4,4))return 2;
    p.Feed(false,C(320,1,1),500,4,4);
    if(p.Feed(true,C(400,1,1),500,4,4))return 3;
    if(p.Feed(true,C(1000,1,1),500,4,4))return 4;
    if(p.Feed(true,C(1100,20,20),500,4,4))return 5;
    Rect r=new Rect{left=100,top=100,right=200,bottom=200};
    if(Outside(new Point(150,150),r)||!Outside(new Point(200,150),r)||!Outside(new Point(99,150),r))return 6;
    Console.WriteLine("SELF_TEST_PASS");return 0;
  }
  static int Diagnose(){
    SetProcessDPIAware();IntPtr list=IntPtr.Zero;
    EnumWindows(delegate(IntPtr hwnd,IntPtr l){
      string name=Class(hwnd);if(name!="Progman"&&name!="WorkerW")return true;
      IntPtr view=FindWindowEx(hwnd,IntPtr.Zero,"SHELLDLL_DefView",null);
      if(view!=IntPtr.Zero)list=FindWindowEx(view,IntPtr.Zero,"SysListView32",null);
      return list==IntPtr.Zero;
    },IntPtr.Zero);
    if(list==IntPtr.Zero){Console.WriteLine("DESKTOP_NOT_FOUND");return 1;}
    Rect r;GetWindowRect(list,out r);bool blank=false,icon=false;
    // Read-only hit tests; no windows, pointer positions or icons are changed.
    for(int y=r.top+12;y<r.bottom&&! (blank&&icon);y+=26)for(int x=r.left+12;x<r.right&&! (blank&&icon);x+=26){
      bool empty=EmptyDesktop(new Click{pt=new Point(x,y),target=list},false);
      if(empty)blank=true;else icon=true;
    }
    Console.WriteLine("DESKTOP_CLASSIFY blank="+blank+" iconRejected="+icon);return blank&&icon?0:1;
  }
  [STAThread] static int Main(string[] args){
    if(args.Length==1&&args[0]=="--self-test")return SelfTest();
    if(args.Length==1&&args[0]=="--diagnose")return Diagnose();
    if(args.Length!=1||!UInt32.TryParse(args[0],out parentId))return 2;
    try{
      SetProcessDPIAware();
      var parent=Process.GetProcessById((int)parentId);parent.EnableRaisingEvents=true;
      parent.Exited+=delegate{Environment.Exit(0);};if(parent.HasExited)return 0;
      var worker=new Thread(Work);worker.IsBackground=true;worker.SetApartmentState(ApartmentState.STA);worker.Start();
      hook=SetWindowsHookEx(14,callback,GetModuleHandle(null),0);if(hook==IntPtr.Zero)return 3;
      Console.WriteLine("READY");Console.Out.Flush();
      Msg msg;while(GetMessage(out msg,IntPtr.Zero,0,0)>0){TranslateMessage(ref msg);DispatchMessage(ref msg);}
      return 0;
    }catch{return 4;}finally{if(hook!=IntPtr.Zero)UnhookWindowsHookEx(hook);}
  }
}
