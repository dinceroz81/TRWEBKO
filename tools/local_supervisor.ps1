# Yerel denetleyici: Claude yokken (haftalik limit) projeyi canli tutar. Her dongude:
#  1) tools/auto_merge.ps1 (guvenli birlestirme)  2) Ollama CPU modeliyle tools/hermes_worker.ps1 kuyrugu
#  3) docs/STATUS_LOCAL.md durum ozeti.  Cikmak icin: Ctrl+C veya bu sureci durdur.
param([int]$EveryMinutes = 30, [string]$Model = "qwen3.5-cpu")
$Root = Split-Path -Parent $PSScriptRoot
$Status = Join-Path $Root "docs\STATUS_LOCAL.md"
while ($true) {
  $t0 = Get-Date
  try { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "auto_merge.ps1") | Out-Null } catch { }
  $ollama = [bool](Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)
  if ($ollama) { try { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "hermes_worker.ps1") -Base "http://localhost:11434/v1" -Model $Model | Out-Null } catch { } }
  $comfy = [bool](Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue)
  $fac = if (Test-Path (Join-Path $Root "assets_src\factory.log")) { (Get-Content (Join-Path $Root "assets_src\factory.log") | Select-Object -Last 1) } else { "-" }
  $hw = if (Test-Path (Join-Path $Root "assets_src\hermes_out\worker.log")) { (Get-Content (Join-Path $Root "assets_src\hermes_out\worker.log") | Select-Object -Last 3) -join " | " } else { "-" }
  $am = if (Test-Path (Join-Path $Root "docs\AUTOMERGE_LOG.md")) { (Get-Content (Join-Path $Root "docs\AUTOMERGE_LOG.md") | Select-Object -Last 3) -join "`n" } else { "-" }
  $txt = "# Yerel durum ($(Get-Date -Format 'dd.MM.yyyy HH:mm'))`n`n- Ollama (11434): $ollama | ComfyUI (8000): $comfy`n- Fabrika: $fac`n- Hermes isci: $hw`n- Son otomatik birlestirmeler:`n$am`n"
  Set-Content $Status $txt -Encoding UTF8
  $elapsed = ((Get-Date) - $t0).TotalMinutes
  Start-Sleep -Seconds ([math]::Max(60, ($EveryMinutes - $elapsed) * 60))
}
