using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace QingXuanMu.DesktopTags {
// Scheme A, confirmed by UIS: samples wallpaper only, never other windows or desktop icons.
[ComImport,Guid("B92B56A9-8B55-4E14-9A89-0199BBB6F93B"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface WallpaperApi {
    void SetWallpaper([MarshalAs(UnmanagedType.LPWStr)]string monitor,[MarshalAs(UnmanagedType.LPWStr)]string file);
    void GetWallpaper([MarshalAs(UnmanagedType.LPWStr)]string monitor,[MarshalAs(UnmanagedType.LPWStr)]out string file);
    void GetMonitorDevicePathAt(uint index,[MarshalAs(UnmanagedType.LPWStr)]out string monitor);
    void GetMonitorDevicePathCount(out uint count);
    void GetMonitorRECT([MarshalAs(UnmanagedType.LPWStr)]string monitor,out WallpaperRect rectangle);
    void SetBackgroundColor(uint color);void GetBackgroundColor(out uint color);
    void SetPosition(int position);void GetPosition(out int position);
}
[StructLayout(LayoutKind.Sequential)]struct WallpaperRect {
    public int Left,Top,Right,Bottom;
    public Rectangle Bounds {get{return Rectangle.FromLTRB(Left,Top,Right,Bottom);}}
}
internal static class WallpaperBackdrop {
    sealed class Monitor {internal string File;internal Rectangle Bounds;}
    static Bitmap wallpaper;static Rectangle desktop;static string signature;
    static readonly Dictionary<int,Bitmap> blurred=new Dictionary<int,Bitmap>();
    internal static int Revision {get;private set;}
    internal static string SourceName {get;private set;}
    internal static string WallpaperIds {get;private set;}

    internal static bool Refresh(bool force=false) {
        var seelen=SeelenWallpaper.Read();
        if(seelen!=null) {
            if(!force&&(seelen.Transition||signature==seelen.Key))return false;
            var next=seelen.Capture();ClearBlurred();var previous=wallpaper;wallpaper=next;desktop=seelen.Bounds;signature=seelen.Key;SourceName="Seelen UI wallpaper surface";WallpaperIds=seelen.WallpaperIds;Revision++;if(previous!=null)previous.Dispose();return true;
        }
        var api=(WallpaperApi)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("C2CF3110-460E-4FC1-B9D0-8A1C0C9CC4BD")));
        try {
            uint count,color;int position;api.GetMonitorDevicePathCount(out count);api.GetBackgroundColor(out color);api.GetPosition(out position);
            var monitors=new List<Monitor>();var key=new StringBuilder().Append(position).Append(':').Append(color);
            for(uint i=0;i<count;i++) {
                string id,file;WallpaperRect rect;api.GetMonitorDevicePathAt(i,out id);api.GetMonitorRECT(id,out rect);api.GetWallpaper(id,out file);
                if(rect.Right<=rect.Left||rect.Bottom<=rect.Top)continue;
                monitors.Add(new Monitor{File=file,Bounds=rect.Bounds});key.Append('|').Append(id).Append(':').Append(rect.Bounds).Append(':').Append(file);
                if(!String.IsNullOrEmpty(file)){var info=new FileInfo(file);key.Append(':').Append(info.Length).Append(':').Append(info.LastWriteTimeUtc.Ticks);}
            }
            if(monitors.Count==0)throw new InvalidOperationException("壁纸取样未找到已连接显示器，原始便签保留");
            string nextKey=key.ToString();if(!force&&nextKey==signature)return false;
            Rectangle bounds=monitors[0].Bounds;foreach(var monitor in monitors)bounds=Rectangle.Union(bounds,monitor.Bounds);
            var next=new Bitmap(bounds.Width,bounds.Height,PixelFormat.Format32bppArgb);
            try {
                using(var g=Graphics.FromImage(next)) {
                    g.Clear(Color.FromArgb((int)(color&255),(int)((color>>8)&255),(int)((color>>16)&255)));g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                    if(position==1&&!String.IsNullOrEmpty(monitors[0].File))using(var image=new Bitmap(monitors[0].File))using(var brush=new TextureBrush(image,WrapMode.Tile)) {
                        brush.TranslateTransform(-bounds.Left,-bounds.Top);g.FillRectangle(brush,0,0,bounds.Width,bounds.Height);
                    }
                    else if(position==5&&!String.IsNullOrEmpty(monitors[0].File))using(var image=new Bitmap(monitors[0].File))Place(g,image,new Rectangle(Point.Empty,next.Size),5);
                    else foreach(var monitor in monitors)if(!String.IsNullOrEmpty(monitor.File))using(var image=new Bitmap(monitor.File)) {
                        var target=monitor.Bounds;target.Offset(-bounds.Left,-bounds.Top);Place(g,image,target,position);
                    }
                }
            }catch{next.Dispose();throw;}
            ClearBlurred();var old=wallpaper;wallpaper=next;desktop=bounds;signature=nextKey;SourceName="Windows IDesktopWallpaper";WallpaperIds=null;Revision++;if(old!=null)old.Dispose();return true;
        }finally{Marshal.FinalReleaseComObject(api);}
    }
    static void Place(Graphics g,Bitmap image,Rectangle target,int position) {
        float width=target.Width,height=target.Height;
        if(position==0){width=image.Width;height=image.Height;}
        else if(position==3||position==4||position==5){float ratio=position==3?Math.Min(width/image.Width,height/image.Height):Math.Max(width/image.Width,height/image.Height);width=image.Width*ratio;height=image.Height*ratio;}
        var state=g.Save();try{g.SetClip(target);g.DrawImage(image,target.X+(target.Width-width)/2,target.Y+(target.Height-height)/2,width,height);}finally{g.Restore(state);}
    }
    static Bitmap CopyArea(Bitmap source,Rectangle area) {
        var available=new Rectangle(Point.Empty,source.Size);
        if(available.Contains(area))return source.Clone(area,PixelFormat.Format32bppArgb);
        var result=new Bitmap(area.Width,area.Height,PixelFormat.Format32bppArgb);
        var input=source.LockBits(available,ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        try {
            var output=result.LockBits(new Rectangle(Point.Empty,result.Size),ImageLockMode.WriteOnly,PixelFormat.Format32bppArgb);
            try {
                byte[] row=new byte[source.Width*4],target=new byte[result.Width*4];
                for(int y=0;y<result.Height;y++) {
                    int sy=Math.Max(0,Math.Min(source.Height-1,area.Y+y));Marshal.Copy(IntPtr.Add(input.Scan0,sy*input.Stride),row,0,row.Length);
                    for(int x=0;x<result.Width;x++){int sx=Math.Max(0,Math.Min(source.Width-1,area.X+x));Buffer.BlockCopy(row,sx*4,target,x*4,4);}
                    Marshal.Copy(target,0,IntPtr.Add(output.Scan0,y*output.Stride),target.Length);
                }
            }finally{result.UnlockBits(output);}
        }catch{result.Dispose();throw;}finally{source.UnlockBits(input);}return result;
    }
    static byte[] Box(byte[] source,int width,int height,int radius,bool horizontal) {
        var output=new byte[source.Length];int lines=horizontal?height:width,length=horizontal?width:height,diameter=radius*2+1;
        for(int line=0;line<lines;line++)for(int channel=0;channel<3;channel++) {
            int sum=0;for(int k=-radius;k<=radius;k++){int i=Math.Max(0,Math.Min(length-1,k));sum+=source[(horizontal?line*width+i:i*width+line)*4+channel];}
            for(int i=0;i<length;i++) {
                int index=(horizontal?line*width+i:i*width+line)*4;output[index+channel]=(byte)((sum+diameter/2)/diameter);output[index+3]=255;
                int remove=Math.Max(0,Math.Min(length-1,i-radius)),add=Math.Max(0,Math.Min(length-1,i+radius+1));
                sum+=source[(horizontal?line*width+add:add*width+line)*4+channel]-source[(horizontal?line*width+remove:remove*width+line)*4+channel];
            }
        }return output;
    }
    static Bitmap Blurred(float sigma) {
        if(wallpaper==null)Refresh();int key=(int)Math.Round(sigma*100);Bitmap cached;if(blurred.TryGetValue(key,out cached))return cached;
        int padding=(int)Math.Ceiling(sigma*3);
        using(var extended=CopyArea(wallpaper,new Rectangle(-padding,-padding,wallpaper.Width+padding*2,wallpaper.Height+padding*2))) {
            var bits=extended.LockBits(new Rectangle(Point.Empty,extended.Size),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
            byte[] pixels=new byte[bits.Stride*bits.Height];try{Marshal.Copy(bits.Scan0,pixels,0,pixels.Length);}finally{extended.UnlockBits(bits);}
            int lower=(int)Math.Floor(Math.Sqrt(4*sigma*sigma+1));if(lower%2==0)lower--;int upper=lower+2;
            int smallCount=(int)Math.Round((12*sigma*sigma-3*upper*upper+3)/(lower*lower-upper*upper));
            for(int pass=0;pass<3;pass++){int radius=((pass<smallCount?lower:upper)-1)/2;pixels=Box(pixels,extended.Width,extended.Height,radius,true);pixels=Box(pixels,extended.Width,extended.Height,radius,false);}
            bits=extended.LockBits(new Rectangle(Point.Empty,extended.Size),ImageLockMode.WriteOnly,PixelFormat.Format32bppArgb);
            try{Marshal.Copy(pixels,0,bits.Scan0,pixels.Length);}finally{extended.UnlockBits(bits);}
            cached=extended.Clone(new Rectangle(padding,padding,wallpaper.Width,wallpaper.Height),PixelFormat.Format32bppArgb);
        }
        blurred.Add(key,cached);return cached;
    }
    internal static GraphicsPath Round(RectangleF rect,float radius) {
        var path=new GraphicsPath();float d=Math.Min(radius*2,Math.Min(rect.Width,rect.Height));
        path.AddArc(rect.Left,rect.Top,d,d,180,90);path.AddArc(rect.Right-d,rect.Top,d,d,270,90);
        path.AddArc(rect.Right-d,rect.Bottom-d,d,d,0,90);path.AddArc(rect.Left,rect.Bottom-d,d,d,90,90);path.CloseFigure();return path;
    }
    internal static void Draw(Graphics g,Rectangle target,Rectangle screenArea,float sigma,float radius) {
        var source=Blurred(sigma);var crop=screenArea;crop.Offset(-desktop.Left,-desktop.Top);
        using(var patch=CopyArea(source,crop))using(var brush=new TextureBrush(patch,WrapMode.Clamp))using(var transform=new Matrix(target.Width/(float)patch.Width,0,0,target.Height/(float)patch.Height,target.X,target.Y))using(var path=Round(target,radius)) {
            var state=g.Save();try{g.SmoothingMode=SmoothingMode.AntiAlias;brush.Transform=transform;g.FillPath(brush,path);}finally{g.Restore(state);}
        }
    }
    internal static Bitmap Composite(Bitmap art,Rectangle screenArea,float scale) {
        var result=new Bitmap(art.Width,art.Height,PixelFormat.Format32bppArgb);
        try{using(var g=Graphics.FromImage(result)){Draw(g,new Rectangle(Point.Empty,result.Size),screenArea,18*scale,14*scale*art.Width/screenArea.Width);g.DrawImageUnscaled(art,0,0);}return result;}catch{result.Dispose();throw;}
    }
    static void ClearBlurred(){foreach(var image in blurred.Values)image.Dispose();blurred.Clear();}
    internal static void Dispose(){ClearBlurred();if(wallpaper!=null){wallpaper.Dispose();wallpaper=null;}signature=null;}
}
}
