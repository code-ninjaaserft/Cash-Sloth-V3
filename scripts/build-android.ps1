param([switch]$NativeTests)
$ErrorActionPreference = 'Stop'
$repository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
. (Join-Path $PSScriptRoot 'use-android-tooling.ps1')
Push-Location $repository
try {
    if ((node --version) -ne 'v24.22.1') { throw 'Use the repository-pinned Node 24.22.1.' }
    pnpm --filter @cash-sloth/android sync
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build / Capacitor sync failed.' }
    $tasks = @('assembleDebug')
    if ($NativeTests) { $tasks += 'connectedQaAndroidTest' }
    & './apps/android/android/gradlew.bat' -p apps/android/android @tasks
    if ($LASTEXITCODE -ne 0) { throw 'Android build / native tests failed.' }
    $apk = Join-Path $repository 'apps/android/android/app/build/outputs/apk/debug/app-debug.apk'
    if (-not (Test-Path -LiteralPath $apk)) { throw 'APK is missing.' }
    $buildTools = Join-Path $env:ANDROID_HOME 'build-tools/36.0.0'
    & (Join-Path $buildTools 'apksigner.bat') verify $apk
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    Get-Item -LiteralPath $apk | Select-Object FullName, Length
    Write-Output "SHA256: $((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash)"
} finally { Pop-Location }
