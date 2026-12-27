using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Windows.Forms;

namespace QingXuanMu.DesktopTags {
internal static class Native {
    internal const int WS_CHILD=0x40000000, WS_VISIBLE=0x10000000, WS_CLIPSIBLINGS=0x04000000;
    internal const int WS_EX_LAYERED=0x80000, WS_EX_NOACTIVATE=0x08000000, WS_EX_TOOLWINDOW=0x80;
    internal const uint SWP_NOSIZE=1, SWP_NOMOVE=2, SWP_NOZORDER=4, SWP_NOACTIVATE=0x10, SWP_SHOWWINDOW=0x40;
    internal const int GWL_STYLE=-16,GWL_EXSTYLE=-20,WM_LBUTTONDOWN=0x201,WM_LBUTTONUP=0x202,WM_MOUSEMOVE=0x200,WM_RBUTTONUP=0x205,WM_CAPTURECHANGED=0x215;
    internal delegate IntPtr MouseHookProc(int code,IntPtr message,IntPtr data);
    [DllImport("user32.dll",SetLastError=true)]internal static extern IntPtr SetWindowsHookEx(int hook,MouseHookProc callback,IntPtr module,uint thread);
    [DllImport("user32.dll")]internal static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("user32.dll")]internal static extern IntPtr CallNextHookEx(IntPtr hook,int code,IntPtr message,IntPtr data);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]internal static extern IntPtr GetModuleHandle(string name);
    internal delegate bool EnumProc(IntPtr h,IntPtr p);
    [StructLayout(LayoutKind.Sequential)]internal struct POINT {public int X,Y;public POINT(int x,int y){X=x;Y=y;} public Point ToPoint(){return new Point(X,Y);}}
    [StructLayout(LayoutKind.Sequential)]internal struct SIZE {public int Width,Height;public SIZE(int w,int h){Width=w;Height=h;}}
    [StructLayout(LayoutKind.Sequential)]internal struct RECT {public int Left,Top,Right,Bottom;public Rectangle ToRectangle(){return Rectangle.FromLTRB(Left,Top,Right,Bottom);}}
    [StructLayout(LayoutKind.Sequential,Pack=1)]internal struct BLEND {public byte Op,Flags,Alpha,Format;}
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]internal struct VERSION {public int Size,Major,Minor,Build,Platform;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string Service;}
    [DllImport("user32.dll")]internal static extern bool EnumWindows(EnumProc callback,IntPtr p);
    [DllImport("user32.dll")]internal static extern bool EnumChildWindows(IntPtr h,EnumProc callback,IntPtr p);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]internal static extern int GetClassName(IntPtr h,StringBuilder text,int max);
    [DllImport("user32.dll")]internal static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll")]internal static extern IntPtr GetAncestor(IntPtr h,uint flags);
    [DllImport("user32.dll")]internal static extern IntPtr GetWindow(IntPtr h,uint command);
    [DllImport("user32.dll")]internal static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")]internal static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")]internal static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")]internal static extern bool GetWindowRect(IntPtr h,out RECT rect);
    [DllImport("user32.dll")]internal static extern bool GetClientRect(IntPtr h,out RECT rect);
    [DllImport("user32.dll")]internal static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")]internal static extern IntPtr GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll",SetLastError=true)]internal static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    [DllImport("user32.dll")]internal static extern bool ScreenToClient(IntPtr h,ref POINT point);
    [DllImport("user32.dll")]internal static extern bool ClientToScreen(IntPtr h,ref POINT point);
    [DllImport("user32.dll")]internal static extern IntPtr WindowFromPoint(POINT point);
    [DllImport("oleacc.dll")]internal static extern int AccessibleObjectFromWindow(IntPtr h,uint id,ref Guid iid,[MarshalAs(UnmanagedType.Interface)]out Accessibility.IAccessible result);
    [DllImport("oleacc.dll")]internal static extern int AccessibleChildren(Accessibility.IAccessible accessible,int start,int count,[Out,MarshalAs(UnmanagedType.LPArray,SizeParamIndex=2)]object[] children,out int obtained);
    [DllImport("user32.dll")]internal static extern bool GetCursorPos(out POINT point);
    [DllImport("user32.dll")]internal static extern IntPtr SetCapture(IntPtr h);
    [DllImport("user32.dll")]internal static extern bool ReleaseCapture();
    [DllImport("user32.dll")]internal static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")]internal static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")]internal static extern int ReleaseDC(IntPtr h,IntPtr dc);
    [DllImport("gdi32.dll")]internal static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")]internal static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")]internal static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
    [DllImport("gdi32.dll")]internal static extern bool DeleteObject(IntPtr obj);
    [DllImport("user32.dll",SetLastError=true)]internal static extern bool UpdateLayeredWindow(IntPtr h,IntPtr dest,IntPtr position,ref SIZE size,IntPtr source,ref POINT point,int color,ref BLEND blend,int flags);
    [DllImport("user32.dll",SetLastError=true)]internal static extern int SetWindowRgn(IntPtr h,IntPtr region,bool redraw);
    [DllImport("user32.dll")]internal static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")]internal static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
    [DllImport("user32.dll")]internal static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")]internal static extern uint RegisterWindowMessage(string name);
    [DllImport("ntdll.dll",CharSet=CharSet.Unicode)]internal static extern int RtlGetVersion(ref VERSION v);
    [DllImport("shcore.dll")]internal static extern int GetDpiForMonitor(IntPtr monitor,int type,out uint x,out uint y);
    [DllImport("user32.dll")]internal static extern IntPtr MonitorFromPoint(POINT point,uint flags);
    [DllImport("user32.dll")]internal static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]internal static extern bool SetForegroundWindow(IntPtr hWnd);
    internal static string Class(IntPtr h){var b=new StringBuilder(256);GetClassName(h,b,256);return b.ToString();}
    internal static uint Pid(IntPtr h){uint p;GetWindowThreadProcessId(h,out p);return p;}
    internal static Rectangle Rect(IntPtr h){RECT r;GetWindowRect(h,out r);return r.ToRectangle();}
    internal static bool Elevated(){return new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator);}
    internal static string OSVersion(){var v=new VERSION();v.Size=Marshal.SizeOf(v);RtlGetVersion(ref v);return v.Major+"."+v.Minor+"."+v.Build;}
    internal static int DpiAt(Point p){uint x,y;int hr=GetDpiForMonitor(MonitorFromPoint(new POINT(p.X,p.Y),2),0,out x,out y);return hr==0?(int)x:96;}
    internal static object Describe(IntPtr h){return new {handle=h.ToInt64(),parent=GetParent(h).ToInt64(),root=GetAncestor(h,2).ToInt64(),className=Class(h),pid=Pid(h),visible=IsWindowVisible(h),bounds=Rect(h),style="0x"+GetWindowLong(h,GWL_STYLE).ToInt64().ToString("X"),extendedStyle="0x"+GetWindowLong(h,GWL_EXSTYLE).ToInt64().ToString("X"),dpi=GetDpiForWindow(h),awareness=GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(h))};}
    internal static List<IntPtr> ShellRoots(){var result=new List<IntPtr>();EnumWindows(delegate(IntPtr h,IntPtr p){string c=Class(h);if(c=="Progman"||c=="WorkerW")result.Add(h);return true;},IntPtr.Zero);return result;}
    internal static object Probe(){
        var roots=new List<object>();foreach(IntPtr root in ShellRoots()){var children=new List<object>();EnumChildWindows(root,delegate(IntPtr h,IntPtr p){children.Add(Describe(h));return true;},IntPtr.Zero);roots.Add(new {window=Describe(root),children=children});}
        var monitors=new List<object>();foreach(var s in Screen.AllScreens)monitors.Add(new {device=s.DeviceName,bounds=s.Bounds,workArea=s.WorkingArea,primary=s.Primary,dpi=DpiAt(new Point(s.Bounds.Left+10,s.Bounds.Top+10))});
        var slots=new List<Rectangle>();var host=DesktopHost.Find();if(host!=null){try{var icons=host.IconRectangles();foreach(var monitor in Screen.AllScreens){var area=monitor.WorkingArea;for(int y=area.Top+80;y<area.Bottom-180&&slots.Count<6;y+=200)for(int x=area.Left+280;x<area.Right-320&&slots.Count<6;x+=350){var r=new Rectangle(x,y,320,180);if(!Placement.Allowed(r,icons))continue;bool visible=true;foreach(Point p in new[]{r.Location,new Point(r.Right-1,r.Top),new Point(r.Left,r.Bottom-1),new Point(r.Right-1,r.Bottom-1),new Point(r.Left+r.Width/2,r.Top+r.Height/2)})if(!host.IsDesktopPoint(p))visible=false;if(visible)slots.Add(r);}}}catch{}}
        return new {time=DateTime.Now.ToString("o"),os=OSVersion(),is64Bit=Environment.Is64BitProcess,elevated=Elevated(),roots=roots,monitors=monitors,visibleDesktopSlots=slots};
    }
}
internal sealed class DesktopHost {
    internal IntPtr View,Icons,Root;internal uint Pid;
    internal bool Alive {get{return Native.IsWindow(View)&&Native.IsWindow(Icons)&&Native.IsWindow(Root)&&Native.Pid(View)==Pid&&Native.Pid(Root)==Pid&&Native.Class(View)=="SHELLDLL_DefView"&&Native.Class(Icons)=="SysListView32"&&Native.GetParent(Icons)==View&&Native.GetAncestor(View,2)==Root;}}
    internal static DesktopHost Find(){
        foreach(IntPtr root in Native.ShellRoots()){
            string process;try{process=Process.GetProcessById((int)Native.Pid(root)).ProcessName;}catch{continue;}
            if(!String.Equals(process,"explorer",StringComparison.OrdinalIgnoreCase))continue;
            DesktopHost found=null;
            Native.EnumChildWindows(root,delegate(IntPtr h,IntPtr unused){if(Native.Class(h)!="SHELLDLL_DefView")return true;IntPtr icons=Native.GetWindow(h,5);while(icons!=IntPtr.Zero&&Native.Class(icons)!="SysListView32")icons=Native.GetWindow(icons,2);if(icons!=IntPtr.Zero&&Native.Pid(icons)==Native.Pid(root))found=new DesktopHost{View=h,Icons=icons,Root=root,Pid=Native.Pid(root)};return found==null;},IntPtr.Zero);
            if(found!=null&&found.Alive)return found;
        }return null;
    }
    internal bool IsDesktopPoint(Point point){if(!Alive)return false;IntPtr h=Native.WindowFromPoint(new Native.POINT(point.X,point.Y));return h!=IntPtr.Zero&&Native.GetAncestor(h,2)==Root&&Native.Pid(h)==Pid&&(Native.Class(h)=="SysListView32"||Native.Class(h)=="SHELLDLL_DefView"||h==Root);}
    // MSAA only reads icon rectangles: no remote memory, file names, icon moves or settings.
    internal List<Rectangle> IconRectangles(){
        var iid=new Guid("618736E0-3C3D-11CF-810C-00AA00389B71");Accessibility.IAccessible accessible;
        int hr=Native.AccessibleObjectFromWindow(Icons,0xFFFFFFFC,ref iid,out accessible);if(hr!=0||accessible==null)throw new InvalidOperationException("无法只读核实桌面图标区域，已拒绝放置。");
        try{
            var result=new List<Rectangle>();int count=accessible.accChildCount;if(count>2000)throw new InvalidOperationException("桌面图标过多，本原型不处理。");var children=new object[count];int obtained;if(count>0&&Native.AccessibleChildren(accessible,0,count,children,out obtained)<0)throw new InvalidOperationException("桌面图标只读枚举失败。");
            foreach(object child in children){if(child==null)continue;var item=child as Accessibility.IAccessible;try{var owner=item??accessible;object id=item==null?child:0;if(Convert.ToInt32(owner.get_accRole(id))!=34)continue;int x,y,w,h;owner.accLocation(out x,out y,out w,out h,id);if(w>0&&h>0)result.Add(new Rectangle(x,y,w,h));}finally{if(item!=null)Marshal.ReleaseComObject(item);}}
            return result;
        }
        finally{Marshal.ReleaseComObject(accessible);}
    }
}
}
