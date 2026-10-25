# Yerel AI 3D Üretimi Değerlendirmesi (2026-10-25)

**Hat:** SDXL (konsept resim) -> ComfyUI şablonu `3d_pixal3d_trellis2_image_to_model` (TRELLIS.2 int8, BiRefNet arka plan temizleme, remesh/decimate/UV/doku pişirme) -> GLB. RTX 5060 Ti 16 GB üzerinde yerel, ücretsiz. Üretim süresi model başına yaklaşık birkaç dakika.

## Sonuçlar
| Model | Ham GLB | Optimize (1024 doku + WebP) | Üçgen | Not |
|---|---|---|---|---|
| Şövalye (`concept_knight`) | 31,9 MB | **1,96 MB** | ~30.000 | Ön/yan/arka tutarlı; zırh detayı iyi. SDXL konseptindeki orantısız kalkan 3D'ye aynen geçti. |
| Kurt (`concept_wolf`) | 24,1 MB | **1,47 MB** | ~20.000 | Çok iyi: tüy, yüz, pençeler. Yaratık için doğrudan kullanılabilir. |

Dosyalar: `assets_src/models3d/*_opt.glb`, oyunda `client/public/models/ai/`.

## Karar
- **Kullan (statik/yarı statik):** yaratıklar, NPC'ler, silahlar, kalkanlar, bina parçaları, ağaç/kaya, sahne süsleri. Kalite, mevcut kutu/kapsül görsellerinden çok üstün.
- **Sınırlama 1 - iskelet yok:** çıktı tek parça mesh, `skins: 0`, `animations: 0`. Yaratıklar ve NPC'ler için *prosedürel animasyon* (kök hareketi: bobbing, eğilme, ileri atılma, ölünce yıkılma) kabul edilebilir. Oyuncu karakterleri için gerçek iskeletli animasyon gerek: CC0 iskeletli karakter paketi (`cloud/assets` görevi) ya da yerel otomatik rigleme (UniRig vb., denenmedi).
- **Sınırlama 2 - çokgen bütçesi:** 20-30 bin üçgen/model kalabalıkta ağır. Hedef: oyuncu/yaratık başına ≤ 8-10 bin (gltf-transform `simplify` ile LOD), uzakta daha düşük. Aynı modelden çok örnek (instance) ile maliyet düşer.
- **Sınırlama 3 - tutarlılık:** her üretim farklı çıkar; stil bütünlüğü için tek bir konsept stil (SDXL prompt öneki + aynı ışık/arka plan) kullan, her modeli gözle kontrol et.
- **Boyut:** ham GLB'yi commit etme (`.gitignore`). Hat: `npx @gltf-transform/cli resize ... --width 1024 --height 1024` sonra `webp --slots "*"` (~16x küçülme). Oyunda Babylon `.glb` WebP dokuyu destekler.
- **Lisans:** TRELLIS.2/Pixal3D ağırlıklarının çıktı lisansı doğrulanmadı; ticari kullanımdan önce kontrol edilmeli (`docs/ASSET_LICENSES.md`).

## Yeniden üretme
ComfyUI Desktop açık (port 8000). Şablon JSON: `comfy-mcp` `fetch_template("3d_pixal3d_trellis2_image_to_model")`, slot `122.image` = giriş resmi, `186.target_face_count` = hedef üçgen, `322.filename_prefix`. Konsept resim üretimi: SDXL (`sd_xl_base_1.0`), beyaz arka plan, tek nesne, A-pose/yan görünüş.

## Fabrika sonuçları (gece, 29 model + 4 doku, `tools/asset_factory.ps1`)
- Hepsi hatasız bitti; model başına ~3-10 dk (bina/karakter daha uzun), toplam 28,7 MB, model başına 0,5-1,4 MB.
- İnceleme: tapınak (altın kubbe) ve orc (detaylı) çok iyi; kurt ve şövalye iyi.
- **Hata ve çözüm:** SDXL'e "single" demek yetmedi; `chr_warrior` konsepti çok pozlu "karakter sayfası" çıktı ve TRELLIS 4-5 kopyalık tek bir mesh üretti. Çözüm: prompt'a "exactly one single subject, one view only", negatif prompt'a "character sheet, turnaround, multiple views, collage, duplicate" eklendi; 4 karakter yeniden üretildi (tek figür). **Her yeni modeli oyuna almadan önce gözle kontrol et** (`/_viewer/index.html?m=<ad>.glb`).
- Betik notu: `-Only a,b,c` `-File` ile tek metin olarak geçer; her id için ayrı çağır.
- Kalite sınırı değişmedi: iskelet yok, çokgen 9-14 bin (karakter), prosedürel animasyon veya CC0 iskeletli temel gerekir.

## Sıradaki işler
1. Yaratık seti: ek 4-5 yaratık (iskelet, goblin, örümcek, ork, ejderha yavrusu) konseptten 3D'ye, LOD'lu.
2. Silah/kalkan seti (Anvil +7..+9 parlamasıyla uyumlu), şehir süsleri.
3. Oyuncu karakterleri: CC0 iskeletli temel (cloud/assets sonucuna göre) + AI üretilmiş zırh/silah parçaları.
