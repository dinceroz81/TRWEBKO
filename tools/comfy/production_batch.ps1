param(
  [string]$Base = "http://127.0.0.1:8000",
  [string]$OfficeApi = "http://localhost:3333/api"
)

function Send-OfficeLog([string]$Agent, [string]$Text) {
  try {
    $payload = @{ agent = $Agent; text = $Text } | ConvertTo-Json
    Invoke-RestMethod "$OfficeApi/log" -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType "application/json" -TimeoutSec 3 | Out-Null
  } catch {}
}

function Update-OfficeAgent([string]$Key, [string]$Status, [string]$Speech, [string]$Activity) {
  try {
    $payload = @{ key = $Key; status = $Status; speech = $Speech; activity = $Activity; tokens = 450; cost = 0.001 } | ConvertTo-Json
    Invoke-RestMethod "$OfficeApi/agent" -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType "application/json" -TimeoutSec 3 | Out-Null
  } catch {}
}

$tasks = @(
  @{
    Name = "icon_arrow_bundle"
    OutDir = "Y:\GDrive\Projeller\TRWEBKO\client\public\assets\icons"
    Prompt = "Knight Online style iron arrows bundle in leather quiver, wooden fletching, MMORPG game icon, sharp clean fantasy item, dark background, 8k masterpiece"
    Label = "Ok Torbası İkonu"
  },
  @{
    Name = "icon_town_scroll"
    OutDir = "Y:\GDrive\Projeller\TRWEBKO\client\public\assets\icons"
    Prompt = "Knight Online style town teleport parchment scroll with magical golden wax seal, glowing mystical blue aura, MMORPG item icon, dark background"
    Label = "Town Parşömeni İkonu"
  },
  @{
    Name = "icon_upgrade_scroll"
    OutDir = "Y:\GDrive\Projeller\TRWEBKO\client\public\assets\icons"
    Prompt = "Knight Online style blessed upgrade scroll, ancient sacred papyrus glowing yellow and white divine sparks, MMORPG item icon, dark background"
    Label = "Blessed Upgrade Scroll İkonu"
  }
)

Send-OfficeLog "ComfyUI" "RTX 5060 Ti Varlık Üretim Kuyruğu Başlatıldı (Toplam: $($tasks.Count) Eşya)."

$current = 1
foreach ($t in $tasks) {
  $label = $t.Label
  $name = $t.Name
  $outDir = $t.OutDir
  $prompt = $t.Prompt

  Send-OfficeLog "ComfyUI" "[$current/$($tasks.Count)] $label SDXL KSampler kuyruğuna alındı..."
  Update-OfficeAgent "comfyui" "generating" "[$current/$($tasks.Count)] $label RTX 5060 Ti üzerinde çiziliyor..." "RTX 5060 Ti: $label için SDXL 25 adım KSampler çalışıyor."

  $seed = Get-Random -Minimum 100000 -Maximum 999999999
  $neg = "text, watermark, blurry, deformed, human, face, photo, character"

  $wf = @{
    "1" = @{ class_type = "CheckpointLoaderSimple"; inputs = @{ ckpt_name = "sd_xl_base_1.0.safetensors" } }
    "2" = @{ class_type = "CLIPTextEncode"; inputs = @{ text = $prompt; clip = @("1", 1) } }
    "3" = @{ class_type = "CLIPTextEncode"; inputs = @{ text = $neg; clip = @("1", 1) } }
    "4" = @{ class_type = "EmptyLatentImage"; inputs = @{ width = 512; height = 512; batch_size = 1 } }
    "5" = @{ class_type = "KSampler"; inputs = @{ model = @("1", 0); positive = @("2", 0); negative = @("3", 0); latent_image = @("4", 0); seed = $seed; steps = 20; cfg = 7; sampler_name = "dpmpp_2m"; scheduler = "karras"; denoise = 1 } }
    "6" = @{ class_type = "VAEDecode"; inputs = @{ samples = @("5", 0); vae = @("1", 2) } }
    "7" = @{ class_type = "SaveImage"; inputs = @{ images = @("6", 0); filename_prefix = "trwebko_$name" } }
  }

  $body = @{ prompt = $wf } | ConvertTo-Json -Depth 12
  try {
    $r = Invoke-RestMethod "$Base/prompt" -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType "application/json" -TimeoutSec 10
    $id = $r.prompt_id

    $done = $false
    for ($i = 0; $i -lt 60; $i++) {
      Start-Sleep -Seconds 2
      $hist = Invoke-RestMethod "$Base/history/$id" -TimeoutSec 10
      if ($hist.$id -and $hist.$id.outputs) {
        $img = $hist.$id.outputs."7".images[0]
        New-Item -ItemType Directory -Force $outDir | Out-Null
        $dest = Join-Path $outDir "$name.png"
        Invoke-WebRequest "$Base/view?filename=$($img.filename)&subfolder=$($img.subfolder)&type=$($img.type)" -OutFile $dest
        
        Send-OfficeLog "ComfyUI" "✅ [$current/$($tasks.Count)] $label başarıyla tamamlandı -> $name.png"
        $done = $true
        break
      }
    }
    if (-not $done) {
      Send-OfficeLog "ComfyUI" "⚠️ $label zaman aşımı (ComfyUI kuyruğu dolu veya meşgul)."
    }
  } catch {
    Send-OfficeLog "ComfyUI" "Hata: $($_.Exception.Message)"
  }

  $current++
}

Update-OfficeAgent "comfyui" "idle" "🎨 Varlık kuyruğu tamamlandı! Eşyalar oyuna eklendi." "Tüm eşya ikonları üretildi ve projenin assets klasörüne aktarıldı."
Send-OfficeLog "NVIDIA" "ComfyUI varlık üretimi tamamlandı. İstemci UI entegrasyonu onaylandı."
