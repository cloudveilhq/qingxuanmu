param([Parameter(Mandatory=$true)][string]$Helper,[Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference='Stop'
if(!(Test-Path -LiteralPath $Helper)){throw 'Compiled desktop helper is required'}
# Test the actual compiled menu without starting an Explorer host or reading tags.
$source=@'
using System;
using System.Drawing;
using System.Reflection;
using System.Windows.Forms;
class DesktopMenuProbe {
 [STAThread] static void Main(string[] args) {
  Application.EnableVisualStyles();
  var type=Assembly.LoadFrom(args[0]).GetType("QingXuanMu.DesktopTags.Controller");
  var policy=type.GetMethod("DismissMenu",BindingFlags.Static|BindingFlags.NonPublic);
  var bounds=new Rectangle(100,100,200,100);
  foreach(int button in new[]{0x201,0x204,0x207,0x20B}) {
   if(!(bool)policy.Invoke(null,new object[]{bounds,new Point(20,20),button}))throw new Exception("outside click not dismissed");
   if((bool)policy.Invoke(null,new object[]{bounds,new Point(120,120),button}))throw new Exception("inside click dismissed");
  }
  if((bool)policy.Invoke(null,new object[]{bounds,new Point(20,20),0x202}))throw new Exception("release dismissed");
  var controller=(Form)Activator.CreateInstance(type,true);var handle=controller.Handle;
  var menu=(ContextMenuStrip)type.GetField("tagMenu",BindingFlags.Instance|BindingFlags.NonPublic).GetValue(controller);
  var hook=type.GetField("menuMouseHook",BindingFlags.Instance|BindingFlags.NonPublic);
  // Disable WinForms' own filter so only the production outside-click hook can
  // close this probe. No actual return/delete commands are ever invoked.
  menu.AutoClose=false;
  var form=new Form{Text="随手记便签菜单专项验证",ClientSize=new Size(400,220),StartPosition=FormStartPosition.CenterScreen,TopMost=true};
  var label=new Label{Text="策略检查通过；等待打开菜单",AutoSize=true,Location=new Point(20,150)};
  var open=new Button{Text="打开便签菜单",Location=new Point(20,25),Size=new Size(140,36)};
  open.Click+=delegate{menu.Show(open,new Point(0,open.Height));label.Text="菜单已打开；监听已启用";if((IntPtr)hook.GetValue(controller)==IntPtr.Zero)throw new Exception("hook missing");};
  menu.Closed+=delegate{label.Text=(IntPtr)hook.GetValue(controller)==IntPtr.Zero?"菜单已关闭；监听已释放":"监听未释放";};
  form.Controls.Add(open);form.Controls.Add(label);form.Shown+=delegate{form.BeginInvoke((Action)(()=>{form.Hide();form.Show();form.Activate();}));};form.FormClosed+=delegate{menu.Close();controller.Dispose();};Application.Run(form);
 }
}
'@
Add-Type -TypeDefinition $source -ReferencedAssemblies System.Windows.Forms,System.Drawing -OutputAssembly $Output -OutputType WindowsApplication
