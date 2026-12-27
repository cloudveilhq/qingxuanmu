const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');

// Compile the production gesture methods against inert window/capture doubles.
// This executable contains no WinForms, P/Invoke, Electron or real window creation.
function method(source,signature){const start=source.indexOf(signature);assert(start>=0,signature);const open=source.indexOf('{',start);let depth=1,end=open+1;for(;depth&&end<source.length;end++){if(source[end]==='{')depth++;if(source[end]==='}')depth--;}assert.equal(depth,0);return source.slice(start,end);}

test('native split gestures keep the group anchored, commit the selected member and clean up previews; wheel cycles both ways',{skip:process.platform!=='win32'},t=>{
 const root=path.resolve(__dirname,'../tmp');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,'round2-native-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const source=fs.readFileSync(path.join(__dirname,'../native/desktop-tags/TagWindow.cs'),'utf8');
 const methods=['internal void MovePointer(','internal void Wheel(','internal void FinishDrag(','internal void CancelDrag('].map(signature=>method(source,signature)).join('\n');
 const harness=`using System;using System.Linq;using System.Drawing;
class TagRecord {internal string Id,ImagePath,Title,Accent;internal int ImageScale,ShadowOffset,ShadowBlur,ShadowR,ShadowG,ShadowB;internal float ShadowOpacity;internal bool Frosted,Dark;internal TagRecord[] Members;}
class DesktopHost {internal bool Alive=true;}
class Timer {internal void Stop(){}}
static class Native {internal static int Dpi=96;internal static int DpiAt(Point p){return Dpi;}internal static void ReleaseCapture(){}}
static class Screen {internal static ScreenInfo FromPoint(Point p){return new ScreenInfo();}}
class ScreenInfo {internal Rectangle WorkingArea=new Rectangle(0,0,1920,1080);}
class TagWindow:IDisposable {
 internal TagRecord Record;internal DesktopHost Host=new DesktopHost();internal Point Position;internal bool WholeDrag,Dragging,ResizePending,Disposed;
 internal string DragId;internal TagWindow dragPreview;internal int peekIndex=-1,scrolls,paints,commits;internal bool animationBusy,resizing,outlineVisible;
 internal int resizeEdge;internal bool failBackdrop;internal Rectangle resizeStart,resizeOutline;internal Point cursorStart,positionStart,committed;
 internal Timer dragTimer=new Timer();internal Action<string,string> action=(op,id)=>{};internal Action<TagWindow,Point> commit;internal Action<TagWindow,int,Point> resize=(w,width,p)=>{};
 internal bool HasStack {get{return Record.Members!=null&&Record.Members.Length>1;}}
 internal Point DragPosition {get{return dragPreview==null?Position:dragPreview.Position;}}
 internal TagWindow(TagRecord r,DesktopHost host,Point p,Action<TagWindow,Point> onCommit,Action<TagWindow> menu){Record=r;Host=host;Position=p;commit=onCommit;}
 internal TagWindow(){commit=(w,p)=>{commits++;committed=DragPosition;};}
 internal void MoveTo(Point p,bool raise){Position=p;}internal void SetPeek(int index){peekIndex=index;}internal void Scroll(int delta){scrolls++;}
 internal void Compose(){}internal void PaintImage(){paints++;}internal void DrawOutline(){outlineVisible=!outlineVisible;}internal void RefreshBackdrop(bool changed){if(failBackdrop)throw new Exception("artwork failed");}
 public void Dispose(){Disposed=true;}
 ${methods}
 static void Check(bool value,string message){if(!value)throw new Exception(message);}
 static TagWindow Setup(){var w=new TagWindow();w.Record=new TagRecord{Id="front",Members=new[]{new TagRecord{Id="front",ImagePath="front.png"},new TagRecord{Id="back",ImagePath="back.png"},new TagRecord{Id="third",ImagePath="third.png"}}};w.Position=w.positionStart=new Point(100,200);w.cursorStart=new Point(110,250);w.DragId="back";w.Dragging=true;return w;}
 static int Main(){
  foreach(int dpi in new[]{96,144}){Native.Dpi=dpi;
   var w=Setup();w.MovePointer(new Point(113,253));Check(w.dragPreview==null&&w.Position==w.positionStart,"threshold");
   w.MovePointer(new Point(210,350));var preview=w.dragPreview;Check(w.Position==new Point(100,200),"group moved");Check(preview.Record.Id=="back"&&preview.Record.ImagePath=="back.png","wrong member");Check(w.DragPosition==new Point(200,300),"preview position");
   w.MovePointer(new Point(230,360));w.FinishDrag();Check(w.commits==1&&w.committed==new Point(220,310),"commit coordinate");Check(w.Position==new Point(100,200)&&w.dragPreview==null&&preview.Disposed,"finish cleanup");
   w=Setup();w.MovePointer(new Point(210,350));preview=w.dragPreview;w.CancelDrag();Check(w.commits==0&&preview.Disposed&&w.Position==w.positionStart,"cancel");
   w=Setup();w.MovePointer(new Point(210,350));preview=w.dragPreview;w.failBackdrop=true;bool failed=false;try{w.FinishDrag();}catch(Exception){failed=true;}Check(failed&&preview.Disposed&&w.dragPreview==null&&w.commits==0,"failed refresh cleanup");
   w=Setup();w.DragId="front";w.MovePointer(new Point(210,350));Check(w.dragPreview.Record.Id=="front"&&w.Position==w.positionStart,"front detach");w.CancelDrag();
   w=Setup();w.WholeDrag=true;w.MovePointer(new Point(210,350));Check(w.dragPreview==null&&w.Position==new Point(200,300),"whole drag");
   w=Setup();w.Record.Members=null;w.MovePointer(new Point(210,350));Check(w.dragPreview==null&&w.Position==new Point(200,300),"single drag");
  }
  var wheel=Setup();wheel.Wheel(-120);Check(wheel.peekIndex==1,"wheel next");wheel.Wheel(-120);Check(wheel.peekIndex==2,"wheel third");wheel.Wheel(120);Check(wheel.peekIndex==1,"wheel previous");wheel.Wheel(0);Check(wheel.peekIndex==1,"zero delta");wheel.animationBusy=true;wheel.Wheel(-120);Check(wheel.peekIndex==1,"animation guard");wheel.Record.Members=null;wheel.Wheel(-120);Check(wheel.scrolls==1,"single scroll");return 0;
 }
}`;
 const file=path.join(dir,'Check.cs'),exe=path.join(dir,'Check.exe');fs.writeFileSync(file,harness);
 const compiler=path.join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
 const build=spawnSync(compiler,['/nologo','/r:System.Drawing.dll','/out:'+exe,file],{windowsHide:true,encoding:'utf8',timeout:30000});assert.equal(build.status,0,build.stdout+build.stderr);
 const run=spawnSync(exe,[],{windowsHide:true,encoding:'utf8',timeout:10000});assert.equal(run.status,0,run.stdout+run.stderr);
});

test('native sync raises the detached window after rebuilding, and artwork owns the full client frame',()=>{
 const host=fs.readFileSync(path.join(__dirname,'../native/desktop-tags/Host.cs'),'utf8'),tag=fs.readFileSync(path.join(__dirname,'../native/desktop-tags/TagWindow.cs'),'utf8');
 const sync=host.slice(host.indexOf('if(op=="sync")'),host.indexOf('if(op=="cancelResize")'));
 assert(sync.indexOf('RefreshDesktop();')<sync.indexOf('front.MoveTo(front.Position,true)'));
 assert.match(tag,/if\(m.Msg==0x83\|\|m.Msg==0x85\)\{m.Result=IntPtr.Zero;return;\}/);
 assert.match(tag,/hoverPoint=local;int edge=EdgeIndex\(local\);if\(edge>0\)SetPeek\(edge\)/);
 assert.match(method(tag,'internal void ReloadArtwork('),/peekIndex=-1;hoverAmount=hoverFrom=hoverGoal=0/);
});
