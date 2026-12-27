$ErrorActionPreference='Stop'
$menuProject=Split-Path -Parent $PSScriptRoot
$menuOutput=Join-Path $menuProject 'out/desktop-menu-smoke'
New-Item -ItemType Directory -Path $menuOutput -Force | Out-Null
$menuExe=Join-Path $menuOutput 'menu-smoke.exe'
$menuNative=Join-Path $menuProject 'native/desktop-tags'
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:exe /platform:x64 /main:DesktopTagMenuSmoke /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /r:Accessibility.dll "/out:$menuExe" "$PSScriptRoot\desktop-tag-menu-smoke.cs" "$menuNative\Native.cs" "$menuNative\TagWindow.cs" "$menuNative\StackArtwork.cs" "$menuNative\Host.cs"
if($LASTEXITCODE -ne 0){throw 'Menu test compilation failed'}
& $menuExe
if($LASTEXITCODE -ne 0){throw 'Menu test failed'}
