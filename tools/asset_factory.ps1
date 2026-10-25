# TRWEBKO Varlik Fabrikasi: SDXL konsept -> TRELLIS.2 3D -> gltf-transform optimize -> client/public/models/ai
# Gereksinim: Comfy Desktop acik (http://127.0.0.1:8000), SDXL ve TRELLIS.2 modelleri kurulu.
# Kullanim: powershell -File tools/asset_factory.ps1 [-Only bld_tower,mon_goblin] [-Force]
# Mevcut ciktilar atlanir (yeniden baslatilabilir). Log: assets_src/factory.log
param([string[]]$Only = @(), [switch]$Force)

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$Comfy = "http://127.0.0.1:8000"
$Cli = "C:\Users\dince\AppData\Local\Programs\Python\Python312\Scripts\comfy-cli.exe"
$Tpl = Join-Path $PSScriptRoot "comfy\trellis2_template.json"
$Gen = Join-Path $PSScriptRoot "comfy\gen_sdxl.ps1"
$OutDir = Join-Path $Root "client\public\models\ai"
$TexDir = Join-Path $Root "client\public\assets"
$ConDir = Join-Path $Root "assets_src\concepts"
$Raw = Join-Path $Root "assets_src\models3d"
$Log = Join-Path $Root "assets_src\factory.log"
New-Item -ItemType Directory -Force $OutDir, $TexDir, $ConDir, $Raw | Out-Null

function Say($m) { $l = "{0} {1}" -f (Get-Date -Format "HH:mm:ss"), $m; Add-Content $Log $l; Write-Host $l }

# ComfyUI kapaliysa isleri yakma: acilana kadar bekle (en fazla 6 saat), sonra devam et.
function Wait-Comfy {
  for ($i = 0; $i -lt 720; $i++) {
    try { Invoke-RestMethod "$Comfy/system_stats" -TimeoutSec 5 | Out-Null; return $true } catch { }
    if ($i -eq 0) { Say "BEKLE ComfyUI (8000) kapali; acilana kadar bekleniyor" }
    Start-Sleep -Seconds 30
  }
  return $false
}

$style = "stylized classic MMORPG game art, hand-painted, saturated warm colors, ornate fantasy design, mid-2000s game concept, clean shapes, even soft lighting, high detail"
$modelSuffix = "exactly one single isolated subject only, one figure, plain white background, one view only, centered, whole subject visible, no ground shadow"
$modelNeg = "text, watermark, blurry, lowres, cropped, multiple objects, multiple characters, character sheet, turnaround, multiple views, several poses, collage, duplicate, twins, busy background, floor, ground, photo, frame"

