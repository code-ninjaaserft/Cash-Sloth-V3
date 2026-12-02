# Dot-source in PowerShell. Local SDK paths remain outside version control.
$mobileTooling = Join-Path $env:LOCALAPPDATA 'CashSloth/tooling'
$mobileNode = Join-Path $mobileTooling 'node-v24.22.1-win-x64'
if (Test-Path -LiteralPath (Join-Path $mobileNode 'node.exe')) { $env:PATH = "$mobileNode;$env:PATH" }
if (-not $env:JAVA_HOME -and (Test-Path -LiteralPath 'C:/Program Files/Android/openjdk/jdk-21.0.8')) { $env:JAVA_HOME = 'C:/Program Files/Android/openjdk/jdk-21.0.8' }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $mobileTooling 'android-sdk' }
if ($env:JAVA_HOME) { $env:PATH = "$env:JAVA_HOME/bin;$env:PATH" }
$env:PATH = "$env:ANDROID_HOME/platform-tools;$env:PATH"
