[CmdletBinding()]
param(
    [string]$SourceRoot = (Split-Path -Parent $PSScriptRoot),
    [string]$OutputDir = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist'),
    [string]$Version = '0.1.2',
    [string]$SdkCache = (Join-Path $env:TEMP 'SignalVoyagerNative'),
    [switch]$Package
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'Run this build on Windows x64.' }
if ($Version -notmatch '^\d+\.\d+\.\d+([+.-][A-Za-z0-9.-]+)?$') { throw 'Invalid version.' }
$root = (Resolve-Path -LiteralPath $SourceRoot).Path
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'Windows .NET Framework x64 compiler not found.' }
$null = New-Item -ItemType Directory -Path $SdkCache -Force
$sdkVersion = '1.0.4370.26'
$expectedSha = '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'
$pkg = Join-Path $SdkCache "Microsoft.Web.WebView2.$sdkVersion.nupkg"
if (!(Test-Path -LiteralPath $pkg -PathType Leaf)) {
    $uri = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdkVersion/microsoft.web.webview2.$sdkVersion.nupkg"
    $tmp = "$pkg.$([guid]::NewGuid().ToString('N')).partial"
    Invoke-WebRequest -Uri $uri -UseBasicParsing -OutFile $tmp -TimeoutSec 120
    if ((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $expectedSha) { throw 'The downloaded SDK did not match the pinned SHA-256.' }
    Move-Item -LiteralPath $tmp -Destination $pkg
}
if ((Get-FileHash -LiteralPath $pkg -Algorithm SHA256).Hash -ne $expectedSha) { throw 'The cached SDK did not match the pinned SHA-256.' }

Add-Type -AssemblyName System.IO.Compression.FileSystem
# Extract known files directly into a fresh stage; do not trust a pre-expanded DLL cache.
$null = New-Item -ItemType Directory -Path $OutputDir -Force
$out = (Resolve-Path -LiteralPath $OutputDir).Path
$stage = Join-Path $out "Signal-Voyager-v$Version-win-x64-$([guid]::NewGuid().ToString('N').Substring(0,8))"
$assets = Join-Path $stage 'assets'
$null = New-Item -ItemType Directory -Path $assets -Force
$dependencyPaths = [ordered]@{
    'Microsoft.Web.WebView2.Core.dll' = 'lib/net462/Microsoft.Web.WebView2.Core.dll'
    'Microsoft.Web.WebView2.WinForms.dll' = 'lib/net462/Microsoft.Web.WebView2.WinForms.dll'
    'WebView2Loader.dll' = 'runtimes/win-x64/native/WebView2Loader.dll'
    'WebView2-LICENSE.txt' = 'LICENSE.txt'
    'WebView2-NOTICE.txt' = 'NOTICE.txt'
}
$archive = [IO.Compression.ZipFile]::OpenRead($pkg)
try {
    foreach ($name in $dependencyPaths.Keys) {
        $entry = $archive.GetEntry($dependencyPaths[$name])
        if ($null -eq $entry) { throw "SDK entry missing: $($dependencyPaths[$name])" }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $stage $name))
    }
} finally { $archive.Dispose() }

$assetNames = @('index.html','cockpit.css','flight.js','ship.js','universe.js','audio.js','cockpit.js','renderer.js')
$indexPath = Join-Path $root 'index.html'
$index = Get-Content -Raw -LiteralPath $indexPath
foreach ($layer in @('dimensions.js','anomaly.js','matrix.js')) {
    if ($index.Contains($layer)) { $assetNames += $layer }
}
foreach ($name in $assetNames) {
    $file = Join-Path $root $name
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required renderer file not found: $name" }
    Copy-Item -LiteralPath $file -Destination $assets
}
$exe = Join-Path $stage 'Signal-Voyager.exe'
$core = Join-Path $stage 'Microsoft.Web.WebView2.Core.dll'
$win = Join-Path $stage 'Microsoft.Web.WebView2.WinForms.dll'
$hostSources = @('VoyagerHost.cs','DesktopAttachment.cs','SystemAudio.cs','WindowsAudioBridge.cs') |
    ForEach-Object { Join-Path $PSScriptRoot $_ }
$manifest = Join-Path $PSScriptRoot 'VoyagerHost.manifest'
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /debug- /utf8output "/win32manifest:$manifest" "/out:$exe" /reference:System.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/reference:$core" "/reference:$win" @hostSources
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $exe -PathType Leaf)) { throw "Native compilation failed with exit code $LASTEXITCODE." }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'README-WINDOWS.txt') -Destination $stage
$hashes = Get-ChildItem -LiteralPath $stage -File -Recurse | Sort-Object FullName | ForEach-Object {
    '{0} *{1}' -f (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant(), $_.FullName.Substring($stage.Length + 1).Replace('\','/')
}
[System.IO.File]::WriteAllLines((Join-Path $stage 'SHA256SUMS.txt'), [string[]]$hashes, [Text.Encoding]::ASCII)
Write-Output "Portable folder: $stage"
if ($Package) {
    $zip = Join-Path $out "Signal-Voyager-v$Version-win-x64.zip"
    if (Test-Path -LiteralPath $zip) { throw "ZIP already exists: $zip. Choose a fresh output directory." }
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, [IO.Compression.CompressionLevel]::Optimal, $false)
    $sha = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$zip.sha256", "$sha *$([IO.Path]::GetFileName($zip))" + [Environment]::NewLine, [Text.Encoding]::ASCII)
    Write-Output "ZIP: $zip"
    Write-Output "SHA-256: $sha"
}