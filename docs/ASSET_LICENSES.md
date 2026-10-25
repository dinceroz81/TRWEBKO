# Varlık Lisansları (CC0)

Bu dosya `client/public/models/` altındaki tüm model dosyalarının kaynağını ve lisansını kayıt altına alır. Kayıtta olmayan dosya projeye girmez.

## Kaynak zinciri ve doğrulama düzeyi (DÜRÜST NOT)

Bu geliştirme ortamında quaternius.com, kenney.nl, poly.pizza, polyhaven.com ve opengameart.org **erişilemedi** (ağ politikası, bkz. `docs/ASSET_RESEARCH.md`). Dosyalar bu yüzden orijinal sitelerden değil, npm paketi **`@netforge/asset-library-files@0.2.0`** (MIT; paketin kendisi yalnızca derleyen/seçen kişinin telifini taşır, içerik CC0 üçüncü taraf sanattır) içinden alındı:

- npm: https://www.npmjs.com/package/@netforge/asset-library-files  (tarball sha256: `a6413e6d8b5322718a097384d275b9d720927bc159e2d48871d56520b5379eca`)
- Depo: https://github.com/netnetdev/net-forge (`packages/asset-library-files/NOTICE`, `packages/asset-library/manifest/lowpoly.json`)
- Paketin NOTICE dosyası: Quaternius modelleri Poly Pizza'da Quaternius tarafından yüklenmiş "Public Domain (CC0)" sayfalarından, Kenney paketleri her arşivin `License.txt` ("Creative Commons Zero, CC0") dosyasından doğrulanmıştır; Poly Pizza'da CC-BY işaretli modeller kullanılmamıştır.
- Her modelin Poly Pizza sayfa adresi ve orijinal dosya sha256'sı, deponun `manifest/lowpoly.json` kaydında bulunur.

**Bu zincir ikincil kanıttır**: Lisans sayfalarını biz doğrudan göremedik. Quaternius ve Kenney'nin genel olarak CC0 yayımladığı bilinen bir durumdur, ancak üretime çıkmadan önce aşağıdaki sayfalardan birinin elle doğrulanması (ağı açık bir makinede) önerilir. Lisans yazılı olarak CC0 1.0'dır; atıf zorunlu değildir, yine de aşağıda yapılmıştır.

Dosyalar orijinalden şu işlemle türetilmiştir (içerik değişmedi): meshopt sıkıştırması ve KHR_mesh_quantization açıldı (gltf-transform `dequantize`), düz GLB olarak yeniden yazıldı. Yeniden boyutlandırma/kırpma yapılmadı.

Lisans metni: https://creativecommons.org/publicdomain/zero/1.0/ (CC0 1.0 Universal)

## Quaternius — CC0 1.0
Yazar: Quaternius — https://quaternius.com (paket sayfaları: https://quaternius.com/packs/*) · Poly Pizza profili: https://poly.pizza/u/Quaternius

### Karakterler
| id | dosya | yazar | kaynak sayfa |
|---|---|---|---|
| adventurer | `characters/adventurer.glb` | Quaternius | https://poly.pizza/m/5EGWBMpuXq |
| rogue | `characters/rogue.glb` | Quaternius | https://poly.pizza/m/DgOCW9ZCRJ |
| hooded_adventurer | `characters/hooded_adventurer.glb` | Quaternius | https://poly.pizza/m/y9KWOVG21R |
| monarch | `characters/monarch.glb` | Quaternius | https://poly.pizza/m/I1gTjmuK2m |
| soldier | `characters/soldier.glb` | Quaternius | https://poly.pizza/m/PpLF4rt4ah |
| worker | `characters/worker.glb` | Quaternius | https://poly.pizza/m/HMnuH5geEG |
| pirate | `characters/pirate.glb` | Quaternius | https://poly.pizza/m/sN18LyyHAU |

