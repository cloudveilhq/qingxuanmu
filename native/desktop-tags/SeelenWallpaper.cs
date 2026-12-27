using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

namespace QingXuanMu.DesktopTags {
// Read-only provider: capture Seelen's wallpaper-only WebView, not the screen or icon layer.
internal sealed class SeelenWallpaper {
    [DllImport("user32.dll",SetLastError=true)]static extern bool PrintWindow(IntPtr window,IntPtr dc,uint flags);
    static string lastSelection;static DateTime settledAfter;
    internal IntPtr Window;internal Rectangle Bounds;internal string Key,WallpaperIds;
    internal bool Transition {get{return DateTime.UtcNow<settledAfter;}}

    static string StateFile(string executable) {
        string local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var directory=new DirectoryInfo(Path.GetDirectoryName(executable));
        if(directory.Parent!=null&&directory.Parent.Name.Equals("WindowsApps",StringComparison.OrdinalIgnoreCase)) {
            string package=directory.Name;int version=package.IndexOf('_'),publisher=package.LastIndexOf("__",StringComparison.Ordinal);
            if(version>0&&publisher>version) {
                string family=package.Substring(0,version)+"_"+package.Substring(publisher+2);
                string file=Path.Combine(local,"Packages",family,"LocalCache","Local","com.seelen.seelen-ui","workspaces2.json");
                if(File.Exists(file))return file;
            }
        }
        string normal=Path.Combine(local,"com.seelen.seelen-ui","workspaces2.json");
        if(File.Exists(normal))return normal;
        throw new InvalidOperationException("已发现Seelen壁纸，但无法读取当前工作区壁纸状态；保留已有画面，不取旧系统背景代替");
    }
    static string FindWallpaper(object value,string active) {
        var map=value as Dictionary<string,object>;
        if(map!=null) {
            object id,wallpaper;
            if(map.TryGetValue("id",out id)&&id as string==active&&map.TryGetValue("wallpaper",out wallpaper))return wallpaper as string;
            return null;
        }
        var list=value as System.Collections.IList;if(list!=null)foreach(var item in list){string found=FindWallpaper(item,active);if(found!=null)return found;}
        return null;
    }
    internal static SeelenWallpaper Read() {
        var candidates=new HashSet<IntPtr>();string executable=null;
        foreach(var root in Native.ShellRoots())Native.EnumChildWindows(root,delegate(IntPtr window,IntPtr unused) {
            if(Native.Class(window)!="Tauri Window"||!Native.IsWindowVisible(window))return true;
            using(var process=Process.GetProcessById((int)Native.Pid(window))) {
                if(!process.ProcessName.Equals("seelen-ui",StringComparison.OrdinalIgnoreCase))return true;
                Rectangle bounds=Native.Rect(window);if(bounds.Width<640||bounds.Height<360)return true;
                // Only Seelen's full-desktop root attached below the Explorer icon view is eligible.
                Rectangle virtualBounds=System.Windows.Forms.SystemInformation.VirtualScreen;
                if(bounds!=virtualBounds)return true;
                candidates.Add(window);executable=process.MainModule.FileName;
            }
            return true;
        },IntPtr.Zero);
        if(candidates.Count==0)return null;
        if(candidates.Count!=1)throw new InvalidOperationException("Seelen壁纸窗口不唯一，未采集其他窗口");
        string file=StateFile(executable);Dictionary<string,object> state;
        using(var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))using(var reader=new StreamReader(stream))state=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(reader.ReadToEnd());
        object monitorValue;if(!state.TryGetValue("monitors",out monitorValue))throw new InvalidOperationException("Seelen工作区状态缺少monitors");
        var monitors=monitorValue as Dictionary<string,object>;if(monitors==null)throw new InvalidOperationException("Seelen显示器状态格式不兼容");
        var selection=new StringBuilder();var ids=new StringBuilder();
        foreach(var entry in monitors) {
            var monitor=entry.Value as Dictionary<string,object>;object active,workspaces;
            if(monitor==null||!monitor.TryGetValue("active_workspace",out active)||!monitor.TryGetValue("workspaces",out workspaces))throw new InvalidOperationException("Seelen当前工作区状态格式不兼容");
            string wallpaper=FindWallpaper(workspaces,active as string);if(String.IsNullOrEmpty(wallpaper))throw new InvalidOperationException("Seelen当前壁纸尚未就绪");
            selection.Append(entry.Key).Append(':').Append(active).Append(':').Append(wallpaper).Append('|');ids.Append(wallpaper).Append(';');
        }
        string current=selection.ToString();if(lastSelection!=null&&lastSelection!=current)settledAfter=DateTime.UtcNow.AddSeconds(1);lastSelection=current;
        string settings=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"com.seelen.seelen-ui","settings.json");
        long settingsTime=File.Exists(settings)?File.GetLastWriteTimeUtc(settings).Ticks:0;
        IntPtr handle=IntPtr.Zero;foreach(var candidate in candidates)handle=candidate;
        return new SeelenWallpaper{Window=handle,Bounds=Native.Rect(handle),WallpaperIds=ids.ToString(),Key="seelen:"+handle.ToInt64()+":"+current+":"+settingsTime};
    }
    internal Bitmap Capture() {
        var image=new Bitmap(Bounds.Width,Bounds.Height,PixelFormat.Format32bppArgb);
        try {
            using(var g=Graphics.FromImage(image)) {
                IntPtr dc=g.GetHdc();try{if(!PrintWindow(Window,dc,2))throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(),"Seelen壁纸层取样失败");}finally{g.ReleaseHdc(dc);}
            }
            // GDI capture's alpha is undefined; the wallpaper surface is an opaque background.
            var bits=image.LockBits(new Rectangle(Point.Empty,image.Size),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
            try{byte[] row=new byte[image.Width*4];for(int y=0;y<image.Height;y++){Marshal.Copy(IntPtr.Add(bits.Scan0,y*bits.Stride),row,0,row.Length);for(int x=0;x<image.Width;x++)row[x*4+3]=255;Marshal.Copy(row,0,IntPtr.Add(bits.Scan0,y*bits.Stride),row.Length);}}finally{image.UnlockBits(bits);}
            return image;
        }catch{image.Dispose();throw;}
    }
}
}
