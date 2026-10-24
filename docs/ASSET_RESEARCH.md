# Varlık Araştırması (M2)

## Ağ erişimi sonucu (2026-10-24, bulut oturumu)
| Host | Sonuç |
|---|---|
| quaternius.com, kenney.nl, polyhaven.com, opengameart.org, poly.pizza, static.poly.pizza | **Erişilemiyor** (proxy/ağ politikası; bağlantı kurulamadı) |
| cdn.jsdelivr.net, unpkg.com, codeload.github.com | Erişilemiyor |
| registry.npmjs.org | Erişilebilir |
| raw.githubusercontent.com | Erişilebilir (GitHub API ve arama kapalı) |

Bu yüzden hedef sitelerden doğrudan indirme yapılamadı. İndirilen her şey npm paketi `@netforge/asset-library-files@0.2.0` üzerinden geldi (Quaternius + Kenney CC0 kopyaları, ayrıntı ve kanıt düzeyi: `docs/ASSET_LICENSES.md`).

## Eklenenler (toplam ~11 MB)
- 7 karakter (hepsi iskeletli; idle/run/walk/death + saldırı klipleri var; Quaternius "CharacterArmature" ailesi): adventurer, hooded_adventurer, monarch, rogue, soldier, worker, pirate. Not: adventurer/hooded_adventurer/monarch aynı 24 klibi paylaşır (Idle, Run, Walk, Death, Sword_Slash, Punch_*, Kick_*, Roll, HitRecieve…); savaşçı/hırsız/büyücü/rahip için ayrı sınıf modeli yok, bu 3 + rogue renk/aksesuar farkıyla kullanılabilir.
- 13 yaratık (iskeletli): skeleton, goblin, wolf, orc_brute, zombie, demon, dragon, wyvern, ghost, yeti, bat, slime_green, imp. Hepsinde Idle + Death + Attack/Punch benzeri klip vardır (gerçek adlar manifest.json'da).
- 3 silah (sword, greatsword, axe), 23 prop (ağaç, kaya, çalı, çit, çadır, kamp ateşi, sütun, dikilitaş, varil, sandık, mantar).

## Eksikler (bilinçli)
- **Ortaçağ/şehir binaları, surlar, kuleler**: pakette yalnızca modern Kenney City Kit binaları var; fantezi KO havasına uymadığı için alınmadı. 
- **Zırh modelleri, örümcek, dört ayrı sınıf (büyücü/rahip) karakteri**: bulunamadı.
- Kendi sahnede ölçek: Kenney Nature Kit modelleri ham boyda küçüktür; `manifest.json` içinde `approxHeightMeters` / `nativeHeightMeters` ile ölçek hesaplanır.

## Ağı açık bir makinede indirilmesi önerilen kaynaklar (yalnızca sayfa adresleri; bu oturumdan doğrulanmadı)
- Quaternius paket dizini: https://quaternius.com/packs/ (özellikle Medieval Village / Fantasy / Ultimate Modular Men / Ultimate Monsters türü paketler) — CC0 yazısı sayfada kontrol edilmeli.
- Kenney Castle Kit: https://kenney.nl/assets/castle-kit ve Fantasy Town Kit: https://kenney.nl/assets/fantasy-town-kit
- Poly Haven doku/HDRI: https://polyhaven.com/ (CC0)
Bunlar dosya düzeyinde doğrulanmış indirme bağlantısı değildir; indirilirse `docs/ASSET_LICENSES.md` güncellenmelidir.

## İstemci tarafı notları (Antigravity için)
- GLB'ler düz; ekstra decoder gerekmez. Babylon 7 ile `SceneLoader.ImportMeshAsync` ile yüklenip 24/14/8… animasyon grubu doğrulandı (headless Chromium).
- İskeletli modellerde dosya içi ölçek/offset değişken (wolf ve slime_green armatür ölçeği büyük); yüklemede sınırlayıcı kutuya göre `approxHeightMeters`'e normalle.
