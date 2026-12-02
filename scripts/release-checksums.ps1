param(
  [string]$DistDir = (Join-Path $PSScriptRoot '..\dist'),
  [string]$OutFile = (Join-Path $PSScriptRoot '..\release\SHA256SUMS')
)

$ErrorActionPreference = 'Stop'
$apks = Get-ChildItem -Path $DistDir -Filter '*.apk' -ErrorAction SilentlyContinue
if (-not $apks) {
  throw "No APK files in $DistDir"
}

$lines = @(
  '# Money Belt beta release APK checksums (SHA-256, lowercase hex)',
  '# All GitHub releases are pre-release / beta  -  see docs/BETA.md',
  '# Verify: README "Verify the download"',
  ''
)
foreach ($apk in $apks | Sort-Object Name) {
  $hash = (Get-FileHash -LiteralPath $apk.FullName -Algorithm SHA256).Hash.ToLower()
  $lines += "$hash  $($apk.Name)"
  Write-Host "$hash  $($apk.Name)"
}

$dir = Split-Path $OutFile -Parent
if (-not (Test-Path $dir)) {
  New-Item -ItemType Directory -Path $dir -Force | Out-Null
}
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($OutFile, ($lines -join "`n"), $utf8NoBom)
Write-Host "Wrote $OutFile"