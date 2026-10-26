# TRWEBKO - Hizli Ofis & Ajan Baslatici (Agent Office v2)
# Kullanim: powershell -File tools/start_office.ps1 [-NoBrowser] [-Legacy]
#   -Auto   : eski otonom Ofis Muduru (office_manager.mjs) de baslar (kendiliginden gorev uretir/atar)
#   -Legacy : eski _agent_office sunucusunu 3334 portunda acar (yeni ofis yerine degil, yaninda)
# Yeni ofis: ..\agent-office (veya AGENT_OFFICE_HOME) paketi, port 3333, supervise ile calisir tutulur.
param(
  [switch]$NoBrowser,
  [switch]$Legacy,
  [switch]$Auto
)

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$OfficeHome = if ($env:AGENT_OFFICE_HOME) { $env:AGENT_OFFICE_HOME } else { Join-Path (Split-Path -Parent $Root) "agent-office" }
$OfficeBin = Join-Path $OfficeHome "bin\agent-office.mjs"
$OfficePort = 3333

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   TRWEBKO Coklu Ajan Ofisi & Oyun Motoru Baslatiliyor...  " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Port Kontrol Fonksiyonu
function Test-PortListening([int]$Port) {
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return ($null -ne $conn)
}


# Surecleri Claude Code/terminal kapaninca olmesin diye WMI ile bagimsiz (detached) baslatir
$NodeExe = (Get-Command node -ErrorAction Stop).Source
function Start-Detached([string]$CommandLine, [string]$WorkDir) {
  # WMI ile acilan surecte PATH aramasi guvenilmez: node'u tam yola cevir
  if ($CommandLine -match '^node(\s|$)') { $CommandLine = '"' + $NodeExe + '"' + $CommandLine.Substring(4) }
  $startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
  $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $CommandLine; CurrentDirectory = $WorkDir; ProcessStartupInformation = $startup }
  if ($r.ReturnValue -ne 0) { Write-Host "[!] Baslatilamadi (kod $($r.ReturnValue)): $CommandLine" -ForegroundColor Red }
}

# 2. Ofis Sunucusu
if ($Legacy) {
  $OfficePort = 3334
  if (-not (Test-PortListening $OfficePort)) {
    Write-Host "[1/3] ESKI ofis (legacy, Port $OfficePort) baslatiliyor..." -ForegroundColor Yellow
    $env:OFFICE_PORT = "$OfficePort"
    Start-Detached 'node "_agent_office/server.js"' $Root
    Remove-Item Env:OFFICE_PORT -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 800
  } else {
    Write-Host "[1/3] Eski ofis (Port $OfficePort) zaten calisiyor." -ForegroundColor Green
  }
} elseif (-not (Test-PortListening $OfficePort)) {
  if (Test-Path $OfficeBin) {
    Write-Host "[1/3] Agent Office v2 (Port $OfficePort) baslatiliyor (supervise)..." -ForegroundColor Yellow
    Start-Detached "node --disable-warning=ExperimentalWarning `"$OfficeBin`" supervise --project `"$Root`"" $Root
    for ($i = 0; $i -lt 20 -and -not (Test-PortListening $OfficePort); $i++) { Start-Sleep -Milliseconds 300 }
    if (-not (Test-PortListening $OfficePort)) {
      Write-Host "[!] Ofis acilamadi. Tani icin: node `"$OfficeBin`" doctor --project `"$Root`"" -ForegroundColor Red
    }
  } else {
    Write-Host "[!] Agent Office paketi bulunamadi: $OfficeBin" -ForegroundColor Red
    Write-Host "    AGENT_OFFICE_HOME ortam degiskenini ayarlayin ya da -Legacy ile eski ofisi acin." -ForegroundColor Red
  }
} else {
  Write-Host "[1/3] Ajan Ofisi (Port $OfficePort) zaten calisiyor." -ForegroundColor Green
}

# 2.5 Ofis Muduru (otomatik gorev uretici): VARSAYILAN KAPALI. Gorevleri siz verirsiniz (ofis arayuzu > Liste).
#     Eski otonom davranis icin: start_office.ps1 -Auto
$MgrScript = Join-Path $PSScriptRoot "office_manager.mjs"
$mgrRunning = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*office_manager.mjs*" }
if ($Auto) {
  if (-not $mgrRunning) {
    Write-Host "[1.5/3] Ofis Muduru & Orkestrator (-Auto) baslatiliyor..." -ForegroundColor Yellow
    Start-Detached "node `"$MgrScript`"" $Root
  } else {
    Write-Host "[1.5/3] Ofis Muduru zaten calisiyor." -ForegroundColor Green
  }
} else {
  Write-Host "[1.5/3] Otomatik gorev uretici kapali; gorevleri ofis listesinden siz baslatirsiniz." -ForegroundColor DarkGray
}

# 3. Oyun Sunucusu (Port 8080)
if (-not (Test-PortListening 8080)) {
  Write-Host "[2/3] WebSocket Oyun Sunucusu (Port 8080) baslatiliyor..." -ForegroundColor Yellow
  Start-Detached "cmd.exe /c npm run dev:server" $Root
  Start-Sleep -Milliseconds 800
} else {
  Write-Host "[2/3] Oyun Sunucusu (Port 8080) zaten calisiyor." -ForegroundColor Green
}

# 4. Oyun Istemcisi (Port 5173)
if (-not (Test-PortListening 5173)) {
  Write-Host "[3/3] Babylon.js Oyun Istemcisi (Port 5173) baslatiliyor..." -ForegroundColor Yellow
  Start-Detached "cmd.exe /c npm run dev:client" $Root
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

# 6. Tarayicida Ofisi Ac
if (-not $NoBrowser) {
  Write-Host "[>] Tarayicida Ajan Ofisi aciliyor: http://localhost:$OfficePort" -ForegroundColor Cyan
  Start-Process "http://localhost:$OfficePort"
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Ekip hazir. Kalinan yerden devam: ofiste (veya MCP office_status ile) gorevlere bak." -ForegroundColor Green
Write-Host "  - Ajan Ofisi:   http://localhost:$OfficePort" -ForegroundColor White
Write-Host "  - Oyun Ekrani:  http://localhost:5173" -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Cyan
