$ErrorActionPreference='Stop'

$root=Split-Path -Parent $PSScriptRoot
$native=Join-Path $root 'native'
$source=Join-Path $native 'LumaDsdBridge.cs'
$naudio=Join-Path $native 'NAudio.dll'
$target=Join-Path $native 'LumaDsdBridge.exe'
$temporary=Join-Path $native 'LumaDsdBridge.build.exe'
$cscCandidates=@(
  (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
  (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
)
$csc=$cscCandidates|Where-Object{Test-Path -LiteralPath $_}|Select-Object -First 1
if(!$csc){throw 'The .NET Framework C# compiler csc.exe was not found.'}
if(!(Test-Path -LiteralPath $source)){throw "Native source is missing: $source"}
if(!(Test-Path -LiteralPath $naudio)){throw "NAudio.dll is missing: $naudio"}

& $csc /nologo /target:exe /platform:x64 /optimize+ "/out:$temporary" /reference:System.Web.Extensions.dll "/reference:$naudio" $source
if($LASTEXITCODE -ne 0){throw "Native bridge compilation failed with exit code $LASTEXITCODE"}
if(!(Test-Path -LiteralPath $temporary)){throw 'The compiler did not produce the native bridge executable.'}

Move-Item -LiteralPath $temporary -Destination $target -Force
Write-Host "Native bridge rebuilt: $target"
