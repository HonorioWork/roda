param(
    [Parameter(Mandatory = $true)][string]$WixBin,
    [string]$WebView2Dist,
    [switch]$Online
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
if (-not $WebView2Dist) { $WebView2Dist = Join-Path $Root 'aplicativo-windows/dist' }
$WixBin = (Resolve-Path -LiteralPath $WixBin).Path
$WebView2Dist = (Resolve-Path -LiteralPath $WebView2Dist).Path
$Preview = Join-Path $Root 'bin/discordia-beta-local'
$OutputFolder = if ($Online) { Join-Path $Root 'bin/discordia-online' } else { $Preview }
$Out = New-Item -ItemType Directory -Force -Path $OutputFolder
$Stage = New-Item -ItemType Directory -Force -Path (Join-Path $Out.FullName 'windows')
$Build = New-Item -ItemType Directory -Force -Path (Join-Path $Out.FullName 'obj')
function Invoke-BuildTool([string]$Exe, [string[]]$ArgsList) {
    & $Exe @ArgsList
    if ($LASTEXITCODE -ne 0) { throw "$Exe falhou com código $LASTEXITCODE" }
}
Invoke-BuildTool 'node' @((Join-Path $Root 'ferramentas/empacotar-roda-visual.cjs'), '--discordia')
$Core = 'Microsoft.Web.WebView2.Core.dll'
$Forms = 'Microsoft.Web.WebView2.WinForms.dll'
foreach ($Name in @($Core, $Forms, 'WebView2Loader.dll')) {
    Copy-Item -LiteralPath (Join-Path $WebView2Dist $Name) -Destination $Stage.FullName
}
Copy-Item -LiteralPath (Join-Path $WebView2Dist 'Roda.exe.config') -Destination (Join-Path $Stage.FullName 'Discordia.exe.config')
Copy-Item -LiteralPath (Join-Path $Root 'aplicativo-windows/LEIAME.txt') -Destination $Stage.FullName

$Compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$Icon = Join-Path $Root 'icons/discordia.ico'
$Application = Join-Path $Stage.FullName 'Discordia.exe'
$CompilerOptions = @('/nologo', '/target:winexe', '/platform:x64', '/codepage:65001',
    "/out:$Application", "/win32icon:$Icon", '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
    "/reference:$(Join-Path $Stage.FullName $Core)", "/reference:$(Join-Path $Stage.FullName $Forms)",
    (Join-Path $Root 'aplicativo-windows/Program.cs'))
if ($Online) { $CompilerOptions += @('/define:DISCORDIA_ONLINE', '/reference:System.Net.Http.dll', '/reference:System.Web.Extensions.dll') }
Invoke-BuildTool $Compiler $CompilerOptions

$Web = Join-Path $Preview 'web'
$WebFragment = Join-Path $Build.FullName 'DiscordiaWeb.wxs'
$InstallerObject = Join-Path $Build.FullName 'DiscordiaBeta.wixobj'
$WebObject = Join-Path $Build.FullName 'DiscordiaWeb.wixobj'
$Msi = Join-Path $Out.FullName 'Discordia-Beta-Setup-2.0.2.msi'
Push-Location (Join-Path $Root 'installer-windows')
try {
    Invoke-BuildTool (Join-Path $WixBin 'heat.exe') @('dir', $Web, '-cg', 'DiscordiaWeb', '-dr', 'INSTALLFOLDER',
        '-ag', '-template', 'fragment', '-var', 'var.BetaRoot', '-sreg', '-scom', '-out', $WebFragment)
    Invoke-BuildTool (Join-Path $WixBin 'candle.exe') @('-arch','x64', "-dBetaDir=$($Stage.FullName)", '-out', $InstallerObject, 'DiscordiaBeta.wxs')
    Invoke-BuildTool (Join-Path $WixBin 'candle.exe') @('-arch','x64', "-dBetaRoot=$Web", '-out', $WebObject, $WebFragment)
    Invoke-BuildTool (Join-Path $WixBin 'light.exe') @('-cultures:pt-br', '-sice:ICE38', '-sice:ICE64', '-out', $Msi, $InstallerObject, $WebObject)
} finally { Pop-Location }

# Keep the portable layout identical to the installed layout and include the local download.
Copy-Item -LiteralPath $Web -Destination $Stage.FullName -Recurse -Force
$Downloads = New-Item -ItemType Directory -Force -Path (Join-Path $Out.FullName 'downloads')
Copy-Item -LiteralPath $Msi -Destination $Downloads.FullName
if ($Online) {
    $Manifest = @{ version = '2.0.2'; sha256 = (Get-FileHash -LiteralPath $Msi -Algorithm SHA256).Hash }
    $Manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Out.FullName 'discordia-windows.json') -Encoding ascii
}
Get-Item -LiteralPath $Application, $Msi | Select-Object FullName, Length
