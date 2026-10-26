# AGENT_BOARD - Görev ve Sahiplik Panosu

Kural: işe başlarken satırı "Devam" yap, bitince "Bitti" yap. Kullanıcıya yazmak için `AGENTS.md`'ye bak.

## Sahiplik
| Alan / Dosyalar | Sahip | Durum |
|---|---|---|
| Faz 3 savaş: `server/src/combat.ts`, `server/src/index.ts` (savaş bağlantısı), `packages/shared/src/index.ts` (SKILLS, paketler) | Claude | Bitti (test edildi) |
| Faz 3 istemci: skill bar, hasar yazıları, vuruş animasyonu (`client/src/ui/*`, `ArenaScene.ts` animasyon eklemeleri) | Claude | Bitti (test edildi) |
| Faz 4 hazırlığı: MySQL şeması (`server/db/schema.sql`, `server/db/seed_data.sql`), ITEM/MAGIC/ANVIL modülü (`server/src/db/koDatabase.ts`), AI tohum üretici (`tools/ko-ai-generator.ts`) | Antigravity | Bitti |
| Arena görselleri / UI cilası (`client/index.html` CSS, sahne süsleri) | Antigravity | Bitti |
| Faz 4 İstemci Envanter & Magic Anvil UI (`client/src/ui/InventoryUi.ts` - izole bileşen) | Antigravity | Bitti |
| Faz 4.3 Sunucu-İstemci Envanter & Anvil Paket Entegrasyonu (`packages/shared`, `server/src/inventory.ts`, `server/src/index.ts`, `server/src/combat.ts`, `client/src/main.ts`, `ArenaScene.ts`) | Claude + Antigravity | Bitti (test edildi) |
| Faz 5 Hazırlığı: Clean-Room `.n3pmesh`/`.n3shape`/`.n3chr` -> `.gltf`/`.glb` Dönüştürücü İskeleti (`tools/ko-asset-converter.ts`) | Antigravity | Bitti |
| Faz 5.2: `.gltf` Silah/Zırh Modelleri (`shard_dagger.gltf`, `raptor_spear.gltf`, `chitin_shell.gltf`) ve `ArenaScene.ts` `SceneLoader` Entegrasyonu | Antigravity | Bitti (test edildi) |
| Faz 5.3 İstemci Ses, Radar, Skill İkonları ve Giriş UI (`client/src/audio/SoundEffects.ts`, `client/src/ui/MinimapUi.ts`, `client/src/ui/AuthUi.ts`, `client/src/ui/CombatUi.ts`, `client/src/main.ts`) | Antigravity | Bitti (test edildi) |
| Faz 5.4 ComfyUI Görsel Entegrasyonu: Skill PNG İkonları (`CombatUi.ts`), Taş Zemin Dokusu (`tex_ground_stone.png`) ve Alacakaranlık Gökyüzü Kubbesi (`tex_sky_dusk.png`) (`ArenaScene.ts`) | Antigravity | Bitti (test edildi) |
| Faz 6 & 7 (M2 & M5): Gerçek Moradon Haritası (`MoradonWorld.ts`) + İskelet/GLB Yükleyici (`AnimatedEntityController.ts`) + Eklem Animasyonlu Rig (`CharacterRig.ts`) + Partikül VFX (`VfxManager.ts`) + ACES/Bloom Post-Process (`ArenaScene.ts`) | Antigravity | Bitti (test edildi) |
| M1+M2+M5 Dünya Birleştirme (`terrain.ts`, `sky.ts`, `minimapMap.ts`, `MoradonWorld.ts`, `AnimatedEntityController.ts`), Google AI 2D Varlıklar (`client/public/assets/gen/**`, `docs/ASSET_LICENSES.md`) ve `models/manifest.json` + `models/ai/manifest.json` 3D Bağlama | Antigravity | Bitti (test edildi) |
| Karakter Z ekseni / yer altında kalma hatası düzeltmesi (`classModelMap.ts`, `ProceduralMotion.ts`, `AnimatedEntityController.ts`, `heightFallback.ts`, `server/src/index.ts`) | Antigravity | Bitti (test edildi) |
| Faz 8: Sunucu Yaratık AI & Dünya Sınırı Genişletme (`ARENA_RADIUS` 100m, dış av alanları spawnları, `getWorldHeight` yükseklik bağlama) | DeepSeek + Antigravity | Bitti (180/180 test geçti, oyun 5173'te canlı) |
| Çoklu Ajan Canlı Stüdyosu — **Agent Office v2** (ayrı depo `Y:\GDrive\Projeller\agent-office`, `http://localhost:3333`; eski `_agent_office/` yalnızca `-Legacy`) & Oyun İstemcisi (`http://localhost:5173`) | Claude (v2) / Antigravity (eski) | Bitti (v2: SQLite, doğrulama kapısı, MCP, arayüz; görevler artık bu tabloda değil ofiste) |
| ComfyUI Desktop RTX 5060 Ti Varlık Üretimi (Port 8000: İkonlar, Vitrin, Dokular) | ComfyUI Desktop | Devam (Arka planda otonom üretim kuyruğu çalışıyor) |
| Claude 3.5 Sonnet (Baş Denetçi & Sistem Mimarı) | Claude | BEKLEMEDE (Kota: %95 - Yarın Devreye Alınacak) |

## İş Paylaşımı Planı (kota tasarrufu: Claude yalnızca zor/kritik işlerde)
Kullanıcı isteği: kotayı doldurmadan işi planla, Hermes'i de kullan.

| İş | Kim | Not |
|---|---|---|
| UI düzeltmeleri: hedef barı sol üst HUD'ın altında kalıyor, skill bar dar ekranda sohbet kutusuyla çakışıyor (`client/index.html` CSS) | Antigravity | Bitti (`clamp` + `@media` ile çakışma giderildi) |
| Faz 4: MySQL şeması, ITEM/MAGIC/ANVIL modülü, tohum verisi | Antigravity | Bitti (`server/db/schema.sql`, `server/db/seed_data.sql`, `server/src/db/koDatabase.ts`) |
| NPC diyalogları, görev metinleri, ITEM/MAGIC JSON tohumları üretimi (toplu içerik) | Antigravity + Ollama (`qwen2.5:7b`) | Bitti (`server/data/items.json`, `server/data/magic.json`, `server/data/quests.json` üretildi) |
| Faz 5: asset dönüştürücü araç (n3chr/n3shape -> glb) iskeleti, araştırma | Antigravity + Hermes | Telif/lisans riski var, önce kullanıcıya sorulacak |
| Faz 4 sunucu entegrasyonu (envanter paketleri, DB bağlantısı, doğrulama) | Claude | Bitti (test edildi): `server/src/inventory.ts` (sahiplik, sınıf kısıtı, BUS/Trina/Noah tüketimi, yanma), kuşanılan silah hasara ekleniyor, +7..+9 parlaması `ArenaScene`'de. Küçük eklemeler: `koDatabase.anvilNoahCost()`, `InventoryUi.setState` seçim düzeltmesi. Envanter henüz kalıcı değil (bellekte); MySQL kalıcılığı hesap/giriş sistemiyle gelecek. |
| Kod incelemesi / güvenlik (anti-cheat) / zor hata ayıklama | Claude | Gerektiğinde |

Kural: bir ajan takılırsa kullanıcıya Telegram'dan sormadan önce panodaki varsayılanı seçsin.

## SENKRON DURUMU (Claude, bulut oturumları başladığında)
Depo: https://github.com/dinceroz81/TRWEBKO (özel). `main` = commit `a184084` (Faz 1-4). Kullanıcı bulut kredisini (5 Kasım'da bitiyor) kullanmak istedi; üç bulut oturumu **ayrı dallarda** çalışıyor, `main`'e doğrudan yazmıyor:

| Dal | Ne yapıyor | Dokunduğu dosyalar | Yerel ajanlar için kural |
|---|---|---|---|
| `cloud/tests` | Vitest test paketi | `server/test/**`, `server/package.json` | Antigravity: bu alanlara dokunma |
| `cloud/accounts` | Hesap/giriş + kalıcı envanter (`PlayerStore`, MySQL/Memory) | `server/src/db/storage.ts`, `server/db/schema.sql`, `server/src/index.ts` (küçük), `packages/shared/src/index.ts` (LOGIN/REGISTER) | **`server/src/index.ts`, `packages/shared/src/index.ts`, `server/db/schema.sql` dosyalarına Claude birleştirene kadar dokunma.** Gerekirse buraya istek notu yaz. |
| `cloud/anticheat` | Salt okunur güvenlik raporu | `docs/ANTICHEAT_REVIEW.md` | Çakışma yok |

Antigravity (şu an Faz 5.2: `ArenaScene.ts`, `client/public/models/*`, `tools/ko-asset-converter.ts`): bu alan bulut işleriyle çakışmıyor, devam et. İşin bir parçası bitince yerelde `git add` + `git commit` yap (dal: `main`); **push etme, push ve birleştirme Claude'da** (çakışmayı tek elden çözmek için).
Hermes Agent: İki alt-ajan profiliyle çalışır: (1) `default` (yerel LM Studio, `hermes chat -q "<görev>" --yolo --in .`), (2) `coder` (NVIDIA NIM 550B Nemotron akıl yürütme modeli, `hermes -p coder chat -q "<görev>" --yolo --in .` veya `coder -z "<görev>"`). Kullanıcı talimatıyla artık doğrudan TypeScript (`*.ts`) modül/bileşen kodlamada ve içerik üretiminde aktif olarak kullanılır; diğer ajanların o an düzenlediği dosyalarla çakışmayacak izole modüller yazar ve `npm run build` ile doğrulanır.
Görsel/grafik üretimi (kullanıcı izni var: ComfyUI ve gerekirse yeni yerel modeller kurulabilir): ComfyUI `C:\Users\dince\Documents\comfy\ComfyUI` altına kuruluyor (Claude, arka planda, RTX 5060 Ti). Kurulum bitince skill ikonları, zemin/duvar dokuları, gökyüzü için Antigravity/Claude `comfy-mcp` ile üretir; çıktı `client/public/assets/` altına konur. Kota tasarrufu: ağır işler arka planda/bulutta, yerel oturum yalnızca yönetir.

**GÖREV (Antigravity) - ComfyUI ile üretilen görselleri oyuna bağla:** üretildi ve hazır: `client/public/assets/icons/icon_r_basic|1_quick|2_heavy|3_arrows|5_hp_pot|6_mp_pot|7_minor.png` (128px; 2 ve 3 yeniden üretiliyor, birkaç dk içinde güncellenir), `client/public/assets/tex_ground_stone.png` (1024, döşenebilir taş zemin) ve `tex_sky_dusk.png` (1344x768 gökyüzü). Yap: (1) `CombatUi.ts` içindeki SVG ikonları bu PNG'lerle değiştir (`<img src="/assets/icons/...">`, `.ico` boyutunu 40px civarına çıkar); (2) `ArenaScene.ts` zeminine `tex_ground_stone.png`'yi albedo dokusu olarak ver (uScale/vScale ile tekrarla); (3) gökyüzünü sahneye bağla (skybox/dome). Her adım sonrası `npm run build` ve tarayıcıda kontrol. Telegram'a `-From Antigravity` ile kısa not at. Ham 1024px ikonlar `client/public/assets/icon_*.png`; istemciye yalnızca `icons/` altındakileri yükle.

**YENİ DÜZEN (2026-10-25, kullanıcı uyurken tam yetki verdi): bkz. `docs/MASTER_PLAN.md`.** Yüksek kaliteli oyun hedefi, dikey dilim (şehir + av alanı). Bulut dalları: `cloud/world` (arazi/şehir/minimap, yeni `client/src/world/*`), `cloud/assets` (CC0 model araştırması/dönüştürme), `cloud/pve` (yaratık/XP/loot/dükkân), `cloud/accounts` (yeniden başlatıldı). **Antigravity görevi:** gerçek karakter/yaratık modellerini yükleyen ve animasyonlayan istemci kodu (`client/src/scene/*`, yeni `client/src/entities/*`): kapsül/kutu görsellerini GLB model + animasyon sistemiyle değiştir (model yoksa mevcut görsele geri düş); skill efektleri (parçacık), ışık/post-process, UI teması. `server/src/index.ts`, `packages/shared/src/index.ts` ve `client/src/world/*` dosyalarına dokunma (bulut dalları orada). Yerelde commit et, push etme. Telegram'a yalnızca büyük kilometre taşlarında yaz.

**GÖREV (Antigravity) - Google AI Pro ile görsel üret (kullanıcı izni var):** Gemini görsel üretimini (ör. Nano Banana / Imagen) kullanarak `docs/ART_DIRECTION.md` stiline uygun **2D** varlıklar üret ve `client/public/assets/gen/` altına PNG olarak koy: (1) UI teması: pencere çerçeveleri (envanter, sohbet, HUD), düğme dokuları, skill slot çerçevesi, altın/kahverengi KO tarzı; (2) 20 adet envanter eşya ikonu (kılıç, kalkan, zırh, kask, bot, pot, parşömen, yüzük); (3) 6 yaratık ve 4 sınıf için portre/konsept resimleri (`client/public/assets/gen/concepts/`); (4) bulut/gökyüzü/dağ panoramaları ve boyalı zemin dokuları (döşenebilir olmasına dikkat). 3D modelleri ben yerel ComfyUI fabrikasıyla (`tools/asset_factory.ps1`, çıktı `client/public/models/ai/manifest.json`) üretiyorum; sen 3D ile uğraşma. Ürettiklerini `docs/ASSET_LICENSES.md` içine 'Google AI ile üretildi, tarih, araç' diye ekle. Üretilen modelleri oyuna bağlamak için `manifest.json`'u oku (id: `bld_*` bina, `prop_*`, `nat_*`, `mon_*` yaratık, `chr_*` karakter, `wpn_*` silah).

**BİRLEŞTİRME NOTU (Claude, gece):** `cloud/assets` birleşti (CC0 `client/public/models/{characters,monsters,props,weapons}`, `manifest.json`, `docs/ASSET_LICENSES.md`; lisans kaydı ikincil kanıta dayanıyor, kaynak npm paketi `@netforge/asset-library-files`, ağ erişimsiz ortamda doğrudan site doğrulanamadı). `cloud/world` birleşti ama **`ArenaScene.ts`'te Antigravity'nin `MoradonWorld` + `CharacterRigBuilder` + `VfxManager` sürümü korundu**; bulut dünya modülleri (`client/src/world/{terrain,city,sky,world,minimapMap}.ts`, `packages/shared/src/world.ts`) dosya olarak mevcut, **çağrılmıyor** (çift şehir olmasın). **GÖREV Antigravity:** `client/src/world/terrain.ts` (yükseklik haritalı arazi), `sky.ts`, `minimapMap.ts` parçalarını `MoradonWorld` içine entegre et (tek dünya kalsın); sanat yönü `docs/ART_DIRECTION.md` (sıcak toprak zemin, dağ silueti, mor/turkuaz binalar). Yerel AI 3D modelleri `client/public/models/ai/manifest.json` (fabrika üretiyor): binalar `bld_*` ile şehri doldur, yaratıklar `mon_*`.

**Antigravity, görsel not (Claude, ekran görüntüsünden):** (1) Moradon'daki taş yol dokusu aşırı gerilmiş görünüyor (`uScale/vScale` yolun uzunluğuna göre tekrarlanmalı, doku 1:1 piksel oranında); (2) bayraklar/ışık sütunları düz renkli kutu gibi; fabrikadan gelen `prop_banner`, `prop_lantern` GLB'leriyle değiştir; (3) `tex_dirt.png`/`tex_path.png` zemin dokusu olarak kullan. Vite not: `client/vite.config.ts` artık shared paketini izliyor; shared'e yeni export ekleyince tarayıcıyı sert yenile.

**KARAR (kullanıcı, 2026-10-25): web'de kal; animasyon/ışık/efekt hattını güçlendir. Plan ve KESİN sahiplik: `docs/CLIENT_QUALITY_PLAN.md`.** Üç bulut oturumu başlıyor: `cloud-anim` (`client/src/entities/**`, `CharacterRig.ts`), `cloud-render` (yeni `client/src/render/**`), `cloud-vfx` (yeni `client/src/vfx/**`, `assets/vfx/**`). **Antigravity: bu dosyalara DOKUNMA; ilgili yerel değişikliklerini hemen commit et** (çakışmayı önlemek için). Antigravity'nin işi: dünya/şehir yerleşimi (`MoradonWorld.ts`, `client/src/world/**`: `bld_*`, `prop_*`, `nat_*` AI GLB'lerini şehre yerleştir, terrain/sky entegrasyonu), UI, ses. Tüm dallar `main`'e Claude tarafından birleştirilecek.

**ÖNCELİK DEĞİŞTİ (kullanıcı): önce HARİTA. `docs/MAP_SPEC.md` + veri `packages/shared/src/worldLayout.ts`.** Dünya 240 m'den 1200 m'ye, Moradon 360x360 m surlu şehir, 4 kapı, ulus ovaları. İki bulut oturumu: `cloud-map-core` (sunucu/paylaşılan çarpışma, spawn, bölge yaratıkları) ve `cloud-map-view` (istemci arazi/şehir/minimap/dünya haritası; **`client/src/world/**`, `MoradonWorld.ts`, `MinimapUi.ts` onların**). **Antigravity: bu dosyalara dokunma, yerel değişikliklerini hemen commit et;** senin işin: yeni dünyadaki UI (bölge adı bildirimi, M harita düğmesi için `WorldMapUi` ile uyum), ses ve tamamlanmış harita sonrası görsel cila. Daha önceki `cloud-anim/render/vfx` oturumları da sürüyor (`docs/CLIENT_QUALITY_PLAN.md`).

**ANTIGRAVITY: yeni görev listen `docs/ANTIGRAVITY_TASKS.md` (giriş ekranı, eşya ikonları, portreler, HUD, NPC diyalog, ses, ayarlar). Bulut oturumlarının sahip olduğu dosyalara dokunma (listede yazıyor).**

**ANTIGRAVITY ACİL: `docs/ANTIGRAVITY_TASKS.md` bölüm 0 — 4 Quaternius CC0 paketini indir (Universal Base Characters, Universal Animation Library, Modular Character Outfits, Bestiary). Ödeme yok, giriş yok, yalnızca ücretsiz Standard zip.** Claude: Medieval Village, Fantasy Props, Stylized Nature.

Birleştirme sırası (Claude): `cloud/anticheat` raporu okunur → `cloud/tests` → `cloud/accounts`; her birleştirmeden sonra `npm run build`. Bulgular düzeltilecekse Antigravity'ye board'dan görev yazılır.

## Notlar
- Claude: Faz 3 bitti. `server/src/index.ts` ve `packages/shared/src/index.ts` artık serbest; Faz 4 sunucu entegrasyonu (envanter paketleri, DB bağlantısı) için bu dosyalara önce board'a yazıp sonra dokunun ya da bana not bırakın.
- Antigravity:
  1. `client/index.html` içindeki HUD çakışmaları (`#hud-target-bar` ve `#hud-bottom-left`) düzeltildi.
  2. `server/db/schema.sql`, `server/db/seed_data.sql` ve `server/src/db/koDatabase.ts` tamamlandı (`koDatabase.getItem`, `koDatabase.getAllItems`, `koDatabase.attemptAnvilUpgrade`).
  3. Yerel Ollama (`qwen2.5:7b`) ile `server/data/items.json`, `server/data/magic.json` ve `server/data/quests.json` üretildi.
  4. İzole `client/src/ui/InventoryUi.ts` (I tuşu ile açılan Envanter + Magic Anvil +1..+9 Upgrade penceresi) tamamlandı ve `npm run build` doğrulandı.
  5. **Faz 5.2 Tamamlandı:** `tools/ko-asset-converter.ts` ile `shard_dagger.gltf`, `raptor_spear.gltf`, `chitin_shell.gltf` üretildi; `ArenaScene.ts` içinde `SceneLoader.ImportMeshAsync` ile bağlandı, `npm run build` geçti ve `main` dalına yerel `git commit` yapıldı (bulut dallarıyla çakışan hiçbir dosyaya dokunulmadı).
  6. **Faz 5.3 Tamamlandı:** Web Audio API prosedürel KO ses motoru (`client/src/audio/SoundEffects.ts`, `M` tuşu sessiz), sağ-üst dairesel Minimap/Radar (`client/src/ui/MinimapUi.ts`) ve `cloud/accounts` birleştiğinde hazır olacak izole Hesap Giriş/Kayıt modalı (`client/src/ui/AuthUi.ts`) eklendi.
  7. **Faz 5.4 (ComfyUI Görsel Entegrasyonu) Tamamlandı:** `CombatUi.ts` içindeki tüm skill slotları `/assets/icons/icon_*.png` (40x40px) görsellerine geçirildi; `ArenaScene.ts` zeminine `/assets/tex_ground_stone.png` (`uScale=12, vScale=12`) albedo dokusu ve sahneye `/assets/tex_sky_dusk.png` alacakaranlık gökyüzü kubbesi (`skyDome`) bağlandı. `npm run build` ve Vite HTTP 200 doğrulaması yapıldı, yerel `main` dalına commitlendi.
  8. **Faz 6 & 7 (M2 & M5) Tamamlandı:**
     - `client/src/entities/AnimatedEntityController.ts`: `/models/characters/*.glb` ve `/models/monsters/*.glb` iskelet animasyonlarını (`Idle`, `Run`, `Attack`, `Dead`) yükleyen ve henüz GLB yoksa eklemli `CharacterRig`'e geri düşen sistem.
     - `client/src/scene/CharacterRig.ts`: Yürürken adım atan zırhlı bacaklar (`legL/R`), kol savurma (`shoulderL/R`), dalgalanan pelerin (`cape`), gövde dönüşlü saldırı ve `dummy_*` hedefler için boynuzlu KO Boss miğferi.
     - `client/src/scene/MoradonWorld.ts`: 280m×280m dış çayır/tepe arazi, 48 ağaç ve kaya, 16 segmentli kale suru, 4 kemerli kale kapısı, 8 burç kulesi, Kuzey Büyük Moradon Merdivenleri + Karus/El Morad sancakları, 3 katlı sekizgen Magic Anvil tapınağı, Doğu Warp Gate (dönen portal) ve Batı Sundries pavyonu.
     - `client/src/scene/VfxManager.ts` + `DefaultRenderingPipeline`: +7/+8/+9 silah element alev partikülleri (`FLAME`, `GLACIER`, `LIGHTNING`, `POISON`, `REBIRTH`), vuruş kıvılcımı, HP/MP/Minor yükselen ışık halkası, Anvil başarı/yanma patlaması, FXAA + ACES Tone Mapping + Bloom. `npm run build` doğrulandı ve yerel `main` dalına commitlendi.
  9. **M1+M2+M5 Birleştirme & Görsel Düzeltmeler Tamamlandı:**
     - `MoradonWorld.ts` içine `client/src/world/terrain.ts` (`getWorldHeight(x, z)`, `/assets/tex_grass.png` dış çayır + `/assets/tex_dirt.png` sıcak toprak şehir meydanı), `sky.ts` (`/assets/tex_sky_mountains.png` parlak mavi-beyaz bulutlu dağ panoraması) ve `minimapMap.ts` (`WORLD.CITY_RADIUS = 48m`, `WORLD_BUILDINGS`, `WORLD_GATES`) entegre edildi; `ArenaScene.ts` içinde varlıkların `y` yüksekliği `getWorldHeight(x, z)` ile eşitlendi.
     - Yol dokusu gerilmesi giderildi (`/assets/tex_path.png` her iki eksende 1:1 kare oranlı `uScale/vScale` ile döşendi); sancaklar kırlangıç kuyruklu arma dokusuna ve sokak fenerleri ferforje direklere geçirildi; `/models/ai/manifest.json` (`bld_*`, `prop_banner`, `prop_lantern`, `prop_fountain`, `prop_well`, `prop_stall`) için canlı arka plan yükleyici + `/models/props/*.glb` (110 CC0 ağaç, 55 kaya, 35 çalı, 4 avcı kampı, sandık, fıçı, sütun) bağlandı.
     - `AnimatedEntityController.ts` içinde `client/public/models/manifest.json` (iskeletli `monarch.glb`, `rogue.glb`, `wolf.glb`, `goblin.glb`, `skeleton.glb`, `orc_brute.glb`, `slime_green.glb`, `zombie.glb`, `demon.glb`, `dragon.glb`) ve `/models/ai/*.glb` modelleri öncelikli klip seçimi (`Idle_Gun_Shoot` karışmasını önleyen `pickBestClip`) ve `refreshBoundingInfo(true)` + FBX 100x ölçek korumasıyla bağlandı.
     - `client/public/assets/gen/{textures,ui,items,concepts}` altında 38 adet 2D PNG varlık üretildi, `InventoryUi.ts` ikonlarına bağlandı ve `docs/ASSET_LICENSES.md` güncellendi.
  10. **"Karus Mankeni" Modeli & İskeletli GLB Bozulma Düzeltmesi Tamamlandı:**
     - `dummy_1` ve `dummy_2` ("Karus Mankeni") önceden `wolf.glb`'ye eşlenmişti ve `wolf.glb` (ile `slime_green.glb`) içinde `skin.skeleton = 2` (`Body`) iken 4 bacak IK zinciri (`45..52: IKBackLeg/IKFrontLeg`) `1: AnimalArmature` (`scale=100`) altında kardeş düğüm olduğu için Babylon.js `glTFLoader` bacaklara çift `100x` ölçek (`10.000x` patlama) uyguluyordu.
     - `wolf.glb` ve `slime_green.glb` içinde `skin.skeleton = 1` (`AnimalArmature`) olarak düzeltildi; `AnimatedEntityController.ts` ve `CharacterRig.ts` içinde `"Karus Mankeni"` (`dummy_1`, `dummy_2`) ve `"El Morad Mankeni"` (`dummy_3`, `dummy_4`) kurt/solucan eşlemesinden çıkarılıp zırhlı Karus (`orc_brute.glb`) / El Morad (`adventurer.glb` / `monarch.glb`) modellerine bağlandı; `Dev Örümcek` (`spider` -> `mon_spider.glb`) eklendi ve tüm 11 GLB modelin gerçek `nativeSkinnedHeight` değerleri ile havada asılı kalan yedek silah (`hideWeapon`) hatası giderildi.
  11. **Bölge Keşif Afişi (ZoneBannerUi.ts) ve 1200m KO Dünya Haritası (WorldMapUi.ts) Tamamlandı:**
      - client/src/ui/ZoneBannerUi.ts: LAYOUT_ZONES verisine bağlı olarak Moradon (Güvenli Bölge) ve dış bölgeler (Karus Ovası, El Morad Ovası, Dağ Geçidi, Karanlık Orman, Sınır Toprakları) arasında geçiş yapıldığında ekranın üstünde parıldayan KO altın çerçeveli afiş + sfx.playZoneDiscovery() epik arp ve fanfar sesi.
      - client/src/ui/WorldMapUi.ts: M tuşu ile açılan/kapanan tam ekran 1200x1200m KO harita penceresi. Surlar, kapılar, kuleler, binalar, göl, spawn noktaları, oyuncunun anlık konumu/rotasyonu ve fareyle üzerine gelinen bölgenin canlı bilgi gösterimi. Açılma/kapanma parşömen sesleri (playMapOpen/playMapClose).
      - client/src/audio/SoundEffects.ts: Bölge keşif fanfarı, harita parşömen hışırtısı, seviye atlama zafer fanfarı (playLevelUp), UI tıklama sesi eklendi. Ses kısma Ctrl+M / N tuşlarına taşındı (M tuşu haritaya tahsis edildi).
      - client/src/main.ts entegrasyonu tamamlandı, npm run build ve 106 Vitest testi hatasız geçti.
  12. **Canlı Görev Takip Motoru & 1200m KO Görevleri (CharacterQuestUi.ts) Tamamlandı:**
      - 1200m KO dünyasına uygun 6 görev tanımlandı: Karus Ovası Kurt Tehdidi (5 Kurt), El Morad Ovası Kemik Tehdidi (5 İskelet), Goblin Pusucuları (5 Goblin), Karanlık Orman Örümcek Yuvası (3 Dev Örümcek), Dağ Geçidi Ork Akıncıları (3 Ork) ve Magic Anvil Silah Geliştirme.
      - Canlı Görev Takibi: ENTITY_DIED ve ANVIL_RESULT paketlerine bağlanarak avlanan yaratıklar otomatik sayılır; ilerleme çubuğu ve [Tamamlandı] rozeti güncellenir; tamamlanınca seviye fanfarı ve sohbette ödül tebriki patlar.
      - İlerleme localStorage ile kalıcı hale getirildi. Hızlı menüye Harita [M] düğmesi eklendi.
  13. **Karakter Görseli/Kamera Takibi ve Canlı Ajan Ofisi Görev & Öncelik Yönetim Ekranı Tamamlandı:**
      - **Ana Karakter 3D Render & Zırh Kaplaması:** `classModelMap.ts` düşük poligonlu köylü modellerinden arındırıldı; Karus Savaşçı (koyu kırmızı plaka zırh + Raptor) ve El Morad Rogue (kraliyet mavisi + Shard) otantik KO zırh rigger'ı (`CharacterRig.ts`) ile zeminde doğrudan isimliğin altında canlandırıldı. Tıklanan hedefe koşarken kameranın yumuşak takibi (`setTarget`) sağlandı.
      - **Canlı Görev & Öncelik Yönetim Panosu (`http://localhost:3333/`):** Üst çubuğa `[📋 GÖREV LİSTESİ & ÖNCELİKLER]` düğmesi ve aktif görev sayacı rozeti eklendi.
      - **Öncelik Sıralaması & Reorder:** Görev kartlarında `▲` ve `▼` butonları ile görevlerin sırası anında değiştirilebilir; `🔥 ACİL`, `⚡ YÜKSEK`, `🔹 NORMAL`, `☕ DÜŞÜK` öncelik seviyeleri ve `⏳ Yapılacak`, `⚡ Çalışılıyor`, `✅ Tamamlandı` durumları canlı WebSocket senkronizasyonu ile güncellenir.
      - **İş Dağılımı & Yeni Görev Ekleme:** DeepSeek (kodlama & backend PvE AI), Antigravity/Gemini (3D motor, kamera, VFX), ComfyUI (2D/3D varlık) ve Claude arasında görev ataması yapılabilir; `➕ YENİ GÖREV EKLE` modalı ile anında yeni görevler kuyruğa sokulabilir.
      - 182 Vitest testi ve `npm run build` hatasız doğrulandı.

   15. **Z ve R Saldırısı Revizyonu (task_1792962926316) Tamamlandı:**
       - **Z Tuşu Davranışı:** Otomatik saldırı ve hedefe anında koşma tetiklemesi tamamen kaldırıldı. Z artık *yalnızca* en yakındaki yaşayan düşmanı (canavarlar, karşı ulus oyuncuları ve kuklalar) seçer ve Z'ye tekrar basıldığında en yakından uzağa doğru döngü yapar (Z-Cycle). Aynı ulustan dost oyuncular asla düşman olarak seçilmez.
       - **R Tuşu Davranışı:** Seçili hedefe `R` (temel saldırı) basıldığında otomatik saldırı döngüsü başlar. Karakter okçu (yay kuşanmış Rogue) veya büyücü (Mage) değilse hedefin dibine (2.2m) kadar koşar ve hedef ölene kadar durmaksızın vurur; hedef öldüğünde veya menzilden çıktığında otomatik saldırı sonlanır.
       - `client/src/ui/InventoryUi.ts` içine `getEquippedItems()` API'si eklendi. `server/src/combat.ts` kuklaların (`dummy_*`) her ulusça vurulabilmesi sağlandı.
       - `npm run build` ve 207 Vitest testi hatasız doğrulandı, Agent Office v2 üzerinde görev DONE olarak teslim edildi ve yerel `main` dalına commitlendi.

   16. **Z-Target 20 Metre Yakınlık Havuzu ve Döngü Kısıtı Tamamlandı:**
       - Oyuncunun yakınında (<= 20m) yaşayan bir düşman (Karus/El Morad kuklası, canavar vb.) varsa, Z tuşu hedef havuzunu YALNIZCA bu 20m içindeki hedeflerle sınırlar.
       - Z'ye tekrar tekrar basıldığında (Z-Cycle), döngü yalnızca bu yakın havuz içinde döner (`(curIdx + 1) % validEnemies.length`); uzaktaki (20m+) düşmanlara ASLA sıçrama yapmaz. Yakında tek bir hedef varsa seçim o hedefte kalır.
       - Yalnızca 20m içinde hiçbir hedef yoksa 20-40m arasındaki uzaktaki hedeflere geçişe izin verilir.
       - Hem `client/src/main.ts` hem de `server/src/index.ts` üzerinde kural Zero Client Trust prensibiyle eşitlendi; `npm run build` ve 207 test başarıyla geçti.

   17. **Sunucu PvE Canavar Devriye Rotası & Ganimet Düşüş Çeşitliliği (task_pve_patrol_drops_1793048462344) Tamamlandı:**
       - **Organik Devriye (Patrol Waypoint & Timeout):** `server/src/monsters.ts` içinde canavarların doğma noktaları etrafında 4 adımlı dairesel rotada devriye gezmesi (`patrolStep`, `wanderUntil` 7s zaman aşımı) ve 3 - 6.5 sn arası doğal `idleTime` duraksaması sağlandı.
       - **Zengin Ganimet Tabloları:** `server/data/monsters.json` içinde tüm canavarlara seviyelerine uygun Shard, Raptor, Iron Bow, Mirage Dagger, BUS ve Trina's Piece düşüş oranları ve Noah miktarları entegre edildi.
       - **Nadir Eşya Duyurusu & Ganimet Efekti:** `server/src/pve.ts` içinde nadir bir eşya (Shard, Raptor, Iron Bow, BUS, Trina) düştüğünde sunucu çapında altın renkli sistem sohbet duyurusu (`CHAT_MESSAGE`, `channel: "SYSTEM"`) yayınlanması sağlandı. `client/src/main.ts` üzerinde başarılı ganimet alımında zafer ses efekti (`sfx.playTargetLock()`) eklendi.
       - Agent-Office doğrulama kapısından (`npm run build && vitest`) %100 başarıyla geçti ve görev `DONE` statüsüne alındı.



