# PBR doku ve HDRI lisans kaydi (CC0)

Tarih: 2026-10-25. Kaynaklar CC0 1.0 Universal: ambientCG (https://docs.ambientcg.com/license/ , 'All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License'), Poly Haven (https://polyhaven.com/license). Atif zorunlu degil, yine de kaydedilmistir.

## ambientCG (1K-JPG)
| id | kaynak | dosyalar |
|---|---|---|
| PavingStones150 | https://ambientcg.com/view?id=PavingStones150 | color, normal, roughness, ao |
| PavingStones141 | https://ambientcg.com/view?id=PavingStones141 | color, normal, roughness, ao |
| Bricks113A | https://ambientcg.com/view?id=Bricks113A | color, normal, roughness, ao |
| Bricks106A | https://ambientcg.com/view?id=Bricks106A | color, normal, roughness, ao |
| RoofingTiles013A | https://ambientcg.com/view?id=RoofingTiles013A | color, normal, roughness, ao |
| RoofingTiles014A | https://ambientcg.com/view?id=RoofingTiles014A | color, normal, roughness, ao |
| Ground111 | https://ambientcg.com/view?id=Ground111 | color, normal, roughness, ao |
| Ground110 | https://ambientcg.com/view?id=Ground110 | color, normal, roughness, ao |
| Ground109 | https://ambientcg.com/view?id=Ground109 | color, normal, roughness, ao |
| Grass005 | https://ambientcg.com/view?id=Grass005 | color, normal, roughness, ao |
| Grass001 | https://ambientcg.com/view?id=Grass001 | color, normal, roughness, ao |
| Rock064 | https://ambientcg.com/view?id=Rock064 | color, normal, roughness, ao |
| Rock058 | https://ambientcg.com/view?id=Rock058 | color, normal, roughness, ao |
| Snow015 | https://ambientcg.com/view?id=Snow015 | color, normal, roughness, ao |
| Gravel043 | https://ambientcg.com/view?id=Gravel043 | color, normal, roughness, ao |
| Planks037A | https://ambientcg.com/view?id=Planks037A | color, normal, roughness, ao |

## Poly Haven HDRI (2K .hdr)
| id | kaynak |
|---|---|
| belfast_sunset | https://polyhaven.com/a/belfast_sunset |
| golden_gate_hills | https://polyhaven.com/a/golden_gate_hills |
| aarfontein_dusk | https://polyhaven.com/a/aarfontein_dusk |

## Türetilmiş paketler (2026-10-25)
- `client/public/assets/pbr_packed/` (`tools/pack_pbr.py` ile üretilir): ambientCG CC0 dokularının 512 px'e küçültülüp paketlenmiş hali. `terrain_<katman>_cr.webp` = renk (RGB) + pürüzlülük (A); `terrain_<katman>_na.webp` = normal.xy (RG) + AO (B); `orm_<ad>.jpg` = AO (R) + pürüzlülük (G); `<ad>_color.jpg`, `<ad>_normal.jpg`. Katman eşlemesi: stone=PavingStones150, dirt=Ground109, grass=Grass005, mud=Ground110, rock=Rock058, snow=Snow015; wall=Bricks113A, wall2=Bricks106A, roof=RoofingTiles014A, roofdark=RoofingTiles013A, plank=Planks037A. Lisans değişmez (CC0).
- HDRI kullanımı: `golden_gate_hills` (gündüz), `belfast_sunset` (sabah/akşam), `aarfontein_dusk` (alacakaranlık/gece) — `client/src/render/Hdri.ts` (gökyüzü kutusu + IBL).
