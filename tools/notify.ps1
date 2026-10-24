param(
  [Parameter(Mandatory = $true)][ValidateSet("Claude", "Antigravity")][string]$From,
  [Parameter(Mandatory = $true)][string]$Message
)
# Kullanıcıya Telegram'dan mesaj atar (Hermes üzerinden). Gönderen adı mesajın başlığı olur.
# Örnek: powershell -File tools/notify.ps1 -From Antigravity -Message "Faz 4 şeması hazır."
$line = Get-Content "$env:LOCALAPPDATA\hermes\.env" | Where-Object { $_ -match '^TELEGRAM_ALLOWED_USERS=' } | Select-Object -First 1
$id = (($line -split '=', 2)[1]).Trim().Trim('"').Split(',')[0].Trim()
if ($id -notmatch '^-?\d+$') { Write-Error "Telegram kullanici id bulunamadi"; exit 1 }
hermes send -t "telegram:$id" -s "[$From]" $Message
