$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
$csc="$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$files=@('src\Host.cs')
$out='build\Journal.exe'

& $csc /nologo /codepage:65001 /optimize+ /target:winexe /platform:x64 /win32icon:src\Journal.ico "/out:$out" /reference:System.Web.Extensions.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:build\Microsoft.Web.WebView2.Core.dll /reference:build\Microsoft.Web.WebView2.WinForms.dll @files
if($LASTEXITCODE -ne 0){throw 'Host compilation failed'}
Get-Item $out | Format-Table Name,Length
} finally {Pop-Location}
