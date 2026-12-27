using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

namespace QingXuanMu.DesktopTags {
// Presentation only. All sizes except topDistance are device pixels; topDistance is CSS pixels.
// The caller owns bitmaps, timing, clipping, input and persistence. Front origin is (0, inset).
internal static class StackArtwork {
    internal static float Ease(float progress) {
        if (progress <= 0) return 0;
        if (progress >= 1) return 1;
        // Invert x(t) for cubic-bezier(.2,.8,.2,1), then evaluate y(t).
        double lo=0,hi=1,t=.5;
        for(int i=0;i<18;i++) {
            t=(lo+hi)/2;double u=1-t,x=3*u*u*t*.2+3*u*t*t*.2+t*t*t;
            if(x<progress)lo=t;else hi=t;
        }
        return (float)(3*(1-t)*(1-t)*t*.8+3*(1-t)*t*t+t*t*t);
    }

    static GraphicsPath RoundBox(float x,float y,float width,float height,float radius) {
        var path=new GraphicsPath();float d=Math.Min(radius*2,Math.Min(width,height));
        path.AddArc(x,y,d,d,180,90);path.AddArc(x+width-d,y,d,d,270,90);
        path.AddArc(x+width-d,y+height-d,d,d,0,90);path.AddArc(x,y+height-d,d,d,90,90);
        path.CloseFigure();return path;
    }

    static void DrawCard(Graphics g,Bitmap image,float x,float y,float angle,float alpha,
                         float scale,int width,int height,bool highlighted,Color accent) {
        var state=g.Save();
        try {
            g.SmoothingMode=SmoothingMode.AntiAlias;g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            g.TranslateTransform(x+width/2f,y+height);g.RotateTransform(angle);g.TranslateTransform(-width/2f,-height);
            // Small outer shadow: three soft one-pixel rings, excluded from the card interior.
            using(var outline=RoundBox(0,0,width,height,14*scale)) {
                var shadow=g.Save();using(var interior=new Region(outline))g.ExcludeClip(interior);
                for(int r=3;r>=1;r--)using(var pen=new Pen(Color.FromArgb((int)((r==3?4:r==2?8:18)*alpha),0,0,0),2*r*scale)) {
                    var offset=g.Save();g.TranslateTransform(0,scale);g.DrawPath(pen,outline);g.Restore(offset);
                }
                g.Restore(shadow);
                using(var attributes=new ImageAttributes()) {
                    var matrix=new ColorMatrix();matrix.Matrix33=alpha;attributes.SetColorMatrix(matrix);
                    g.DrawImage(image,new Rectangle(0,0,width,height),0,0,image.Width,image.Height,GraphicsUnit.Pixel,attributes);
                }
                if(highlighted)using(var pen=new Pen(accent,1.5f*scale))g.DrawPath(pen,outline);
            }
        } finally {g.Restore(state);}
    }

    internal static void PaintBacks(Graphics g,Bitmap[] backs,string[] dotColors,int preview,float scale,
                                    int inset,int topDistance,int width,int height,
                                    string accentHex="#5fd3e6",float hoverProgress=1f,int skipIndex=-1) {
        if(topDistance<8)return;
        Color accent=ColorTranslator.FromHtml(accentHex);float step=6*scale;
        for(int slot=Math.Min(1,backs.Length)-1;slot>=0;slot--) {
            int member=slot==0&&preview>1?preview-1:slot;
            if(member+1==skipIndex)continue;
            bool active=preview==member+1;
            var saved=g.Save();g.SetClip(new RectangleF(0,inset-step,width,step),CombineMode.Intersect);
            DrawCard(g,backs[member],0,inset-step,0,.85f,scale,width,height,active,accent);g.Restore(saved);
        }
    }

    internal static void PaintInnerBands(Graphics g,Bitmap[] backs,string[] dotColors,int preview,float scale,
                                         int inset,int topDistance,int width,int height,
                                         string accentHex="#5fd3e6",float hoverProgress=1f,int skipIndex=-1) {
        if(topDistance>=8)return;
        var state=g.Save();
        try {
            g.SmoothingMode=SmoothingMode.AntiAlias;
            for(int slot=0;slot<Math.Min(1,backs.Length);slot++) {
                int member=slot==0&&preview>1?preview-1:slot;
                if(member+1==skipIndex)continue;
                bool active=preview==member+1;
                Color color=ColorTranslator.FromHtml(active?accentHex:dotColors[member]);
                using(var brush=new SolidBrush(Color.FromArgb((int)Math.Round((slot==0?.85:.70)*255),color)))
                using(var band=RoundBox(14*scale,inset+(1+slot*4)*scale,width-28*scale,3*scale,2*scale))g.FillPath(brush,band);
            }
        } finally {g.Restore(state);}
    }

    internal static void PaintSwap(Graphics g,Bitmap oldFront,Bitmap chosen,float progress,float scale,
                                   int inset,int width,int height,int backIndex=1,int topDistance=16) {
        float p=Ease(progress),step=6*scale;
        int slot=0;
        float x=(slot==0?-3:4)*scale,y=topDistance<8?0:-(slot+1)*step;
        float angle=topDistance<8?0:slot==0?-1.6f:1.4f,alpha=slot==0?.85f:.70f;
        Action paintOld=()=>DrawCard(g,oldFront,x*p,inset+y*p,angle*p,1-(1-alpha)*p,scale,width,height,false,Color.Transparent);
        Action paintChosen=()=>DrawCard(g,chosen,x*(1-p),inset+y*(1-p),angle*(1-p),alpha+(1-alpha)*p,scale,width,height,false,Color.Transparent);
        if(p<.5f){paintChosen();paintOld();}else{paintOld();paintChosen();}
    }
}
}
