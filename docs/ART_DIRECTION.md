# Sanat Yönü (kullanıcının verdiği Knight Online ekran görüntüsüne göre, 2026-10-25)

Referans: klasik KO (Moradon/Ronark Land). Hedef: bu hissi, kendi özgün varlıklarımızla, WebGL2'de yakalamak. Orijinal KO varlıkları kopyalanmaz; yalnızca **stil** hedeflenir.

## Referanstan çıkarılan stil özellikleri
- **Renk:** doygun, sıcak; toprak/kum zemin (sarı-kahve), şehir yapılarında mor, mavi, turkuaz çatılar ve altın detaylar.
- **Mimari:** süslü, egzotik/Doğu etkili kuleler ve soğan kubbeler, sivri çatı uçları, bayraklı/direkli meydan, meşale ve fenerler.
- **Arka plan:** şehri çevreleyen kayalık/karlı dağ silueti, bulutlu gökyüzü (derinlik için).
- **Zemin:** elle boyanmış, düşük kontrastlı toprak/kum dokusu; kaldırım taşı yalnızca yollarda. (Şu anki `tex_ground_stone.png` şehir yolu için kalsın, ana meydan toprak olsun.)
- **Karakterler:** iri omuzluklu, büyük silüetli zırhlar, pelerin/kuşak; silahlarda parlama (aura) efekti (pembe/mor/sarı/mavi). Karakter başına ~3-8 bin üçgen (2004 stili), elle boyanmış dokular.
- **Işık:** düz, parlak gün ışığı; yumuşak gölge; abartılı post-process yok. Parçacık: silah parlaması, skill efektleri.
- **UI:** koyu kahverengi/altın çerçeve (mevcut HUD yönü doğru).

## Teknik hedef
- Düşük çokgen ama yüksek kaliteli boyalı doku. Tek karakter ≤ 10 bin üçgen, 1024 doku (WebP). Çok sayıda örnek için `createInstance`/`thinInstances`.
- AI 3D (TRELLIS.2) çıktısı bu bütçeye `simplify` ile indirilir (bkz. `docs/AI3D_EVAL.md`).
- Zemin: toprak/çimen/yol dokusu karışımı (splat map), uzakta sis.

## Üretim notları (ComfyUI/SDXL prompt öneki)
"stylized classic MMORPG, hand-painted texture, saturated warm colors, ornate fantasy architecture with purple and teal roofs and gold trim, mid-2000s game art, clean shapes, even lighting"
- Bina konseptleri: kule, kubbeli han, demirci, kapı, kuyu, bayrak direği, fener. Konsept -> TRELLIS.2 -> sadeleştir -> `client/public/models/ai/`.
- Dağ silueti: panoramik gökyüzü dokusuna dağ halkası ekle (SDXL "mountain range silhouette panorama") ya da düşük çokgen dağ meshleri.
