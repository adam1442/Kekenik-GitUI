# Fails when Kekenik writes anything outside its own folder.
#   portability.ps1 snapshot                  before the first start
#   portability.ps1 verify -AppDir <folder>   after the app has closed
param(
  [Parameter(Mandatory)][ValidateSet('snapshot', 'verify')][string]$Mode,
  [string]$AppDir
)
$ErrorActionPreference = 'Stop'
$baseline = Join-Path $env:RUNNER_TEMP 'portability-baseline.txt'

# Everything in the user's profile and ProgramData that could belong to the app.
function Get-Traces {
  $roots = @($env:USERPROFILE, $env:APPDATA, $env:LOCALAPPDATA, $env:ProgramData)
  foreach ($root in $roots) {
    Get-ChildItem $root -Recurse -Force -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -match 'kekenik|^EBWebView$' } |
      ForEach-Object FullName
  }
  foreach ($key in 'HKCU:\Software', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall') {
    Get-ChildItem $key -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -match 'kekenik' } |
      ForEach-Object Name
  }
  $gitconfig = Join-Path $env:USERPROFILE '.gitconfig'
  if (Test-Path $gitconfig) { "gitconfig:$((Get-FileHash $gitconfig).Hash)" }
}

$now = @(Get-Traces | Sort-Object -Unique)
if ($Mode -eq 'snapshot') {
  Set-Content $baseline $now
  return
}
$before = @(Get-Content $baseline -ErrorAction SilentlyContinue)
$new = @($now | Where-Object { $before -notcontains $_ })
if ($new.Count) { throw "Written outside kekenik-data:`n$($new -join "`n")" }
$extra = @(Get-ChildItem $AppDir -Force | Where-Object { $_.Name -notin 'kekenik.exe', 'kekenik-data' })
if ($extra.Count) { throw "Unexpected files beside the program: $($extra.Name -join ', ')" }
Write-Host '::notice title=Portability::nothing was written outside kekenik-data'
