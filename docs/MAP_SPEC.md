# Harita Şartnamesi (KO ölçeği) - 2026-10-25

Kullanıcı: "harita çok küçük ve kalitesiz, KO haritasıyla alakası yok." Sebep: dünya 240 m, şehir yarıçapı 48 m ve sunucu hareketi 42 m'lik daireye kenetliyordu. Yeni ölçek aşağıda. **Tasarım verisi `packages/shared/src/worldLayout.ts` içindedir (kaynak gerçek budur; sayıları buradan oku, kopyalama).**

## Ölçek ve düzen
- Dünya 1200x1200 m (oynanabilir ±560), merkez (0,0) Moradon meydanı. Karakter 6,5 m/sn: şehri kapıdan kapıya geçmek ~55 sn, dünyayı ~3 dk (KO hissi).
- **Moradon:** 360x360 m surlu şehir (duvar yüksekliği 12 m, kalınlık 6 m), 4 kapı (28 m açıklık) K/D/G/B, 12 kule (köşe + kapı yanları). Orta meydan yarıçap 45 m + çeşme. Eksen yolları 16 m, çember yol (yarıçap 110 m, 10 m). Mahalleler: KD tapınak, KB demirci/zırhçı/kışla, GD pazar yeri (12 tezgâh) ve han, GB düello arenası (r=42) ve han, aralarda ~26 ev.
- **Dış dünya (kapılardan çıkınca):** Doğu: Karus Ovası (sv 1-10), Batı: El Morad Ovası (sv 1-10), Kuzey: Dağ Geçidi (sv 10-20), Güney: Karanlık Orman (sv 10-20) + göl `LAYOUT_LAKE`, köşeler: Sınır Toprakları (sv 20-30). Çevrede 560 m ötesi dağ halkası (görsel sınır).
- Arazi: şehir ve çevresi (`FLAT_HALF`=210) düz; dışarısı tepeli (0-25 m), uzakta dağlar yükselir (>100 m). Göl çukurda (su yüzeyi y=-1,5).
- Stil: `docs/ART_DIRECTION.md` (sıcak toprak zemin, mor/turkuaz çatılar, dağ silueti). KO referans ekran görüntüsü: renkli süslü Doğu mimarisi, geniş toprak meydan, arkada kayalık dağlar.

## İŞ 1 - `cloud-map-core` (sunucu + paylaşılan; istemciye DOKUNMAZ)
Sahip olduğu dosyalar: `packages/shared/src/worldLayout.ts` (yalnızca tutarlılık düzeltmeleri; yapıyı değiştirme), yeni `packages/shared/src/worldQuery.ts`, `server/src/world/**` (yeni), `server/src/index.ts`, `server/src/monsters.ts`, `packages/shared/src/index.ts` (yalnızca `GAME_CONFIG` kenetleme sabitleri).
1. `worldQuery.ts` (istemci ve sunucu ortak, saf fonksiyonlar): `groundHeight(x,z)` (düz şehir, tepeli dış, dağ, göl çukuru; deterministik gürültü, `LAYOUT.SEED`), `resolveMovement(from, to, radius)` (duvar dikdörtgenleri, kule daireleri, `blocks:true` bina ayak izleri, göl dairesi ile kayarak çarpışma; kapı açıklıklarından geçilir), `isInsideBounds`, `zoneAt(x,z)` (`getLayoutZone`).
2. Sunucu: `GAME_CONFIG.ARENA_RADIUS` kenetlemesini (`index.ts` 2 yerde, `monsters.ts` 1 yerde) kaldır; hareket artık `resolveMovement` + `PLAYABLE_HALF` ile; y koordinatı sunucuda `groundHeight` ile hesaplanır ve `PlayerPublicState.position.y`'ye yazılır (istemci arazi üstünde yürür). Hız sınırı korunur (yeni mesafeler için speedhack kontrolü bozulmasın).
3. Doğma: `LAYOUT_SPAWNS` (Karus/El Morad/respawn); eski rastgele doğma 4-10 m yerine bunlar.
4. Yaratıklar: `server/data/monsters.json` ve `monsters.ts` spawn noktalarını `LAYOUT_ZONES[*].monsters/levelMin/levelMax` ile üret: her dış bölgede seviye aralığına uygun, bölgeye dağılmış, yoğunluk ~1 yaratık/2000 m², toplam üst sınır 160 (performans), şehir güvenli (yaratık yok). Yaratık yürüyüş/kovalama da `resolveMovement` kullanır ve kendi bölgesinden çok uzağa kaçmaz (leash).
5. PvP/güvenli bölge: şehir içinde (arena hariç) oyuncu-oyuncu saldırısı reddedilir (`ACTION_DENIED` yeni neden `SAFE_ZONE`); arenada serbest.
6. Testler (Vitest): çarpışma (duvara/kuleye/binaya/göle girememe, kapıdan geçiş, köşelerde takılmama), sınır kenetleme, `zoneAt`, spawn dağılımı, güvenli bölge reddi. Mevcut 106 testi bozma. `npm run build` ve test geçmeli. Dal: `cloud/map-core`.

