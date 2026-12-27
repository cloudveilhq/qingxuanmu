using System;
using System.Linq;
using System.ComponentModel;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Forms;
namespace QingXuanMu.DesktopTags {
internal sealed class TagWindow:NativeWindow,IDisposable {
    internal readonly TagRecord Record;internal readonly DesktopHost Host;internal Bitmap Image;
    Bitmap background,body,swapFront;Bitmap[] stackPictures=new Bitmap[0];string[] stackColors=new string[0];
    int scrollOffset,peekIndex=-1;bool animationBusy;float animationProgress,hoverAmount,hoverFrom,hoverGoal;DateTime hoverStarted,lastFrostPaint;
    int animationMember;Timer animationTimer;internal bool SnapHint;readonly Action<string,string> action;readonly Timer hoverTimer;Point hoverPoint;
    double CardScale {get{return (background==null?Image.Width:background.Width)/layoutWidth;}}
    int StackInset {get{return HasStack?(int)Math.Ceiling(12*CardScale):0;}}
    int SideInset {get{return HasStack?(int)Math.Ceiling(12*CardScale):0;}}
    int TopDistance {get{return (int)Math.Round((Position.Y-Screen.FromPoint(Position).WorkingArea.Top)/CardScale);}}
    internal Point ImagePosition {get{return new Point(Position.X-SideInset,Position.Y-StackInset);}}
    internal Rectangle FrontBounds {get{return new Rectangle(Position,background.Size);}}
    internal object StackDescription {get{return new{count=HasStack?Record.Members.Length:1,preview=peekIndex,animating=animationBusy,topInset=StackInset,sideInset=SideInset,front=FrontBounds};}}
    internal bool HasStack {get{return Record.Members!=null&&Record.Members.Length>1;}}
    internal bool WholeDrag;internal string DragId;
    TagWindow dragPreview;
    internal Point DragPosition {get{return dragPreview==null?Position:dragPreview.Position;}}
    internal Rectangle DragBounds {get{return dragPreview==null?FrontBounds:dragPreview.FrontBounds;}}
    internal bool OwnsDragPreview(IntPtr handle){return dragPreview!=null&&dragPreview.Handle==handle;}
    internal TagRecord DragRecord {get{return dragPreview==null?Record:dragPreview.Record;}}
    int EdgeIndex(Point point){
        if(!HasStack)return -1;double scale=CardScale;float x=point.X-SideInset,y=point.Y-StackInset;
        if(TopDistance<8){if(x<14*scale||x>background.Width-14*scale||y<0||y>=6*scale)return -1;return peekIndex>0?peekIndex:1;}
        int step=Math.Max(1,(int)Math.Round(6*scale));if(x<0||x>background.Width||y>=0||y<-step)return -1;
        return peekIndex>0?peekIndex:1;
    }
    void LoadStackPictures(){
        var next=new Bitmap[HasStack?Record.Members.Length-1:0];var colors=new string[next.Length];
        try{for(int i=0;i<next.Length;i++){var entry=Record.Members[i+1];using(var source=new Bitmap(entry.ImagePath)){next[i]=new Bitmap(source.Width,source.Height,PixelFormat.Format32bppPArgb);using(var g=Graphics.FromImage(next[i])){g.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceCopy;g.DrawImageUnscaled(source,0,0);}}colors[i]=String.IsNullOrEmpty(entry.DotColor)?"#5fd3e6":entry.DotColor;
            string file=entry.ImagePath+".content.png",meta=entry.ImagePath+".layout.json";
            if(System.IO.File.Exists(file)&&System.IO.File.Exists(meta)){var values=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,double>>(System.IO.File.ReadAllText(meta));double scale=next[i].Width/values["cardWidth"];var box=new Rectangle((int)Math.Round(values["x"]*scale),(int)Math.Round(values["y"]*scale),(int)Math.Round(values["width"]*scale),(int)Math.Round(values["height"]*scale));using(var content=new Bitmap(file))using(var g=Graphics.FromImage(next[i])){g.SetClip(box);g.DrawImage(content,new Rectangle(box.X,box.Y,box.Width,(int)Math.Round(content.Height*box.Width/(double)content.Width)));}}
        }}catch{foreach(var image in next)if(image!=null)image.Dispose();throw;}
        foreach(var image in stackPictures)image.Dispose();stackPictures=next;stackColors=colors;
    }
    void SetPeek(int index){if(index==peekIndex&&hoverGoal==1||index<0&&peekIndex<0)return;if(index>=0){peekIndex=index;hoverFrom=0;hoverAmount=0;hoverGoal=1;}else{hoverFrom=hoverAmount;hoverGoal=0;}hoverStarted=DateTime.UtcNow;}
    bool StepHover(){if(Math.Abs(hoverAmount-hoverGoal)<.001)return false;float p=(float)Math.Min(1,(DateTime.UtcNow-hoverStarted).TotalMilliseconds/(hoverGoal>0?120:150));hoverAmount=hoverFrom+(hoverGoal-hoverFrom)*p;if(p>=1&&hoverGoal==0)peekIndex=-1;return true;}
    void StackPaint(Graphics g){
        if(!HasStack)return;var saved=g.Save();var images=(Bitmap[])stackPictures.Clone();var transient=new System.Collections.Generic.List<Bitmap>();
        try{for(int slot=0;slot<Math.Min(1,images.Length);slot++){int member=slot==0&&peekIndex>1?peekIndex-1:slot;var frost=FrostMember(member,slot);if(frost!=null){images[member]=frost;transient.Add(frost);}}
        g.TranslateTransform(SideInset,0);g.SetClip(new Rectangle(-SideInset,0,Image.Width,StackInset));StackArtwork.PaintBacks(g,images,stackColors,peekIndex,(float)CardScale,StackInset,TopDistance,background.Width,background.Height,Record.Accent,hoverAmount,animationBusy?animationMember:-1);
        }finally{g.Restore(saved);foreach(var image in transient)image.Dispose();}
    }
    bool HasFrost {get{return Record.Frosted||HasStack&&Record.Members.Any(member=>member.Frosted);}}
    internal void RefreshBackdrop(bool changed){if(Math.Abs(Native.DpiAt(Position)/96.0-CardScale)>.01){ReloadArtwork();MoveTo(Position,false);return;}if(changed&&HasFrost){Compose();PaintImage();lastFrostPaint=DateTime.UtcNow;}}
    Bitmap FrostMember(int member,int slot){
        if(!Record.Members[member+1].Frosted)return null;
        float scale=(float)CardScale;int step=TopDistance<16?4:8;var screen=new Rectangle(Position.X+(int)Math.Round((slot==0?-3:4)*scale),Position.Y-(int)Math.Round((slot+1)*step*scale),background.Width,background.Height);
        return WallpaperBackdrop.Composite(stackPictures[member],screen,scale);
    }
    internal void Wheel(int delta){if(!HasStack){Scroll(delta);return;}if(animationBusy||delta==0)return;SetPeek((Math.Max(0,peekIndex)+(delta<0?1:Record.Members.Length-1))%Record.Members.Length);Compose();PaintImage();}
    void Front(){
        if(!HasStack||peekIndex<1||animationBusy)return;animationBusy=true;animationMember=peekIndex;animationProgress=0;swapFront=Record.Frosted?WallpaperBackdrop.Composite(background,FrontBounds,(float)CardScale):(Bitmap)background.Clone();
        if(body!=null)using(var g=Graphics.FromImage(swapFront)){var box=BodyBounds;box.Offset(-SideInset,-StackInset);g.SetClip(box);g.DrawImageUnscaled(body,box.X,box.Y-scrollOffset);}
        string id=Record.Members[peekIndex].Id;var begin=DateTime.UtcNow;animationTimer=new Timer{Interval=16};animationTimer.Tick+=delegate{animationProgress=(float)Math.Min(1,(DateTime.UtcNow-begin).TotalMilliseconds/250);Compose();PaintImage();if(animationProgress>=1){animationTimer.Stop();animationTimer.Dispose();animationTimer=null;animationBusy=false;swapFront.Dispose();swapFront=null;action("front",id);}};animationTimer.Start();
    }
    internal void SetSnap(bool enabled){if(SnapHint==enabled)return;SnapHint=enabled;if(shadow!=null){shadow.Update(Image,CardScale,SnapHint);shadow.MoveTo(ImagePosition,Handle);}Compose();PaintImage();}
    void PaintOverlay(Graphics g){
        float scale=(float)CardScale;var saved=g.Save();try{g.TranslateTransform(SideInset,0);
        if(HasStack)StackArtwork.PaintInnerBands(g,stackPictures,stackColors,peekIndex,scale,StackInset,TopDistance,background.Width,background.Height,Record.Accent,hoverAmount,animationBusy?animationMember:-1);
        if(SnapHint){float radius=14*scale,d=radius*2,w=background.Width-2,h=background.Height-2,y=StackInset+1;using(var outline=new System.Drawing.Drawing2D.GraphicsPath()){outline.AddArc(1,y,d,d,180,90);outline.AddArc(1+w-d,y,d,d,270,90);outline.AddArc(1+w-d,y+h-d,d,d,0,90);outline.AddArc(1,y+h-d,d,d,90,90);outline.CloseFigure();using(var pen=new Pen(ColorTranslator.FromHtml(Record.Accent),2*scale))g.DrawPath(pen,outline);}}
        if(animationBusy){Bitmap frost=null;try{if(Record.Members[animationMember].Frosted)frost=WallpaperBackdrop.Composite(stackPictures[animationMember-1],FrontBounds,scale);StackArtwork.PaintSwap(g,swapFront,frost??stackPictures[animationMember-1],animationProgress,scale,StackInset,background.Width,background.Height,animationMember,TopDistance);}finally{if(frost!=null)frost.Dispose();}}
        }finally{g.Restore(saved);}
    }
    ShadowWindow shadow;
    internal object ShadowDescription {get{return shadow==null?null:shadow.Describe();}}
    internal bool CanScroll {get{return body!=null&&body.Height>BodyBounds.Height;}}
    double layoutWidth=320;RectangleF layoutBody;
    Rectangle BodyBounds {get{double s=CardScale;if(!layoutBody.IsEmpty)return Rectangle.Round(new RectangleF((float)(layoutBody.X*s+SideInset),(float)(layoutBody.Y*s+StackInset),(float)(layoutBody.Width*s),(float)(layoutBody.Height*s)));return new Rectangle(SideInset+(int)Math.Round(28*s),StackInset+(int)Math.Round(70*s),(int)Math.Round(264*s),Math.Max(1,background.Height-(int)Math.Round(108*s)));}}
    internal int ScrollPosition {get{return scrollOffset;}}
    internal static int ClampScroll(int value,int height,int viewport){return Math.Max(0,Math.Min(value,Math.Max(0,height-viewport)));}
    void LoadBody(){layoutWidth=320;layoutBody=RectangleF.Empty;string meta=Record.ImagePath+".layout.json";if(System.IO.File.Exists(meta)){var json=new System.Web.Script.Serialization.JavaScriptSerializer();var values=json.Deserialize<System.Collections.Generic.Dictionary<string,double>>(System.IO.File.ReadAllText(meta));double w=values["cardWidth"],x=values["x"],y=values["y"],bw=values["width"],bh=values["height"];if(new[]{w,x,y,bw,bh}.Any(v=>Double.IsNaN(v)||Double.IsInfinity(v))||w<80||w>1024||x<0||y<0||bw<1||bh<1||x+bw>w||y+bh>background.Height*w/background.Width+.5)throw new InvalidOperationException("便签显示区域记录无效，原始内容保留");layoutWidth=w;layoutBody=new RectangleF((float)x,(float)y,(float)bw,(float)bh);}string file=Record.ContentImagePath??Record.ImagePath+".content.png";if(!System.IO.File.Exists(file))return;using(var source=new Bitmap(file)){body=new Bitmap(BodyBounds.Width,Math.Max(1,(int)Math.Round(source.Height*BodyBounds.Width/(double)source.Width)),PixelFormat.Format32bppPArgb);using(var g=Graphics.FromImage(body)){g.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceCopy;g.DrawImage(source,new Rectangle(Point.Empty,body.Size));}}}
    void Compose(){if(background==null)return;using(var g=Graphics.FromImage(Image)){g.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceCopy;g.Clear(Color.Transparent);g.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceOver;StackPaint(g);if(!animationBusy){if(Record.Frosted)WallpaperBackdrop.Draw(g,new Rectangle(SideInset,StackInset,background.Width,background.Height),FrontBounds,18*(float)CardScale,14*(float)CardScale);g.DrawImageUnscaled(background,SideInset,StackInset);}g.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceOver;if(body!=null&&!animationBusy){var box=BodyBounds;g.SetClip(box);g.DrawImageUnscaled(body,box.X,box.Y-scrollOffset);g.ResetClip();if(CanScroll){float h=Math.Max(12,box.Height*box.Height/(float)body.Height),y=box.Top+(box.Height-h)*scrollOffset/(float)(body.Height-box.Height);using(var brush=new SolidBrush(Color.FromArgb(110,132,209,229)))g.FillRectangle(brush,box.Right-2,y,2,h);}}PaintOverlay(g);}}
    internal void Scroll(int delta){if(!CanScroll||delta==0)return;int next=ClampScroll(scrollOffset-Math.Sign(delta)*Math.Max(1,(int)Math.Round(36*CardScale)),body.Height,BodyBounds.Height);if(next==scrollOffset)return;scrollOffset=next;Compose();PaintImage();}
    internal Point Position {get;private set;}internal bool Dragging,ResizePending;bool resizing,outlineVisible;int resizeEdge;Rectangle resizeStart,resizeOutline;readonly Action<TagWindow,int,Point> resize;Point cursorStart,positionStart;readonly Action<TagWindow,Point> commit;readonly Action<TagWindow> menu;readonly Timer dragTimer;
    internal void ReloadArtwork(){
        if(Dragging)throw new InvalidOperationException("请先结束便签拖动");peekIndex=-1;hoverAmount=hoverFrom=hoverGoal=0;Bitmap next;
        using(var source=new Bitmap(Record.ImagePath)){next=new Bitmap(Math.Max(1,source.Width*Native.DpiAt(Position)/(96*(Record.ImageScale==2?2:1))),Math.Max(1,source.Height*Native.DpiAt(Position)/(96*(Record.ImageScale==2?2:1))),PixelFormat.Format32bppPArgb);using(var g=Graphics.FromImage(next)){g.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceCopy;g.DrawImage(source,new Rectangle(Point.Empty,next.Size));}}
        var old=Image;var oldBackground=background;var oldBody=body;var oldLayoutWidth=layoutWidth;var oldLayoutBody=layoutBody;Image=next;background=(Bitmap)next.Clone();body=null;try{LoadBody();if(HasStack){Image=new Bitmap(next.Width+SideInset*2,next.Height+StackInset,PixelFormat.Format32bppPArgb);next.Dispose();}LoadStackPictures();scrollOffset=body==null?0:ClampScroll(scrollOffset,body.Height,BodyBounds.Height);Compose();PaintImage();using(var region=Artwork.HitRegion(Image))using(var g=Graphics.FromImage(Image)){IntPtr hrgn=region.GetHrgn(g);if(Native.SetWindowRgn(Handle,hrgn,true)==0){Native.DeleteObject(hrgn);throw new Win32Exception(Marshal.GetLastWin32Error());}}if(shadow!=null){shadow.Update(Image,CardScale,SnapHint);shadow.MoveTo(ImagePosition,Handle);}old.Dispose();if(oldBackground!=null)oldBackground.Dispose();if(oldBody!=null)oldBody.Dispose();}catch{background.Dispose();if(body!=null)body.Dispose();background=oldBackground;body=oldBody;Image=old;layoutWidth=oldLayoutWidth;layoutBody=oldLayoutBody;next.Dispose();PaintImage();throw;}
    }
    internal TagWindow(TagRecord record,DesktopHost host,Point position,Action<TagWindow,Point> onCommit,Action<TagWindow> onMenu,Action<TagWindow,int,Point> onResize=null,Action<string,string> onAction=null){
        action=onAction??((op,id)=>{});Record=record;Host=host;resize=onResize;commit=onCommit;menu=onMenu;Position=position;using(var original=new Bitmap(record.ImagePath)){int dpi=Native.DpiAt(position),scale=record.ImageScale==2?2:1;Image=new Bitmap(Math.Max(1,original.Width*dpi/(96*scale)),Math.Max(1,original.Height*dpi/(96*scale)),PixelFormat.Format32bppPArgb);using(var graphics=Graphics.FromImage(Image)){graphics.CompositingMode=System.Drawing.Drawing2D.CompositingMode.SourceCopy;graphics.DrawImage(original,new Rectangle(Point.Empty,Image.Size));}}
        background=(Bitmap)Image.Clone();LoadBody();if(HasStack){var originalImage=Image;Image=new Bitmap(originalImage.Width+SideInset*2,originalImage.Height+StackInset,PixelFormat.Format32bppPArgb);originalImage.Dispose();}LoadStackPictures();Compose();
        dragTimer=new Timer{Interval=16};dragTimer.Tick+=delegate{
            if(!Dragging){dragTimer.Stop();return;}if((Native.GetAsyncKeyState(0x1B)&0x8000)!=0){CancelDrag();return;}
            try{if((Native.GetAsyncKeyState(1)&0x8000)==0){FinishDrag();return;}Native.POINT p;Native.GetCursorPos(out p);MovePointer(p.ToPoint());}catch(Exception error){CancelDrag();Controller.Report(error.Message);}
        };
        hoverTimer=new Timer{Interval=16};hoverTimer.Tick+=delegate{if(Dragging||!HasStack||animationBusy)return;Native.POINT p;Native.GetCursorPos(out p);if(Native.WindowFromPoint(p)!=Handle)SetPeek(-1);else{var local=new Point(p.X-ImagePosition.X,p.Y-ImagePosition.Y);if(local!=hoverPoint){hoverPoint=local;int edge=EdgeIndex(local);if(edge>0)SetPeek(edge);}}if(StepHover()){Compose();PaintImage();}};hoverTimer.Start();
        if(!host.Alive)throw new InvalidOperationException("Explorer桌面宿主已失效。");
        try{
            var cp=new CreateParams{Caption="QingXuanMu Desktop / "+record.Id,Parent=host.View,ClassStyle=8,Style=Native.WS_CHILD|Native.WS_CLIPSIBLINGS,ExStyle=Native.WS_EX_LAYERED|Native.WS_EX_NOACTIVATE|Native.WS_EX_TOOLWINDOW|4,Width=Image.Width,Height=Image.Height};CreateHandle(cp);
            if(Native.GetParent(Handle)!=host.View||(Native.GetWindowLong(Handle,Native.GWL_STYLE).ToInt64()&Native.WS_CHILD)==0)throw new InvalidOperationException("未能创建真正的桌面子窗口，已停止。");
            PaintImage();using(var region=Artwork.HitRegion(Image))using(var g=Graphics.FromImage(Image)){IntPtr hrgn=region.GetHrgn(g);if(Native.SetWindowRgn(Handle,hrgn,false)==0){Native.DeleteObject(hrgn);throw new Win32Exception(Marshal.GetLastWin32Error(),"标签命中区域设置失败");}}
            shadow=new ShadowWindow(host,Image,CardScale,Record);MoveTo(position,true);
        }catch{Dispose();throw;}
    }
    void PaintImage(){
        IntPtr screen=Native.GetDC(IntPtr.Zero),memory=Native.CreateCompatibleDC(screen),bitmap=Image.GetHbitmap(Color.FromArgb(0)),old=Native.SelectObject(memory,bitmap);
        try{var size=new Native.SIZE(Image.Width,Image.Height);var origin=new Native.POINT();var blend=new Native.BLEND{Op=0,Alpha=255,Format=1};if(!Native.UpdateLayeredWindow(Handle,screen,IntPtr.Zero,ref size,memory,ref origin,0,ref blend,2))throw new Win32Exception(Marshal.GetLastWin32Error(),"离屏标签绘制失败");}
        finally{Native.SelectObject(memory,old);Native.DeleteObject(bitmap);Native.DeleteDC(memory);Native.ReleaseDC(IntPtr.Zero,screen);}
    }
    internal void MoveTo(Point p,bool raise){
        if(!Host.Alive||Handle==IntPtr.Zero)throw new InvalidOperationException("桌面宿主不可用。");int mode=TopDistance<8?0:TopDistance<16?1:2;Position=p;var local=new Native.POINT(ImagePosition.X,ImagePosition.Y);Native.ScreenToClient(Host.View,ref local);
        if(!Native.SetWindowPos(Handle,IntPtr.Zero,local.X,local.Y,Image.Width,Image.Height,Native.SWP_NOACTIVATE|Native.SWP_SHOWWINDOW|(raise?0:Native.SWP_NOZORDER)))throw new Win32Exception(Marshal.GetLastWin32Error(),"桌面标签定位失败");if(mode!=(TopDistance<8?0:TopDistance<16?1:2)||HasFrost&&(!Dragging||(DateTime.UtcNow-lastFrostPaint).TotalMilliseconds>=100)){Compose();PaintImage();lastFrostPaint=DateTime.UtcNow;}if(shadow!=null)shadow.MoveTo(ImagePosition,Handle);
    }
    internal void MovePointer(Point p){if(resizing){DrawOutline();int dpi=Native.DpiAt(positionStart);var area=Screen.FromPoint(positionStart).WorkingArea;int width=Math.Max(128*dpi/96,Math.Min((int)(Math.Min(320,area.Width*96.0/dpi*.6)*dpi/96),resizeStart.Width+(p.X-cursorStart.X)*(resizeEdge<0?-1:1)));resizeOutline=new Rectangle(resizeEdge<0?resizeStart.Right-width:resizeStart.Left,resizeStart.Top,width,resizeStart.Height);DrawOutline();return;}var next=new Point(positionStart.X+p.X-cursorStart.X,positionStart.Y+p.Y-cursorStart.Y);
        if(HasStack&&!WholeDrag){
            if(dragPreview==null){
                if(Math.Abs(next.X-positionStart.X)<=4&&Math.Abs(next.Y-positionStart.Y)<=4)return;
                var member=Record.Members.First(m=>m.Id==DragId);
                var record=new TagRecord{Id=member.Id,ImagePath=member.ImagePath,ImageScale=member.ImageScale,Frosted=member.Frosted,Title=member.Title,Dark=Record.Dark,Accent=Record.Accent,ShadowOffset=Record.ShadowOffset,ShadowBlur=Record.ShadowBlur,ShadowR=Record.ShadowR,ShadowG=Record.ShadowG,ShadowB=Record.ShadowB,ShadowOpacity=Record.ShadowOpacity};
                dragPreview=new TagWindow(record,Host,next,(w,old)=>{},w=>{});
            }else dragPreview.MoveTo(next,false);
        }else MoveTo(next,false);action("moving",Record.Id);
    }
    internal int EdgeAt(Point point){if(!Record.Resizable||resize==null||ResizePending)return 0;double scale=CardScale;int inset=SideInset,grip=Math.Max(4,(int)Math.Round(5*scale));if(point.Y<StackInset+36*scale||point.Y>Image.Height)return 0;if(Math.Abs(point.X-inset)<=grip)return -1;if(Math.Abs(point.X-(SideInset+background.Width-1))<=grip)return 1;return 0;}
    void DrawOutline(){ControlPaint.DrawReversibleFrame(resizeOutline,Color.LightCyan,FrameStyle.Dashed);outlineVisible=!outlineVisible;}

