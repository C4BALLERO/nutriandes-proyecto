<#
  Compila NutriSCM para Android sin Gradle ni Android Studio:
  aapt2 (recursos) -> javac -> d8 (dex) -> aapt (empaquetar) -> zipalign -> apksigner.

  Requisitos: JDK 17 o superior y Android SDK con platforms;android-35 y build-tools;35.0.0.
  Uso:  powershell -ExecutionPolicy Bypass -File build.ps1 [-VersionName 1.0.1 -VersionCode 2]
  Resultado: dist\NutriSCM-<versión>.apk
#>
param(
    [string]$VersionName = '1.0.0',
    [int]$VersionCode = 1
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot

function Step([string]$name, [scriptblock]$cmd) {
    Write-Host "==> $name" -ForegroundColor Cyan
    & $cmd
    if ($LASTEXITCODE -ne 0) { throw "Falló: $name (código $LASTEXITCODE)" }
}

# --- Herramientas -----------------------------------------------------------
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$bt = Join-Path $sdk 'build-tools\35.0.0'
$androidJar = Join-Path $sdk 'platforms\android-35\android.jar'
foreach ($p in @($bt, $androidJar)) {
    if (-not (Test-Path $p)) { throw "No se encontró $p. Instale el Android SDK (ver README.md)." }
}

if (-not $env:JAVA_HOME) {
    $javacCmd = Get-Command javac -ErrorAction SilentlyContinue
    if ($javacCmd) {
        $env:JAVA_HOME = Split-Path (Split-Path $javacCmd.Source)
    } else {
        $jdk = Get-ChildItem 'C:\Program Files\Microsoft', 'C:\Program Files\Eclipse Adoptium', 'C:\Program Files\Java' -Directory -Filter 'jdk-*' -ErrorAction SilentlyContinue |
            Sort-Object Name -Descending | Select-Object -First 1
        if (-not $jdk) { throw 'No se encontró un JDK. Instale uno (por ejemplo: winget install Microsoft.OpenJDK.21).' }
        $env:JAVA_HOME = $jdk.FullName
    }
}
$env:Path = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:Path
$javac = Join-Path $env:JAVA_HOME 'bin\javac.exe'
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'

# --- Carpetas ---------------------------------------------------------------
$app = Join-Path $here 'app\src\main'
$out = Join-Path $here 'build'
$dist = Join-Path $here 'dist'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force $out, "$out\gen", "$out\classes", "$out\dex", $dist | Out-Null

# --- Llave de firma ---------------------------------------------------------
$propsFile = Join-Path $here 'keystore.properties'
if (-not (Test-Path $propsFile)) {
    Write-Host '==> Creando llave de firma (keystore.properties + nutriscm-release.jks)' -ForegroundColor Cyan
    $bytes = New-Object byte[] 18
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $pass = [Convert]::ToBase64String($bytes) -replace '[+/=]', 'x'
    & $keytool -genkeypair -v -storetype PKCS12 -keystore (Join-Path $here 'nutriscm-release.jks') `
        -alias nutriscm -keyalg RSA -keysize 3072 -validity 10000 `
        -dname 'CN=NutriAndes S.R.L., OU=NutriSCM, O=NutriAndes S.R.L., L=La Paz, C=BO' `
        -storepass $pass -keypass $pass
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la llave de firma.' }
    @(
        '# Llave de firma de NutriSCM. No la publique: quien la tenga puede firmar actualizaciones.',
        'storeFile=nutriscm-release.jks',
        'keyAlias=nutriscm',
        "storePassword=$pass"
    ) | Set-Content -Encoding ASCII $propsFile
}
$props = @{}
Get-Content $propsFile | Where-Object { $_ -match '^\s*[^#].*=' } | ForEach-Object {
    $k, $v = $_ -split '=', 2
    $props[$k.Trim()] = $v.Trim()
}
$ks = Join-Path $here $props['storeFile']

# --- Compilación ------------------------------------------------------------
Step 'aapt2 compile (recursos)' {
    & "$bt\aapt2.exe" compile --dir "$app\res" -o "$out\res.zip"
}
Step 'aapt2 link (manifiesto + recursos + assets)' {
    & "$bt\aapt2.exe" link -I $androidJar --manifest "$app\AndroidManifest.xml" -A "$app\assets" `
        --java "$out\gen" --min-sdk-version 24 --target-sdk-version 35 `
        --version-code $VersionCode --version-name $VersionName `
        -o "$out\app-unaligned.apk" "$out\res.zip"
}
$sources = @(Get-ChildItem -Recurse "$app\java", "$out\gen" -Filter *.java | ForEach-Object { $_.FullName })
Step 'javac' {
    & $javac -encoding UTF-8 -source 11 -target 11 -Xlint:-options -classpath $androidJar -d "$out\classes" $sources
}
$classes = @(Get-ChildItem -Recurse "$out\classes" -Filter *.class | ForEach-Object { $_.FullName })
Step 'd8 (dex)' {
    & "$bt\d8.bat" --release --min-api 24 --lib $androidJar --output "$out\dex" $classes
}
Step 'aapt add classes.dex' {
    Push-Location "$out\dex"
    try { & "$bt\aapt.exe" add "$out\app-unaligned.apk" classes.dex } finally { Pop-Location }
}
Step 'zipalign' {
    & "$bt\zipalign.exe" -p -f 4 "$out\app-unaligned.apk" "$out\app-aligned.apk"
}
$apk = Join-Path $dist "NutriSCM-$VersionName.apk"
$env:NSCM_KS_PASS = $props['storePassword']
try {
    Step 'apksigner sign' {
        & "$bt\apksigner.bat" sign --ks $ks --ks-key-alias $props['keyAlias'] `
            --ks-pass env:NSCM_KS_PASS --key-pass env:NSCM_KS_PASS --out $apk "$out\app-aligned.apk"
    }
} finally { Remove-Item Env:\NSCM_KS_PASS -ErrorAction SilentlyContinue }
Step 'apksigner verify' { & "$bt\apksigner.bat" verify --print-certs $apk }
Remove-Item "$apk.idsig" -ErrorAction SilentlyContinue

Write-Host ''
Write-Host "Listo: $apk" -ForegroundColor Green