### Yaratıklar
| id | dosya | yazar | kaynak sayfa |
|---|---|---|---|
| skeleton | `monsters/skeleton.glb` | Quaternius | https://poly.pizza/m/wODZYCgX5Z |
| goblin | `monsters/goblin.glb` | Quaternius | https://poly.pizza/m/OdCOFSmEhl |
| wolf | `monsters/wolf.glb` | Quaternius | https://poly.pizza/m/P1gU3Qkr9r |
| orc_brute | `monsters/orc_brute.glb` | Quaternius | https://poly.pizza/m/5vO2YJsPEf |
| zombie | `monsters/zombie.glb` | Quaternius | https://poly.pizza/m/VlXjG0N8Eg |
| demon | `monsters/demon.glb` | Quaternius | https://poly.pizza/m/LnfIziKv4o |
| dragon | `monsters/dragon.glb` | Quaternius | https://poly.pizza/m/LlwD0QNUPj |
| wyvern | `monsters/wyvern.glb` | Quaternius | https://poly.pizza/m/VBvzjFIYws |
| ghost | `monsters/ghost.glb` | Quaternius | https://poly.pizza/m/Iip30bDHmu |
| yeti | `monsters/yeti.glb` | Quaternius | https://poly.pizza/m/ceRHrn8HHE |
| bat | `monsters/bat.glb` | Quaternius | https://poly.pizza/m/hNO9XvjlKa |
| slime_green | `monsters/slime_green.glb` | Quaternius | https://poly.pizza/m/y4kJh8EeYS |
| imp | `monsters/imp.glb` | Quaternius | https://poly.pizza/m/Mo2ky6vkf8 |

### Silahlar
| id | dosya | yazar | kaynak sayfa |
|---|---|---|---|
| sword | `weapons/sword.glb` | Quaternius | https://poly.pizza/m/9lLmH8Et4K |
| greatsword | `weapons/greatsword.glb` | Quaternius | https://poly.pizza/m/BBhN1O6TOL |
| axe | `weapons/axe.glb` | Quaternius | https://poly.pizza/m/FkzZ6I1zjT |

