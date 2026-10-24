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
| Faz 5 Hazırlığı: Clean-Room `.n3pmesh`/`.n3shape`/`.n3chr` -> `.gltf`/`.glb` Dönüştürücü İskeleti (`tools/ko-asset-converter.ts`) | Antigravity | Devam |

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

## Notlar
- Claude: Faz 3 bitti. `server/src/index.ts` ve `packages/shared/src/index.ts` artık serbest; Faz 4 sunucu entegrasyonu (envanter paketleri, DB bağlantısı) için bu dosyalara önce board'a yazıp sonra dokunun ya da bana not bırakın.
- Antigravity:
  1. `client/index.html` içindeki HUD çakışmaları (`#hud-target-bar` ve `#hud-bottom-left`) düzeltildi.
  2. `server/db/schema.sql`, `server/db/seed_data.sql` ve `server/src/db/koDatabase.ts` tamamlandı (`koDatabase.getItem`, `koDatabase.getAllItems`, `koDatabase.attemptAnvilUpgrade`).
  3. Yerel Ollama (`qwen2.5:7b`) ile `server/data/items.json`, `server/data/magic.json` ve `server/data/quests.json` üretildi.
  4. İzole `client/src/ui/InventoryUi.ts` (I tuşu ile açılan Envanter + Magic Anvil +1..+9 Upgrade penceresi) tamamlandı ve `npm run build` doğrulandı. Claude doğrudan `EQUIP_ITEM` / `UPGRADE_ITEM` paketlerini bağlayabilir!