## İŞ 2 - `cloud-map-view` (istemci; sunucuya DOKUNMAZ)
Sahip olduğu dosyalar: `client/src/world/**`, `client/src/scene/MoradonWorld.ts` (yeniden yazılabilir), `client/src/ui/MinimapUi.ts`, yeni `client/src/ui/WorldMapUi.ts`; `ArenaScene.ts`'e yalnızca dünya kurulumu çağrısı (eski dar arena/halka/sütun kurulumunu kaldır).
1. Arazi: 1200 m için parçalı (chunk) mesh veya LOD'lu tek mesh, `groundHeight` ile aynı yüksekliği kullan (iş 1 paralelinde `worldQuery.ts` gelene kadar `worldLayout.ts` + kendi geçici fonksiyonunu yaz, sonra ikisini birleştir; imza: `groundHeight(x,z): number`). Zemin dokusu karışımı (splat/weights): meydan ve çember yol taş (`/assets/tex_path.png`), ana yollar toprak (`tex_dirt.png`), çevre çim (`tex_grass.png`), dağlar kaya; çok düşük tekrar yapay görünmesin (iki ölçekli karışım).
2. Şehir: `LAYOUT_WALLS` boyunca surlar (tuğla/taş materyal, mazgal), `LAYOUT_TOWERS` kuleleri (`bld_tower.glb`), kapılar (`bld_gate.glb`) `LAYOUT_GATES`'e; `LAYOUT_BUILDINGS`'i modeliyle yerleştir (`client/public/models/ai/<model>.glb`, ayak izine ölçekle, `rotY`); çeşme, tezgâhlar, pazar yeri; yol boyunca fener (`prop_lantern`, 30 m aralıkla) ve bayrak (`prop_banner`); aynı modelden çok kopya için `createInstance`/`thinInstances`.
3. Dış dünya: bölgelere göre ağaç/kaya dağılımı (`LAYOUT_DECOR`, instanced; `nat_tree_oak/pine`, `nat_rocks`), çim/çalı, göl su yüzeyi (basit su materyali), çevre dağ halkası (düşük çokgen kaya silueti + sis), yol izleri. Uzak nesneler için mesafeyle sis ve kamera uzaklık kırpma; görüntülenebilir mesh sayısı bütçesi (<~1500 aktif).
4. Minimap ve dünya haritası: `WORLD`/`WORLD_ZONES` (eski) yerine `LAYOUT_*` verisinden çizen canvas haritası: sur, kapılar, yollar, binalar (türüne göre ikon/renk), bölgeler (renk), göl, oyuncu/yaratık noktaları; `M` tuşuyla tam ekran dünya haritası (bölge adları, seviye aralıkları, oyuncu konumu); minimap oyuncuyu merkezler ve döner/kaydırır.
5. Performans: orta seviye GPU'da 60 fps hedefi (kapıda, meydanda, sahra ortasında ölç); toplam indirme (modeller + dokular) makul. Konsol temiz.
6. `client/public/_viewer/map.html`: ağsız harita demosu (serbest kamera, bölge ışınlama düğmeleri). Dal: `cloud/map-view`.

## Ortak kurallar
- Hiçbir orijinal KO varlığı/haritası kopyalanmaz; yalnızca düzen **felsefesi** (surlu merkez şehir, çevresinde ulus ovaları ve seviyeli bölgeler).
- `worldLayout.ts` sayıları değişirse iki taraf da etkilenir: değişiklik yapacaksan `docs/AGENT_BOARD.md`'ye yaz ve birleştirmeyi Claude yapar.
