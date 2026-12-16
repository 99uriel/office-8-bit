param(
    [string]$PaqueteWebView2
)

$ErrorActionPreference = 'Stop'
$versionWebView2 = '1.0.4370.26'
$hashWebView2 = '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'
$nuget = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$versionWebView2/microsoft.web.webview2.$versionWebView2.nupkg"
$compilador = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$fuente = Join-Path $PSScriptRoot 'Oficina.cs'
$icono = Join-Path $PSScriptRoot 'office_8-bit.ico'
$nombreExe = 'office_8-bit.exe'
$archivosSdk = [ordered]@{
    'Microsoft.Web.WebView2.Core.dll' = 'lib/net462/Microsoft.Web.WebView2.Core.dll'
    'Microsoft.Web.WebView2.WinForms.dll' = 'lib/net462/Microsoft.Web.WebView2.WinForms.dll'
    'WebView2Loader.dll' = 'runtimes/win-x64/native/WebView2Loader.dll'
    'LICENSE.txt' = 'LICENSE.txt'
    'NOTICE.txt' = 'NOTICE.txt'
}

if (-not (Test-Path -LiteralPath $compilador -PathType Leaf)) {
    throw 'Se necesita el compilador de .NET Framework en Windows x64.'
}
if (-not (Test-Path -LiteralPath $fuente -PathType Leaf)) {
    throw 'Oficina.cs debe estar junto a compilar.ps1.'
}
if (-not (Test-Path -LiteralPath $icono -PathType Leaf)) {
    throw 'office_8-bit.ico debe estar junto a compilar.ps1.'
}

$temporal = Join-Path ([IO.Path]::GetTempPath()) ('nancy-compilar-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temporal | Out-Null
$archivo = Join-Path $temporal 'WebView2.nupkg'
$exe = Join-Path $temporal $nombreExe
$salidas = @($archivosSdk.Keys) + $nombreExe

try {
    if ($PaqueteWebView2) {
        Copy-Item -LiteralPath $PaqueteWebView2 -Destination $archivo
    } else {
        Invoke-WebRequest -Uri $nuget -UseBasicParsing -OutFile $archivo -TimeoutSec 60
    }
    if ((Get-FileHash -LiteralPath $archivo -Algorithm SHA256).Hash -ne $hashWebView2) {
        throw "El paquete no coincide con Microsoft.Web.WebView2 $versionWebView2 de NuGet."
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($archivo)
    try {
        foreach ($nombre in $archivosSdk.Keys) {
            $entrada = $zip.GetEntry($archivosSdk[$nombre])
            if ($null -eq $entrada) {
                throw "No se encontró $nombre en el paquete de WebView2."
            }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entrada, (Join-Path $temporal $nombre))
        }
    } finally {
        $zip.Dispose()
    }

    $argumentos = @(
        '/nologo'
        '/target:winexe'
        '/platform:x64'
        '/optimize+'
        '/codepage:65001'
        "/out:$exe"
        "/win32icon:$icono"
        '/reference:System.Windows.Forms.dll'
        '/reference:System.Drawing.dll'
        "/reference:$(Join-Path $temporal 'Microsoft.Web.WebView2.Core.dll')"
        "/reference:$(Join-Path $temporal 'Microsoft.Web.WebView2.WinForms.dll')"
        $fuente
    )
    & $compilador @argumentos
    if ($LASTEXITCODE -ne 0) {
        throw "La compilación terminó con el código $LASTEXITCODE."
    }

    foreach ($nombre in $salidas) {
        Copy-Item -LiteralPath (Join-Path $temporal $nombre) -Destination $PSScriptRoot -Force
    }
    Write-Output (Join-Path $PSScriptRoot $nombreExe)
} finally {
    foreach ($nombre in ($salidas + 'WebView2.nupkg')) {
        $ruta = Join-Path $temporal $nombre
        if (Test-Path -LiteralPath $ruta) {
            Remove-Item -LiteralPath $ruta -Force
        }
    }
    Remove-Item -LiteralPath $temporal
}
