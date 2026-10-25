# Quaternius paketleri (CC0 1.0) - lisans kaydı

İndirme tarihi: 2026-10-25. Yazar: **Quaternius** (https://quaternius.com, https://quaternius.itch.io). Lisans: **CC0 1.0 Universal** (kamu malı beyanı, https://creativecommons.org/publicdomain/zero/1.0/); atıf zorunlu değil, yine de kaydedilmiştir.

**Doğrulama (birincil kanıt):** her zip'in içindeki `License_Standard.txt` dosyası "CC0 1.0 Universal (CC0 1.0), Public Domain Dedication" yazar; ayrıca paket sayfalarında "License: CC0" ve itch.io sayfasında "Free to use in personal, educational and commercial projects. (CC0 License)" ifadesi vardır. Yalnızca **ücretsiz [Standard]** sürümler alındı; ücretli Pro/Source sürümleri alınmadı.

| Paket | Kaynak sayfa | Standard zip | Projedeki yeri | Parça |
|---|---|---|---|---|
| Medieval Village MegaKit | https://quaternius.itch.io/medieval-village-megakit | `Medieval Village MegaKit[Standard].zip` (153 MB) | `client/public/models/quaternius/medieval_village/` | 176 |
| Fantasy Props MegaKit | https://quaternius.itch.io/fantasy-props-megakit | `Fantasy Props MegaKit[Standard].zip` (143 MB) | `client/public/models/quaternius/fantasy_props/` | 94 |
| Stylized Nature MegaKit | https://quaternius.itch.io/stylized-nature-megakit | `Stylized Nature MegaKit[Standard].zip` (99 MB) | `client/public/models/quaternius/stylized_nature/` | 68 |

- Formatlar: yalnızca glTF (`.gltf` + `.bin` + `.png` doku, her klasör kendi içinde tam); FBX/OBJ/Blend kopyalanmadı. Dosyalar değiştirilmedi.
- Parça listesi: `client/public/models/quaternius/index.json`.
- Ham zip'ler `assets_src/downloads/quaternius/` altında (git'e girmez).
- Diğer Quaternius paketleri (Universal Base Characters, Universal Animation Library, Modular Character Outfits, Bestiary) Antigravity tarafından indiriliyor, bkz. `docs/ANTIGRAVITY_TASKS.md`; geldiklerinde bu dosyaya eklenecek.

## Web için türetilmiş kopya (2026-10-25)
`tools/pack_quaternius.py`, kaynak kodda adı geçen parçaları (şu an ~60) **değiştirmeden** `client/public/models/qweb/<grup>/` altına kopyalar: `.gltf` yalnızca doku uzantılarını `.webp`'ye çevirir, geometri `.bin` birebirdir, dokular en fazla 1024 px'e küçültülüp WebP yapılır (ilk yükleme ~12 MB). Lisans aynıdır (CC0 1.0); kullanılan parçalar `client/src/world/town.ts`, `outskirts.ts`, `quaternius.ts` içinde isimle geçer. Orijinal `quaternius/` klasörü dokunulmadan kalır.
