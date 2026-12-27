// Explorer hosting and hit testing; canvas and persistence remain in Electron.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
namespace QingXuanMu.DesktopTags {
public sealed class StackMember {public string Id,Title,ImagePath,DotColor;public int ImageScale;public bool Frosted;}
public sealed class TagRecord {public string Id,Title,ImagePath,ContentImagePath,StackId,UiFontPath;public string Accent="#5fd3e6";public StackMember[] Members;public int X,Y,ImageScale,ShadowOffset=10,ShadowBlur=26,ShadowR=0,ShadowG=0,ShadowB=0;public float ShadowOpacity=.4f;public bool Resizable,Frosted,Dark;}
internal static class Artwork {
 internal static Region HitRegion(Bitmap image){var r=new Region();r.MakeEmpty();var b=image.LockBits(new Rectangle(0,0,image.Width,image.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);try{var row=new byte[image.Width*4];for(int y=0;y<image.Height;y++){Marshal.Copy(IntPtr.Add(b.Scan0,y*b.Stride),row,0,row.Length);int start=-1;for(int x=0;x<=image.Width;x++){bool solid=x<image.Width&&row[x*4+3]>0;if(solid&&start<0)start=x;if(!solid&&start>=0){r.Union(new Rectangle(start,y,x-start,1));start=-1;}}}}finally{image.UnlockBits(b);}return r;}
}
internal static class Placement {
 internal static Point Clamp(Point p,Size s,Rectangle a){return new Point(Math.Max(a.Left,Math.Min(p.X,a.Right-s.Width)),Math.Max(a.Top,Math.Min(p.Y,a.Bottom-s.Height)));}
 internal static bool Allowed(Rectangle r,List<Rectangle> icons){return !icons.Any(i=>i.IntersectsWith(r));}
}
internal sealed class Controller:Form {
 readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=8*1024*1024};readonly Dictionary<string,TagWindow> tags=new Dictionary<string,TagWindow>();readonly Dictionary<string,TagRecord> desired=new Dictionary<string,TagRecord>();DesktopHost host;TagWindow preview;readonly ContextMenuStrip tagMenu=new FrostContextMenuStrip();string menuTagId,selectedId;bool menuDark;IntPtr keyHook;Native.MouseHookProc keyProc;readonly HashSet<int> pressedKeys=new HashSet<int>();HintWindow hint;int menuMouseGeneration;IntPtr menuMouseHook;Native.MouseHookProc menuMouseProc;readonly System.Windows.Forms.Timer watch=new System.Windows.Forms.Timer{Interval=1000};
 internal static void Report(string message){Console.Error.WriteLine(message);}
 internal Controller(){tagMenu.Renderer=new FrostMenuRenderer(()=>menuDark);tagMenu.ShowImageMargin=false;tagMenu.AutoClose=true;tagMenu.Opened+=delegate{WatchMenuMouse();};tagMenu.Closed+=delegate{WatchMenuMouse();};ShowInTaskbar=false;Opacity=0;FormBorderStyle=FormBorderStyle.None;Size=new Size(1,1);Location=new Point(-30000,-30000);tagMenu.Items.Add("返回轻悬幕（保留编辑数据）",null,delegate{Emit(new{eventName="return",id=menuTagId});});tagMenu.Items.Add("皮肤",null,delegate{tagMenu.Close();Emit(new{eventName="skin",id=menuTagId});});tagMenu.Items.Add("删除",null,delegate{Emit(new{eventName="delete",id=menuTagId});});}
 protected override void SetVisibleCore(bool value){base.SetVisibleCore(false);}
 void Emit(object value){Console.Out.WriteLine(json.Serialize(value));Console.Out.Flush();}
 void RefreshDesktop(){if(host==null||!host.Alive){ClearWindows();host=DesktopHost.Find();}if(host==null)return;foreach(var p in tags.ToArray())if(!Native.IsWindow(p.Value.Handle)||Native.GetParent(p.Value.Handle)!=host.View){p.Value.Dispose();tags.Remove(p.Key);}foreach(var r in desired.Values)if(!tags.ContainsKey(r.Id))try{var p=Placement.Clamp(new Point(r.X,r.Y),ImageSize(r,new Point(r.X,r.Y)),Screen.FromPoint(new Point(r.X,r.Y)).WorkingArea);var rect=new Rectangle(p,ImageSize(r,p));if(Screen.FromPoint(p).WorkingArea.Contains(rect)&&Placement.Allowed(rect,host.IconRectangles()))tags.Add(r.Id,Create(r,p));}catch(Exception e){Report(e.Message);}WatchMenuMouse();}
 Size ImageSize(TagRecord r,Point p){using(var b=new Bitmap(r.ImagePath)){int dpi=Native.DpiAt(p);int scale=r.ImageScale==2?2:1;return new Size(b.Width*dpi/(96*scale),b.Height*dpi/(96*scale));}}
 TagWindow Create(TagRecord r,Point p){menuDark=r.Dark;NativeTypography.Get(r.UiFontPath,13,false);return new TagWindow(r,host,p,MoveDone,ShowTagMenu,ResizeDone,TagAction);}
 void TagAction(string op,string id){if(op=="clear-snap"){foreach(var window in tags.Values)window.SetSnap(false);return;}if(op=="moving"){TagWindow w;if(!tags.TryGetValue(id,out w))return;var source=w.DragBounds;foreach(var other in tags.Values){var area=Rectangle.Intersect(source,other.FrontBounds);other.SetSnap(other!=w&&!w.WholeDrag&&area.Width*area.Height>=Math.Min(source.Width*source.Height,other.FrontBounds.Width*other.FrontBounds.Height)*.5);}return;}if(op=="select"){selectedId=id;Native.SetForegroundWindow(host.Root);return;}if(op=="title"){var member=desired.Values.SelectMany(t=>t.Members??new StackMember[0]).FirstOrDefault(t=>t.Id==id);ShowHint(member==null?id:member.Title,2000);return;}Emit(new{eventName=op,id=id});}
 void ShowHint(string text,int duration){if(hint!=null)hint.Close();hint=new HintWindow(text,duration,menuDark);hint.Show();}
 void WatchKeys(){if(keyHook!=IntPtr.Zero)return;keyProc=delegate(int code,IntPtr message,IntPtr data){if(code>=0){int key=Marshal.ReadInt32(data),msg=message.ToInt32();if(msg==0x101||msg==0x105){pressedKeys.Remove(key);}else if((msg==0x100||msg==0x104)&&selectedId!=null&&host!=null&&host.Alive){var foreground=Native.GetForegroundWindow();if(Native.GetAncestor(foreground,2)==host.Root){bool ctrl=(Native.GetAsyncKeyState(0x11)&0x8000)!=0,shift=(Native.GetAsyncKeyState(0x10)&0x8000)!=0,alt=(Native.GetAsyncKeyState(0x12)&0x8000)!=0;string direction=ctrl&&!alt&&key==0x5A?(shift?"redo":"undo"):ctrl&&!alt&&key==0x59?"redo":null;if(key==0x2E&&!ctrl&&!alt||direction!=null){if(pressedKeys.Add(key)){string id=selectedId;BeginInvoke((Action)(()=>{if(direction!=null)Emit(new{eventName="history",direction=direction});else Emit(new{eventName="delete",id=id});}));}return new IntPtr(1);}}}}return Native.CallNextHookEx(IntPtr.Zero,code,message,data);};keyHook=Native.SetWindowsHookEx(13,keyProc,Native.GetModuleHandle(null),0);if(keyHook==IntPtr.Zero)throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(),"便签键盘监听不可用");}
 void HidePreview(){if(preview!=null){preview.Dispose();preview=null;}}
 void ClearWindows(){HidePreview();foreach(var w in tags.Values)w.Dispose();tags.Clear();WatchMenuMouse();}
 // WinForms still processes activation messages after Closed. Reuse the menu;
 // disposing it in Closed can crash ModalMenuFilter with ObjectDisposedException.
 // Explorer children never activate their owner, so WinForms' application-only
 // outside-click filter cannot observe every desktop click. Reuse this hook
 // for menu dismissal and inactive-window scrolling. Only consume a wheel event
 // over our actual scrollable tag; forward all other desktop/application input.
 internal static bool DismissMenu(Rectangle bounds,Point point,int message){return (message==0x201||message==0x204||message==0x207||message==0x20B)&&!bounds.Contains(point);}
 void StopMenuMouse(){menuMouseGeneration++;if(menuMouseHook!=IntPtr.Zero){Native.UnhookWindowsHookEx(menuMouseHook);menuMouseHook=IntPtr.Zero;}menuMouseProc=null;}
 void WatchMenuMouse(){if(!tagMenu.Visible&&!tags.Any()){StopMenuMouse();return;}if(menuMouseHook!=IntPtr.Zero)return;int generation=menuMouseGeneration;menuMouseProc=delegate(int code,IntPtr message,IntPtr data){
   if(code>=0&&(message.ToInt32()==0x201||message.ToInt32()==0x204)){var p=(Native.POINT)Marshal.PtrToStructure(data,typeof(Native.POINT));if(!tags.Values.Any(w=>w.Handle==Native.WindowFromPoint(p)))selectedId=null;}
   if(code>=0&&tagMenu.Visible){var point=(Native.POINT)Marshal.PtrToStructure(data,typeof(Native.POINT));if(DismissMenu(tagMenu.Bounds,point.ToPoint(),message.ToInt32()))try{BeginInvoke((Action)(()=>{if(generation==menuMouseGeneration&&tagMenu.Visible)tagMenu.Close();}));}catch(InvalidOperationException){}}
   if(code>=0&&message.ToInt32()==0x20A&&!tagMenu.Visible){var point=(Native.POINT)Marshal.PtrToStructure(data,typeof(Native.POINT));IntPtr hit=Native.WindowFromPoint(point);var target=tags.Values.FirstOrDefault(w=>w.Handle==hit&&(w.CanScroll||w.HasStack));if(target!=null){int delta=(short)((Marshal.ReadInt32(data,8)>>16)&0xffff);try{BeginInvoke((Action)(()=>{if(Native.IsWindow(target.Handle))target.Wheel(delta);}));return new IntPtr(1);}catch(InvalidOperationException){}}}
   return Native.CallNextHookEx(IntPtr.Zero,code,message,data);
  };menuMouseHook=Native.SetWindowsHookEx(14,menuMouseProc,Native.GetModuleHandle(null),0);if(menuMouseHook==IntPtr.Zero){tagMenu.Close();Report("菜单外部点击监听不可用，菜单已关闭");menuMouseProc=null;}
 }
 void ShowTagMenu(TagWindow w){menuTagId=w.Record.Id;menuDark=w.Record.Dark;FrostPanels.ConfigureMenu(tagMenu,w.Record.UiFontPath,Cursor.Position);tagMenu.Show(Cursor.Position);}
 void ResizeDone(TagWindow w,int width,Point position){Emit(new{eventName="resize",id=w.Record.Id,width=width,x=position.X,y=position.Y,oldX=w.Position.X,oldY=w.Position.Y});}
 void MoveDone(TagWindow w,Point old){foreach(var tag in tags.Values)tag.SetSnap(false);try{Native.POINT p;Native.GetCursorPos(out p);var position=w.DragPosition;bool okay=Valid(w.DragRecord,position,p.ToPoint(),w.Record.Id);if(w.DragRecord==w.Record)w.MoveTo(okay?position:old,false);if(okay){var source=w.DragBounds;var target=!w.WholeDrag?tags.Values.Where(t=>t!=w).Select(t=>new{tag=t,area=Rectangle.Intersect(source,t.FrontBounds)}).Where(v=>v.area.Width*v.area.Height>=Math.Min(source.Width*source.Height,v.tag.FrontBounds.Width*v.tag.FrontBounds.Height)*.5).OrderByDescending(v=>v.area.Width*v.area.Height).FirstOrDefault():null;Emit(new{eventName="move",id=w.DragId??w.Record.Id,x=position.X,y=position.Y,oldX=old.X,oldY=old.Y,whole=w.WholeDrag,targetId=target==null?null:target.tag.Record.Id});}}catch(Exception e){w.MoveTo(old,false);Report(e.Message);}}
 bool Valid(TagRecord r,Point position,Point pointer,string ignore){if(host==null||!host.Alive)return false;IntPtr hit=Native.WindowFromPoint(new Native.POINT(pointer.X,pointer.Y));if(!host.IsDesktopPoint(pointer)&&!tags.Values.Any(t=>t.Handle==hit||t.OwnsDragPreview(hit)))return false;var rect=new Rectangle(position,ImageSize(r,position));return Screen.FromPoint(pointer).WorkingArea.Contains(rect)&&Placement.Allowed(rect,host.IconRectangles());}
 object Command(Dictionary<string,object> c){string op=(string)c["op"];if(op=="notice"){ShowHint((string)c["text"],3000);return true;}if(op=="clear"){desired.Clear();ClearWindows();return true;}if(op=="hidePreview"){HidePreview();return true;}RefreshDesktop();if(op=="inspect")return Native.Probe();if(op=="probe")return new{available=host!=null&&host.Alive,windows=tags.Values.Select(t=>Native.Describe(t.Handle)).ToArray(),stacks=tags.Values.Select(t=>new{id=t.Record.Id,detail=t.StackDescription}).ToArray(),shadows=tags.Values.Select(t=>new{id=t.Record.Id,detail=t.ShadowDescription}).ToArray(),scroll=tags.Values.Select(t=>new{id=t.Record.Id,enabled=t.CanScroll,offset=t.ScrollPosition}).ToArray()};
 if(op=="remove"){string id=(string)c["tagId"];desired.Remove(id);TagWindow w;if(tags.TryGetValue(id,out w)){w.Dispose();tags.Remove(id);}return true;}
 if(op=="sync"){if(c.ContainsKey("refreshImages")&&Convert.ToBoolean(c["refreshImages"])){if(tags.Values.Any(w=>w.Dragging))throw new InvalidOperationException("请先结束便签拖动");foreach(var w in tags.Values)w.ReloadArtwork();}var list=json.ConvertToType<TagRecord[]>(c["tags"]);if(list.Length>0)menuDark=list[0].Dark;foreach(var r in list){desired[r.Id]=r;TagWindow existing;if(tags.TryGetValue(r.Id,out existing)){existing.Record.Members=r.Members;existing.Record.StackId=r.StackId;existing.Record.Title=r.Title;existing.Record.Frosted=r.Frosted;existing.Record.Dark=r.Dark;existing.Record.UiFontPath=r.UiFontPath;existing.Record.Accent=r.Accent;existing.Record.ShadowOffset=r.ShadowOffset;existing.Record.ShadowBlur=r.ShadowBlur;existing.Record.ShadowR=r.ShadowR;existing.Record.ShadowG=r.ShadowG;existing.Record.ShadowB=r.ShadowB;existing.Record.ShadowOpacity=r.ShadowOpacity;existing.ReloadArtwork();existing.MoveTo(new Point(r.X,r.Y),false);}}foreach(var id in desired.Keys.Where(k=>!list.Any(r=>r.Id==k)).ToArray()){desired.Remove(id);TagWindow w;if(tags.TryGetValue(id,out w)){w.Dispose();tags.Remove(id);}}RefreshDesktop();if(c.ContainsKey("frontId")&&c["frontId"]!=null){TagWindow front;if(tags.TryGetValue((string)c["frontId"],out front))front.MoveTo(front.Position,true);}return true;}
 if(op=="cancelResize"){TagWindow w;if(tags.TryGetValue((string)c["tagId"],out w))w.ResizePending=false;return true;}
 if(op=="resize"){var r=json.ConvertToType<TagRecord>(c["tag"]);TagWindow w;if(!tags.TryGetValue(r.Id,out w))throw new InvalidOperationException("便签窗口已关闭");var p=new Point(r.X,r.Y);var rect=new Rectangle(p,ImageSize(r,p));if(!Screen.FromPoint(p).WorkingArea.Contains(rect)||!Placement.Allowed(rect,host.IconRectangles()))throw new InvalidOperationException("调宽后的便签不能超出屏幕或覆盖桌面图标，原便签保留");int oldScale=w.Record.ImageScale;w.Record.ImageScale=r.ImageScale;try{w.ReloadArtwork();w.MoveTo(p,false);}catch{w.Record.ImageScale=oldScale;throw;}w.Record.X=p.X;w.Record.Y=p.Y;w.ResizePending=false;WatchMenuMouse();return true;}
 if(op=="position"){string id=(string)c["tagId"];TagWindow w;if(tags.TryGetValue(id,out w)){var p=new Point(Convert.ToInt32(c["x"]),Convert.ToInt32(c["y"]));w.MoveTo(p,false);w.Record.X=p.X;w.Record.Y=p.Y;}return true;}
 if(op=="createQuick"){
  if(host==null||!host.Alive)throw new InvalidOperationException("未找到可验证的Explorer桌面层");
  var r=json.ConvertToType<TagRecord>(c["tag"]);var pointer=new Point(Convert.ToInt32(c["pointerX"]),Convert.ToInt32(c["pointerY"]));var area=Screen.FromPoint(pointer).WorkingArea;var size=ImageSize(r,pointer);var icons=host.IconRectangles();
  var points=new List<Point>();points.Add(Placement.Clamp(new Point(r.X,r.Y),size,area));
  for(int y=area.Top+8;y+size.Height<=area.Bottom;y+=24)for(int x=area.Left+8;x+size.Width<=area.Right;x+=24)points.Add(new Point(x,y));
  var allowed=points.Where(p=>area.Contains(new Rectangle(p,size))&&Placement.Allowed(new Rectangle(p,size),icons)).OrderBy(p=>Math.Pow(p.X-pointer.X,2)+Math.Pow(p.Y-pointer.Y,2)).ToArray();
  if(allowed.Length==0)throw new InvalidOperationException("当前屏幕没有可放置便签的空位，请清理桌面图标后从管理中恢复");
  var free=allowed.Where(p=>!tags.Values.Any(w=>w.FrontBounds.IntersectsWith(new Rectangle(p,size)))).ToArray();
  var position=free.Length>0?free[0]:allowed[Math.Min(tags.Count,allowed.Length-1)];r.X=position.X;r.Y=position.Y;
  var window=Create(r,position);try{tags.Add(r.Id,window);desired[r.Id]=r;WatchMenuMouse();}catch{window.Dispose();throw;}return new{created=true,x=position.X,y=position.Y};
 }
 if(op=="preview"||op=="create"){
  if(preview!=null)Native.SetWindowPos(preview.Handle,IntPtr.Zero,0,0,0,0,Native.SWP_NOMOVE|Native.SWP_NOSIZE|Native.SWP_NOZORDER|Native.SWP_NOACTIVATE|0x80);
  if(host==null||!host.Alive){HidePreview();throw new InvalidOperationException("未找到可验证的Explorer桌面层");}
  var r=json.ConvertToType<TagRecord>(c["tag"]);Point pointer=new Point(Convert.ToInt32(c["pointerX"]),Convert.ToInt32(c["pointerY"])),p=new Point(r.X,r.Y);bool valid=Valid(r,p,pointer,null);
  if(op=="preview"){if(valid&&preview!=null&&preview.Record.Id==r.Id)preview.MoveTo(p,false);else{HidePreview();if(valid)preview=Create(r,p);}return new{valid=valid};}
  HidePreview();if(!valid)throw new InvalidOperationException("请选择可见桌面空白处，标签不能覆盖图标或任务栏");
  var window=Create(r,p);try{tags.Add(r.Id,window);desired[r.Id]=r;WatchMenuMouse();}catch{window.Dispose();throw;}return new{created=true,window=Native.Describe(window.Handle)};
 }
 throw new InvalidOperationException("未知桌面标签命令");}
 internal void Start(){WallpaperBackdrop.Refresh();var h=Handle;watch.Tick+=delegate{try{RefreshDesktop();RefreshWallpaper();}catch(Exception e){Report(e.Message);}};watch.Start();WatchKeys();new Thread(()=>{try{string line;while((line=Console.ReadLine())!=null){if(line.Length>8*1024*1024)break;string captured=line;BeginInvoke((Action)(()=>{object id=null;try{var c=json.Deserialize<Dictionary<string,object>>(captured);id=c["requestId"];Emit(new{requestId=id,ok=true,result=Command(c)});}catch(Exception e){Emit(new{requestId=id,ok=false,error=e.Message});}}));}}finally{try{BeginInvoke((Action)(()=>Close()));}catch{}new Thread(()=>{Thread.Sleep(1500);Environment.Exit(0);}){IsBackground=true}.Start();}}){IsBackground=true}.Start();}
 protected override void OnFormClosed(FormClosedEventArgs e){watch.Stop();watch.Dispose();if(keyHook!=IntPtr.Zero)Native.UnhookWindowsHookEx(keyHook);if(hint!=null)hint.Close();StopMenuMouse();tagMenu.Dispose();ClearWindows();WallpaperBackdrop.Dispose();NativeTypography.Dispose();base.OnFormClosed(e);Application.ExitThread();}
 void RefreshWallpaper(){bool changed=WallpaperBackdrop.Refresh();foreach(var window in tags.Values)window.RefreshBackdrop(changed);if(changed){if(tagMenu.Visible)tagMenu.Invalidate();if(hint!=null)hint.Invalidate();}}
 protected override void WndProc(ref Message m){base.WndProc(ref m);if(m.Msg==0x7E){WallpaperBackdrop.Refresh(true);ClearWindows();RefreshDesktop();}else if(m.Msg==0x1A){try{RefreshWallpaper();}catch(Exception error){Report(error.Message);}}}
 [STAThread]static void Main(){Console.InputEncoding=Encoding.UTF8;Console.OutputEncoding=new UTF8Encoding(false);Application.EnableVisualStyles();var c=new Controller();c.Start();Application.Run();}
}
internal static class NativeTypography {
 static readonly System.Drawing.Text.PrivateFontCollection collection=new System.Drawing.Text.PrivateFontCollection();
 static readonly Dictionary<string,Font> fonts=new Dictionary<string,Font>();static FontFamily family;static string loadedPath;
 internal static Font Get(string path,int pixels,bool bold){
  if(!String.IsNullOrEmpty(path)&&path!=loadedPath){if(loadedPath!=null)throw new InvalidOperationException("原生界面字体来源发生变化，请重启轻悬幕");collection.AddFontFile(path);if(collection.Families.Length==0)throw new InvalidOperationException("原生界面字体未加载，原始数据保留");family=collection.Families[0];loadedPath=path;}
  if(family==null)return SystemFonts.MessageBoxFont;
  string key=pixels+":"+bold;Font font;if(!fonts.TryGetValue(key,out font)){font=new Font(family,pixels,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel);fonts.Add(key,font);}return font;
 }
 internal static void Dispose(){foreach(var font in fonts.Values)font.Dispose();fonts.Clear();collection.Dispose();}
}

}
