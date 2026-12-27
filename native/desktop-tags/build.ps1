$ErrorActionPreference='Stop'
$tagRoot=$PSScriptRoot
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$destination=Join-Path $tagRoot '../../out/native-desktop-tags'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
$parts=@('Native.cs','TagWindow.cs','StackArtwork.cs','WallpaperBackdrop.cs','SeelenWallpaper.cs','FrostPanels.cs','Host.cs','app.manifest','build.ps1')
$buffer=[IO.MemoryStream]::new()
foreach($part in $parts){$bytes=[IO.File]::ReadAllBytes((Join-Path $tagRoot $part));$buffer.Write($bytes,0,$bytes.Length);$buffer.WriteByte(0)}
$digest=[Security.Cryptography.SHA256]::Create().ComputeHash($buffer.ToArray());$buffer.Dispose()
$stamp=([BitConverter]::ToString($digest)).Replace('-','').ToLowerInvariant().Substring(0,16)
$target=Join-Path $destination "QingXuanMu.DesktopTags-$stamp.exe"
if(Test-Path -LiteralPath $target){Write-Output $target;return}
$temporary=Join-Path $destination ('build-'+[Guid]::NewGuid().ToString('N')+'.exe')
try{
 & $compiler /nologo /codepage:65001 /target:exe /platform:x64 /optimize+ /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /r:Accessibility.dll "/win32manifest:$tagRoot\app.manifest" "/out:$temporary" "$tagRoot\Native.cs" "$tagRoot\TagWindow.cs" "$tagRoot\StackArtwork.cs" "$tagRoot\WallpaperBackdrop.cs" "$tagRoot\SeelenWallpaper.cs" "$tagRoot\FrostPanels.cs" "$tagRoot\Host.cs"
 if($LASTEXITCODE -ne 0){throw '桌面标签辅助进程编译失败'}
 if(!(Test-Path -LiteralPath $target)){Move-Item -LiteralPath $temporary -Destination $target}
 Write-Output $target
}finally{if(Test-Path -LiteralPath $temporary){Remove-Item -LiteralPath $temporary}}
