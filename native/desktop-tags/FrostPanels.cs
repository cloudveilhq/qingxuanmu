using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Windows.Forms;

namespace QingXuanMu.DesktopTags {
internal static class FrostPanels {
    internal static void ConfigureMenu(ContextMenuStrip menu,string fontPath,Point anchor) {
        float scale=Native.DpiAt(anchor)/96f;menu.ShowImageMargin=false;menu.Font=NativeTypography.Get(fontPath,(int)Math.Round(13*scale),false);
        var custom=menu as FrostContextMenuStrip;if(custom!=null)custom.SetScale(scale);
        menu.Padding=new Padding((int)Math.Round(6*scale));menu.MinimumSize=new Size((int)Math.Round(270*scale),0);
        foreach(ToolStripItem item in menu.Items){item.AutoSize=false;item.Width=(int)Math.Round(258*scale);item.Height=(int)Math.Round(32*scale);item.Padding=new Padding((int)Math.Round(10*scale),0,(int)Math.Round(10*scale),0);item.Margin=Padding.Empty;}
        menu.SizeChanged-=RoundMenu;menu.SizeChanged+=RoundMenu;RoundMenu(menu,EventArgs.Empty);
    }
    static void RoundMenu(object sender,EventArgs e){var menu=(ContextMenuStrip)sender;if(menu.Width<2||menu.Height<2)return;float scale=Native.DpiAt(menu.PointToScreen(Point.Empty))/96f;using(var path=WallpaperBackdrop.Round(menu.ClientRectangle,12*scale)){var old=menu.Region;menu.Region=new Region(path);if(old!=null)old.Dispose();}}
    internal static Color Text(bool dark){return dark?Color.FromArgb(230,241,246):Color.FromArgb(29,42,51);}
    internal static void Paint(Graphics g,Rectangle area,Point screen,bool dark,float scale,float radius) {
        WallpaperBackdrop.Draw(g,area,new Rectangle(screen,area.Size),20*scale,radius*scale);
        using(var outline=WallpaperBackdrop.Round(new RectangleF(area.X+.5f,area.Y+.5f,area.Width-1,area.Height-1),radius*scale)) {
            var state=g.Save();try {
                g.SmoothingMode=SmoothingMode.AntiAlias;
                using(var tint=new SolidBrush(dark?Color.FromArgb(224,18,32,44):Color.FromArgb(230,250,252,253)))g.FillPath(tint,outline);
                using(var edge=new Pen(dark?Color.FromArgb(204,0,10,18):Color.FromArgb(56,20,50,70),scale))g.DrawPath(edge,outline);
                g.SetClip(outline);using(var line=new Pen(dark?Color.FromArgb(56,225,245,252):Color.FromArgb(242,255,255,255),scale))g.DrawLine(line,area.Left+radius*scale,area.Top+scale,area.Right-radius*scale,area.Top+scale);
            }finally{g.Restore(state);}
        }
    }
}
internal sealed class FrostContextMenuStrip:ContextMenuStrip {
    float scale=1;
    internal void SetScale(float value){scale=value;Padding=DefaultPadding;}
    protected override Padding DefaultPadding {get{return new Padding((int)Math.Round(6*scale));}}
}
internal sealed class FrostMenuRenderer:ToolStripRenderer {
    readonly Func<bool> dark;
    internal FrostMenuRenderer(Func<bool> theme){dark=theme;}
    protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e) {
        var screen=e.ToolStrip.PointToScreen(Point.Empty);float scale=Native.DpiAt(screen)/96f;
        FrostPanels.Paint(e.Graphics,e.ToolStrip.ClientRectangle,screen,dark(),scale,12);
    }
    protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e){}
    protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e) {
        if(!e.Item.Selected&&!e.Item.Pressed)return;float scale=Native.DpiAt(e.ToolStrip.PointToScreen(Point.Empty))/96f;
        using(var path=WallpaperBackdrop.Round(new RectangleF(0,0,e.Item.Width,e.Item.Height),7*scale))using(var brush=new SolidBrush(dark()?Color.FromArgb(36,95,211,230):Color.FromArgb(31,26,143,168)))e.Graphics.FillPath(brush,path);
    }
    protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e) {
        Color color=e.Item.Text=="删除"?Color.FromArgb(224,115,107):FrostPanels.Text(dark());if(!e.Item.Enabled)color=Color.FromArgb(102,color);
        using(var brush=new SolidBrush(color))using(var format=new StringFormat{LineAlignment=StringAlignment.Center,Trimming=StringTrimming.EllipsisCharacter,FormatFlags=StringFormatFlags.NoWrap}) {
            e.Graphics.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;e.Graphics.DrawString(e.Text,e.TextFont,brush,e.TextRectangle,format);
        }
    }
}
internal sealed class HintWindow:Form {
    readonly Timer timer=new Timer();readonly string text;readonly float scale;bool dark;
    protected override bool ShowWithoutActivation {get{return true;}}
    internal HintWindow(string value,int duration,bool night) {
        text=value;dark=night;scale=Native.DpiAt(Cursor.Position)/96f;AutoScaleMode=AutoScaleMode.None;
        Font=NativeTypography.Get(null,(int)Math.Round((duration>=3000?13:12)*scale),false);
        FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;ShowInTaskbar=false;TopMost=true;DoubleBuffered=true;
        using(var bitmap=new Bitmap(1,1))using(var g=Graphics.FromImage(bitmap)) {
            var size=g.MeasureString(value,Font);ClientSize=new Size((int)Math.Ceiling(Math.Min(duration>=3000?320:200,size.Width/scale+20)*scale),(int)Math.Ceiling((duration>=3000?36:30)*scale));
        }
        using(var path=WallpaperBackdrop.Round(ClientRectangle,8*scale))Region=new Region(path);
        var point=Cursor.Position;var area=Screen.FromPoint(point).WorkingArea;int x=point.X+8;if(x+Width>area.Right)x=point.X-Width-8;
        Location=new Point(Math.Max(area.Left,Math.Min(x,area.Right-Width)),Math.Max(area.Top,Math.Min(point.Y+8,area.Bottom-Height)));
        timer.Interval=duration;timer.Tick+=delegate{Close();};timer.Start();MouseLeave+=delegate{Close();};FormClosed+=delegate{timer.Dispose();};
    }
    internal void ApplyTheme(bool value){dark=value;Invalidate();}
    protected override void OnPaintBackground(PaintEventArgs e){FrostPanels.Paint(e.Graphics,ClientRectangle,Location,dark,scale,8);}
    protected override void OnPaint(PaintEventArgs e) {
        using(var brush=new SolidBrush(FrostPanels.Text(dark)))using(var format=new StringFormat{LineAlignment=StringAlignment.Center,Trimming=StringTrimming.EllipsisCharacter,FormatFlags=StringFormatFlags.NoWrap}) {
            e.Graphics.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;e.Graphics.DrawString(text,Font,brush,new RectangleF(10*scale,5*scale,ClientSize.Width-20*scale,ClientSize.Height-10*scale),format);
        }
    }
}
}
