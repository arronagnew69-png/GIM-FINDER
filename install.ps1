# GIM Item Finder installer for Windows.
# Run in PowerShell:  irm https://raw.githubusercontent.com/arronagnew69-png/GIM-FINDER/main/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$dir = Join-Path $env:LOCALAPPDATA 'GIM Item Finder'
$tmp = Join-Path $env:TEMP ('gim-install-' + [guid]::NewGuid())
New-Item -ItemType Directory -Force -Path $dir, $tmp | Out-Null
Get-Process -Name 'GIM Item Finder' -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Host 'Downloading the app engine (about 110 MB)...'
Invoke-WebRequest 'https://github.com/electron/electron/releases/download/v33.2.1/electron-v33.2.1-win32-x64.zip' -OutFile "$tmp\e.zip"
Expand-Archive "$tmp\e.zip" -DestinationPath $dir -Force
Move-Item -Force "$dir\electron.exe" "$dir\GIM Item Finder.exe"
Write-Host 'Downloading the finder...'
Invoke-WebRequest 'https://github.com/arronagnew69-png/GIM-FINDER/archive/refs/heads/main.zip' -OutFile "$tmp\f.zip"
Expand-Archive "$tmp\f.zip" -DestinationPath $tmp -Force
$src = Get-ChildItem $tmp -Directory | Where-Object { Test-Path "$($_.FullName)\app\main.js" } | Select-Object -First 1
New-Item -ItemType Directory -Force -Path "$dir\resources\app", "$dir\content" | Out-Null
Copy-Item "$($src.FullName)\app\*" "$dir\resources\app" -Recurse -Force
Copy-Item "$($src.FullName)\content\*" "$dir\content" -Recurse -Force
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'Done. Starting GIM Item Finder - a desktop shortcut will appear.'
Start-Process "$dir\GIM Item Finder.exe"
