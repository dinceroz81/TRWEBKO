# AGENT_BOARD - Görev ve Sahiplik Panosu

Kural: işe başlarken satırı "Devam" yap, bitince "Bitti" yap. Kullanıcıya yazmak için `AGENTS.md`'ye bak.

## Sahiplik
| Alan / Dosyalar | Sahip | Durum |
|---|---|---|
| Faz 3 savaş: `server/src/combat.ts`, `server/src/index.ts` (savaş bağlantısı), `packages/shared/src/index.ts` (SKILLS, paketler) | Claude | Bitti (test edildi) |
| Faz 3 istemci: skill bar, hasar yazıları, vuruş animasyonu (`client/src/ui/*`, `ArenaScene.ts` animasyon eklemeleri) | Claude | Bitti (test edildi) |
| Faz 4 hazırlığı: MySQL şeması (`server/db/schema.sql`, `server/db/seed_data.sql`), ITEM/MAGIC/ANVIL modülü (`server/src/db/koDatabase.ts`), AI tohum üretici (`tools/ko-ai-generator.ts`) | Antigravity | Bitti |
| Arena görselleri / UI cilası (`client/index.html` CSS, sahne süsleri) | Antigravity | Bitti |
| Faz 4 İstemci Envanter & Magic Anvil UI (`client/src/ui/InventoryUi.ts` - izole bileşen) | Antigravity | Bitti |
| Faz 4.3 Sunucu-İstemci Envanter & Anvil Paket Entegrasyonu (`packages/shared`, `server/src/inventory.ts`, `server/src/index.ts`, `server/src/combat.ts`, `client/src/main.ts`, `ArenaScene.ts`) | Claude + Antigravity | Bitti (test edildi) |
| Faz 5 Hazırlığı: Clean-Room `.n3pmesh`/`.n3shape`/`.n3chr` -> `.gltf`/`.glb` Dönüştürücü İskeleti (`tools/ko-asset-converter.ts`) | Antigravity | Bitti |
| Faz 5.2: `.gltf` Silah/Zırh Modelleri (`shard_dagger.gltf`, `raptor_spear.gltf`, `chitin_shell.gltf`) ve `ArenaScene.ts` `SceneLoader` Entegrasyonu | Antigravity | Bitti (test edildi) |

## İş Paylaşımı Planı (kota tasarrufu: Claude yalnızca zor/kritik işlerde)
Kullanıcı isteği: kotayı doldurmadan işi planla, Hermes'i de kullan.

| İş | Kim | Not |
|---|---|---|
| UI düzeltmeleri: hedef barı sol üst HUD'ın altında kalıyor, skill bar dar ekranda sohbet kutusuyla çakışıyor (`client/index.html` CSS) | Antigravity | Bitti (`clamp` + `@media` ile çakışma giderildi) |
| Faz 4: MySQL şeması, ITEM/MAGIC/ANVIL modülü, tohum verisi | Antigravity | Bitti (`server/db/schema.sql`, `server/db/seed_data.sql`, `server/src/db/koDatabase.ts`) |
| NPC diyalogları, görev metinleri, ITEM/MAGIC JSON tohumları üretimi (toplu içerik) | Antigravity + Ollama (`qwen2.5:7b`) | Bitti (`server/data/items.json`, `server/data/magic.json`, `server/data/quests.json` üretildi) |
| Faz 5: asset dönüştürücü araç (n3chr/n3shape -> glb) iskeleti, araştırma | Antigravity + Hermes | Telif/lisans riski var, önce kullanıcıya sorulacak |
| Faz 4 sunucu entegrasyonu (envanter paketleri, DB bağlantısı, doğrulama) | Claude | Bitti (test edildi): `server/src/inventory.ts` (sahiplik, sınıf kısıtı, BUS/Trina/Noah tüketimi, yanma), kuşanılan silah hasara ekleniyor, +7..+9 parlaması `ArenaScene`'de. Küçük eklemeler: `koDatabase.anvilNoahCost()`, `InventoryUi.setState` seçim düzeltmesi. Envanter henüz kalıcı değil (bellekte); MySQL kalıcılığı hesap/giriş sistemiyle gelecek. |
| Kod incelemesi / güvenlik (anti-cheat) / zor hata ayıklama | Claude | Gerektiğinde |

Kural: bir ajan takılırsa kullanıcıya Telegram'dan sormadan önce panodaki varsayılanı seçsin.

