param(
  [Parameter(Mandatory = $true)][ValidateSet("Claude", "Antigravity", "NVIDIA", "DeepSeek", "ComfyUI")][string]$From,
  [Parameter(Mandatory = $true)][string]$Message
)
# Kullanıcıya Telegram'dan mesaj atar.
# Örnek: powershell -File tools/notify.ps1 -From Antigravity -Message "Faz 4 şeması hazır."
# SESSİZ MOD: kullanıcı "Telegram'ı durdur" dediyse bu dosya vardır ve hiçbir mesaj gönderilmez.
$muteFlag = Join-Path $PSScriptRoot ".notify_muted"
if (Test-Path $muteFlag) { Write-Host "Telegram sessiz modda (tools/.notify_muted), mesaj gonderilmedi."; exit 0 }

# .env dosyasından oku
$Root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $Root ".env"
$botToken = $null
$chatId = $null

if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*TELEGRAM_BOT_TOKEN\s*=\s*(.+)$') { $botToken = $matches[1].Trim() }
    if ($_ -match '^\s*TELEGRAM_CHAT_ID\s*=\s*(.+)$') { $chatId = $matches[1].Trim() }
  }
}

# Ortam değişkeni kontrolü
if (-not $botToken) { $botToken = $env:TELEGRAM_BOT_TOKEN }
if (-not $chatId) { $chatId = $env:TELEGRAM_CHAT_ID }

# Doğrudan Telegram API ile gönderim (Hermes gerektirmez)
if ($botToken -and $chatId) {
  try {
    $text = "[$From] $Message"
    $body = @{ chat_id = $chatId; text = $text; parse_mode = "HTML" } | ConvertTo-Json
    $bytes = [Text.Encoding]::UTF8.GetBytes($body)
    $res = Invoke-RestMethod -Uri "https://api.telegram.org/bot$botToken/sendMessage" -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes -TimeoutSec 10
    if ($res.ok) {
      Write-Host "Telegram bildirimi basariyla gonderildi (Doğrudan Bot API)."
      exit 0
    }
  } catch {
    Write-Warning "Telegram API hatasi: $($_.Exception.Message)"
  }
}

# Eski Hermes fallback kontrolü
if (Get-Command hermes -ErrorAction SilentlyContinue) {
  $hermesEnv = "$env:LOCALAPPDATA\hermes\.env"
  if (Test-Path $hermesEnv) {
    $line = Get-Content $hermesEnv | Where-Object { $_ -match '^TELEGRAM_ALLOWED_USERS=' } | Select-Object -First 1
    $id = (($line -split '=', 2)[1]).Trim().Trim('"').Split(',')[0].Trim()
    if ($id -match '^-?\d+$') {
      hermes send -t "telegram:$id" -s "[$From]" $Message
      exit 0
    }
  }
}

Write-Host "Telegram bildirimi icin TELEGRAM_BOT_TOKEN ve TELEGRAM_CHAT_ID tanimlanmali (.env dosyasinda)."
