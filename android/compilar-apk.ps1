# Compila la app Android de El Amiguito sin Android Studio ni Gradle.
# Resultado: public\el-amiguito.apk (el servidor del local la ofrece para descargar).
# Herramientas en %LOCALAPPDATA%\ElAmiguito-build (JDK 17 + Android SDK 34).
# La firma vive en %LOCALAPPDATA%\ElAmiguito-build\firma: GUARDA UNA COPIA. Sin ella, las tablets
# no aceptan actualizaciones de la app (habría que desinstalarla y volver a instalarla).

# Uso:  compilar-apk.bat                                   → la app busca la computadora del local en el WiFi
#       compilar-apk.bat -Servidor elamiguito.up.railway.app → la app abre directo el sistema en la nube

param([string]$Servidor = '')

$ErrorActionPreference = 'Stop'
$aqui  = Split-Path -Parent $MyInvocation.MyCommand.Path
$base   = Join-Path $env:LOCALAPPDATA 'ElAmiguito-build'
$jdk    = Get-ChildItem $base -Directory -Filter 'jdk-17*' | Select-Object -First 1
if (-not $jdk) { throw "No se encontró el JDK 17 en $base" }
$env:JAVA_HOME = $jdk.FullName
$java   = Join-Path $jdk.FullName 'bin'
$sdk    = Join-Path $base 'sdk'
$bt     = Join-Path $sdk 'build-tools\34.0.0'
$androidJar = Join-Path $sdk 'platforms\android-34\android.jar'
$salida = Join-Path $aqui 'build'
$firma  = Join-Path $base 'firma'

# versión: se toma del AndroidManifest.xml
[xml]$manifiesto = Get-Content (Join-Path $aqui 'AndroidManifest.xml') -Raw
$versionNombre = $manifiesto.manifest.versionName
$versionCodigo = $manifiesto.manifest.versionCode

function Paso($texto) { Write-Host "  - $texto" }
function Ejecutar($exe, [string[]]$argumentos) {
  & $exe @argumentos
  if ($LASTEXITCODE -ne 0) { throw "Falló: $exe $($argumentos -join ' ')" }
}

Write-Host "`n  Compilando El Amiguito $versionNombre para Android`n"
if (Test-Path $salida) { Remove-Item $salida -Recurse -Force }
New-Item -ItemType Directory -Force "$salida\gen", "$salida\clases", "$salida\dex" | Out-Null

Paso 'recursos (íconos, textos, tema)'
# se compila una copia de res/ para escribir la dirección del servidor sin tocar el original
Copy-Item (Join-Path $aqui 'res') "$salida\res" -Recurse
if ($Servidor) {
  $s = $Servidor.Trim().TrimEnd('/')
  if ($s -notmatch '^https?://') { $s = "https://$s" }
  if ($s -notmatch '^https?://[A-Za-z0-9.-]+(:\d+)?$') { throw "Dirección inválida: $Servidor" }
  $xml = "<?xml version=`"1.0`" encoding=`"utf-8`"?>`n<resources>`n    <string name=`"servidor_predeterminado`" translatable=`"false`">$s</string>`n</resources>`n"
  Set-Content -Path "$salida\res\values\config.xml" -Value $xml -Encoding UTF8
  Write-Host "    Servidor: $s"
}
Ejecutar "$bt\aapt2.exe" @('compile', '--dir', "$salida\res", '-o', "$salida\recursos.zip")
Ejecutar "$bt\aapt2.exe" @('link', '-I', $androidJar, '--manifest', (Join-Path $aqui 'AndroidManifest.xml'),
  '-o', "$salida\base.apk", "$salida\recursos.zip", '--java', "$salida\gen",
  '--min-sdk-version', '21', '--target-sdk-version', '34', '--version-code', $versionCodigo, '--version-name', $versionNombre)

Paso 'código Java'
$fuentes = @(Get-ChildItem (Join-Path $aqui 'src'), "$salida\gen" -Recurse -Filter *.java | ForEach-Object FullName)
Ejecutar "$java\javac.exe" (@('-nowarn', '-Xlint:-options', '-encoding', 'UTF-8', '-source', '8', '-target', '8',
  '-bootclasspath', $androidJar, '-d', "$salida\clases") + $fuentes)

Paso 'convertir a formato Android (dex)'
$clases = @(Get-ChildItem "$salida\clases" -Recurse -Filter *.class | ForEach-Object FullName)
Ejecutar "$bt\d8.bat" (@('--release', '--min-api', '21', '--lib', $androidJar, '--output', "$salida\dex") + $clases)

Paso 'armar el APK'
Copy-Item "$salida\base.apk" "$salida\sin-firmar.apk"
Push-Location "$salida\dex"
try { Ejecutar "$bt\aapt.exe" @('add', "$salida\sin-firmar.apk", 'classes.dex') | Out-Null } finally { Pop-Location }
Ejecutar "$bt\zipalign.exe" @('-p', '-f', '4', "$salida\sin-firmar.apk", "$salida\alineado.apk")

Paso 'firmar'
$almacen = Join-Path $firma 'el-amiguito.jks'
$claveArchivo = Join-Path $firma 'clave.txt'
if (-not (Test-Path $almacen)) {
  New-Item -ItemType Directory -Force $firma | Out-Null
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $clave = [Convert]::ToBase64String($bytes) -replace '[+/=]', 'x'
  Set-Content -Path $claveArchivo -Value $clave -NoNewline -Encoding ASCII
  Ejecutar "$java\keytool.exe" @('-genkeypair', '-keystore', $almacen, '-alias', 'elamiguito', '-keyalg', 'RSA',
    '-keysize', '3072', '-validity', '10000', '-storepass', $clave, '-keypass', $clave,
    '-dname', 'CN=El Amiguito, O=Restaurante El Amiguito, C=CL')
  Write-Host "    Se creó la firma en $firma (guarda una copia en el pendrive)."
}
$destino = Join-Path (Split-Path $aqui -Parent) 'public\el-amiguito.apk'
Ejecutar "$bt\apksigner.bat" @('sign', '--ks', $almacen, '--ks-key-alias', 'elamiguito',
  '--ks-pass', "file:$claveArchivo", '--out', $destino, "$salida\alineado.apk")
Ejecutar "$bt\apksigner.bat" @('verify', $destino)
Remove-Item "$destino.idsig" -ErrorAction SilentlyContinue

$kb = [math]::Round((Get-Item $destino).Length / 1KB)
Write-Host "`n  Listo: public\el-amiguito.apk ($kb KB, versión $versionNombre)`n"