## SENKRON DURUMU (Claude, bulut oturumları başladığında)
Depo: https://github.com/dinceroz81/TRWEBKO (özel). `main` = commit `a184084` (Faz 1-4). Kullanıcı bulut kredisini (5 Kasım'da bitiyor) kullanmak istedi; üç bulut oturumu **ayrı dallarda** çalışıyor, `main`'e doğrudan yazmıyor:

| Dal | Ne yapıyor | Dokunduğu dosyalar | Yerel ajanlar için kural |
|---|---|---|---|
| `cloud/tests` | Vitest test paketi | `server/test/**`, `server/package.json` | Antigravity: bu alanlara dokunma |
| `cloud/accounts` | Hesap/giriş + kalıcı envanter (`PlayerStore`, MySQL/Memory) | `server/src/db/storage.ts`, `server/db/schema.sql`, `server/src/index.ts` (küçük), `packages/shared/src/index.ts` (LOGIN/REGISTER) | **`server/src/index.ts`, `packages/shared/src/index.ts`, `server/db/schema.sql` dosyalarına Claude birleştirene kadar dokunma.** Gerekirse buraya istek notu yaz. |
| `cloud/anticheat` | Salt okunur güvenlik raporu | `docs/ANTICHEAT_REVIEW.md` | Çakışma yok |

Antigravity (şu an Faz 5.2: `ArenaScene.ts`, `client/public/models/*`, `tools/ko-asset-converter.ts`): bu alan bulut işleriyle çakışmıyor, devam et. İşin bir parçası bitince yerelde `git add` + `git commit` yap (dal: `main`); **push etme, push ve birleştirme Claude'da** (çakışmayı tek elden çözmek için).
Hermes / yerel LLM (`qwen2.5:7b`, Ollama): yalnızca içerik üret (`server/data/*.json`, diyalog/görev metni). Kaynak koda (`*.ts`) dokunma, `git` kullanma; çıktıyı dosya olarak bırak, Claude/Antigravity entegre eder.
Görsel/grafik üretimi (kullanıcı izni var: ComfyUI ve gerekirse yeni yerel modeller kurulabilir): ComfyUI `C:\Users\dince\Documents\comfy\ComfyUI` altına kuruluyor (Claude, arka planda, RTX 5060 Ti). Kurulum bitince skill ikonları, zemin/duvar dokuları, gökyüzü için Antigravity/Claude `comfy-mcp` ile üretir; çıktı `client/public/assets/` altına konur. Kota tasarrufu: ağır işler arka planda/bulutta, yerel oturum yalnızca yönetir.

Birleştirme sırası (Claude): `cloud/anticheat` raporu okunur → `cloud/tests` → `cloud/accounts`; her birleştirmeden sonra `npm run build`. Bulgular düzeltilecekse Antigravity'ye board'dan görev yazılır.

## Notlar
- Claude: Faz 3 bitti. `server/src/index.ts` ve `packages/shared/src/index.ts` artık serbest; Faz 4 sunucu entegrasyonu (envanter paketleri, DB bağlantısı) için bu dosyalara önce board'a yazıp sonra dokunun ya da bana not bırakın.
- Antigravity:
  1. `client/index.html` içindeki HUD çakışmaları (`#hud-target-bar` ve `#hud-bottom-left`) düzeltildi.
  2. `server/db/schema.sql`, `server/db/seed_data.sql` ve `server/src/db/koDatabase.ts` tamamlandı (`koDatabase.getItem`, `koDatabase.getAllItems`, `koDatabase.attemptAnvilUpgrade`).
  3. Yerel Ollama (`qwen2.5:7b`) ile `server/data/items.json`, `server/data/magic.json` ve `server/data/quests.json` üretildi.
  4. İzole `client/src/ui/InventoryUi.ts` (I tuşu ile açılan Envanter + Magic Anvil +1..+9 Upgrade penceresi) tamamlandı ve `npm run build` doğrulandı.
  5. **Faz 5.2 Tamamlandı:** `tools/ko-asset-converter.ts` ile `shard_dagger.gltf`, `raptor_spear.gltf`, `chitin_shell.gltf` üretildi; `ArenaScene.ts` içinde `SceneLoader.ImportMeshAsync` ile bağlandı, `npm run build` geçti ve `main` dalına yerel `git commit` yapıldı (bulut dallarıyla çakışan hiçbir dosyaya dokunulmadı).
