param(
    [string]$CarpetaInicio = [Environment]::GetFolderPath([Environment+SpecialFolder]::Startup)
)

$ErrorActionPreference = 'Stop'
$proyecto = Split-Path -Parent $PSScriptRoot
$lanzador = Join-Path $proyecto 'iniciar_tablero.bat'
if (-not (Test-Path -LiteralPath $lanzador -PathType Leaf)) {
    throw 'Falta iniciar_tablero.bat en la carpeta del proyecto.'
}
if (-not $CarpetaInicio -or -not (Test-Path -LiteralPath $CarpetaInicio -PathType Container)) {
    throw 'La carpeta de Inicio de Windows no existe.'
}

$destino = Join-Path (Resolve-Path -LiteralPath $CarpetaInicio).Path 'OFFICE 8-BIT.lnk'
$shell = New-Object -ComObject WScript.Shell
$enlace = $shell.CreateShortcut($destino)
$enlace.TargetPath = $lanzador
$enlace.WorkingDirectory = $proyecto
$enlace.Description = 'Abrir OFFICE 8-BIT al iniciar Windows'
$enlace.Save()
Write-Output "Acceso directo creado: $destino"
