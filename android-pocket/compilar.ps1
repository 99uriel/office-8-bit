param(
  [string]$Sdk = $env:ANDROID_HOME,
  [string]$CertificadoPublico,
  [string]$Salida = (Join-Path $PSScriptRoot '..\..\bin-pocket'),
  [string]$Firma = (Join-Path $env:LOCALAPPDATA 'Office8BitPocket\Firma'),
  [string]$Web = (Join-Path $PSScriptRoot '..\web')
)
$ErrorActionPreference = 'Stop'
function Ejecutar-Android {
  param([string]$Programa, [string[]]$Parametros)
  & $Programa @Parametros
  if ($LASTEXITCODE -ne 0) { throw "Error al ejecutar $Programa ($LASTEXITCODE)" }
}
$bt = Join-Path $Sdk 'build-tools\36.0.0'
$android = Join-Path $Sdk 'platforms\android-36\android.jar'
if (!(Test-Path $android)) { throw 'Se necesita Android SDK 36 y Build Tools 36.0.0.' }
$Salida = (New-Item $Salida -ItemType Directory -Force).FullName
$tmp = Join-Path $Salida ([guid]::NewGuid().ToString('N'))
foreach ($folder in 'assets','dex','classes') {
  New-Item (Join-Path $tmp $folder) -ItemType Directory -Force | Out-Null
}
foreach ($asset in 'index.html','app.js','style.css') {
  Copy-Item -LiteralPath "$PSScriptRoot\assets\$asset" -Destination "$tmp\assets"
}
foreach ($file in 'mapa-lafra.jpg','interior-nc.png','interior-lafra.png') {
  Copy-Item -LiteralPath "$Web\$file" -Destination "$tmp\assets"
}
$resources = "$PSScriptRoot\res"
if ($CertificadoPublico) {
  # El recurso se genera solo en los intermedios, nunca dentro del árbol fuente.
  $text = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $CertificadoPublico).Path)
  if ($text -cnotmatch '\A\s*-----BEGIN CERTIFICATE-----\s*([0-9a-zA-Z+/=\s]+)-----END CERTIFICATE-----\s*\z') {
    throw 'El archivo debe ser un único certificado público. No se aceptan claves ni cadenas.'
  }
  $bytes = [Convert]::FromBase64String($Matches[1])
  $cert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($bytes)
  $ca = $cert.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.19' }
  if ($cert.HasPrivateKey -or !$ca.CertificateAuthority -or $cert.NotAfter -lt (Get-Date) -or $cert.NotBefore -gt (Get-Date)) {
    throw 'Se requiere una autoridad certificadora pública vigente.'
  }
  Copy-Item -LiteralPath $resources -Destination "$tmp\res" -Recurse
  $resources = "$tmp\res"
  New-Item "$resources\raw" -ItemType Directory | Out-Null
  [IO.File]::WriteAllBytes("$resources\raw\nc_ca.cer", $cert.RawData)
  $cert.Dispose()
  # En la edición de NC solo se reconoce su propia autoridad, sin alternativas del sistema.
  [IO.File]::WriteAllText("$resources\xml\red.xml", @'
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors><certificates src="@raw/nc_ca"/></trust-anchors>
  </base-config>
</network-security-config>
'@)
}
Ejecutar-Android "$bt\aapt2.exe" @('compile','--dir',$resources,'-o',"$tmp\res.zip")
Ejecutar-Android "$bt\aapt2.exe" @('link','-I',$android,'--manifest',"$PSScriptRoot\AndroidManifest.xml",'-A',"$tmp\assets",'-o',"$tmp\base.apk","$tmp\res.zip")
Ejecutar-Android 'javac' @('-encoding','UTF-8','--release','8','-classpath',$android,'-d',"$tmp\classes","$PSScriptRoot\src\MainActivity.java")
Ejecutar-Android 'jar' @('cf',"$tmp\classes.jar",'-C',"$tmp\classes",'.')
Ejecutar-Android 'java' @('-cp',"$bt\lib\d8.jar",'com.android.tools.r8.D8','--min-api','26','--lib',$android,'--output',"$tmp\dex","$tmp\classes.jar")
Ejecutar-Android 'jar' @('uf',"$tmp\base.apk",'-C',"$tmp\dex",'classes.dex')
Ejecutar-Android "$bt\zipalign.exe" @('-f','-p','4',"$tmp\base.apk","$tmp\alineado.apk")

# La clave de actualización queda fuera del proyecto. La contraseña queda ligada al usuario de Windows.
$Firma = (New-Item $Firma -ItemType Directory -Force).FullName
$ks = Join-Path $Firma 'pocket.p12'
$pass = Join-Path $Firma 'pocket.dpapi'
$apk = Join-Path $Salida 'Office-8-Bit-Pocket.apk'
try {
  if (!(Test-Path -LiteralPath $ks) -and !(Test-Path -LiteralPath $pass)) {
    $random = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($random)
    $rng.Dispose()
    $env:POCKET_SIGN = [Convert]::ToBase64String($random)
    ConvertTo-SecureString $env:POCKET_SIGN -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -Encoding ascii -LiteralPath $pass
    Ejecutar-Android 'keytool' @('-genkeypair','-keystore',$ks,'-storetype','PKCS12','-alias','pocket','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Office 8-Bit Pocket','-storepass:env','POCKET_SIGN')
  } else {
    if (!(Test-Path -LiteralPath $ks) -or !(Test-Path -LiteralPath $pass)) { throw 'Falta parte de la firma anterior. Recupera la firma original.' }
    $secure = Get-Content -LiteralPath $pass | ConvertTo-SecureString
    $env:POCKET_SIGN = (New-Object System.Net.NetworkCredential('pocket',$secure)).Password
  }
  Ejecutar-Android 'java' @('-jar',"$bt\lib\apksigner.jar",'sign','--ks',$ks,'--ks-pass','env:POCKET_SIGN','--v4-signing-enabled','false','--out',$apk,"$tmp\alineado.apk")
} finally { Remove-Item -LiteralPath Env:POCKET_SIGN -ErrorAction SilentlyContinue }
Ejecutar-Android 'java' @('-jar',"$bt\lib\apksigner.jar",'verify','--verbose',$apk)
Ejecutar-Android "$bt\zipalign.exe" @('-c','4',$apk)
Get-FileHash -LiteralPath $apk -Algorithm SHA256
