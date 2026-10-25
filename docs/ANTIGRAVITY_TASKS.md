# Antigravity Görev Listesi (2026-10-25)

Önce `AGENTS.md`, `AGENT_BOARD.md`, `docs/CLIENT_QUALITY_PLAN.md` ve `docs/MAP_SPEC.md` oku. Bulutta 6 oturum çalışıyor; **dokunma:**
`client/src/entities/**`, `client/src/render/**`, `client/src/vfx/**`, `client/src/world/**`, `client/src/scene/MoradonWorld.ts`, `client/src/scene/CharacterRig.ts`, `client/src/ui/MinimapUi.ts`, `server/**`, `packages/shared/**` (bunlar `cloud-anim/render/vfx/map-core/map-view/harden`'in). Sen `client/src/ui/**`, `client/src/audio/**`, `client/public/assets/gen/**` ve `client/index.html` (UI stilleri) alanındasın. Her adımdan sonra `npm run build`, yerelde commit et (push etme).

Not: [M] dünya haritası arayüzü ve bölge afişi sende hazır (67225cc). `cloud-map-view` kendi `WorldMapUi.ts`'ini yazıyor; birleştirmede Claude çakışmayı çözecek. Sen o alana yeni özellik ekleme.

## Sıra (öncelik)
1. **Giriş / kayıt ekranı:** `client/src/ui/AuthPanel.ts` (hesap katmanından geldi, `LOGIN`/`REGISTER` paketleri `NetworkClient`'ta) giriş akışını `main.ts`'e bağla: açılışta tam ekran KO tarzı giriş (arka plan boyalı görsel, kullanıcı adı + parola, "Misafir olarak oyna" düğmesi), hata mesajları, başarılı girişte oyun sahnesine geçiş. Parola kutusu `type=password`, parola hiçbir yere yazdırılmasın/loglanmasın. Arka plan ve logo için Gemini ile görsel üret (`assets/gen/ui/login_bg.png`, `logo.png`).
2. **Eşya ikonları:** Envanter, dükkân ve ganimet arayüzlerinde (`InventoryUi.ts`, `ShopUi.ts`, `LootUi.ts`) her eşya için ikon göster (`koDatabase`'deki eşya türleri: kılıç/yay/hançer/Raptor/kalkan/pot/parşömen/yüzük...). Eksik ikonları Gemini ile üret (toplam ~40, 128 px, şeffaf veya koyu zemin, KO boyalı stil: `docs/ART_DIRECTION.md`), `assets/gen/icons/` altına; id -> dosya eşlemesini tek bir `itemIcons.ts` tablosunda tut. +7/+8/+9 eşyalar için ikon kenar parlaması (CSS).
3. **Sınıf ve yaratık portreleri:** Karakter penceresi [U] ve hedef çubuğunda sınıf/yaratık portresi (Gemini ile 4 sınıf + 8 yaratık, `assets/gen/portraits/`).
4. **HUD cilası:** 1-8 tuşlu yetenek çubuğu (spec: 1-8; şu an 1-3 ve 5-7), bekleme süresi süpürme animasyonu, sürükle-bırak yerleşim (isteğe bağlı), hedef çubuğunda yaratık seviyesi/renk (kırmızı/sarı/yeşil kolaylık), sohbet sekmeleri (Genel/Sistem/NPC), buff/debuff simgeleri için yer tutucu, bölge adı ve seviye aralığı (bölge keşif afişi zaten var).
5. **NPC diyalog penceresi:** Demirci/Han/Tapınak NPC'leri için portreli, KO tarzı diyalog penceresi; yerel LLM yanıtları (`AI_NPC_REPLY`) daktilo efektiyle; seçenek düğmeleri (Satın al, Anvil, Görev). Sunucu protokolüne dokunma, yalnızca mevcut paketleri kullan.
6. **Ses:** `client/src/audio/` içinde prosedürel Web Audio ile: kılıç savurma/isabet/kritik, skill sesleri, pot içme, seviye atlama (var), yürüme adımları (zemine göre), şehir/dış dünya ortam sesi (rüzgâr, kuş, kalabalık uğultusu), UI tıklaması; ana ses/efekt/ortam ayar kaydırıcıları, `N` tuşu zaten aç/kapat. Telif sorunu yaratacak harici ses dosyası ekleme.
7. **Ayarlar menüsü:** Kalite (Düşük/Orta/Yüksek/Otomatik: `render/Quality.ts`'in `setQuality` API'sini çağır, dosyasına dokunma), ses, kamera hassasiyeti, tuş atamaları.

## Kurallar
- Zero Client Trust: istemci yalnızca niyet gönderir.
- Ürettiğin görselleri `docs/ASSET_LICENSES.md`'ye "Google AI ile üretildi, tarih, araç" diye ekle.
- Telegram sessiz modda (`tools/.notify_muted`), bildirim gönderme; ilerlemeyi `AGENT_BOARD.md`'ye yaz.
