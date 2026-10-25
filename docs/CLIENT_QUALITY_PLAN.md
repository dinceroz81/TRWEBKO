# İstemci Kalite Planı (karar: web'de kal, 2026-10-25)

Kullanıcı kararı: oyun **tarayıcıda** oynanacak; Unity/Unreal'a geçilmiyor. Hedef: `docs/ART_DIRECTION.md`'deki KO hissi (sıcak doygun renkler, süslü mimari, iri silüetli zırhlar, parlayan silahlar), 2000'ler KO'sunun üstünde görsel kalite. Sunucu ve protokol DEĞİŞMEZ; yalnızca istemci katmanları güçlenir.

## Mevcut durum (gerçek)
- İskeletli CC0 modeller ve klipleri var (`client/public/models/manifest.json`: karakterlerde Idle/Walk/Run/Death/HitReact/Sword-Punch-Attack vb., yaratıklarda Attack/Death/Idle/Run). `client/src/entities/AnimatedEntityController.ts` bunları yükleyip idle/run/attack/dead oynatıyor ama **durum makinesi, geçiş harmanı, silah soketi, hız eşleştirmesi yok**.
- AI 3D modeller (`client/public/models/ai/*.glb`, manifest.json) iskeletsiz: bina/prop/doğa/silah/yaratık için uygun (prosedürel hareketle), oyuncu için statik.
- Işık: tek yönlü ışık + hafif bloom/FXAA. Efekt: temel `VfxManager`.

## Sahiplik (çakışmayı önlemek için KESİN)
| Alan | Sahip | Dosyalar |
|---|---|---|
| A. Animasyon | `cloud-anim` oturumu | `client/src/entities/**` (yeni dosyalar serbest), `client/src/scene/CharacterRig.ts` |
| B. Işık/işleme | `cloud-render` oturumu | yeni `client/src/render/**`; `ArenaScene.ts`'e yalnızca `initRender(scene, camera, ...)` çağrısı |
| C. Efekt (VFX) | `cloud-vfx` oturumu | yeni `client/src/vfx/**`, `client/public/assets/vfx/**`; `VfxManager.ts` ince bir cepheye çevrilebilir |
| Dünya/şehir yerleşimi, AI model yerleştirme, UI, ses | Antigravity | `client/src/scene/MoradonWorld.ts`, `client/src/world/**`, `client/src/ui/**`, `client/src/audio/**` |
Antigravity A/B/C dosyalarına dokunmaz (gerekirse board'a istek yazar). Birleştirme: Claude, her dal sonrası `npm run build` + testler + tarayıcı kontrolü.

## A. Animasyon hattı (kabul ölçütleri)
1. Durum makinesi: Idle, Walk, Run, Attack (skill'e göre farklı klip), Skill-cast, HitReact, Death, Respawn; sunucu `ACTION`/`DAMAGE`/`ENTITY_DIED`/`ENTITY_RESPAWN` ve hareket hızından sürülür.
2. Klip geçişlerinde çapraz harman (crossfade 0,1-0,2 sn), saldırı klip hızı sunucunun `animMs`'ine göre ölçeklenir (saldırı animasyon kilidiyle senkron).
3. Silah soketi: sağ el/sol el kemiğine `wpn_*.glb` (AI silahları) bağlama; kuşanılan silahın +seviye parlaması (shader/emissive) `weaponGlow`/`weaponGrade` ile.
4. Sınıf/ulus çeşitliliği: aynı iskeletli modelden materyal renk/doku değişimiyle Karus (kırmızı/siyah) ve El Morad (mavi/gümüş) görünümü; sınıfa göre model eşlemesi (`manifest.json`'daki karakterler).
5. Yaratıklar: manifest klipleri + AI modeller için prosedürel hareket (bobbing, eğilme, ileri atılma, ölünce yıkılma). Spawn/despawn ve ölü yaratık sönümlemesi (dissolve/fade).
6. Performans: kalabalıkta (50+ varlık) animasyon LOD (uzaktakilerin klip güncellemesini seyrelt), `AnimationGroup` paylaşımı/klonlama.
7. Test: ağsız çalışan küçük bir demo sayfası (`/_viewer/anim.html`) ile klip durumları elle denenebilir.

## B. Işık ve işleme hattı (kabul ölçütleri)
1. Gün/akşam/gece döngüsü (yönlü ışık yönü/rengi, gökyüzü, sis), meşale/fener `PointLight`'ları geceleri açılır (en fazla 6-8 aktif ışık, mesafeye göre).
2. Gölge: kademeli gölge haritası (CascadedShadowGenerator) veya kaliteli tek kademe, karakter başına blob gölge yedeği.
3. Ortam ışığı (IBL): prosedürel veya `assets/gen/` HDRI/skybox'tan ortam dokusu; PBR materyallerde doğru yansıma.
4. Post-process: ACES ton eşleme, hafif renk derecelendirme (sıcak, doygun KO paleti), bloom (silah parlaması), SSAO2 (açılıp kapanabilir), FXAA/MSAA, hafif vinyet.
5. Bitki/bayrak rüzgârı: ağaç ve bayraklar için vertex shader dalgalanması (instanced).
6. Kalite ayarı: Düşük/Orta/Yüksek (gölge boyutu, SSAO, ışık sayısı, parçacık sayısı), varsayılan otomatik (FPS'e göre düşür). HUD'da ayar menüsü Antigravity'nin işi; sen `setQuality(level)` API'si ver.
7. Hedef: orta seviye GPU'da 60 fps, `scene.getActiveMeshes()` ve çizim çağrısı sayısı sınırlı.

## C. Efekt (VFX) hattı (kabul ölçütleri)
1. Skill efektleri (SKILLS tablosuna göre, `packages/shared`): R temel kesik (yay şeklinde iz), 1 Hızlı Vuruş (hızlı kesik izi), 2 Ağır Darbe (yer şok dalgası + toz + kamera sarsıntısı), 3 Ok Yağmuru (hedef alanında düşen oklar + vuruş kıvılcımları), 5/6 Pot (kırmızı/mavi yükselen parçacık), 7 Minor (yeşil ışık sütunu), seviye atlama (altın halka + ışık sütunu).
2. Vuruş efektleri: isabet kıvılcımı, kritikte büyük parlama + kısa kamera sarsıntısı, ölümde dissolve/duman.
3. Silah aura: +7 yeşil-zehir, +8 ateş/buz/yıldırım (silah tipine göre), +9 REBIRTH altın-pembe; parçacık + emissive (`weaponGlow`/`weaponGrade`).
4. Çevre: meşale ateşi, fener parıltısı, çeşme su sıçraması, toz zerreleri.
5. Yöntem: Babylon `GPUParticleSystem`/`ParticleSystem` + `Trail`/şerit mesh; doku spriteları `client/public/assets/vfx/` (yerel ComfyUI ile üretildi: flame, smoke, spark, slash, ring, rune, glow, beam). Toplam aktif parçacık üst sınırı (kalite ayarına bağlı).
6. `VfxManager`'a tek giriş noktası: `playSkillEffect(skillId, casterId, targetId|pos)`, `playHit(...)`, `playAura(entityId, glow, grade)`, `playLevelUp(entityId)`.

## Ortak kurallar
- Hepsi istemci tarafı; protokole/sunucuya dokunma. Yeni modül + ince entegrasyon.
- Her iş `npm run build` hatasız geçmeli; tarayıcıda açılıp konsol temiz olmalı.
- Lisanslı/lisansı belirsiz dosya ekleme; üretilen sprite/dokular `docs/ASSET_LICENSES.md`'ye "yerel AI ile üretildi" notuyla.
