# Guvenli otomatik birlestirici (insan/Claude yokken). origin/cloud/* ve origin/claude/* dallarini sirayla dener.
# Her dal GECICI bir worktree'de (kullanicinin calisma agacina dokunmadan) origin/main uzerine birlestirilir;
# cakisma yoksa VE build + sunucu testleri geciyorsa origin/main'e push edilir. Aksi halde atlanir ve loglanir.
# Cakismali dallar insan/Claude icindir: docs/AUTOMERGE_LOG.md'ye yazilir, ASLA zorlanmaz.
$ErrorActionPreference = "Continue"
$env:GIT_TERMINAL_PROMPT = "0"
$Root = Split-Path -Parent $PSScriptRoot
$LogFile = Join-Path $Root "docs\AUTOMERGE_LOG.md"
$cfg = @("-c", "user.name=auto-merge", "-c", "user.email=dinceroz81@gmail.com")
function Say($m) { $l = "- {0} {1}" -f (Get-Date -Format "dd.MM HH:mm"), $m; Add-Content $LogFile $l -Encoding UTF8; Write-Host $l }
if (-not (Test-Path $LogFile)) { Set-Content $LogFile "# Otomatik birlestirme gunlugu`n" -Encoding UTF8 }

Push-Location $Root
git fetch origin 2>&1 | Out-Null
$branches = git branch -r | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^origin/(cloud|claude)/' }
$merged = 0
foreach ($b in $branches) {
  $n = [int](git rev-list --count "origin/main..$b")
  if ($n -le 0) { continue }
  $subject = git log -1 --format=%s $b
  $wt = Join-Path $env:TEMP "am_wt"
  if (Test-Path $wt) { git worktree remove --force $wt 2>&1 | Out-Null; Remove-Item $wt -Recurse -Force -ErrorAction SilentlyContinue }
  git worktree add --detach $wt origin/main 2>&1 | Out-Null
  Push-Location $wt
  $out = git @cfg merge --no-ff $b -m "auto-merge: $b" 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) {
    git merge --abort 2>&1 | Out-Null
    Say "ATLA $b : cakisma (elle birlestirilmeli) | $subject"
    Pop-Location; git worktree remove --force $wt 2>&1 | Out-Null; continue
  }
  foreach ($d in @("", "client", "server", "packages\shared")) {
    $src = Join-Path $Root ($d + "\node_modules"); $dst = Join-Path $wt ($d + "\node_modules")
    if ((Test-Path $src) -and -not (Test-Path $dst)) { cmd /c mklink /J "$dst" "$src" 2>&1 | Out-Null }
  }
  $build = npm run build 2>&1 | Out-String
  $test = npm --workspace=@trwebko/server run test 2>&1 | Out-String
  $okBuild = ($build -match 'built in') -and ($build -notmatch 'error TS')
  $okTest = ($test -match 'Tests\s+\d+ passed') -and ($test -notmatch 'failed')
  if ($okBuild -and $okTest) {
    git push origin HEAD:main 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { Say "BIRLESTI $b ($n commit) | build+test gecti | $subject"; $merged++ } else { Say "ATLA $b : push reddedildi (main ilerlemis olabilir)" }
  } else {
    Say "ATLA $b : dogrulama basarisiz (build=$okBuild test=$okTest) | $subject"
  }
  Pop-Location
  git worktree remove --force $wt 2>&1 | Out-Null
}
# Ana calisma agacini ileri sar (yalnizca temiz fast-forward mumkunse; Antigravity'nin yerel degisikligine dokunmaz)
if ($merged -gt 0) { git fetch origin 2>&1 | Out-Null; git merge --ff-only origin/main 2>&1 | Out-Null; if ($LASTEXITCODE -ne 0) { Say "UYARI yerel main ileri sarilamadi (yerel degisiklik var); elle: git pull --no-rebase" } }
Pop-Location
Write-Host "auto_merge bitti: $merged dal birlestirildi"