# id, tur (tex|model), hedef ucgen, istem, (tex icin) genislik/yukseklik
$Items = @(
  @{ id = "tex_dirt"; kind = "tex"; w = 1024; h = 1024; p = "seamless tileable ground texture, dry packed earth and sand with small pebbles, top-down view, flat even lighting, hand-painted, no shadows, no objects" },
  @{ id = "tex_grass"; kind = "tex"; w = 1024; h = 1024; p = "seamless tileable ground texture, short green grass with tiny flowers, top-down view, flat even lighting, hand-painted, no shadows, no objects" },
  @{ id = "tex_path"; kind = "tex"; w = 1024; h = 1024; p = "seamless tileable ground texture, worn light sandstone paving slabs, top-down view, flat even lighting, hand-painted, no shadows, no objects" },
  @{ id = "tex_sky_mountains"; kind = "tex"; w = 1344; h = 768; p = "wide fantasy panorama, rugged snow-capped mountain range silhouette on the horizon under a bright blue sky with soft white clouds, mid-2000s MMORPG skybox, hand-painted, no buildings, no sun disc" },

  @{ id = "bld_tower"; kind = "model"; faces = 14000; p = "tall ornate fantasy watchtower with a purple onion dome roof and gold trim, teal windows, pale stone base" },
  @{ id = "bld_inn"; kind = "model"; faces = 14000; p = "fantasy inn building with curved teal and purple tiled roof, gold ornaments, warm lit windows, wooden balcony" },
  @{ id = "bld_house"; kind = "model"; faces = 12000; p = "small fantasy house with blue and purple tiled roof, white plaster walls, dark wooden beams" },
  @{ id = "bld_blacksmith"; kind = "model"; faces = 12000; p = "fantasy blacksmith forge building with stone chimney, red tiled roof, anvil and barrels outside" },
  @{ id = "bld_gate"; kind = "model"; faces = 14000; p = "grand fantasy city gate with two towers and pointed purple roofs, gold trim, big stone arch" },
  @{ id = "bld_temple"; kind = "model"; faces = 14000; p = "ornate fantasy temple with a golden dome, tiered purple roofs, stone staircase" },

  @{ id = "prop_banner"; kind = "model"; faces = 5000; p = "tall wooden flag pole with a large red banner with gold emblem and a gold finial" },
  @{ id = "prop_lantern"; kind = "model"; faces = 5000; p = "ornate iron street lantern post with a glowing warm lamp" },
  @{ id = "prop_well"; kind = "model"; faces = 6000; p = "round stone well with a small wooden roof and a bucket" },
  @{ id = "prop_stall"; kind = "model"; faces = 7000; p = "market stall with a striped teal and white awning, wooden crates of fruit" },
  @{ id = "prop_fountain"; kind = "model"; faces = 9000; p = "ornate stone fountain with a tiered basin and a golden statue on top" },

  @{ id = "nat_tree_oak"; kind = "model"; faces = 6000; p = "large leafy oak tree with a thick trunk, hand-painted foliage" },
  @{ id = "nat_tree_pine"; kind = "model"; faces = 5000; p = "tall green pine tree, layered branches" },
  @{ id = "nat_rocks"; kind = "model"; faces = 4000; p = "cluster of mossy grey boulders" },

  @{ id = "mon_skeleton"; kind = "model"; faces = 9000; p = "undead skeleton warrior with rusty sword and cracked round shield, standing pose" },
  @{ id = "mon_goblin"; kind = "model"; faces = 9000; p = "green goblin with a wooden club and leather armor, standing pose" },
  @{ id = "mon_spider"; kind = "model"; faces = 9000; p = "giant dark purple spider with glowing eyes, side view" },
  @{ id = "mon_orc"; kind = "model"; faces = 9000; p = "huge orc brute with a spiked iron club and bone armor, standing pose" },
  @{ id = "mon_boar"; kind = "model"; faces = 8000; p = "wild boar with large tusks, side view" },
  @{ id = "mon_ghoul"; kind = "model"; faces = 9000; p = "hunched pale ghoul with long claws and tattered rags" },

  @{ id = "chr_warrior"; kind = "model"; faces = 10000; p = "heavy armored warrior in green and gold plate armor with horned helmet, large pauldrons and a dark cape, holding a large pink glowing scythe, standing A-pose, front view" },
  @{ id = "chr_rogue"; kind = "model"; faces = 10000; p = "agile rogue in dark leather armor with a hood and twin curved daggers, standing A-pose, front view" },
  @{ id = "chr_mage"; kind = "model"; faces = 10000; p = "mage in flowing blue and purple robes with a tall hat and a glowing crystal staff, standing A-pose, front view" },
  @{ id = "chr_priest"; kind = "model"; faces = 10000; p = "priest in white and gold robes with a holy symbol and a mace, standing A-pose, front view" },

  @{ id = "wpn_scythe"; kind = "model"; faces = 4000; p = "ornate war scythe with a glowing pink blade, dark metal handle, diagonal view" },
  @{ id = "wpn_sword"; kind = "model"; faces = 4000; p = "knightly longsword with golden crossguard and glowing blue runes, diagonal view" },
  @{ id = "wpn_staff"; kind = "model"; faces = 4000; p = "wizard staff with a glowing crystal in a golden claw, diagonal view" },
  @{ id = "wpn_bow"; kind = "model"; faces = 4000; p = "elegant recurve longbow with golden tips, diagonal view" },
  @{ id = "wpn_shield"; kind = "model"; faces = 4000; p = "round steel shield with a red and gold crest, front view" }
)

