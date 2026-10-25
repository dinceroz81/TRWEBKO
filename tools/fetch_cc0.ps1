# CC0 doku ve HDRI indirici: ambientCG (CC0, https://docs.ambientcg.com/license/) ve Poly Haven (CC0, https://polyhaven.com/license).
# Cikti: client/public/assets/pbr/<id>/, client/public/assets/hdri/, docs/ASSET_LICENSES_PBR.md
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$Pbr = Join-Path $Root "client\public\assets\pbr"
$Hdri = Join-Path $Root "client\public\assets\hdri"
$Tmp = Join-Path $env:TEMP "cc0_dl"
$Doc = Join-Path $Root "docs\ASSET_LICENSES_PBR.md"
New-Item -ItemType Directory -Force $Pbr, $Hdri, $Tmp | Out-Null
$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TRWEBKO-asset-fetch"

$materials = @("PavingStones150","PavingStones141","Bricks113A","Bricks106A","RoofingTiles013A","RoofingTiles014A","Ground111","Ground110","Ground109","Grass005","Grass001","Rock064","Rock058","Snow015","Gravel043","Planks037A")
$hdris = @("belfast_sunset","golden_gate_hills","aarfontein_dusk")

$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("# PBR doku ve HDRI lisans kaydi (CC0)")
$lines.Add("")
$lines.Add("Tarih: $(Get-Date -Format yyyy-MM-dd). Kaynaklar CC0 1.0 Universal: ambientCG (https://docs.ambientcg.com/license/ , 'All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License'), Poly Haven (https://polyhaven.com/license). Atif zorunlu degil, yine de kaydedilmistir.")
$lines.Add("")
$lines.Add("## ambientCG (1K-JPG)")
$lines.Add("| id | kaynak | dosyalar |")
$lines.Add("|---|---|---|")

foreach ($m in $materials) {
  $dest = Join-Path $Pbr $m
  if (Test-Path (Join-Path $dest "color.jpg")) { Write-Host "ATLA $m"; $lines.Add("| $m | https://ambientcg.com/view?id=$m | color, normal, roughness, ao |"); continue }
  $zip = Join-Path $Tmp "${m}_1K-JPG.zip"
  curl.exe -L --fail --silent --show-error -A $ua -o $zip "https://ambientcg.com/get?file=${m}_1K-JPG.zip"
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $zip)) { Write-Host "HATA $m indirilemedi"; continue }
  $ex = Join-Path $Tmp $m
  Remove-Item $ex -Recurse -Force -ErrorAction SilentlyContinue
  Expand-Archive $zip -DestinationPath $ex -Force
  New-Item -ItemType Directory -Force $dest | Out-Null
  $map = @{ "_Color.jpg" = "color.jpg"; "_NormalGL.jpg" = "normal.jpg"; "_Roughness.jpg" = "roughness.jpg"; "_AmbientOcclusion.jpg" = "ao.jpg" }
  foreach ($k in $map.Keys) { $f = Get-ChildItem $ex -Filter "*$k" -ErrorAction SilentlyContinue | Select-Object -First 1; if ($f) { Copy-Item $f.FullName (Join-Path $dest $map[$k]) -Force } }
  $lines.Add("| $m | https://ambientcg.com/view?id=$m | color, normal, roughness, ao |")
  Write-Host "TAMAM $m"
}

$lines.Add("")
$lines.Add("## Poly Haven HDRI (2K .hdr)")
$lines.Add("| id | kaynak |")
$lines.Add("|---|---|")
foreach ($h in $hdris) {
  $out = Join-Path $Hdri "$h.hdr"
  if (-not (Test-Path $out)) {
    curl.exe -L --fail --silent --show-error -A $ua -o $out "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/${h}_2k.hdr"
    if ($LASTEXITCODE -ne 0) { Write-Host "HATA $h"; Remove-Item $out -ErrorAction SilentlyContinue; continue }
  }
  $lines.Add("| $h | https://polyhaven.com/a/$h |")
  Write-Host "TAMAM hdri $h"
}
Set-Content $Doc $lines -Encoding UTF8
Remove-Item $Tmp -Recurse -Force -ErrorAction SilentlyContinue
$mb = [math]::Round((Get-ChildItem $Pbr, $Hdri -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 1)
Write-Host "BITTI toplam $mb MB"
