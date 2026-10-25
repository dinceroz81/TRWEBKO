# Devir notu (Claude ~1 gün devre dışı: haftalık limit %92) - 2026-10-25

**Kim ne yapıyor:**
- **Yerel denetleyici** (`tools/local_supervisor.ps1`, 30 dk'da bir): (1) `tools/auto_merge.ps1`: `origin/cloud/*` ve `origin/claude/*` dallarını geçici worktree'de dener; **çakışma yoksa ve build + sunucu testleri geçiyorsa** `origin/main`'e push eder, çakışmalıyı atlar ve `docs/AUTOMERGE_LOG.md`'ye yazar. (2) Hermes iş kuyruğu (`tools/hermes_worker.ps1`, görevler `tools/hermes_tasks/queue.json`) **Ollama `qwen3.5-cpu`** ile (ekran kartını kullanmaz, ComfyUI ile çakışmaz). (3) Durum: `docs/STATUS_LOCAL.md`.
  Başlatmak/yeniden başlatmak için (bilgisayar yeniden açılırsa): `powershell -NoProfile -ExecutionPolicy Bypass -File tools/local_supervisor.ps1`
- **ComfyUI fabrikası** (`tools/asset_factory.ps1`): kalan modelleri üretir, `assets_src/factory.log`. Hata verirse tekrar çalıştır (mevcutları atlar). ComfyUI kapanırsa Comfy Desktop'ı açmak yeter.
- **Antigravity:** `docs/ANTIGRAVITY_TASKS.md` (giriş ekranı, ikonlar, HUD, NPC diyalog, ses, ayarlar). Üretilen modelleri `client/public/models/ai/manifest.json`'dan okur.
- **Bulut:** `cloud/map-core` (sunucu çarpışma/dünya sınırı) hâlâ gelmedi.

**Bilinen sorunlar (Claude dönünce bakacak):**
1. **Yerel `AnimatedEntityController.ts` derlenmiyor** (Antigravity'nin henüz commit etmediği `[BOUNDS_CHECK]` hata ayıklama kodu: `m.refreshBoundingInfo()` argümansız çağrılmış, satır ~235). `main` temiz derleniyor; sorun yalnızca o yerel değişiklikte. Antigravity: ya düzelt ya geri al, sonra commit et.
2. **Sunucu hareketi hâlâ eski 42 m daireye kilitli** (`GAME_CONFIG.ARENA_RADIUS`), yeni 1200 m harita görsel olarak var ama karakter çıkamıyor. `cloud/map-core` bunu çözecek; gelmezse `docs/MAP_SPEC.md` İŞ 1'i yerelde (NVIDIA GLM ile) yaptırmak gerekir.
3. `override.txt`, `requirements.compiled` (kökte, kaynağı bilinmeyen dosyalar, birleştirmeye girmedi).
4. NVIDIA API anahtarı sohbette göründü; iptal edip yenilenmesi önerildi. Anahtar hiçbir dosyaya yazılmadı.
5. Lisans: `cloud/assets` CC0 kanıtı ikincil (npm paketi); Quaternius/ambientCG/Poly Haven birincil kanıtla doğrulandı.

**Telegram sessiz** (`tools/.notify_muted`); açmak için dosyayı sil.
