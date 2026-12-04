# Serves the app on your PC at http://localhost:8765 (needs Python). Ctrl+C to stop.
Set-Location (Join-Path $PSScriptRoot 'app')
Write-Host "Open http://localhost:8765 in Chrome (F12 -> phone icon for mobile view)"
python -m http.server 8765
