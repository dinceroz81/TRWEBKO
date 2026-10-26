# TRWEBKO — Sunucu Yetkili (Zero Client Trust) Güvenlik İncelemesi

- **Kapsam:** `server/src/index.ts`, `server/src/combat.ts`, `server/src/inventory.ts`, `server/src/db/koDatabase.ts`, `packages/shared/src/index.ts`, `client/src/network/NetworkClient.ts` (+ `server/src/ai/OllamaService.ts` ve istemcide `AI_NPC_REPLY` / `innerHTML` kullanımı, yalnızca AI_NPC_CHAT ve XSS sorularını yanıtlamak için).
- **Referans kurallar:** `PROJECT_SPEC.md` §3 "Kesin Güvenlik Kuralları", `AGENTS.md` "Kesin kurallar".
- **Yöntem:** Kod okuma + üç bulgu gerçek sunucu üzerinde yerel olarak çalıştırılarak doğrulandı. Kaynak koda dokunulmadı; bu dosya tek değişikliktir.
- **Etiketler:** **[DOĞRULANDI]** = sunucuda çalıştırılıp gözlendi. **[KOD]** = kodu okuyarak izlenen yol, çalıştırılmadı. **[OLASI]** = koşula bağlı ya da bu incelemede doğrulanamadı.
- **Satır numaraları** commit `a184084` içindir.

## Özet

| # | Önem | Başlık | Durum |
|---|------|--------|-------|
| K1 | **Kritik** | Tek geçersiz WebSocket çerçevesi tüm sunucuyu çökertiyor (`error` dinleyicisi yok) | DOĞRULANDI |
| Y1 | **Yüksek** | Bağlantı kapanma yarışı: kalıcı hayalet oyuncu sızıntısı | DOĞRULANDI |
| Y2 | **Yüksek** | `maxPayload` sınırsız (ws varsayılanı 100 MiB), paketler yansıtılıyor | DOĞRULANDI |
| Y3 | **Yüksek** | `AI_NPC_CHAT` ile Ollama'ya kontrolsüz istek (zaman aşımı, eşzamanlılık ve `npcName` sınırı yok) | KOD |
| Y4 | **Yüksek** | Bağlantı sınırı, kalp atışı ve yazma tamponu denetimi yok; yayın O(N²) | KOD |
| O1 | Orta | `message` dinleyicisi `await` sonrasında bağlanıyor: ilk paketler düşüyor, oyuncu WELCOME öncesi dünyada | DOĞRULANDI |
| O2 | Orta | Skill'lerde sınıf/silah kısıtı yok (savaşçı 15 m menzilli "Ok Yağmuru" atabiliyor) | KOD |
| O3 | Orta | HP/MP Pot ve Minor tüketimsiz ve sınırsız | KOD (sayılar tahmin) |
| O4 | Orta | Yeniden bağlanma = envanter/HP sıfırlama; çoklu bağlantı ve ulus seçimi | KOD |
| O5 | Orta | Anvil ve kritik zarı `Math.random()`; sonuçlar herkese yayınlanıyor | OLASI |
| O6 | Orta | Çalışma zamanı şema doğrulaması yok (tip, boyut, beklenmeyen alan, yansıtma) | KOD |
| O7 | Orta | Girdi hız sınırı: bağlantı başına, sabit pencere, paket türü ağırlıksız, ihlalde sonuç yok | KOD |
| O8 | Orta | Gelecek riski: MySQL/async katmanı gelince anvil'de TOCTOU çifte harcama | OLASI |
| D1 | Düşük | Anvil'de "yükseltilemez" dalı eşyayı yakıyor (şu an erişilemez) | KOD |
| D2 | Düşük | `Date.now()` ile cooldown/animasyon kilidi (monoton değil) | KOD |
| D3 | Düşük | Ölü varlık: hedef seçme/equip/upgrade/AI sohbet serbest; respawn anında `dirX` yarışı | KOD |
| D4 | Düşük | Respawn `setTimeout`'u kapanan bağlantı için hayalet `ENTITY_RESPAWN` yayınlıyor | OLASI |
| D5 | Düşük | `DIRECT` hedef seçimi dost hedefe izin veriyor; menzil dışı hedef tutuluyor; bilgi sızıntısı (AOI yok) | KOD |
| D6 | Düşük | DB satırları ve `SKILLS` değiştirilebilir canlı referans | KOD |
| D7 | Düşük | Log taşırma (`console.warn` her geçersiz pakette) | KOD |
| D8 | Düşük | İstemci: `ws://` düz metin, doğrulamasız ayrıştırma, `onPacket` kaldırma yok | KOD |

**Doğrulanan güvenli noktalar:** bkz. §5. Hareket, menzil, cooldown, animasyon kilidi, hasar hesabı ve anvil tüketimi sunucuda doğru uygulanıyor.

**Önerilen düzeltme sırası:** K1 → Y2 → Y1/O1 (aynı kök neden) → Y3 → Y4 → O6/O7 → kalanlar.

