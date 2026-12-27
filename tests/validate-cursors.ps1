param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class CursorResources {
 [StructLayout(LayoutKind.Sequential)] public struct IconInfo {public bool Icon;public uint X,Y;public IntPtr Mask,Color;}
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern IntPtr LoadImage(IntPtr instance,string file,uint type,int width,int height,uint flags);
 [DllImport("user32.dll")] public static extern bool GetIconInfo(IntPtr icon,out IconInfo info);
 [DllImport("user32.dll")] public static extern bool DestroyCursor(IntPtr cursor);
 [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr obj);
}
'@
$roles=Get-Content -LiteralPath (Join-Path $Directory 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach($role in $roles){foreach($size in @(32,48,64,96)){
 $handle=[CursorResources]::LoadImage([IntPtr]::Zero,(Join-Path $Directory $role.file),2,$size,$size,16)
 if($handle -eq [IntPtr]::Zero){throw "Windows rejected $($role.file) at $size"}
 try{$info=New-Object CursorResources+IconInfo;if(![CursorResources]::GetIconInfo($handle,[ref]$info)){throw 'GetIconInfo failed'};try{$index=[Array]::IndexOf(@(32,48,64,96),$size);if($info.Icon -or $info.X -ne $role.hotspots[$index][0] -or $info.Y -ne $role.hotspots[$index][1]){throw "Invalid hotspot in $($role.file)"}}finally{if($info.Mask -ne [IntPtr]::Zero){[void][CursorResources]::DeleteObject($info.Mask)};if($info.Color -ne [IntPtr]::Zero){[void][CursorResources]::DeleteObject($info.Color)}}}finally{[void][CursorResources]::DestroyCursor($handle)}
}}
Write-Output 'Windows LoadImage / GetIconInfo: 17 roles x 4 sizes PASS; no system cursor was changed.'