## Kenney — CC0 1.0
Yazar: Kenney — https://www.kenney.nl · Çoğu prop: Nature Kit — https://kenney.nl/assets/nature-kit
Not: `barrel`, `barrels` Kenney Space Kit (https://kenney.nl/assets/space-kit), `crate` Kenney Blaster Kit (https://kenney.nl/assets/blaster-kit) içindendir; `chest` Quaternius'tur (aşağıya bakın).

### Props
| id | dosya | yazar | kaynak |
|---|---|---|---|
| tree_oak | `props/tree_oak.glb` | Kenney Nature Kit | `Models/GLTF format/tree_oak.glb` |
| tree_pine | `props/tree_pine.glb` | Kenney Nature Kit | `Models/GLTF format/tree_pineDefaultA.glb` |
| tree_pine_tall | `props/tree_pine_tall.glb` | Kenney Nature Kit | `Models/GLTF format/tree_pineTallA_detailed.glb` |
| tree_fat | `props/tree_fat.glb` | Kenney Nature Kit | `Models/GLTF format/tree_fat.glb` |
| tree_autumn | `props/tree_autumn.glb` | Kenney Nature Kit | `Models/GLTF format/tree_default_fall.glb` |
| tree_dark | `props/tree_dark.glb` | Kenney Nature Kit | `Models/GLTF format/tree_default_dark.glb` |
| bush | `props/bush.glb` | Kenney Nature Kit | `Models/GLTF format/plant_bush.glb` |
| bush_large | `props/bush_large.glb` | Kenney Nature Kit | `Models/GLTF format/plant_bushLarge.glb` |
| stump | `props/stump.glb` | Kenney Nature Kit | `Models/GLTF format/stump_round.glb` |
| log | `props/log.glb` | Kenney Nature Kit | `Models/GLTF format/log_large.glb` |
| rock_large | `props/rock_large.glb` | Kenney Nature Kit | `Models/GLTF format/rock_largeA.glb` |
| rock_tall | `props/rock_tall.glb` | Kenney Nature Kit | `Models/GLTF format/rock_tallA.glb` |
| rock_small | `props/rock_small.glb` | Kenney Nature Kit | `Models/GLTF format/rock_smallA.glb` |
| fence | `props/fence.glb` | Kenney Nature Kit | `Models/GLTF format/fence_simple.glb` |
| tent | `props/tent.glb` | Kenney Nature Kit | `Models/GLTF format/tent_detailedOpen.glb` |
| campfire | `props/campfire.glb` | Kenney Nature Kit | `Models/GLTF format/campfire_stones.glb` |
| column | `props/column.glb` | Kenney Nature Kit | `Models/GLTF format/statue_column.glb` |
| column_broken | `props/column_broken.glb` | Kenney Nature Kit | `Models/GLTF format/statue_columnDamaged.glb` |
| obelisk | `props/obelisk.glb` | Kenney Nature Kit | `Models/GLTF format/statue_obelisk.glb` |
| barrel | `props/barrel.glb` | Kenney Space Kit | `Models/GLTF format/barrel.glb` |
| barrels | `props/barrels.glb` | Kenney Space Kit | `Models/GLTF format/barrels.glb` |
| crate | `props/crate.glb` | Kenney Blaster Kit | `Models/GLB format/crate-medium.glb` |
| chest | `props/chest.glb` | Quaternius | https://poly.pizza/m/O72u4Drp8k |
| mushroom_red | `props/mushroom_red.glb` | Kenney Nature Kit | `Models/GLTF format/mushroom_redTall.glb` |


## Google AI & Yerel Üretim 2D Varlıkları (`client/public/assets/gen/`)

### Google AI ile üretildi (2026-10-25, Gemini `gemini-3.1-flash-image` / Image Generator)
| kategori | dosya | açıklama | kaynak / araç |
|---|---|---|---|
| Gökyüzü / Panorama | `assets/gen/textures/sky_moradon_mountains.png` | Karlı dağ silueti ve bulutlu mavi gökyüzü | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Zemin Dokusu | `assets/gen/textures/tex_sand_earth.png` | Döşenebilir sıcak sarı-kahve sıkıştırılmış toprak/kum | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Zemin Dokusu | `assets/gen/textures/tex_meadow_grass.png` | Döşenebilir yeşil çayır dokusu | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| UI Teması | `assets/gen/ui/ui_window_frame.png` | Altın-obsidyen kabartmalı KO pencere çerçevesi | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| UI Teması | `assets/gen/ui/ui_button_gold.png` | Bronz/altın işlemeli KO buton dokusu | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya İkonu | `assets/gen/items/item_shard_dagger.png` | Shard (+8/+9 mavi parlamalı hançer) | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya İkonu | `assets/gen/items/item_raptor_spear.png` | Raptor (+8/+9 pembe/ateş parlamalı mızrak) | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya İkonu | `assets/gen/items/item_iron_bow.png` | Iron Bow (şimşek kirişli yay) | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya İkonu | `assets/gen/items/item_shell_pads.png` | Chitin Shell Pads (kırmızı-altın dizlik) | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya İkonu | `assets/gen/items/item_shell_boots.png` | Chitin Shell Boots (kırmızı-altın zırhlı bot) | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya İkonu | `assets/gen/items/item_shell_gauntlets.png` | Chitin Shell Gauntlets (kırmızı-altın eldiven) | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Konsept | `assets/gen/concepts/chr_warrior.png` | Warrior A-pose konsept tasarım | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Konsept | `assets/gen/concepts/chr_rogue.png` | Rogue A-pose konsept tasarım | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Konsept | `assets/gen/concepts/chr_mage.png` | Mage A-pose konsept tasarım | Google AI ile üretildi, 2026-10-25, Gemini Image Generator |
| Eşya / UI / Doku Tamamlayıcıları | `assets/gen/items/item_*.png`, `assets/gen/ui/ui_skill_slot.png`, `assets/gen/ui/ui_hud_header.png`, `assets/gen/textures/tex_cobble_road.png`, `assets/gen/concepts/*.png` | Kalan 14 envanter ikonu, slot çerçevesi ve konsept kartları | Yerel GDI+ Prosedürel İkon Üretici & ComfyUI SDXL, 2026-10-25 |

| VFX Dokuları | `client/src/vfx/ParticleFactory.ts` (prosedürel `DynamicTexture`) | glow/star/spark/smoke/flame/ring/slash/beam/rune yedek dokuları | Kodla üretildi (dış varlık yok); `assets/vfx/*.png` eklenirse yerel AI ile üretildi notuyla buraya yazılır |
