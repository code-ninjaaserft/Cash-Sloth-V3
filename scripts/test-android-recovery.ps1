param([string]$Device = 'emulator-5554', [string]$BuildRoot)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'use-android-tooling.ps1')
$repository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
# Only the .qa application is installed or modified. No Development/Beta/Stable data is cleared.
$qaPackage = 'com.faultirsoftworks.cashsloth.mobile.dev.qa'
$runner = "$qaPackage.test/androidx.test.runner.AndroidJUnitRunner"
$apkRoot = if ($BuildRoot) { Join-Path ([IO.Path]::GetFullPath($BuildRoot)) 'app/outputs/apk' } else { Join-Path $repository 'apps/android/android/app/build/outputs/apk' }
& adb -s $Device install -r (Join-Path $apkRoot 'qa/app-qa.apk')
if ($LASTEXITCODE -ne 0) { throw 'QA APK installation failed.' }
& adb -s $Device install -r (Join-Path $apkRoot 'androidTest/qa/app-qa-androidTest.apk')
if ($LASTEXITCODE -ne 0) { throw 'QA test installation failed.' }
foreach ($phase in @('setup','draft','prepared','confirmed','receipt')) {
    $result = & adb -s $Device shell am instrument -w -e class 'com.faultirsoftworks.cashsloth.mobile.dev.ProcessRecoveryTest' -e phase $phase $runner
    $result | Write-Output
    if ($LASTEXITCODE -ne 0 -or ($result -join "`n") -notmatch 'OK \(1 test\)') { throw "Recovery phase failed: $phase" }
    & adb -s $Device shell am force-stop $qaPackage
    if ($LASTEXITCODE -ne 0) { throw 'Force-stop failed.' }
    Write-Output "Verified phase and force-stop: $phase"
}
