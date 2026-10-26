# PROJE: Modern Web Tabanlı Knight Online (Clean-Room Remake)

> **ORTAK AJAN BELGESİ (Antigravity IDE & Claude Code Single Source of Truth)**
> Bu dosya hem **Antigravity** hem de **Claude Code** tarafından okunan ve her adımda güncellenen ortak proje hafızasıdır. Projede herhangi bir değişiklik yapan ajan, yaptığı işlemleri ve bir sonraki adımı **Bölüm 6 (İlerleme Durumu ve Görev Listesi)** ve **Bölüm 7 (Mimari ve Dosya Haritası)** altında güncellemekle yükümlüdür.

---

## 1. Proje Vizyonu ve Amacı
Klasik Knight Online (1299/1453 dönemi) oyun mekaniklerini, kombo hissiyatını (R-Skill iptalleri, Minor/Pot hızı, Z-Target) ve veritabanı mantığını birebir koruyarak; yüksek grafikli, tarayıcı üzerinden çalışan (WebGL2/WebGPU) ve %100 sunucu yetkili (Server-Authoritative) güvenli bir MMORPG olarak yeniden inşa etmek.

## 2. Teknoloji Yığını (Tech Stack)
- **Monorepo Yapısı:** `npm workspaces` (`packages/shared`, `server`, `client`, `tools`).
- **Client (Grafik Motoru):** Babylon.js v7 (TypeScript + Vite) - PBR materyaller, Glow/Parlama (+8/+9 item efektleri), İskelet animasyonları.
- **UI (Arayüz):** HTML5 / CSS3 (Canvas üzerinde DOM katmanı olarak klasik KO HP/MP bar, Skill Bar, Target Bar ve Inventory).
- **Server (Backend):** Node.js (TypeScript + `tsx`) + saf WebSockets (`ws`) — 20 Hz (`50ms`) deterministik sunucu döngüsü.
- **Yerel Yapay Zeka (Local AI):** **Ollama (`qwen2.5:7b`)** — NVIDIA GeForce RTX 5060 Ti (16 GB VRAM) üzerinde çalışır (`http://127.0.0.1:11434`). Yalnızca KO `ITEM`/`MAGIC` tablo verisi üretimi ve ofis ajanı için kullanılır; oyunda yapay zeka sohbeti yoktur (oyun içi sohbet yalnızca oyuncular arasındadır).
- **Veritabanı:** MySQL (Klasik KO tablo mantığına uygun: `ITEM`, `MAGIC`, `USERDATA`, `K_NPCPOS` modernleştirilmiş şemaları - Faz 4'te bağlanacak).
- **3D Model Formatı:** `.glb` / `.glTF` (İlk 4 fazda prosedürel/test modelleri, Faz 5'te eski `.n3chr`, `.n3shape` modellerinin dönüştürülmüş halleri).

## 3. Kesin Güvenlik Kuralları (Anti-Cheat Mimarisi)
- **Asla İstemciye Güvenme (Zero Client Trust):** İstemci (Client) sadece girdi (Input) gönderir (Örn: `{ type: "MOVE_INPUT", targetX, targetZ, seq }`, `{ type: "CAST_SKILL", skillId: 108505, targetId: "player_2" }`).
- **Sunucu Doğrulaması:** Mesafe kontrolü (Range check), Skill bekleme süresi (Cooldown), Mana/HP kontrolü, yürüme hızı (Speedhack engeli) ve Hasar (AP/AC) hesaplamalarının tamamı sunucuda yapılır.
- **TBL Hilesi Engeli:** Oyun verileri (Skill cooldownları, silah menzilleri) istemcide sadece görsel (UI) amaçlı tutulur; asıl doğrulama sunucu belleğindeki tablolardan yapılır.

## 4. Temel Oyun Mekanikleri
- **Kontroller:** W,A,S,D ve Mouse Point-and-Click hareket. 'Z' tuşu ile en yakın düşmanı seçme (Target). 1-8 tuşları ile Skill Bar kullanımı.
- **Kombo Sistemi:** 'R' (Basic Attack) ve Skill animasyonlarının birbirini kesme (Animation Canceling) süreleri klasik KO milisaniyelerine sadık kalacak.

## 5. Çalışma Metodolojisi (Adım Adım İlerleme)
Kullanıcı ile **adım adım, soru-cevap ve modüler** şekilde ilerlenecektir. Tek seferde devasa kod blokları yazmak yerine her aşama test edilerek bir sonraki adıma geçilecektir:
- **Faz 1 (TAMAMLANDI ✅):** Monorepo proje iskeletinin (`packages/shared`, `client` ve `server` klasörleri) kurulması, Babylon.js sahnesinin (Arena zemini, ışıklandırma, kamera), temel WebSocket bağlantısının ve yerel Ollama (`qwen2.5:7b`) entegrasyonunun ayağa kaldırılması.
- **Faz 2 (TAMAMLANDI ✅):** Karakter kontrolü (WASD + Mouse Click), Z-Target mekaniği, üst orta Target HP Bar, baş üstü Nameplate'ler, test için karşı ırk Dummy/Bot hedefleri ve çok oyunculu (Multiplayer) pozisyon senkronizasyonu.
- **Faz 3 (TAMAMLANDI ✅):** Sunucu tabanlı Savaş/Kombo sistemi (HP/MP bar, 1-8 Skill Bar, R-Skill kombosu, Minor/Pot sistemi ve üstten çıkan Damage/Hasar yazıları).
- **Faz 4 (TAMAMLANDI ✅):** Veritabanı entegrasyonu (MySQL şeması + bellek içi otoriter tablolar), Envanter/Item sistemi (`I` tuşu), Magic Anvil (+1..+9 BUS/Trina Upgrade) ve +7/+8/+9 item parlama (Glow/Shader) efektleri.
- **Faz 5 (SIRADAKİ 🎯):** Orijinal KO varlıklarının (Asset/Model/Harita: `.n3shape`, `.n3chr`, `.dxt` -> `.glb`) dönüştürülüp sahneye aktarılması.

---

## 6. İlerleme Durumu ve Görev Listesi (Canlı Takip)

### ✅ Faz 1: Monorepo, Arena Sahnesi, WebSocket ve Yerel AI (Tamamlandı - 24.10.2026)
- [x] Root `package.json` (`npm workspaces`) ve `tsconfig.base.json` oluşturuldu.
- [x] `@trwebko/shared` paketi altında `ClientPacket`, `ServerPacket`, `PlayerPublicState`, `Nation` (Karus / El Morad) ve `CharacterClass` protokol tipleri tanımlandı.
- [x] `@trwebko/server` altında `ws://localhost:8080` üzerinde çalışan 20 Hz deterministik sunucu döngüsü, Zero-Client-Trust `MOVE_INPUT` doğrulaması (hız + arena yarıçapı sınırı) ve RTT Ping/Pong sistemi yazıldı.
- [x] `@trwebko/client` altında Babylon.js Moradon Duel Arena (PBR taş zemin, iç/dış düello halkaları, 8 meşaleli sütun, gölge haritası, Magic Anvil anıtı, +8/+9 `GlowLayer` ve klasik KO sağ-tık `ArcRotateCamera`) kuruldu.
- [x] Google Drive sanal sürücüsü (`Y:\GDrive`) üzerinde Vite `EPERM: realpath` hatasını önlemek için `client/vite.config.ts` içine `resolve: { preserveSymlinks: true }` eklendi.
- [x] Bilgisayara **Ollama v0.40.10** kuruldu, **RTX 5060 Ti (16 GB VRAM)** üzerinde `qwen2.5:7b` modeli indirildi ve `OllamaService.ts` + `tools/ko-ai-generator.ts` ile oyun içi NPC sohbeti (Demirci Heppa) ve `ITEM` JSON üretimi doğrulandı (oyun içi NPC sohbeti sonradan kaldırıldı).

### ✅ Faz 2: WASD + Mouse Hareket, Z-Target ve Multiplayer Senkronizasyon (Tamamlandı - 24.10.2026)
- [x] **2.1 Girdi Sistemi (WASD + Mouse Click):**
  - `W, A, S, D` tuşları ile kamera bakış açısına (`arena.getCameraForward()`) göre yön vektörü hesaplanması ve sunucuya `MOVE_DIR` gönderilmesi.
  - Sunucuda girdi hız sınırı (`MAX_INPUT_PER_SEC: 30`) ve yön vektörü normalizasyonu.
  - `WASD` basıldığı anda aktif Mouse Click hedefinin ve yeşil zemin işaretçisinin (`hideMoveMarker()`) iptal edilmesi.
- [x] **2.2 Karşı Irk Test Botları / Kuklaları (Server-Side Entities):**
  - Sunucu tarafında Arena içine 4 adet hedef kuklası (`dummy_1`, `dummy_2` Karus Mankeni; `dummy_3`, `dummy_4` El Morad Mankeni) eklendi.
- [x] **2.3 Z-Target ve Mouse Tık ile Hedef Seçimi:**
  - `Z` tuşuna basıldığında (`SELECT_TARGET: NEAREST`) oyuncuya en yakın karşı ırk varlığının seçilmesi (tekrar basıldığında sıradaki düşmana geçiş) veya doğrudan fare ile karaktere sol tıklama (`SELECT_TARGET: DIRECT`).
  - Seçilen hedefin ayağının altında kırmızı hedef çemberi (`targetRing`) oluşturulması.
  - Ekranın üst ortasında klasik KO **Target Bar** (`#hud-target-bar`: Hedef İsmi, Irk Rozeti ve HP Barı) gösterilmesi; `ESC` tuşu ile hedefin bırakılması (`SELECT_TARGET: CLEAR`).
- [x] **2.4 Karakter Başlıkları (Nameplate):**
  - Her karakterin/botun baş üstü 3D koordinatının 2D ekrana izdüşürülmesi (`#nameplates-layer`) ve ırk renginde (Karus: Kırmızı/Turuncu, El Morad: Mavi, Seçili Hedef: Altın Sarısı) gösterilmesi.

### ✅ Faz 3: Sunucu Tabanlı Savaş, Kombo (R-Skill) ve Minor/Pot Sistemi (Tamamlandı - 24.10.2026)
- [x] **3.1 Sunucu Yetkili Skill & Basic Attack (`R`) Tablosu (`@trwebko/shared` & `server/src/combat.ts`):**
  - Klasik KO kombo zamanlamalarına uygun `R` (Temel Saldırı) ve Skill Bar tanımları (`SKILLS`), R-Skill animasyon kesme (`cancelAtMs`), kombo sayacı (`COMBO_MAX_STACK`), menzil, cooldown ve MP doğrulaması.
- [x] **3.2 Klasik KO Alt Orta Skill Bar UI & Kısayol Tuşları (`client/src/ui/CombatUi.ts`):**
  - Alt ortada Skill Bar, cooldown animasyonu, kombo rozeti (`KOMBO x2..x6`) ve reddedilen aksiyon uyarısı (`ACTION_DENIED`).
- [x] **3.3 Yüzen Hasar / İyileşme Yazıları ve Vuruş Animasyonu:**
  - `DAMAGE`, `HEAL`, `ENTITY_DIED`, `ENTITY_RESPAWN` paketleri, yükselen hasar/şifa rakamları ve 5 saniyede otomatik yeniden doğma.

### ✅ Faz 4: Veritabanı Şeması, Envanter, Magic Anvil (+1..+9) ve Parlama Efektleri (Tamamlandı - 24.10.2026)
- [x] **4.1 MySQL Şeması & Otoriter Bellek Tablosu (`Antigravity`):**
  - `server/db/schema.sql` (`ITEM`, `ITEM_UPGRADE`, `MAGIC`, `MAGIC_TYPE1`, `MAGIC_TYPE3`, `USERDATA`, `K_NPCPOS`) ve `server/db/seed_data.sql` hazırlandı.
  - `server/src/db/koDatabase.ts` içinde Shard/Raptor/Iron Bow/Mirage Dagger (+1..+9) tabloları ve sunucu yetkili `attemptAnvilUpgrade(itemNum, useTrina)` Magic Anvil motoru yazıldı.
  - Yerel Ollama (`qwen2.5:7b`) ile `server/data/items.json`, `server/data/magic.json` ve `server/data/quests.json` üretildi.
- [x] **4.2 İstemci Envanter & Magic Anvil Penceresi (`Antigravity`):**
  - `client/src/ui/InventoryUi.ts` (`I` tuşu ile açılan Envanter, Silah Kuşanma ve Magic Anvil +1..+9 BUS/Trina basma arayüzü) hazırlandı.
- [x] **4.3 Sunucu-İstemci Envanter & Anvil Paket Entegrasyonu (`Claude`):**
  - `server/src/inventory.ts` ile `REQUEST_INVENTORY`, `EQUIP_ITEM` ve `UPGRADE_ITEM` paketleri, kuşanılan silahın AP'sini savaşa yansıtma, +8/+9 sunucu duyurusu ve `ArenaScene.ts` içinde 3D silah parlama (`POISON`, `FLAME`, `GLACIER`, `LIGHTNING`, `REBIRTH`) değişimi bağlandı.

### ✅ Faz 5: Orijinal KO Varlıklarının (`.n3shape` / `.n3chr` / `.dxt` -> `.gltf`/`.glb`) Dönüştürülmesi ve Yüklenmesi (Tamamlandı - 24.10.2026)
- [x] **5.1 Dönüştürücü İskeleti ve Clean-Room glTF Model Üreticisi (`tools/ko-asset-converter.ts`):**
  - `.n3pmesh` ikili (binary) geometrilerini standart glTF 2.0 formatına dönüştüren araç ve `client/public/models/` altında `shard_dagger.gltf` (çift çatallı Shard hançer), `raptor_spear.gltf` (hilal kanatlı Raptor mızrak) ve `chitin_shell.gltf` (kanatlı omuzluklu ve sorguçlu Chitin Shell şövalye zırhı) modelleri üretildi.
- [x] **5.2 Babylon.js `.gltf` Model Yükleyici (`client/src/scene/ArenaScene.ts`):**
  - `@babylonjs/loaders/glTF` ve `SceneLoader.ImportMeshAsync` ile her karakter için `chitin_shell.gltf` zırhı, Rogue için çift el `shard_dagger.gltf`, Warrior için `raptor_spear.gltf` sahneye bağlandı; +7/+8/+9 silah parlama (`GlowLayer`) materyalleri ve gölgeler doğrudan `.gltf` modelleri üzerinde çalışıyor.
- [x] **5.3 İstemci Ses Motoru, Minimap/Radar ve Hesap Giriş UI (`SoundEffects.ts`, `MinimapUi.ts`, `AuthUi.ts`):**
  - Web Audio API tabanlı klasik KO ses efektleri (kılıç savurma, kritik darbe, heal çını, Z-target kilidi, Anvil fanfar/kırılma, `M` tuşu sessize alma), sağ-üst dairesel KO radarı ve izole Hesap Giriş/Kayıt (`AuthUi`) penceresi eklendi.
- [x] **5.4 Yerel ComfyUI Görsel Entegrasyonu (`CombatUi.ts`, `ArenaScene.ts`):**
  - ComfyUI (RTX 5060 Ti) ile üretilen 128px skill ikonları (`/assets/icons/icon_*.png`), döşenebilir Moradon taş zemin dokusu (`/assets/tex_ground_stone.png`, `12x12` UV) ve alacakaranlık gökyüzü kubbesi (`/assets/tex_sky_dusk.png`) oyuna entegre edildi.

### 🚧 M1 Dünya (`cloud/world`, 25.10.2026): Moradon benzeri şehir + av alanı
- [x] **Ortak sabitler (`packages/shared/src/world.ts`):** `WORLD`, `WORLD_BOUNDS`, `WORLD_ZONES`/`getWorldZone`, `WORLD_GATES`, `WORLD_BUILDINGS` (8 bina), `WORLD_SPAWNS`, deterministik `getWorldHeight(x,z)` (FLAT_RADIUS=56 içi tam düz). `index.ts` yalnızca `export * from "./world";`.
- [x] **İstemci (`client/src/world/*`):** `terrain.ts` (özel mesh arazi + taş meydan), `city.ts` (sur/kule/kapı/bina/meşale; ağaç+kaya `thinInstances`), `sky.ts` (gökyüzü kubbesi + sis), `world.ts` (`buildWorld`, `getGroundHeight`, `WORLD_BOUNDS`), `minimapMap.ts` (statik harita dokusu). Toplam ~42 mesh.
- [x] **Minimap (`MinimapUi.ts`):** statik harita arka planı, kendi karakter merkezde 60 m görüş, bölge adı başlığı.
- [x] **HUD Portreleri (`client/src/ui/Portraits.ts`):** `portraitFor(kind)` tek noktadan sınıf (Savaşçı/Rogue/Büyücü/Rahip) ve yaratık (`monsterType`: worm, wolf, kecoon, skeleton, lycan, goblin, spider, orc) portresi verir; `/assets/gen/concepts/*.png` varsa görsel, yoksa (wolf, goblin) renk + emoji yedeği. Karakter penceresi [U] ve hedef barı (`#ui-target-portrait`) kullanır; veri yalnızca sunucudan gelen `charClass`/`monsterType`.
- [x] **Bağlama:** `ArenaScene.ts` yalnızca `buildWorld(this.scene)`; eski `arenaGround`/`skyDome` kaldırılır, sütun/halka/Anvil kalır. Oyuncu y'si `buildWorld` içindeki bir gözlemci ile `getGroundHeight`'e oturtulur.
- [ ] Sonraki: sunucu hareketi/yaratık bölgeleri `getWorldHeight`/`WORLD_SPAWNS` okusun (`cloud/pve`); bina/sur çarpışması yok (sunucu tarafı); `ARENA_RADIUS` (42) genişletilince oyuncu kapı dışına çıkabilir; ArenaScene'e y ayarı doğrudan taşınabilir (şimdilik `player_*` düğümleri izleniyor).

---

### 🎯 Faz 6 – Faz 10: Prototipten Gerçek Knight Online Dünyasına Geçiş Planı (Master Roadmap)
Şu anki yapı yalnızca **Faz 1–5 Çekirdek Motor Prototipi**dir (küçük yuvarlak arena + ilkel prosedürel şekiller). Gerçek bir Knight Online deneyimi için sıradaki 5 ana faz:

- [x] **Faz 6: Gerçek Moradon Haritası & Arazi (`client/src/scene/MoradonWorld.ts`):**
  - Küçük 28m silindir arena yerine **280m × 280m Moradon Haritası**:
    - **Merkez Kale & Meydan (Town):** 8 basamaklı geniş Moradon Merdivenleri, ikiz iç kale kuleleri, Karus/El Morad kraliyet sancakları, 16 segmentli kale surları, 8 burç kulesi, 4 kemerli çıkış kapısı (Gates), 3 katlı sekizgen Magic Anvil tapınağı, Doğu Warp Gate portalı ve Batı Sundries pavyonu.
    - **Dış Av Alanları (Hunting Grounds):** Yükseklik haritalı (`Heightmap Terrain`) engebeli çayır/tepe arazi, 48 çam/meşe ağacı ve kayalar.
- [x] **Faz 7: İskelet Animasyonlu (Rigged) 3D Karakterler, Yaratıklar ve VFX (`AnimatedEntityController.ts`, `CharacterRig.ts`, `VfxManager.ts`):**
  - `/models/characters/*.glb` ve `/models/monsters/*.glb` için `AnimationGroup` (`IDLE`, `RUN`, `ATTACK`, `DEAD`) kontrolcüsü + eklemli şövalye/boss rig (adım atan bacaklar, kol savurma, dalgalanan pelerin, boynuzlu boss miğferleri).
  - **Skill & Anvil Görsel Efektleri (`ParticleSystem` + `DefaultRenderingPipeline`):** Minor/Pot yükselen ışık halkası, vuruş kıvılcım/kan patlaması, +7/+8/+9 silah element partikülleri, FXAA + ACES Tone Mapping + Bloom.
- [x] **Kalite Planı B: Işık/İşleme hattı (`client/src/render/**`, `docs/CLIENT_QUALITY_PLAN.md` B):**
  - `initRender(scene, camera, opts)` tek giriş noktası: gün/akşam/gece döngüsü (`setTimeOfDay`, `startCycle`), meşale PointLight'ları geceleri açılır (en çok 4/6/8, mesafeye göre), CascadedShadowGenerator (`addCaster/removeCaster`, blob gölge yedeği), prosedürel IBL, ACES + renk derecelendirme + bloom + SSAO2 + FXAA/MSAA + vinyet, rüzgâr (`WindSway` malzeme eklentisi), `setQuality("low"|"medium"|"high"|"auto")` + `onQualityChange`. Demo: `/_viewer/render.html` (yalnızca `npm run dev:client`).
- [x] **Anti-cheat sertleştirme (Y3/Y4/O2/O3/O6/O7/D3/D4/D7, `docs/ANTICHEAT_REVIEW.md` §7, dal `cloud/harden`):**
  - Yeni sunucu modülleri: `server/src/validation.ts` (her paket için şema doğrulaması), `server/src/limits.ts` (bağlantı/IP sınırı, ping/pong, tampon sınırı, jeton kovası + paket ağırlığı, log örnekleme, oyuncu sohbeti sınırlayıcı (PlayerChatLimiter)), `server/src/chat.ts`.
  - `SkillDef.classes` (Ok Yağmuru yalnızca Rogue); pot/Minor envanter stoğu (`INVENTORY.hpPotCount/mpPotCount/minorCount`, `ACTION_DENIED` `NOT_ALLOWED`/`NO_STOCK`); MySQL şemasında `hp_pots/mp_pots/minor_pots`.
  - Ortam: `TRWEBKO_MAX_PER_IP` (8), `TRWEBKO_MAX_CONNECTIONS` (200).
- [ ] **Faz 8: Sunucu Yetkili Yaratık (Monster AI), Spawn, XP/Level ve Kutu (Loot Box) Sistemi:**
  - `K_NPCPOS` tablosuna göre Moradon çayırlarında doğan yaratıklar (Aggro, kovalama, saldırı, ölüm, yeniden doğma).
  - Yaratık kesince kazanılan **XP, Level Up (1 -> 83), Stat/Skill Point** dağılımı (`U` tuşu karakter penceresi) ve yere düşen **Loot Kutusu** (Noah + İtem + BUS düşürme).
- [ ] **Faz 9: Kalıcı Hesap/Veritabanı (`cloud/accounts`), NPC Diyalog/Görev (`quests.json`) ve Parti (Party) Sistemi:**
  - Giriş/Kayıt (`AuthUi`), MySQL kalıcı karakter/envanter kaydı, 8 kişilik Party barı (sağ kenar) ve NPC görev alışverişi.
- [ ] **Faz 10: Colony Zone (Ronark Land) & Warp Gate Geçişi:**
  - Moradon Warp Gate üzerinden **Ronark Land (CZ)** PK haritasına ışınlanma, Bowl bölgesi (Chaos Stone / Boss spawn) ve Irk Savaşı (NP - National Point) sıralaması.

### 🏢 Agent Office v2 (Ajan Ofisi, plan: `docs/AGENT_OFFICE_PLAN.md`)
- [x] **A. Acil düzeltme (26.10.2026):** `_agent_office/server.js` artık ilerleme/test/maliyet uydurmuyor; görev yalnızca atandığı ajanda kalır (çalma ve tek görev kilitlenmesi giderildi); ilerlemeyi ajanlar `POST /api/tasks` ile bildirir. "Testi koştur" gerçek `npm --workspace=@trwebko/server run test` çalıştırır. Servis portları (8080/5173/8000/11434/1234) 15 sn'de bir yoklanır, üst çubukta gösterilir. Sunucu `127.0.0.1`'e bağlı (`OFFICE_HOST`, `OFFICE_PORT`, `OFFICE_STATE_PATH` ile değiştirilebilir); tüm yazmalar diskten taze okuyup atomik kaydeder. İstemci WebSocket koparsa yeniden bağlanır. `tools/deepseek_runner.mjs` ofise API ile bildirir; `deepseek_coder_agent.mjs` taslak + test doğrulamalı; `local_supervisor.ps1` model `qwen2.5:7b`; `agent_orchestrator.ps1` ComfyUI portu 8000.
- [x] **B. Çekirdek (26.10.2026)** — ayrı depo `Y:\GDrive\Projeller\agent-office` (Node 24, TypeScript doğrudan, `node:sqlite`): yaşam döngüsü `PROPOSED→APPROVED→RUNNING→VERIFYING→(REVIEW)→DONE`, yetenek eşlemeli `claim` (görev çalma yok), dosya kilitleri, adım tabanlı ilerleme, olay günlüğü, token korumalı REST+WS API (port 3340), `init/start/status` CLI. Veri `%LOCALAPPDATA%\agent-office\<proje>`. 30 test geçiyor.- [x] **C. Runner'lar + doğrulama kapıları (26.10.2026):** `shell`, `openai-compat` (DeepSeek/NVIDIA/Ollama), `claude-code` (yalnızca worktree), `comfyui` runner'ları; teslim edilen her görevin `verify` komutları görevin klasöründe çalışır, geçmeden DONE olmaz. Görev başına `office/<id>` git worktree'si (`node_modules` junction ile), kullanıcı tetiklemeli güvenli birleştirme. Otomatik dağıtıcı varsayılan kapalı, günlük bütçe sınırı var. 52 test; TRWEBKO worktree'sinde gerçek 212/212 sunucu testiyle doğrulandı.
- [x] **D. MCP + hook + Telegram (26.10.2026):** `agent-office mcp` (stdio MCP: görev al/ilerle/teslim/engel/öner/log/maliyet araçları), `setup-claude` komutu (`.mcp.json` + `.claude/settings.json` hook'ları, mevcut ayarlar korunur), hook'lar ofis kapalıyken ajanı engellemez. Telegram varsayılan kapalı: butonlu onay, `/durum /onayla /iptal /revize /birlestir /ekle` komutları, yalnızca yetkili sohbet. 61 test; Claude Code `mcp list` ile bağlantı doğrulandı. TRWEBKO'ya henüz kurulmadı (F aşaması).
- [x] **E. Arayüz (26.10.2026):** `agent-office` sunucusu aynı portta web arayüzü sunar (derleme yok): ofis zemini (ajan durumu yalnızca gerçek görevlerden), görev panosu, görev çekmecesi (olaylar, doğrulama çıktısı, diff, eylemler: onayla/iptal/duraklat/revizyon/birleştir/dalı sil), servis port sağlığı, maliyet + günlük bütçe + 7 gün grafiği. Host/Origin doğrulaması, sıkı CSP. 68 test; gerçek git deposu ve tarayıcıda uçtan uca denendi.- [x] **F. Paketleme ve TRWEBKO geçişi (26.10.2026):** TRWEBKO artık **Agent Office v2** ile çalışır (`office.config.json`, port 3333, `tools/start_office.ps1` → `supervise`; eski `_agent_office/` yalnızca `-Legacy`/`npm run dev:office:legacy`, 3334). Görevler `_agent_office/agent_state.json`'dan içe aktarıldı (11 biten + 7 yeniden-onay bekleyen; hermes kuyruğundan 5 içerik görevi); eski token/maliyet sayaçları bilerek alınmadı. Ajan talimatları (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) MCP araçlarına yönlendirildi; `.mcp.json` + `.claude/settings.json` (hook'lar) `setup-claude` ile kuruldu (ikisi de git'e girmez). `GOREVLER.md` artık `agent-office export-md` çıktısıdır. `AGENTS.md`/`AGENT_BOARD.md`/`CLAUDE.md`'deki bozuk (Windows-1254) satırlar UTF-8'e çevrildi. Yeni CLI: `doctor`, `import`, `export-md`, `add`, `supervise`, `install-autostart` (varsayılan yalnızca plan). Paket: `Y:\GDrive\Projeller\agent-office` (80 test). **Telegram ve otomatik başlatma kapalı**; açmak için `agent-office/README.md`.
- [x] **Yerel model + Groq (26.10.2026):** Ollama kuruldu (`qwen2.5:3b`, bağlam 8192 `ofis-yerel`; ~2.4 GB VRAM, iş bitince boşaltılır) ve Groq (`openai/gpt-oss-120b`, ücretsiz katman; anahtar `.env` → `GROQ_API_KEY`, `api_keys.txt` gitignore'lu) `office.config.json`'a ajan olarak eklendi; **dispatcher açık ama yalnızca bu iki ajan otomatiktir** (diğer dört ajan `manual`; görevler yine kullanıcı onayıyla başlar). `yerel-llm` yeteneği `content` (hermes içerik görevleri), `groq` yeteneği `docs`/`quick-code` (diğer `code` görevlerini kapmaz; doğrudan atanınca çalışır). GPU koruması: `gpu.comfyUrl` + `gpu.minFreeMb: 3500` — ComfyUI üretimdeyse ya da boş VRAM azsa yerel model bekletilir. Groq: 800 istek/gün + 60 sn aralık. Dikkat: Groq'a görev metni ve listedeki dosyaların içeriği gönderilir.

---

## 7. Mimari ve Dosya Haritası (Antigravity & Claude Code İçin Rehber)

```text
TRWEBKO/
├── PROJECT_SPEC.md              # Ana proje spesifikasyonu ve canlı ilerleme durumu (BU DOSYA)
├── CLAUDE.md                    # Claude Code ve Antigravity için hızlı teknik kurallar ve komut rehberi
├── package.json                 # Monorepo çalışma alanı (workspaces: packages/shared, server, client)
├── tsconfig.base.json           # Ortak TypeScript ayarları (ES2022, strict)
├── packages/
│   └── shared/                  # @trwebko/shared: Ortak ağ paketleri, sabitler ve tipler
│       ├── package.json
│       ├── tsconfig.json
│       └── src/index.ts         # GAME_CONFIG, Nation, CharacterClass, ClientPacket, ServerPacket
├── server/                      # @trwebko/server: Node.js + ws sunucu yetkili oyun motoru (Port: 8080)
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts             # 20Hz Server Tick Loop, bağlantı ve hareket doğrulaması
│       └── chat.ts  # Oyuncular arası sohbet (NEAR/NATION)
├── client/                      # @trwebko/client: Vite + Babylon.js 3D istemci (Port: 5173)
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts           # ÖNEMLİ: Google Drive (Y:\) için preserveSymlinks: true içerir!
│   ├── index.html               # Oyun Canvas'ı ve DOM tabanlı klasik KO HUD katmanı
│   └── src/
│       ├── main.ts              # İstemci giriş noktası, HUD güncellemeleri ve ağ bağlantısı
│       ├── network/
│       │   └── NetworkClient.ts # WebSocket istemcisi, otomatik yeniden bağlanma ve Ping/Pong
│       ├── scene/
│       │   └── ArenaScene.ts    # Babylon.js Moradon Arena sahnesi, kamera, ışıklar ve karakterler
│       ├── render/              # Işık döngüsü, gölge, IBL, post-process, rüzgâr, kalite (index.ts: initRender; demo.ts)
│       └── world/               # M1: terrain.ts, city.ts, sky.ts, world.ts (buildWorld), minimapMap.ts
│   (packages/shared/src/world.ts: dünya sabitleri, bölgeler, binalar, getWorldHeight)
└── tools/
    └── ko-ai-generator.ts       # Yerel LLM ile ITEM/MAGIC/NPC verisi üreten yardımcı CLI aracı
```

## 8. Çalıştırma Komutları ve Portlar
- **Oyun Sunucusu (Port `8080`):** `npm run dev:server`
- **Oyun İstemcisi (Port `5173`):** `npm run dev:client` -> Tarayıcıda `http://localhost:5173`
- **Tüm Projeyi Derleme & Tip Kontrolü:** `npm run build`
- **Yerel LLM (Ollama Servisi - Port `11434`):** `C:\Users\dince\AppData\Local\Programs\Ollama\ollama.exe serve` (Model: `qwen2.5:7b`) (yalnızca ofis ajanı ve veri üretimi için; oyun için gerekmez)
- **AI Veri Üretim Aracı:** `npx tsx tools/ko-ai-generator.ts items`

### ✅ İstemci Kalite Planı — A. Animasyon Hattı (`cloud/anim`, 25.10.2026)
- [x] `client/src/entities/animation/`: `clipResolver.ts` (klip adı → rol: idle/walk/run/attack/attack2/castAttack/hit/death/spawn, yakın klibe düşme), `AnimationStateMachine.ts` (Idle/Walk/Run/Attack/Cast/Hit/Death/Spawn, ağırlıklı crossfade 0,1–0,15 sn, saldırı klip hızı `ACTION.animMs`'e ölçeklenir, LOD duty-cycle), `WeaponSocket.ts` (el kemiğine silah + `weaponGlow`/`weaponGrade` emissive nabız), `ProceduralMotion.ts` (iskeletsiz modeller: sekme/eğilme/atılma/yıkılma; tüm modeller: isabet sarsıntısı, spawn belirme, ölü yaratık sönümü), `NationLook.ts` (Karus kırmızı-siyah / El Morad mavi-gümüş materyal varyantları, paylaşımlı), `classModelMap.ts` (sınıf→model+silah tablosu, yaratık eşlemesi), `modelCache.ts`, `EntityAnimator.ts` (cephe: hızı konum farkından ölçer, kamera uzaklığına göre animasyon LOD), `demo.ts`.
- [x] `AnimatedEntityController` artık yükleyici/sahip; `ArenaScene`: `playAction(id, animMs, skillId)`, `setEntityDead`, `animCtrl.update(dt, dead)`, despawn sönümü; `main.ts`: ACTION skillId, ENTITY_DIED/RESPAWN iletimi.
- [x] Ağsız demo: Vite dev'de `/_viewer/anim.html` (sınıf/ulus/+seviye seçimi, hareket hızı, skill/hit/death/respawn düğmeleri, 60'lık kalabalık testi). `?glb=wpn_staff.glb` tek model gösterir.
- Not: `models/ai/wpn_sword.glb` içeriği kılıç değil yuvarlak kalkan benzeri; kılıç/hançer için CC0 `models/weapons/sword.glb` kullanıldı. Rogue/mage/priest silah hizası yaklaşıktır (`WeaponSocket.GRIP` ile ayarlanır).

### ✅ Görsel Kalite Hattı — KO ölçekli dünya (PBR + HDRI + Quaternius, `cloud/integrate`, 25.10.2026)
- [x] **Arazi (`client/src/world/terrain.ts`):** 6 katmanlı PBR splat (taş/toprak/çim/çamur/kaya/kar; her katman iki ölçekli + 90° döndürülmüş örnekleme, bölgesel ton, kaya için üç düzlemli örnekleme, normal+AO, mipmap + anisotropik 8). Dokular `tools/pack_pbr.py` ile `client/public/assets/pbr_packed/` altında paketlenir (renk+pürüzlülük, normal+AO, ORM). Dağ halkası aynı malzemeyi kullanır.
- [x] **Işık (`client/src/render/Hdri.ts`, `Environment.ts`):** Poly Haven HDRI'lar gökyüzü kutusu + IBL; gündüz `golden_gate_hills`, sabah/akşam `belfast_sunset`, alacakaranlık/gece `aarfontein_dusk` (saat ağırlıklı karışım, diğer HDRI'lar boşta yüklenir, yüklenemezse prosedürel ortama düşer). Gün sisi sıcak tona çekildi.
- [x] **Şehir:** Sur PBR tuğla (`world/pbr.ts`); evler Quaternius Medieval Village parçalarından (`world/town.ts`: duvar+köşe+çatı+alın+baca, mor/turkuaz/kırmızı çatı tint'i, tuğla/sıva zemin kat), pazar tezgâhları Fantasy Props'tan, demirci/han/tapınak önü detayları; tapınak/han/demirci/kule/kapı AI GLB'leri korunur. Tüm parçalar `tools/pack_quaternius.py` ile `client/public/models/qweb/` altında WebP dokulu küçültülmüş kopya (~12 MB).
- [x] **Arka plan müziği (`audio/MusicPlayer.ts`):** giriş ekranı + bölgeye göre parça (Moradon, ovalar, Karanlık Orman, Dağ Geçidi/Sınır Toprakları), 1,8 sn crossfade, döngü, ilk tık/tuşta başlar; ses = genel × Ayarlar'daki "Müzik"; N tuşu müziği de kapatır. Dosyalar `client/public/audio/music/*.mp3` (kaynak: `mp3/`). Bekleyen: savaş parçası (5) ve gece/sakin parça (7).
- [x] **Model etiketleri (`world/modelLabels.ts`):** F3 ile bina/prop/doğa modellerinin üstünde model adı + `[ai|proc]` kaynağı gösterilir (kaldırılacak/değiştirilecekleri belirlemek için). `createBatches` ve `outskirts.addTier` kayıt bırakır; yakın 70 etiket çizilir.
- [x] **Admin harita düzenleyici (`client/src/admin/AdminPanel.ts`, F4, yalnızca DEV):** seç/taşı/döndür/sil, bina-prop yerleştir, yaratık slotu ekle (adet ±), dekor gizle (daire). Düzenlemeler `packages/shared/src/mapEdits.ts` (`MapEdits`, `applyBuildingEdits`, `applySpawnEdits`, `isHiddenSpot`) ile `BASE_LAYOUT_BUILDINGS` / `BASE_MONSTER_SPAWNS` üstüne uygulanır; veri `mapEditsData.ts` (yalnızca `tools/admin_server.mjs` yazar). Sunucu ve istemci aynı veriyi okur; istemci çalışma anında oyun durumunu değiştirmez (Zero Client Trust). Değişiklikten sonra oyun sunucusu yeniden başlatılmalı.
- [x] **Admin "Model Kütüphanesi" sekmesi:** `manifest.json` + `.glb` listesi (tür, yüz, MB), GLB başlık doğrulaması (bozuk tespiti), elle bozuk işaretleme, 3B önizleme, sil (`assets_src/deleted_models/`'a taşır, manifestten çıkarır), yeniden üret (`tools/asset_factory.ps1 -Only <ad> -Force`, ComfyUI gerekir).
- [x] **Admin yardımcı sunucusu (`tools/admin_server.mjs`, `npm run dev:admin`):** yalnızca 127.0.0.1:3334, localhost origin'li istekler, girdi doğrulamalı.
- [x] **Doğa (`world/outskirts.ts`, `world/streamer.ts`):** Stylized Nature ağaç (yaprak döken/çam/ölü/çarpık), kaya, çalı, çim, çiçek, eğrelti; bölgeye göre tür karışımı; şablon başına tek geometri + kameraya mesafeyle dinamik thin-instance akışı (kademe: Quaternius → AI/prosedürel → prosedürel).
- [x] Demo: `/_viewer/map.html` artık oyundaki `initRender` hattıyla (HDRI, gölge, post) çalışır; gün saati düğmeleri (Gündüz/Akşam/Alacakaranlık/Gece).
- Dosya haritası ek: `client/src/world/{pbr,quaternius,town,streamer}.ts`, `client/src/render/Hdri.ts`, `tools/pack_pbr.py`, `tools/pack_quaternius.py`.
