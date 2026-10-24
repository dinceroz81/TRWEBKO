param(
  [Parameter(Mandatory = $true)][string]$Name,
  [Parameter(Mandatory = $true)][string]$Prompt,
  [int]$W = 1024, [int]$H = 1024, [int]$Seed = 0,
  [string]$OutDir = "Y:\GDrive\Projeller\TRWEBKO\client\public\assets",
  [string]$Base = "http://127.0.0.1:8000",
  [string]$Neg = "text, watermark, signature, blurry, lowres, deformed, extra limbs, photo, realistic human face, person, character, robot, warrior, body"
)
$neg = $Neg
if ($Seed -eq 0) { $Seed = Get-Random -Minimum 1 -Maximum 2000000000 }
$wf = @{
  "1" = @{ class_type = "CheckpointLoaderSimple"; inputs = @{ ckpt_name = "sd_xl_base_1.0.safetensors" } }
  "2" = @{ class_type = "CLIPTextEncode"; inputs = @{ text = $Prompt; clip = @("1", 1) } }
  "3" = @{ class_type = "CLIPTextEncode"; inputs = @{ text = $neg; clip = @("1", 1) } }
  "4" = @{ class_type = "EmptyLatentImage"; inputs = @{ width = $W; height = $H; batch_size = 1 } }
  "5" = @{ class_type = "KSampler"; inputs = @{ model = @("1", 0); positive = @("2", 0); negative = @("3", 0); latent_image = @("4", 0); seed = $Seed; steps = 25; cfg = 7; sampler_name = "dpmpp_2m"; scheduler = "karras"; denoise = 1 } }
  "6" = @{ class_type = "VAEDecode"; inputs = @{ samples = @("5", 0); vae = @("1", 2) } }
  "7" = @{ class_type = "SaveImage"; inputs = @{ images = @("6", 0); filename_prefix = "trwebko_$Name" } }
}
$body = @{ prompt = $wf } | ConvertTo-Json -Depth 12
$r = Invoke-RestMethod "$Base/prompt" -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType "application/json"
$id = $r.prompt_id
for ($i = 0; $i -lt 180; $i++) {
  Start-Sleep -Seconds 2
  $hist = Invoke-RestMethod "$Base/history/$id"
  if ($hist.$id -and $hist.$id.outputs) {
    $img = $hist.$id.outputs."7".images[0]
    New-Item -ItemType Directory -Force $OutDir | Out-Null
    $dest = Join-Path $OutDir "$Name.png"
    Invoke-WebRequest "$Base/view?filename=$($img.filename)&subfolder=$($img.subfolder)&type=$($img.type)" -OutFile $dest
    "OK $dest seed=$Seed"
    exit 0
  }
}
"ZAMAN ASIMI $id"
exit 1
