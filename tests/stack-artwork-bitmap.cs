using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using QingXuanMu.DesktopTags;

class StackArtworkBitmapTest {
    static int assertions;
    static void Check(bool value,string message){assertions++;if(!value)throw new Exception(message);}
    static Bitmap Card(Color color){var image=new Bitmap(300,180,PixelFormat.Format32bppArgb);using(var g=Graphics.FromImage(image))using(var brush=new SolidBrush(color))using(var p=new GraphicsPath()){
        p.AddArc(0,0,28,28,180,90);p.AddArc(272,0,28,28,270,90);p.AddArc(272,152,28,28,0,90);p.AddArc(0,152,28,28,90,90);p.CloseFigure();g.FillPath(brush,p);
    }return image;}
    static Bitmap Frame(){return new Bitmap(340,230,PixelFormat.Format32bppArgb);}
    static void Save(Bitmap image,string folder,string name){image.Save(Path.Combine(folder,name+".png"));}
    static int Main(string[] args){try{
        string folder=args[0];Directory.CreateDirectory(folder);
        using(var red=Card(Color.FromArgb(230,70,50)))using(var blue=Card(Color.FromArgb(40,130,240))) {
            var backs=new[]{red,blue};var dots=new[]{"#e64632","#2882f0"};
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintBacks(g,new[]{red},dots,0,1,24,20,300,180);}
                Check(Math.Abs(image.GetPixel(170,18).A-217)<=2,"first back alpha must be .85");Save(image,folder,"one-back");
            }
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintBacks(g,backs,dots,0,1,24,20,300,180);}
                Check(Math.Abs(image.GetPixel(170,10).A-179)<=2,"second back alpha must be .70");Check(image.GetPixel(170,10).B>200,"second skin artwork must remain its own blue");Save(image,folder,"normal-backs");
            }
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintBacks(g,backs,dots,0,1,24,12,300,180);}
                Check(image.GetPixel(170,10).A==0,"near top uses 4/8 offsets instead of 8/16");Check(image.GetPixel(170,18).A>150,"near top second edge remains visible");Save(image,folder,"near-top");
            }
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintBacks(g,backs,dots,0,1,24,0,300,180);StackArtwork.PaintInnerBands(g,backs,dots,0,1,24,0,300,180);}
                Check(image.GetPixel(170,10).A==0,"at top no external strips");Check(Math.Abs(image.GetPixel(170,26).A-217)<=2,"inner first band alpha");Check(Math.Abs(image.GetPixel(170,30).A-179)<=2,"inner second band alpha");Save(image,folder,"inner-bands");
            }
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintInnerBands(g,backs,dots,1,1,24,0,300,180,"#1a8fa8");}
                var color=image.GetPixel(170,26);Check(Math.Abs(color.R-26)<=1&&Math.Abs(color.G-143)<=1,"day hover accent supplied by caller");Save(image,folder,"inner-hover");
            }
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintBacks(g,backs,dots,2,1,24,20,300,180,"#1a8fa8",1,2);}
                Check(image.GetPixel(170,10).A==0,"moving member must not leave a static back duplicate");
            }
            using(var image=Frame()) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintInnerBands(g,backs,dots,1,1,24,0,300,180,"#1a8fa8",1,1);}
                Check(image.GetPixel(170,26).A==0,"moving member must not leave an inner band duplicate");Check(image.GetPixel(170,30).A>150,"other inner band remains during replacement");
            }
            float previous=0;for(int i=0;i<=100;i++){float ease=StackArtwork.Ease(i/100f);Check(ease>=previous&&ease<=1,"swap easing must be monotonic without overshoot");previous=ease;}
            Check(StackArtwork.Ease(0)==0&&StackArtwork.Ease(1)==1,"swap exact endpoints");Check(StackArtwork.Ease(.25f)>.6f,"swap curve accelerates early");
            foreach(float progress in new[]{0f,.1f,.5f,1f})using(var image=Frame()){
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(20,0);StackArtwork.PaintSwap(g,red,blue,progress,1,24,300,180);}
                var center=image.GetPixel(170,100);if(progress==0)Check(center.R>220&&center.B<60,"swap begins with old front");if(progress==1)Check(center.B>230&&center.R<50,"swap ends with selected front");Save(image,folder,"swap-"+progress.ToString(System.Globalization.CultureInfo.InvariantCulture));
            }
            using(var image=new Bitmap(680,460,PixelFormat.Format32bppArgb)) {
                using(var g=Graphics.FromImage(image)){g.TranslateTransform(40,0);StackArtwork.PaintBacks(g,backs,dots,1,2,48,20,600,360);}
                Check(image.GetPixel(340,30).A>0,"scale two draws physical pixel positions");Save(image,folder,"scale-two-hover");
            }
        }
        File.WriteAllText(Path.Combine(folder,"bitmap-result.json"),"{\"passed\":true,\"pureBitmap\":true,\"nativeDesktopVerified\":false,\"assertions\":"+assertions+"}");
        Console.WriteLine("STACK_ARTWORK_BITMAP_PASS "+assertions);return 0;
    }catch(Exception error){Console.Error.WriteLine(error);return 1;}}
}