    internal void BeginResize(Point cursor,int edge){cursorStart=cursor;positionStart=Position;resizeStart=FrontBounds;resizeOutline=resizeStart;resizeEdge=edge;resizing=true;Dragging=true;Native.SetCapture(Handle);DrawOutline();dragTimer.Start();}
    internal void FinishDrag(){
        if(!Dragging)return;Dragging=false;dragTimer.Stop();Native.ReleaseCapture();
        try{RefreshBackdrop(true);action("clear-snap",Record.Id);if(resizing){resizing=false;if(outlineVisible)DrawOutline();if(Math.Abs(resizeOutline.Width-resizeStart.Width)<2)return;ResizePending=true;resize(this,(int)Math.Round(resizeOutline.Width*96.0/Native.DpiAt(positionStart)),resizeOutline.Location);}else if(Math.Abs(DragPosition.X-positionStart.X)>4||Math.Abs(DragPosition.Y-positionStart.Y)>4)commit(this,positionStart);else if(DragId!=null&&DragId!=Record.Id)action("title",DragId);}
        finally{if(dragPreview!=null){dragPreview.Dispose();dragPreview=null;}}
    }

    internal void CancelDrag(){if(!Dragging)return;Dragging=false;dragTimer.Stop();Native.ReleaseCapture();action("clear-snap",Record.Id);if(resizing){resizing=false;if(outlineVisible)DrawOutline();return;}if(dragPreview!=null){dragPreview.Dispose();dragPreview=null;}if(Host.Alive)MoveTo(positionStart,false);}
    protected override void WndProc(ref Message m){
        try{
            // Layered artwork fills the entire child window, including stack insets.
            // Never let DefWindowProc calculate or paint a separate native frame.
            if(m.Msg==0x83||m.Msg==0x85){m.Result=IntPtr.Zero;return;}
            if(m.Msg==0x86){m.Result=new IntPtr(1);return;}
            if(m.Msg==0x21){m.Result=new IntPtr(3);return;} // MA_NOACTIVATE
            if(m.Msg==0x20&&!Dragging){Native.POINT cursor;Native.GetCursorPos(out cursor);if(EdgeAt(new Point(cursor.X-ImagePosition.X,cursor.Y-ImagePosition.Y))!=0){Cursor.Current=Cursors.SizeWE;m.Result=new IntPtr(1);return;}}
            if(m.Msg==0x203){Front();m.Result=IntPtr.Zero;return;}
            if(m.Msg==Native.WM_LBUTTONDOWN){if(animationBusy){m.Result=IntPtr.Zero;return;}if(ResizePending){m.Result=IntPtr.Zero;return;}Native.POINT edgePoint;Native.GetCursorPos(out edgePoint);int chosen=EdgeIndex(new Point(edgePoint.X-ImagePosition.X,edgePoint.Y-ImagePosition.Y));if(chosen>0)peekIndex=chosen;DragId=HasStack&&chosen>0?Record.Members[peekIndex].Id:Record.Id;WholeDrag=HasStack&&chosen<0&&(edgePoint.Y-Position.Y)<36*CardScale;action("select",Record.Id);int edge=EdgeAt(new Point(edgePoint.X-ImagePosition.X,edgePoint.Y-ImagePosition.Y));if(edge!=0){BeginResize(edgePoint.ToPoint(),edge);m.Result=IntPtr.Zero;return;}MoveTo(Position,true);Native.POINT p;Native.GetCursorPos(out p);cursorStart=p.ToPoint();positionStart=Position;Dragging=true;Native.SetCapture(Handle);dragTimer.Start();m.Result=IntPtr.Zero;return;}
            if(m.Msg==0x20A&&(CanScroll||HasStack)){Wheel((short)((m.WParam.ToInt64()>>16)&0xffff));m.Result=IntPtr.Zero;return;}
            if(m.Msg==Native.WM_MOUSEMOVE&&Dragging){Native.POINT p;Native.GetCursorPos(out p);MovePointer(p.ToPoint());return;}
            if(m.Msg==Native.WM_LBUTTONUP&&Dragging){FinishDrag();return;}
            if(m.Msg==Native.WM_CAPTURECHANGED&&Dragging){CancelDrag();return;}
            if(m.Msg==Native.WM_RBUTTONUP){menu(this);return;}
        }catch(Exception error){CancelDrag();Controller.Report(error.Message);}
        base.WndProc(ref m);
    }
    public void Dispose(){if(dragPreview!=null){dragPreview.Dispose();dragPreview=null;}if(shadow!=null){shadow.Dispose();shadow=null;}if(outlineVisible)DrawOutline();Dragging=false;if(dragTimer!=null){dragTimer.Stop();dragTimer.Dispose();}if(hoverTimer!=null){hoverTimer.Stop();hoverTimer.Dispose();}if(animationTimer!=null){animationTimer.Stop();animationTimer.Dispose();}if(Handle!=IntPtr.Zero)DestroyHandle();foreach(var picture in stackPictures)picture.Dispose();if(swapFront!=null)swapFront.Dispose();if(Image!=null)Image.Dispose();if(background!=null)background.Dispose();if(body!=null)body.Dispose();}
}

// A separate, input-transparent Explorer child enlarges only the decoration.
// The interactive card, its bitmap, capture coordinates and stored position stay intact.
internal sealed class ShadowWindow:NativeWindow,IDisposable {
    readonly DesktopHost host;readonly TagRecord record;bool activeGlow;Bitmap image;int padding,drop;int visiblePixels;
    internal ShadowWindow(DesktopHost owner,Bitmap card,double scale,TagRecord value=null){host=owner;record=value??new TagRecord();try{
        Build(card,scale);var cp=new CreateParams{Caption="QingXuanMu Desktop Shadow",Parent=host.View,Style=Native.WS_CHILD|Native.WS_CLIPSIBLINGS,ExStyle=Native.WS_EX_LAYERED|Native.WS_EX_NOACTIVATE|Native.WS_EX_TOOLWINDOW|0x20,Width=image.Width,Height=image.Height};CreateHandle(cp);Paint();
    }catch{Dispose();throw;}}
    static void Blur(float[] source,float[] target,int width,int height,int radius,bool horizontal){
        int lines=horizontal?height:width,length=horizontal?width:height;
        for(int line=0;line<lines;line++){float sum=0;for(int k=0;k<=radius&&k<length;k++)sum+=source[horizontal?line*width+k:k*width+line];
            for(int i=0;i<length;i++){int index=horizontal?line*width+i:i*width+line;target[index]=sum/(radius*2+1);int remove=i-radius,add=i+radius+1;if(remove>=0)sum-=source[horizontal?line*width+remove:remove*width+line];if(add<length)sum+=source[horizontal?line*width+add:add*width+line];}
        }
    }
    void Build(Bitmap card,double scale){
        padding=Math.Max(1,(int)Math.Ceiling((record.ShadowBlur*1.5+Math.Abs(record.ShadowOffset))*scale));drop=activeGlow?0:(int)Math.Round(record.ShadowOffset*scale);
        int width=card.Width+padding*2,height=card.Height+padding*2;var alpha=new float[width*height];
        var data=card.LockBits(new Rectangle(Point.Empty,card.Size),ImageLockMode.ReadOnly,PixelFormat.Format32bppPArgb);
        try{var row=new byte[card.Width*4];for(int y=0;y<card.Height;y++){Marshal.Copy(IntPtr.Add(data.Scan0,y*data.Stride),row,0,row.Length);for(int x=0;x<card.Width;x++)alpha[(y+padding)*width+x+padding]=row[x*4+3];}}finally{card.UnlockBits(data);}
        var scratch=new float[alpha.Length];int radius=Math.Max(1,(int)Math.Round((activeGlow?14.0/3:record.ShadowBlur/2.0)*scale));for(int i=0;i<3;i++){Blur(alpha,scratch,width,height,radius,true);Blur(scratch,alpha,width,height,radius,false);}
        Color accent=ColorTranslator.FromHtml(record.Accent);var next=new Bitmap(width,height,PixelFormat.Format32bppPArgb);var bits=next.LockBits(new Rectangle(Point.Empty,next.Size),ImageLockMode.WriteOnly,PixelFormat.Format32bppPArgb);visiblePixels=0;
        try{var row=new byte[width*4];for(int y=0;y<height;y++){Array.Clear(row,0,row.Length);for(int x=0;x<width;x++){byte a=(byte)Math.Min(255,Math.Round(alpha[y*width+x]*(activeGlow?.53:record.ShadowOpacity)));row[x*4]=(byte)((activeGlow?accent.B:record.ShadowB)*a/255);row[x*4+1]=(byte)((activeGlow?accent.G:record.ShadowG)*a/255);row[x*4+2]=(byte)((activeGlow?accent.R:record.ShadowR)*a/255);row[x*4+3]=a;if(a>0)visiblePixels++;}Marshal.Copy(row,0,IntPtr.Add(bits.Scan0,y*bits.Stride),row.Length);}}finally{next.UnlockBits(bits);}
        var old=image;image=next;if(old!=null)old.Dispose();
    }
    internal void Update(Bitmap card,double scale,bool glow=false){activeGlow=glow;Build(card,scale);Paint();}
    void Paint(){IntPtr screen=Native.GetDC(IntPtr.Zero),memory=Native.CreateCompatibleDC(screen),bitmap=image.GetHbitmap(Color.FromArgb(0)),old=Native.SelectObject(memory,bitmap);
        try{var size=new Native.SIZE(image.Width,image.Height);var origin=new Native.POINT();var blend=new Native.BLEND{Op=0,Alpha=255,Format=1};if(!Native.UpdateLayeredWindow(Handle,screen,IntPtr.Zero,ref size,memory,ref origin,0,ref blend,2))throw new Win32Exception(Marshal.GetLastWin32Error(),"便签阴影绘制失败");}
        finally{Native.SelectObject(memory,old);Native.DeleteObject(bitmap);Native.DeleteDC(memory);Native.ReleaseDC(IntPtr.Zero,screen);}
    }
    internal void MoveTo(Point card,IntPtr below){var local=new Native.POINT(card.X-padding,card.Y-padding+drop);Native.ScreenToClient(host.View,ref local);if(!Native.SetWindowPos(Handle,below,local.X,local.Y,image.Width,image.Height,Native.SWP_NOACTIVATE|Native.SWP_SHOWWINDOW))throw new Win32Exception(Marshal.GetLastWin32Error(),"便签阴影定位失败");}
    internal object Describe(){return new{window=Native.Describe(Handle),padding=padding,drop=drop,blur=record.ShadowBlur,opacity=record.ShadowOpacity,red=record.ShadowR,green=record.ShadowG,blue=record.ShadowB,glow=activeGlow,visiblePixels=visiblePixels,inputTransparent=true};}
    protected override void WndProc(ref Message m){if(m.Msg==0x84){m.Result=new IntPtr(-1);return;}if(m.Msg==0x21){m.Result=new IntPtr(3);return;}base.WndProc(ref m);}
    public void Dispose(){if(Handle!=IntPtr.Zero)DestroyHandle();if(image!=null){image.Dispose();image=null;}}
}

}
