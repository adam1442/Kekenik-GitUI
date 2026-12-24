# Pictures of a 1366x768 laptop at 125 % and 150 % scaling, for review.
# Needs the program and the demo project made by the smoke test.
$ErrorActionPreference = 'Stop'
Set-DisplayResolution -Width 1366 -Height 768 -Force
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$repo = (Join-Path $env:RUNNER_TEMP 'demo-project').Replace('\', '/')
# Undo the conflicting merge and bring back edits to look at.
git -C $repo merge --abort 2>$null
Add-Content "$repo/readme.txt" 'one more line'
foreach ($scale in '1.25', '1.5') {
  $dir = Join-Path $env:RUNNER_TEMP "scale-$scale"
  New-Item -ItemType Directory "$dir/kekenik-data" -Force | Out-Null
  Copy-Item src-tauri/target/release/kekenik.exe $dir
  Set-Content "$dir/kekenik-data/repositories.txt" $repo -NoNewline
  Set-Content "$dir/kekenik-data/settings.json" '{"theme":"dark"}' -NoNewline
  Set-Content "$dir/kekenik-data/window.json" '{"version":1,"x":0,"y":0,"width":1280,"height":680,"maximized":true}' -NoNewline
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--force-device-scale-factor=$scale"
  $app = Start-Process "$dir/kekenik.exe" -PassThru
  Start-Sleep -Seconds 20
  $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $image = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $image.Size)
  $image.Save("$env:RUNNER_TEMP/scale-$scale.png")
  $app.CloseMainWindow() | Out-Null
  if (-not $app.WaitForExit(15000)) { Stop-Process -Id $app.Id; throw 'Did not close' }
}
$global:LASTEXITCODE = 0
