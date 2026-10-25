# Hermes / yerel LLM is kuyrugu. LM Studio (http://localhost:1234) uzerindeki yerel model (varsayilan openai/gpt-oss-20b)
# tools/hermes_tasks/queue.json'daki gorevleri sirayla yapar. Ciktilar once assets_src/hermes_out/<id>/ altina yazilir;
# YALNIZCA dogrulamayi gecerse hedef dosyaya kopyalanir (mevcut dosyanin uzerine ASLA yazmaz).
# Kullanim: powershell -File tools/hermes_worker.ps1 [-Only task_id] [-Model openai/gpt-oss-20b]
param([string]$Only = "", [string]$Model = "openai/gpt-oss-20b", [string]$Base = "http://localhost:1234/v1")
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$Queue = Join-Path $PSScriptRoot "hermes_tasks\queue.json"
$OutRoot = Join-Path $Root "assets_src\hermes_out"
$Log = Join-Path $OutRoot "worker.log"
New-Item -ItemType Directory -Force $OutRoot | Out-Null
function Say($m) { $l = "{0} {1}" -f (Get-Date -Format "HH:mm:ss"), $m; Add-Content $Log $l -Encoding UTF8; Write-Host $l }

# Uzak saglayici (ör. NVIDIA build.nvidia.com): -Base https://integrate.api.nvidia.com/v1 -Model <id>.
# Anahtar YALNIZCA ortam degiskeninden okunur ($env:NVIDIA_API_KEY); hicbir dosyaya yazilmaz/loglanmaz.
$Remote = $Base -match 'nvidia\.com'
$Headers = @{}
if ($Remote) {
  if (-not $env:NVIDIA_API_KEY) {
    $env:NVIDIA_API_KEY = [System.Environment]::GetEnvironmentVariable('NVIDIA_API_KEY', 'User')
  }
  if (-not $env:NVIDIA_API_KEY) { Write-Host "NVIDIA_API_KEY ortam degiskeni tanimli degil. Ornek: `$env:NVIDIA_API_KEY = (Read-Host)"; exit 1 }
  $Headers["Authorization"] = "Bearer $($env:NVIDIA_API_KEY)"
}

function Wait-Llm {
  if ($Remote) { return $true }
  for ($i = 0; $i -lt 360; $i++) {
    try {
      $m = Invoke-RestMethod "$Base/models" -TimeoutSec 5
      if ($m.data.id -contains $Model) {
        # Model GPU'ya yuklenirse ComfyUI ile VRAM carpisir (10-25 gecesi iki servis birden dustu): her zaman CPU'ya yukle.
        $ps = if ($Base -match ':1234') { (lms ps 2>&1 | Out-String) } else { $Model }  # Ollama modeli istekte kendisi yuklenir
        if ($ps -notmatch [regex]::Escape($Model)) { Say "Model CPU'ya yukleniyor (GPU kapali)"; lms load $Model --gpu off -c 16384 --ttl 7200 -y 2>&1 | Out-Null }
        return $true
      }
    } catch { }
    if ($i -eq 0) { Say "BEKLE LM Studio ($Base) veya model hazir degil; bekleniyor" }
    Start-Sleep -Seconds 20
  }
  return $false
}

function Ask-Llm([string]$system, [string]$user) {
  $body = @{ model = $Model; temperature = 0.3; max_tokens = 6000; messages = @(@{ role = "system"; content = $system }, @{ role = "user"; content = $user }) } | ConvertTo-Json -Depth 6
  $bytes = [Text.Encoding]::UTF8.GetBytes($body)
  $r = Invoke-RestMethod -Uri "$Base/chat/completions" -Method Post -ContentType "application/json; charset=utf-8" -Headers $Headers -Body $bytes -TimeoutSec 1800
  if ($r.choices[0].message.content) { return $r.choices[0].message.content }
  if ($r.choices[0].message.reasoning_content) { return $r.choices[0].message.reasoning_content }
  return ""
}

function First-Fence([string]$text) {
  $m = [regex]::Match($text, '```[a-zA-Z]*\r?\n(.*?)```', 'Singleline')
  if ($m.Success) { return $m.Groups[1].Value.Trim() } else { return $text.Trim() }
}

$tasks = Get-Content $Queue -Raw -Encoding UTF8 | ConvertFrom-Json
$sys = "Sen TRWEBKO adli Knight Online tarzi web MMORPG projesinin yerel kodlama ve icerik yardimcisisin. Yalnizca istenen ciktiyi ver: tek bir kod blogu (``` ile) ve baska aciklama yazma. Turkce icerik istenirse dogal, KO atmosferinde Turkce yaz. Mevcut API'leri uydurma; yalnizca verilen baglamdaki imzalari kullan."
foreach ($t in $tasks) {
  if ($Only -and $t.id -ne $Only) { continue }
  $dir = Join-Path $OutRoot $t.id
  $doneFlag = Join-Path $dir "DONE"
  if (Test-Path $doneFlag) { Say "ATLA $($t.id) (tamam)"; continue }
  $target = Join-Path $Root $t.target
  if (Test-Path $target) { Say "ATLA $($t.id) (hedef var: $($t.target))"; continue }
  if (-not (Wait-Llm)) { Say "VAZGEC LM Studio hazir degil"; break }
  New-Item -ItemType Directory -Force $dir | Out-Null
  $ctx = ""
  foreach ($c in @($t.context)) { if ($c) { $p = Join-Path $Root $c; if (Test-Path $p) { $ctx += "`n--- DOSYA: $c ---`n" + (Get-Content $p -Raw -Encoding UTF8) } } }
  $user = $t.prompt + $(if ($ctx) { "`n`nBAGLAM:$ctx" } else { "" })
  Say "GOREV $($t.id) basliyor (model $Model)"
  try { $resp = Ask-Llm $sys $user } catch { Say "HATA $($t.id) model cagrisi: $($_.Exception.Message)"; continue }
  Set-Content (Join-Path $dir "raw.txt") $resp -Encoding UTF8
  $out = First-Fence $resp
  $staged = Join-Path $dir (Split-Path $t.target -Leaf)
  Set-Content $staged $out -Encoding UTF8
  $ok = $true
  if ($t.target -match '\.json$') { try { $null = $out | ConvertFrom-Json } catch { $ok = $false; Say "RED $($t.id) gecersiz JSON" } }
  if ($ok) {
    New-Item -ItemType Directory -Force (Split-Path $target -Parent) | Out-Null
    Copy-Item $staged $target
    if ($t.verify -eq "server-test") {
      Push-Location $Root
      $res = npm --workspace=@trwebko/server run test 2>&1 | Out-String
      Pop-Location
      if ($res -notmatch 'Tests\s+\d+ passed' -or $res -match 'failed') { $ok = $false; Remove-Item $target -Force; Say "RED $($t.id) test gecmedi (hedef geri alindi, taslak: $staged)" }
    }
  }
  if ($ok) { Set-Content $doneFlag (Get-Date -Format s); Say "TAMAM $($t.id) -> $($t.target)" }
}
Say "ISCI BITTI"
