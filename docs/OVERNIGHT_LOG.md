# Gece Günlüğü (2026-10-25) - kullanıcı uyurken yapılanlar

Telegram kullanıcı isteğiyle sessiz (`tools/.notify_muted`). Sabah özeti için kayıt:

## Birleşenler (main, hepsi derleme + sunucu testlerinden geçti)
- `cloud/tests` (55 test), `cloud/anticheat` (rapor), `cloud/assets` (CC0 modeller), `cloud/world` (arazi/şehir/minimap modülleri), `cloud/accounts` (hesap/kalıcı envanter), `claude/nifty-wright-24bn0p` = **M3 pve** (yaratıklar, XP/seviye, ganimet, dükkân).
- Şu an: **106 sunucu testi geçiyor**, `npm run build` temiz.

## Çakışma kararları
- `ArenaScene.ts`: Antigravity'nin `MoradonWorld` + `CharacterRigBuilder` + `VfxManager` sürümü korundu; bulut dünya modülleri dosya olarak duruyor, çağrılmıyor.
- `client/index.html`: Antigravity'nin sabit (süs) EXP çubuğu yerine pve'nin gerçek XP çubuğu (`ui-xp-fill`).
- `main.ts`, `server/src/index.ts`, `shared/index.ts`: iki taraf birleştirildi (hesap + pve alanları birlikte).

## Görsel durum (tarayıcıda doğrulandı)
Moradon şehri (çeşme, binalar, bayraklar), rigli karakterler, kurt ve örümcek yaratıklar, XP çubuğu, şehir haritalı minimap, Karakter [U] / Görev [Q] / Envanter [I] düğmeleri. Konsol temiz.

## Fabrika (yerel TRELLIS.2)
`assets_src/factory.log`: 4 doku + bina/prop/doğa/yaratık/karakter/silah GLB'leri üretiliyor, her model ~10-25 dk. Çıktılar `client/public/models/ai/` + `manifest.json`. Henüz oyuna bağlanmadı (Antigravity'ye görev).

## Açık işler
1. Antigravity: üretilen AI GLB'leri (`bld_*`, `mon_*`, `chr_*`, `wpn_*`) sahneye bağla; `terrain.ts`/`sky.ts` entegrasyonu; yol dokusu gerilmesi.
2. `Nation.MONSTER` görseli: pve rig'de yaratık renk/model ayrımı (şu an yaratıklar Antigravity'nin model eşlemesiyle geliyor gibi).
3. Anti-cheat kalanlar: Y3 (Ollama istek sınırı), Y4 (bağlantı sınırı/kalp atışı), O6 (şema doğrulama), O7, O2/O3 (skill sınıf kısıtı, pot stoğu) -> yeni bulut/yerel görevi.
4. Lisans: `cloud/assets` CC0 kanıtı ikincil (npm paketi); ticari kullanım öncesi elle doğrula (`docs/ASSET_LICENSES.md`).
5. Ollama HUD'da "Model Bekleniyor" gösteriyor (model yüklenmemiş olabilir).
6. Hermes: Ollama ile çalışır halde (qwen2.5:7b, 64K); henüz iş atanmadı.
7. Bulut kredisi: 4 büyük oturum kullanıldı; kalan krediyi uygulamadan kontrol et.
