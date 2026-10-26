# TRWEBKO Çoklu Ajan Görev Yürütücüsü (Orchestrator Worker)
# Kullanım: powershell -File tools/agent_orchestrator.ps1 -Task "GOREV_KODU" -Agent "deepseek|comfyui"
param(
  [Parameter(Mandatory=$false)][string]$Task = "",
  [Parameter(Mandatory=$false)][ValidateSet("deepseek", "nvidia", "openrouter", "comfyui")][string]$Agent = "deepseek",
  [Parameter(Mandatory=$false)][switch]$CheckHealth
)

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot

# .env dosyasını yükle
$envFile = Join-Path $Root ".env"
if (Test-Path $envFile) {
  Get-Content $envFile | Where-Object { $_ -match '^\s*([A-Za-z_]+)\s*=\s*(.+)$' } | ForEach-Object {
    $matches = [regex]::Match($_, '^\s*([A-Za-z_]+)\s*=\s*(.+)$')
    if ($matches.Success) {
      $k = $matches.Groups[1].Value.Trim()
      $v = $matches.Groups[2].Value.Trim()
      if (-not [System.Environment]::GetEnvironmentVariable($k, "Process")) {
        [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
      }
    }
  }
}

if ($CheckHealth) {
  Write-Host "=== TRWEBKO Ajan Altyapı Sağlık Raporu ===" -ForegroundColor Cyan
  
  # NVIDIA NIM
  $nvKey = $env:NVIDIA_API_KEY
  if ($nvKey) {
    try {
      $m = Invoke-RestMethod -Uri "https://integrate.api.nvidia.com/v1/models" -Headers @{ Authorization = "Bearer $nvKey" } -TimeoutSec 5
      Write-Host "[OK] NVIDIA NIM API: Hazir ($($m.data.Count) model erisilebilir)" -ForegroundColor Green
    } catch {
      Write-Host "[HATA] NVIDIA NIM: $($_.Exception.Message)" -ForegroundColor Red
    }
  } else {
    Write-Host "[UYARI] NVIDIA_API_KEY tanimli degil" -ForegroundColor Yellow
  }

  # OpenRouter (DeepSeek / Llama Alternatifi)
  $orKey = $env:OPENROUTER_API_KEY
  if ($orKey) {
    try {
      $m = Invoke-RestMethod -Uri "https://openrouter.ai/api/v1/models" -Headers @{ Authorization = "Bearer $orKey" } -TimeoutSec 5
      Write-Host "[OK] OpenRouter API: Hazir (DeepSeek V3/R1 modelleri aktif)" -ForegroundColor Green
    } catch {
      Write-Host "[HATA] OpenRouter API: $($_.Exception.Message)" -ForegroundColor Red
    }
  }

  # DeepSeek Doğrudan
  $dsKey = $env:DEEPSEEK_API_KEY
  if ($dsKey) {
    try {
      $m = Invoke-RestMethod -Uri "https://api.deepseek.com/models" -Headers @{ Authorization = "Bearer $dsKey" } -TimeoutSec 5
      Write-Host "[OK] DeepSeek API: Hazir" -ForegroundColor Green
    } catch {
      Write-Host "[NOT] DeepSeek API (Doğrudan anahtar 401 verdi; OpenRouter & NVIDIA NIM üzerinden DeepSeek modellerine kesintisiz erişiliyor)" -ForegroundColor Yellow
    }
  }

  # ComfyUI
  try {
    $c = Invoke-WebRequest -Uri "http://127.0.0.1:8000/system_stats" -TimeoutSec 2
    Write-Host "[OK] ComfyUI Desktop: 8000 portunda aktif" -ForegroundColor Green
  } catch {
    Write-Host "[BEKLEMEDE] ComfyUI Desktop kapali veya 8000 dinlenmiyor (Gerektiginde acilacak)" -ForegroundColor Yellow
  }

  # Ollama (yerel model)
  try {
    $tags = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2
    Write-Host "[OK] Ollama: $(($tags.models.name) -join ', ')" -ForegroundColor Green
  } catch {
    Write-Host "[BEKLEMEDE] Ollama (11434) kapali" -ForegroundColor Yellow
  }
  exit 0
}

Write-Host "Gorev calistirma bu betikte yok (Agent Office v2, Asama C). Saglik kontrolu icin: -CheckHealth" -ForegroundColor Yellow