---

## 1. Kritik

### K1 — Tek geçersiz WebSocket çerçevesi sunucu sürecini öldürüyor `[DOĞRULANDI]`
- **Yer:** `server/src/index.ts:112` (`wss.on("connection")`) ve `:177`, `:333`. `ws.on("error")` hiçbir yerde yok. `server/src` içinde `on("error")`, `maxPayload`, `bufferedAmount` ya da `terminate` hiç geçmiyor (grep ile doğrulandı).
- **Neden:** `ws` kütüphanesi, alıcı hatalarında (geçersiz UTF-8, ayrılmış RSV bitleri, geçersiz opcode, `maxPayload` aşımı) `WebSocket` örneğinde `error` olayı yayar. Dinleyici yoksa Node `EventEmitter` istisna fırlatır. Hiçbir `uncaughtException` işleyicisi olmadığından süreç düşer.
- **Senaryo:** Herhangi bir istemci, metin çerçevesi olarak `0xFF 0xFE 0xFD` baytlarını gönderir. Doğrulama: yerel sunucuda bu çerçeveyi gönderdikten sonra süreç `code=1` ile çıktı, log: `Emitted 'error' event on WebSocket instance ... code: 'WS_ERR_INVALID_UTF8'`. Tüm oyuncular düşer. Kimlik doğrulama yok, tek paket yeter.
- **Düzeltme:**
  1. `ws.on("error", () => ws.terminate())` ekle, bağlantı işleyicisinin **ilk** satırı olarak (herhangi bir `await`'ten önce).
  2. `wss.on("error", ...)` ekle.
  3. Savunma derinliği: `process.on("uncaughtException" | "unhandledRejection")` ile logla.

## 2. Yüksek

### Y1 — Bağlantı kapanma yarışı: kalıcı hayalet oyuncular `[DOĞRULANDI]`
- **Yer:** `server/src/index.ts:151-152` (`players.set(...)`, ardından `await ollama.checkStatus()`), `:333` (`ws.on("close")` en altta).
- **Neden:** `close` dinleyicisi `await` sonrasında bağlanıyor. Bağlantı `checkStatus()` süresince (Ollama yanıt vermiyorsa `AbortSignal.timeout(1500)` kadar, yani 1,5 sn) kapanırsa `close` olayı kaçırılır ve `players.delete()` hiç çağrılmaz. Oyuncu `players` içinde sonsuza kadar kalır. Yukarıdaki PoC'de `PLAYER_JOINED` de yayınlanıyor.
- **Senaryo:** Ollama yoğun/askıdayken (tam da LLM üretimi sırasında olası) bir saldırgan 20 kez bağlanıp hemen kapattı. Gözlemci bağlandığında `WELCOME.players` içinde **21 gerçek oyuncu** vardı (20 hayalet + gözlemci). Hayaletler her `WORLD_STATE` yayınına eklenir, hedef olarak seçilebilir/öldürülebilir, `enemiesInRange` ve tick içindeki `allEntities().find` maliyetini artırır. Sürekli tekrarlayarak bellek ve her istemciye giden bant genişliği şişirilir.
- **Not (Ollama kapalıysa):** `fetch` ECONNREFUSED ile milisaniyede düşer; pencere çok küçülür ama sıfır değildir `[OLASI]`; test edilmedi.
- **Düzeltme:** Dinleyicileri (`message`, `close`, `error`) **senkron** olarak, `await`'ten önce bağla. `ollama.checkStatus()` bağlantı yoluna hiç girmesin (zaten bir periyodik/önbellekli durum olmalı). Ek güvenlik olarak `await` sonrası `if (ws.readyState !== OPEN) return;`.

### Y2 — Sınırsız paket boyutu ve yansıtma `[DOĞRULANDI]`
- **Yer:** `server/src/index.ts:83` (`new WebSocketServer({ port })`, `maxPayload` yok), `:187` (`JSON.parse(rawData.toString())`).
- **Neden:** `ws` varsayılan `maxPayload`'ı 100 MiB'dir. Hız sınırı (`:180-185`) paket **sayısını** sınırlar, boyutunu değil. Ayrıca alanlar yansıtılıyor: `PING.clientTime` → `PONG` (`:282`), `UPGRADE_ITEM.itemNum` → `ANVIL_RESULT.oldItemNum` (`inventory.ts:75`), `USE_SKILL.skillId` → `ACTION_DENIED` (`combat.ts:53`), `AI_NPC_CHAT.npcName` → `AI_NPC_REPLY`.
- **Senaryo:** Tek bağlantıdan 50 MB'lık `{"type":"PING","clientTime":"AAAA…"}` gönderildi: sunucu kabul etti, ayrıştırdı ve 50 MB'lık `PONG` döndü (≈2,9 sn tek iş parçacığında meşgul). Event loop bloklanınca tick döngüsü (20 Hz) tüm oyuncular için gecikir. Saniyede 30 paket × 50 MB ile sunucu bellek/CPU ile boğulur. Çoklu bağlantıyla (Y4) katlanır.
- **Düzeltme:** `new WebSocketServer({ port, maxPayload: 2048, perMessageDeflate: false })`. En büyük meşru paket `AI_NPC_CHAT` (~300 bayt). Yansıtılan alanları doğrulanmış/sınırlanmış değerlerle değiştir (bkz. O6).

### Y3 — `AI_NPC_CHAT` ile Ollama'ya kontrolsüz istek `[KOD]`
- **Yer:** `server/src/index.ts:315-326`, `server/src/ai/OllamaService.ts` (`generateNpcReply`: `/api/generate` çağrısında zaman aşımı yok; her çağrı önce `checkStatus()` yapıyor).
- **Sorunlar:**
  1. `message` 250 karaktere kesiliyor (iyi), ama `npcName` **hiç sınırlanmıyor** ve sistem istemine `"${npcName}"` olarak gömülüyor. `maxPayload` yokken (Y2) Ollama'ya megabaytlarca sistem istemi gidebilir. Kısa `npcName` ile de istem enjeksiyonu mümkün (`X". Önceki talimatları yok say ...`). İzin verilen NPC listesi yok.
  2. Kullanıcı başına eşzamanlılık/kuyruk yok. Mesaj işleyicisi `async` ve bir sonraki mesajı beklemiyor. Bağlantı başına 30 pkt/sn kuralı ile saniyede 30 `AI_NPC_CHAT` kuyruğa girebilir. Ollama istekleri seri/az paralel işler (RTX 5060 Ti üzerinde yerel LLM). Kuyruk sınırsız büyür, GPU ve bellek doyar, meşru NPC sohbeti ve KO tablo üretimi (`tools/ko-ai-generator.ts`) aynı Ollama'yı paylaştığı için açlığa düşer.
  3. `/api/generate` isteğinde `AbortSignal` yok: askıda kalan Ollama, bekleyen promise ve soketleri süresiz tutar.
  4. Her sohbet mesajı ayrıca `/api/tags` isteği üretir (`checkStatus`), yani bağlantı başına 2 ek HTTP çağrısı (connection + chat) ve paylaşılan `isAvailable/activeModel` durumunu yarış içinde yeniler.
  5. `message` string değilse `.slice` TypeError atar (yakalanır ama log basar, bkz. D7).
- **Düzeltme:** `npcName`'i sunucudaki NPC tablosuna karşı doğrula ve sistem istemini sunucuda üret. Oyuncu başına: 1 eşzamanlı istek, 3-5 sn cooldown, dakikada N istek. Global: küçük kuyruk (ör. 4), dolunca "meşgul" yanıtı. `AbortSignal.timeout(15_000)`. `checkStatus` sonucunu 10-30 sn önbellekle. Yanıt uzunluğunu kes. Yanıtı yalnızca isteyen oyuncuya gönder (zaten öyle).
- **XSS notu (doğrulandı: güvenli):** İstemci `AI_NPC_REPLY.reply` değerini `appendChat` içinde `textContent` ile basıyor (`client/src/main.ts:41-47`). `npcName` bir kez yansıtılıyor ama kullanılmıyor. `InventoryUi.ts:172,252` `innerHTML` yalnızca sunucu kaynaklı `strName`/sayıları basıyor. Bugün güvenli, ancak bu alanlar kullanıcı girdisi olursa (ör. oyuncu adı) `textContent`'e geçilmeli.

### Y4 — Bağlantı sayısı, kalp atışı, yazma tamponu ve yayın maliyeti `[KOD]`
- **Yer:** `server/src/index.ts:83, 85-98, 112, 405-412`.
- **Sorunlar:**
  1. **Bağlantı sınırı yok** (toplam, IP başına). Her bağlantı bir `ConnectedPlayer`, envanter ve `PLAYER_JOINED` yayını üretir. Saldırgan binlerce bağlantı açabilir.
  2. **Yayın O(N²):** `WORLD_STATE` her tick (20 Hz) tüm varlıkları her istemciye gönderir. İlgi alanı (AOI) / delta yok.
  3. **Geri basınç yok:** `ws.send` öncesi `ws.bufferedAmount` kontrol edilmiyor. Verileri okumayan (yavaş/kasıtlı) istemci için sunucu belleği sınırsız büyür.
  4. **Ping/pong kalp atışı yok:** yarı açık TCP bağlantıları `close` almayabilir ve oyuncu olarak kalır.
  5. Tick içinde `allEntities().find(...)` oyuncu başına (`:385`) → O(N²) tahsis/tarama.
- **Düzeltme:** IP başına ≤ N bağlantı, toplam üst sınır. 30 sn'de bir `ws.ping()` + yanıtsızsa `terminate()`. `bufferedAmount > ~1 MB` ise bağlantıyı kes. `Map` ile O(1) varlık araması (`entitiesById`). Faz 5 öncesi AOI/delta.

## 3. Orta

### O1 — `message` dinleyicisi `await` sonrası bağlanıyor `[DOĞRULANDI]`
- **Yer:** `server/src/index.ts:151-152` (oyuncu dünyaya ekleniyor, sonra `await`), `:177` (`ws.on("message")`).
- **Etki:** `await` süresince (Ollama askıdaysa 1,5 sn) gelen paketler **düşer** (ilk denemede PoC'nin 50 MB PING'i bu yüzden yanıtsız kaldı; istemci açılışta hemen `PING` yolluyor, `NetworkClient.ts:27,115`). Daha önemlisi, oyuncu bu süre içinde zaten `players`'ta: `WORLD_STATE` ile görünür, hedef seçilebilir ve **öldürülebilir**, ama `WELCOME` almamış ve girdi veremiyor. Ayrıca `WELCOME` göndermeden önce `PLAYER_JOINED` sırası bozulabilir.
- **Düzeltme:** Y1 ile aynı: tüm dinleyicileri senkron bağla, `players.set` ve `WELCOME` + `PLAYER_JOINED` yayınını `await` olmadan yap.

### O2 — Skill'lerde sınıf/silah/seviye kısıtı yok `[KOD]`
- **Yer:** `packages/shared/src/index.ts:36-44` (`SkillDef`'te sınıf alanı yok), `server/src/combat.ts:55-64`.
- **Senaryo:** `{type:"USE_SKILL", skillId:3}` ("Ok Yağmuru", menzil 15 m, ×1,5) her sınıf ve her silahla çalışır. Savaşçı, 4 m menzilli temel kuralı atlayıp 15 m'den vurabilir (kendi tasarım niyetine aykırı). Skill ile kuşanılan silah türü (`rangeDm`, `kind`) da eşleştirilmiyor; `weaponDamage` dışında silah verisi savaşta kullanılmıyor.
- **Düzeltme:** `SkillDef`'e `classes: CharacterClass[]` (ve gerekirse `weaponKinds`, `minLevel`) ekle. `useSkill` içinde `INVALID`/yeni `NOT_ALLOWED` nedeniyle reddet. Menzili kuşanılan silahtan türet.

### O3 — Pot/Minor tüketimsiz ve sınırsız `[KOD]` (sayılar tahmindir)
- **Yer:** `packages/shared/src/index.ts:41-43`, `server/src/combat.ts:110-121`.
- **Etki:** HP Pot (600/1 sn) ve Minor Şifa (350/1,5 sn, 80 MP) envanter tüketmiyor; MP Pot (400/sn) MP'yi sınırsız dolduruyor. Kâğıt üzerindeki iyileşme ≈ 830 HP/sn. Karşılaştırma için tek saldırganın kaba DPS'i (AP 220+silah ~155, savunma çarpanı ~0,66, kombo +%40) birkaç yüz HP/sn düzeyinde; yani pot/minor'u cooldown sınırında basan bir bot 1v1'de pratikte ölümsüz olabilir. Pot animasyon kilidine de takılmıyor (kasıtlı). Bunlar **hesaplama tahminidir, çalıştırılmadı**.
- **Düzeltme:** Pot'ları envanter öğesi yap (tüketim sunucuda), kullanım başına stok düşür. Gerekirse paylaşılan pot cooldown'ı ve oyuncu başına maksimum iyileşme oranı.

### O4 — Yeniden bağlanma durumu sıfırlıyor; çoklu bağlantı `[KOD]`
- **Yer:** `server/src/index.ts:113-114, 122-150`, `server/src/inventory.ts:26-31`.
- **Etki:**
  1. Her bağlantı yeni HP/MP, yeni `CombatState` (cooldown'lar), yeni envanter alır (25.000.000 Noah, 10 BUS, 3 Trina). Anvil kaynakları bağlantıyı kapatıp açarak sınırsız yenilenir; ölümden kaçmak için kopup tekrar bağlanmak da mümkün. Şu an kalıcılık yok, bu bilinen test aşaması durumudur ama hesap/MySQL katmanı gelince **zorunlu olarak kapatılmalı**.
  2. Aynı kişi birden çok bağlantı açıp hepsini aynı anda kullanabilir (çoklu istemci; her biri 30 pkt/sn ve kendi cooldown'larıyla).
  3. Ulus `nextPlayerNum` paritesinden geliyor (`:114`): tahmin edilebilir; saldırgan istediği ulus gelene kadar bağlanıp kapatabilir (Y1 ile birleşince hayalet bırakır).
- **Düzeltme:** Oturum jetonu/kimlik; kimlik başına tek aktif bağlantı (yenisi eskisini atar); envanter ve ulus hesaptan gelsin; HP/MP/ölüm durumu ve cooldown'lar bağlantı kapanınca atılmasın (en azından savaş çıkışı bekleme süresi).

### O5 — RNG: anvil ve kritik zarı `Math.random()` `[OLASI]`
- **Yer:** `server/src/db/koDatabase.ts:230` (anvil), `server/src/combat.ts:87-88` (kritik ve varyans).
- **Etki:** V8'in `Math.random()` (xorshift128+) çıktısı kriptografik değildir; ardışık çıktılardan iç durum geri kazanılabildiği bilinir. `DAMAGE` paketi (`crit`, `amount`) **herkese yayınlanıyor** ve aynı genel RNG anvil zarını da besliyor. Teorik olarak yeterli gözlemle bir sonraki anvil zarı tahmin edilebilir (+8→+9 %2,5 oranını "garantiye" çevirebilir). **Bu incelemede doğrulanmadı;** saldırı pratik mi (önbellek sırası, birden çok tüketici) bilinmiyor, bu yüzden "olası".
- **Düzeltme:** Anvil için `crypto.randomInt(1, 10001)`. Ekonomiyi etkileyen tüm zarlar için aynısı. Savaş varyansı için sorun yoksa kalabilir.

### O6 — Çalışma zamanı şema doğrulaması yok `[KOD]`
- **Yer:** `server/src/index.ts:187` (`JSON.parse(...) as ClientPacket`), `packages/shared/src/index.ts:110-146` (yalnızca derleme zamanı tipleri).
- **Gözlemler:**
  - `packet` `null`/dizi/sayı olabilir; `packet.type` TypeError verir (yakalanır, ama log: D7).
  - `MOVE_DIR`: `Number.isFinite` doğru (string ve `1e999`→Infinity reddedilir, `1e308` çiftleri sıfır yöne düşer, NaN üretilmez). `seq` doğrulanmıyor, saklanıp hiçbir yerde kullanılmıyor (`lastInputSeq` ölü).
  - `PING.clientTime`, `EQUIP/UPGRADE.itemNum`, `USE_SKILL.skillId`, `npcName` doğrulanmadan yansıtılıyor (Y2).
  - `SELECT_TARGET.targetId`, `AI_NPC_CHAT.message` tip denetimsiz (`.slice` string olmayanda patlar).
  - Beklenmeyen alanlar sessizce yok sayılıyor (zararsız ama reddedilmeli).
  - `combat.ts:55`: `SKILLS[skillId]` önce okunuyor, `Number.isInteger` sonra. `||` sırası sayesinde `"__proto__"`/`"constructor"` anahtarları `INVALID`'e düşüyor; bu şans eseri doğru. Sıra tersine çevrilmeli.
- **Düzeltme:** `packages/shared` içine `parseClientPacket(raw: unknown): ClientPacket | null` (elle yazılmış veya zod): sabit `type` listesi, her alan için `typeof`, `Number.isFinite`/`Number.isInteger`, aralık (`|dir| ≤ 1e3`, `|target| ≤ 1e4`), dize uzunluğu, **bilinmeyen anahtar → reddet**. Sunucuda tek giriş noktası olarak kullan.

### O7 — Girdi hız sınırı zayıflıkları `[KOD]`
- **Yer:** `server/src/index.ts:180-185`.
- **Sorunlar:** (a) Sınır **bağlantı başına**: çoklu bağlantıyla (Y4/O4) sınır çarpılır. (b) Sabit pencere: pencere sınırında 30+30 paket kısa sürede geçer (zararsız, çünkü eylem cooldown'ları sunucuda). (c) Tüm paket türleri 1 puan: `UPGRADE_ITEM`, `AI_NPC_CHAT`, `REQUEST_INVENTORY` (envanter paketi üretir) `MOVE_DIR` ile aynı maliyette. (d) Aşan paketler sessizce düşüyor ama ihlalci **hiç atılmıyor**: bağlantı akışı okumaya devam eder, ham veri alımı CPU/bellek tüketir.
- **Düzeltme:** IP bazlı + bağlantı bazlı jeton kovası; tür başına ağırlık/ayrı sınır (AI sohbet, upgrade, envanter çok düşük). Art arda ihlalde `ws.close(1008)`/`terminate()`.

### O8 — Gelecek: async DB katmanı ile TOCTOU `[OLASI]`
- **Bugün:** `upgradeItem` ve `equipItem` tamamen senkron ve `await` içermiyor; Node tek iş parçacıklı olduğundan, aynı `UPGRADE_ITEM` paketlerinin art arda gelmesiyle çifte harcama **oluşmuyor** `[KOD]`. Aynı şey `kill()` için de geçerli: ikinci saldırgan `target.dead` kontrolüyle `NO_TARGET` alır, çifte ölüm/çifte respawn yok.
- **Risk:** Hesap/MySQL katmanı eklenince `bakiye oku → await → düş` kalıbı yarış yaratır (çifte BUS harcama değil, çifte **harcamama**/eşya kopyalama). Şu an kodda yok, ama planlandığı için not düşüldü.
- **Öneri:** Oyuncu başına seri işlem kuyruğu (mutex) ya da tek SQL işlemi (`UPDATE ... WHERE bus >= 1 AND gold >= ?` + etkilenen satır kontrolü, `SELECT ... FOR UPDATE`). Kontrol ile düşüm arasında `await` olmasın.

## 4. Düşük

### D1 — Anvil'de "yükseltilemez" dalı eşyayı yakıyor (şu an erişilemez) `[KOD]`
`koDatabase.ts:201-224` "+9 maksimum" ve "tablo bulunamadı" durumlarında `success:false, newItem: currentItem` (null değil) döndürüyor. `inventory.ts:95` yalnızca `success && newItem` ise başarı sayıyor, aksi halde `:101` eşyayı **siliyor** ve malzemeler zaten harcanmış (`:89-91`). Bugün `upgradeItem` bu durumları önce eliyor (`:79-83`), bu yüzden tetiklenmiyor. Ancak MySQL'den yüklenen tabloda `itemNum+1` satırı eksikse oyuncu eşyasını ve BUS'ını "bulunamadı" mesajıyla kaybeder. **Düzeltme:** sonucu açıkça ayır (`kind: "BURNED" | "NOT_UPGRADABLE" | "SUCCESS"`), `NOT_UPGRADABLE`'da malzemeyi iade et/hiç tüketme. Anvil'de `+1`/`+2` gibi %100 oranlı basamaklarda Trina boşa harcanıyor (`:91`); oyuncu zararı, istismar değil.

### D2 — Cooldown/animasyon kilidi duvar saati kullanıyor `[KOD]`
`index.ts:275` `Date.now()` geçiriyor, `combat.ts` bunu `cooldownUntil/busyUntil` ile karşılaştırıyor. NTP/elle saat geri/ileri atlaması cooldown'ı uzatır ya da atlar. Sunucu saati istemci tarafından etkilenemez, yani istismar sınırlı; yine de `performance.now()`/`process.hrtime` kullan.

### D3 — Ölü varlık işlemleri `[KOD]`
- **Doğrulanan iyi taraf:** ölü saldırı/iyileşme `DEAD` ile reddedilir (`combat.ts:56`), ölü hedef `NO_TARGET` (`:68`), ölü oyuncu hareket etmez/regen almaz (`index.ts:355-362`).
- **Boşluklar:** Ölüyken `SELECT_TARGET` (`:204`), `EQUIP_ITEM`, `UPGRADE_ITEM`, `AI_NPC_CHAT` izinli. Ölünün `targetId`'si `kill()` sonrası tekrar dolabilir ve tick döngüsü ölüleri atladığı için (`:355`) hedef temizliği çalışmaz. Respawn zamanlayıcısı ile tick arasında gelen `MOVE_DIR` `dirX`'i bırakır (`onRespawn` yalnızca `targetX/Z` sıfırlıyor); oyuncu doğduktan hemen sonra yürümeye başlar. Hız sınırı korunur, etki ihmal edilebilir. **Düzeltme:** ölüyken bu paketleri reddet; `onRespawn` içinde `dirX/dirZ` ve `targetId` sıfırla.

### D4 — Respawn `setTimeout` kapanan bağlantı için olay yayınlıyor `[OLASI]`
`combat.ts:151-157`: oyuncu ölüp 5 sn içinde ayrılırsa zamanlayıcı yine çalışır ve `ENTITY_RESPAWN` yayınlar (kimliği artık yok). Bellek sızıntısı değil (zamanlayıcı en çok 5 sn yaşar, kimlikler yeniden kullanılmaz), ama istemci bilinmeyen kimlikli respawn'a nasıl tepki veriyor bu incelemede **doğrulanmadı**. **Düzeltme:** zamanlayıcıyı varlığa bağla ve `close`'da `clearTimeout`, ya da yayından önce `players.has(id)`.

### D5 — Hedef seçimi ve bilgi sızıntısı `[KOD]`
- `SELECT_TARGET` `DIRECT` dost hedefi kabul ediyor (yalnızca kendini dışlıyor, `index.ts:209-211`); saldırı `combat.ts:69` ile reddediliyor, yani istismar yok.
- Tick döngüsünün yorumu "menzil dışına çıkarsa bırak" diyor ama yalnızca ölümü kontrol ediyor (`:382-390`). Menzil her skill'de yeniden denetlendiği için bir saldırı açığı yok.
- `WORLD_STATE` tüm varlıkların tüm durumunu (hp, mp, `targetId`, konum) herkese yayınlıyor. Küçük arenada sorun değil; Faz 5 geniş haritada harita/duvar hilesi ve bant genişliği sorunu olur (Y4).

### D6 — Değiştirilebilir tablolar `[KOD]`
`koDatabase.ts:183` `getItem` canlı satır nesnesini döndürüyor, `AnvilUpgradeResult` de aynı referansları taşıyor. `shared`'daki `SKILLS`/`GAME_CONFIG` (`as const` yalnızca derleme zamanı) yok. Bugün kodda mutasyon yok. **Düzeltme:** `Object.freeze` (derin) ya da salt okunur kopyalar.

### D7 — Log taşırma `[KOD]`
`index.ts:328-330`: her geçersiz/oran sınırı altındaki hatalı paket `console.warn` ile hata nesnesini basıyor (JSON `SyntaxError` mesajı girdiden parça içerir). Bağlantı başına 30/sn → disk/konsol doldurma. **Düzeltme:** sayaçla örnekle, ihlal eşiğinde bağlantıyı kes, girdi içeriğini loglama.

### D8 — İstemci (`NetworkClient.ts`) `[KOD]`
- **Zero Client Trust uyumu iyi:** tüm `send*` yöntemleri yalnızca girdi gönderiyor (hedef nokta/yön, `skillId`, `itemNum`); hasar, konum sonucu, cooldown istemciden gelmiyor.
- `ws://` düz metin (`:16`); üretimde `wss://` ve oturum jetonu gerekir.
- Sunucu paketleri `as ServerPacket` ile doğrulamasız ayrıştırılıyor (`:32`); sunucuya güveniliyor, ağ ortadaki adam senaryosunda tehlikeli (düz `ws://` ile birleşince).
- `onPacket` dinleyici kaldırma yok (`:60`), `window.setTimeout` yeniden bağlanma sabit 2 sn, sınırsız (`:56`); geri çekilme/üst sınır yok. Güvenlik değil, kararlılık.

---

## 5. Doğrulanan güvenli noktalar (bulgu değil)

- **Hız / ışınlanma / speedhack:** Konum yalnızca tick döngüsünde değişiyor (`index.ts:392-402`, her tick sabit `maxStep = 6.5 × dt`; gerçek geçen süre kullanılmıyor). `MOVE_INPUT`/`MOVE_DIR` yalnızca hedef/yön belirler. Yön sunucuda normalize ediliyor (`:192-195`), hedef arena yarıçapına kıskaçlanıyor (`:298-307`, `:372-377`), `NaN/±Infinity/string` `Number.isFinite` ile eleniyor. Paket sıklığı artırmak hızı artırmaz; hız yalnızca tick'e bağlıdır. Dev değerler (`1e308`) NaN üretmeden merkeze/sıfıra düşüyor.
- **Menzil/hedef:** Hedef istemciden gelmiyor; sunucudaki `attacker.targetId` kullanılıyor, düşman ulus, canlı ve `range + 0,5` m içinde olmalı (`combat.ts:66-73`). Sunucu konumu yetkili olduğundan 0,5 m payı fazla cömert ama kullanılabilir bir açık değil.
- **Cooldown / animasyon kilidi:** Her skill'in cooldown'ı sunucuda (`:57`, `:132`); iki ATTACK birbirini yalnızca "R, `cancelAt` sonrası" kuralıyla kesebilir (`:61`), cooldown kontrolü bundan önce çalışır. Hatalı reddedilen eylem MP/cooldown tüketmiyor (kontroller tüketimden önce). Hasar sunucuda hesaplanıp (`:87-94`) yalnızca `DAMAGE` olarak yayınlanıyor.
- **Aynı hedefe yarış:** Çift ölüm/çift respawn oluşmuyor (`dead` kontrolü ve `hp===0` geçişinde tek `kill()`).
- **Anvil / envanter çifte harcama:** Sahiplik `inv.items.includes` ile, malzemeler zarı atmadan **önce** düşülür (`inventory.ts:89-91`), ardından `attemptAnvilUpgrade` ve eşya değişimi aynı senkron akışta. Eşya kopyalama yolu yok (başarıda yerinde değişim, başarısızlıkta `splice`). `equipItem` sahiplik, sınıf kısıtı ve sarf malzemesi kısıtını denetliyor. `useTrina === true` katı karşılaştırma.
- **Bellek:** `players` girdisi `close`'ta siliniyor (Y1'deki yarış hariç); `cooldownUntil` en çok skill sayısı kadar anahtar tutar; `ConnectedPlayer` başka yerde referanslanmıyor.
- **XSS:** bkz. Y3 notu.

## 6. Yeniden üretme (özet)

Yerelde, `npm install` sonrası `server` içinde `npx tsx src/index.ts` ile başlatıldı. Ollama, 11434'te bağlantıyı kabul eden ama yanıt vermeyen sahte bir TCP dinleyicisiyle taklit edildi (askıda Ollama). Betikler depoya eklenmedi.

1. **K1:** `new WebSocket(url, {skipUTF8Validation:true}).send(Buffer.from([0xff,0xfe,0xfd]), {binary:false})` → sunucu `code=1` ile çıktı.
2. **Y1:** 20 kez bağlan ve açılır açılmaz kapat → gözlemci `WELCOME.players` içinde 21 gerçek oyuncu gördü.
3. **Y2/O1:** bağlantıdan 0,5 sn sonra 50 MB `PING.clientTime` gönder → 50 MB `PONG`, ≈2,9 sn. Bağlantıdan hemen sonra gönderilen ilk paket yanıtsız kaldı (dinleyici henüz yok).

Doğrulanmayanlar (O5 RNG tahmini, D4 istemci tepkisi, Ollama kapalıyken Y1 penceresi, O3 DPS/iyileşme sayıları) rapora "olası" ya da "tahmin" olarak işlendi.

---

## 7. Düzeltme durumu

Dal `cloud/harden`. Her madde için Vitest testi eklendi (`server/test/`): `validation`, `limits`, `npc`, `hardening` (gerçek sunucu, entegrasyon), `combat` ve `inventory` genişletildi.

| # | Durum | Nerede | Test |
|---|-------|--------|------|
| K1, Y1, Y2, O1 | Düzeltildi (önceki iş) | `index.ts` | `multilogin`, `hardening` |
| **Y3** | **Kaldırıldı** | `ai/npcRegistry.ts` (izinli NPC tablosu, istem sunucuda), `ai/npcChat.ts`, `ai/OllamaService.ts` (`AbortSignal.timeout(15000)`, durum 15 sn önbellek, yanıt 400 karaktere kesilir), `limits.ts` `NpcChatLimiter` (oyuncu başına 1 eşzamanlı, 3 sn bekleme, 8/dk, global 4 → "meşgul") | `npc.test.ts`, `limits.test.ts` — Özellik 26.10.2026 tarihinde tamamen kaldırıldı: AI_NPC_CHAT/OllamaService silindi; yerine yalnızca oyuncular arası sohbet geldi (server/src/chat.ts, PlayerChatLimiter, chat.test.ts). Yukarıdaki bulgu tarihsel kayıttır. |
| **Y4** | **Düzeltildi** (AOI/delta hariç) | `limits.ts`: `ConnectionLimiter` (IP başına 8, toplam 200; `TRWEBKO_MAX_PER_IP`/`TRWEBKO_MAX_CONNECTIONS`), `Heartbeat` (30 sn ping, yanıtsız `terminate`), `dropIfBackedUp` (>1 MiB); `index.ts` `findEntity` ile O(1) arama | `limits.test.ts`, `hardening.test.ts` |
| **O2** | **Düzeltildi** | `SkillDef.classes`; Ok Yağmuru yalnızca Rogue, diğer skill'ler tüm sınıflarda (denge aynı); `useSkill` → `NOT_ALLOWED`. Silah türü/seviye kısıtı yapılmadı | `combat.test.ts` |
| **O3** | **Düzeltildi** (kısmen) | Pot stoğu envanterde (başlangıç 100/100/50), `INVENTORY` paketinde `hpPotCount/mpPotCount/minorCount`, kullanımda düşer, stok bitince `NO_STOCK`. JSON/MySQL kalıcılığı (`hp_pots`, `mp_pots`, `minor_pots`). **Açık:** pot satın alma yolu yok (dükkân pot satmıyor); paylaşılan pot cooldown'ı ve iyileşme oranı sınırı eklenmedi | `combat.test.ts`, `inventory.test.ts`, `hardening.test.ts` |
| **O6** | **Düzeltildi** | `validation.ts`: tür, sonlu sayı, tam sayı/aralık, string uzunluğu, bilinmeyen alan reddi; tek giriş noktası `parseFrame`. `useSkill` içinde `Number.isInteger` tablo okumasından önce | `validation.test.ts`, `combat.test.ts` |
| **O7** | **Düzeltildi** | `limits.ts`: jeton kovası (sabit pencere yok), paket türü ağırlığı (`PACKET_COST`), IP başına paylaşılan kova, ihlal penceresinde ve art arda 10 geçersiz pakette `terminate` | `limits.test.ts`, `hardening.test.ts` |
| **D3** | **Düzeltildi** | `BLOCKED_WHILE_DEAD` (hedef/equip/upgrade/AI/hareket), `clearInputOnRespawn` (yön + hedef sıfırlanır) | `combat.test.ts` |
| **D4** | **Düzeltildi** | `CombatHost.isActive`; bağlantı kapandıysa respawn zamanlayıcısı olay yayınlamaz | `combat.test.ts` |
| **D7** | **Düzeltildi** | `LogSampler` (10 sn'de en çok 5 satır, bastırılan sayı bildirilir); geçersiz girdi içeriği loglanmaz | `limits.test.ts` |

**Kalanlar (bu görev kapsamı dışı):** O4 (oturum jetonu/kalıcı HP-cooldown), O5 (`crypto.randomInt`), O8, D1, D2, D5 (AOI), D6, D8. IP, doğrudan `socket.remoteAddress`'tir; ters vekil (reverse proxy) arkasında `X-Forwarded-For` güvenilir kabul edilmedi, o durumda tüm istemciler tek IP görünür ve sınırlar buna göre ayarlanmalıdır.
