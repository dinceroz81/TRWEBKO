# TRWEBKO - Hızlı Ofis & Ajan Başlatıcı
# Kullanım: powershell -File tools/start_office.ps1 [-NoBrowser]
param(
  [switch]$NoBrowser
)

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   TRWEBKO Coklu Ajan Ofisi & Oyun Motoru Baslatiliyor...  " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Port Kontrol Fonksiyonu
function Test-PortListening([int]$Port) {
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return ($null -ne $conn)
}

# 2. Ofis Sunucusu (Port 3333)
if (-not (Test-PortListening 3333)) {
  Write-Host "[1/3] Ajan Ofisi Sunucusu (Port 3333) baslatiliyor..." -ForegroundColor Yellow
  Start-Process -FilePath "node" -ArgumentList "_agent_office/server.js" -WorkingDirectory $Root -WindowStyle Hidden
  Start-Sleep -Milliseconds 800
} else {
  Write-Host "[1/3] Ajan Ofisi Sunucusu (Port 3333) zaten calisiyor." -ForegroundColor Green
}

# 3. Oyun Sunucusu (Port 8080)
if (-not (Test-PortListening 8080)) {
  Write-Host "[2/3] WebSocket Oyun Sunucusu (Port 8080) baslatiliyor..." -ForegroundColor Yellow
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev:server" -WorkingDirectory $Root -WindowStyle Hidden
  Start-Sleep -Milliseconds 800
} else {
  Write-Host "[2/3] Oyun Sunucusu (Port 8080) zaten calisiyor." -ForegroundColor Green
}

# 4. Oyun İstemcisi (Port 5173)
if (-not (Test-PortListening 5173)) {
  Write-Host "[3/3] Babylon.js Oyun Istemcisi (Port 5173) baslatiliyor..." -ForegroundColor Yellow
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev:client" -WorkingDirectory $Root -WindowStyle Hidden
  Start-Sleep -Milliseconds 1200
} else {
  Write-Host "[3/3] Oyun Istemcisi (Port 5173) zaten calisiyor." -ForegroundColor Green
}

# 5. ComfyUI (Port 8000) Bilgisi
if (Test-PortListening 8000) {
  Write-Host "[+] ComfyUI Desktop (Port 8000) RTX 5060 Ti aktif." -ForegroundColor Green
} else {
  Write-Host "[!] ComfyUI Desktop (Port 8000) su an kapali (varlik gerektiginde acilacak)." -ForegroundColor DarkGray
}

# 6. Tarayıcıda Ofisi Aç
if (-not $NoBrowser) {
  Write-Host "[>] Tarayicida Ajan Ofisi aciliyor: http://localhost:3333" -ForegroundColor Cyan
  Start-Process "http://localhost:3333"
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " [BASARILI] Tum ekip hazir! Proje taranmadan kalinan yerden devam ediliyor." -ForegroundColor Green
Write-Host "  - Ajan Ofisi:   http://localhost:3333" -ForegroundColor White
Write-Host "  - Oyun Ekrani:  http://localhost:5173" -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Cyan
