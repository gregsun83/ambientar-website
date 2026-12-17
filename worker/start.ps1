# Keeps the Ambientar worker running; restarts it if it stops.
Set-Location (Split-Path $PSScriptRoot -Parent)
while ($true) { node worker/worker.mjs; if ($LASTEXITCODE -eq 2) { break }; Start-Sleep -Seconds 15 }