# Ek partiler: tools/comfy/items_batch*.json (id, kind, faces, p, w, h). Mevcut id'ler atlanir.
foreach ($bf in (Get-ChildItem (Join-Path $PSScriptRoot "comfy") -Filter "items_batch*.json" -ErrorAction SilentlyContinue | Sort-Object Name)) {
  foreach ($e in (Get-Content $bf.FullName -Raw -Encoding UTF8 | ConvertFrom-Json)) {
    if ($Items | Where-Object { $_.id -eq $e.id }) { continue }
    $Items += @{ id = $e.id; kind = $e.kind; faces = [int]$e.faces; w = [int]$e.w; h = [int]$e.h; p = $e.p }
  }
}

$manifestPath = Join-Path $OutDir "manifest.json"
$manifest = @{}
if (Test-Path $manifestPath) { (Get-Content $manifestPath -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $manifest[$_.Name] = $_.Value } }

foreach ($it in $Items) {
  $id = $it.id
  if ($Only.Count -gt 0 -and $Only -notcontains $id) { continue }
  $final = if ($it.kind -eq "tex") { Join-Path $TexDir "$id.png" } else { Join-Path $OutDir "$id.glb" }
  if ((Test-Path $final) -and -not $Force) { Say "ATLA $id (var)"; continue }

  if (-not (Wait-Comfy)) { Say "VAZGEC ComfyUI 6 saatte acilmadi"; break }
  try {
    if ($it.kind -eq "tex") {
      Say "TEX  $id baslatildi"
      & $Gen -Name $id -Prompt "$($it.p), $style" -W $it.w -H $it.h -OutDir $TexDir | Out-Null
      if (Test-Path $final) { Say "TAMAM $id" } else { Say "HATA $id (dosya yok)" }
      continue
    }

    Say "MODEL $id konsept"
    $concept = Join-Path $ConDir "$id.png"
    & $Gen -Name $id -Prompt "$($it.p), $modelSuffix, $style" -W 1024 -H 1024 -OutDir $ConDir -Neg $modelNeg | Out-Null
    if (-not (Test-Path $concept)) { Say "HATA $id konsept uretilemedi"; continue }

    curl.exe -s -F "image=@$concept" -F "overwrite=true" "$Comfy/upload/image" | Out-Null
    $wf = Join-Path $env:TEMP "wf_$id.json"
    Copy-Item $Tpl $wf -Force
    & $Cli workflow set-slot $wf "122.image=$id.png" "186.target_face_count=$($it.faces)" "322.filename_prefix=3d/trwebko_$id" --in-place 2>&1 | Out-Null

    Say "MODEL $id 3D uretiliyor"
    $out = & $Cli run --workflow $wf --host 127.0.0.1 --port 8000 --wait --timeout 900 --no-notify 2>&1 | Out-String
    $hist = (Invoke-WebRequest "$Comfy/history?max_items=3" -UseBasicParsing -TimeoutSec 60).Content
    $m = [regex]::Matches($hist, "trwebko_${id}_\d+\.glb") | Select-Object -Last 1
    if (-not $m) { Say "HATA $id GLB cikti bulunamadi: $($out.Substring(0, [math]::Min(200, $out.Length)))"; continue }
    $rawGlb = Join-Path $Raw "${id}_trellis2.glb"
    Invoke-WebRequest "$Comfy/view?filename=$($m.Value)&subfolder=3d&type=output" -OutFile $rawGlb -UseBasicParsing

    $tmp = Join-Path $env:TEMP "${id}_1024.glb"
    Push-Location $env:TEMP
    npx --yes @gltf-transform/cli resize $rawGlb $tmp --width 1024 --height 1024 2>&1 | Out-Null
    npx --yes @gltf-transform/cli webp $tmp $final --slots "*" 2>&1 | Out-Null
    Pop-Location
    Remove-Item $tmp -ErrorAction SilentlyContinue
    if (Test-Path $final) {
      $mb = [math]::Round((Get-Item $final).Length / 1MB, 2)
      $manifest[$id] = @{ file = "models/ai/$id.glb"; kind = ($id -split "_")[0]; faces = $it.faces; mb = $mb }
      ($manifest | ConvertTo-Json -Depth 4) | Set-Content $manifestPath -Encoding utf8
      Say "TAMAM $id ($mb MB)"
    } else { Say "HATA $id optimize basarisiz" }
  } catch { Say "ISTISNA $id : $($_.Exception.Message)" }
}
Say "FABRIKA BITTI"
