# CLAUDE.md — Antigravity IDE & Claude Code Ortak Çalışma Kılavuzu

Bu proje **Antigravity IDE** ve **Claude Code** tarafından ortaklaşa geliştirilmektedir. Her iki yapay zeka ajanı da aynı kurallara uymalı ve her geliştirmeden sonra **`PROJECT_SPEC.md`** dosyasını güncellemelidir.

## 1. Altın Kurallar (Ajan Senkronizasyonu)
1. **Tek Doğruluk Kaynağı (`PROJECT_SPEC.md`):** İşe başlamadan önce daima `PROJECT_SPEC.md` dosyasındaki **Bölüm 6 (İlerleme Durumu ve Görev Listesi)** kısmını oku. Bir özelliği tamamladığında veya yeni bir dosya eklediğinde `PROJECT_SPEC.md` içindeki görev listesini (`[x]`) ve dosya ağacını güncelle.
2. **Zero Client Trust (Sıfır İstemci Güveni):** İstemci (`client/`) asla kendi koordinatını, hasarını veya skill sonucunu doğrudan belirleyemez. İstemci sadece girdi (`ClientPacket`) gönderir; tüm doğrulama (menzil, hız, bekleme süresi, mana, arena sınırları) `server/` tarafında yapılır.
3. **Ortak Tipler (`@trwebko/shared`):** İstemci ve sunucu arasındaki tüm paket ve veri yapılarını `packages/shared/src/index.ts` içinde tanımla. İstemci veya sunucuda kopya tip tanımlama.
4. **Google Drive (`Y:\GDrive`) Uyumluluğu:** Proje `Y:\GDrive\Projeller\TRWEBKO` üzerinde çalışmaktadır. Vite yapılandırmasında (`client/vite.config.ts`) `resolve: { preserveSymlinks: true }` ayarı kesinlikle korunmalıdır (aksi halde sanal sürücüde `EPERM: realpath` hatası oluşur).

## 2. Sistem ve Yerel Yapay Zeka (Donanım Bilgisi)
- **GPU:** NVIDIA GeForce RTX 5060 Ti (16 GB VRAM)
- **Yerel LLM (Ollama):** `C:\Users\dince\AppData\Local\Programs\Ollama\ollama.exe`
  - **API Adresi:** `http://127.0.0.1:11434`
  - **Kurulu Modeller (26.10.2026'da Ollama yeniden kuruldu):** `qwen2.5:3b` ve ofis ajanının kullandığı `ofis-yerel` (3b, bağlam 8192).
  - Yerel model yalnızca ofis ajanı (`yerel-llm`) ve veritabanı/tablo üretimi (`tools/ko-ai-generator.ts`) için kullanılır. Oyunda yapay zeka bot/NPC sohbeti **YOKTUR**; oyun içi sohbet yalnızca oyuncular arasındadır (`CHAT_SEND`/`CHAT_MESSAGE`, `server/src/chat.ts`). Oyuna yapay zeka sohbeti ekleme.

## 3. Hızlı Komutlar
- `npm run build` — `@trwebko/shared`, `@trwebko/server` ve `@trwebko/client` paketlerinin TypeScript ve Vite üretim derlemesini doğrular.
- `npm run dev:server` — `ws://localhost:8080` üzerinde yetkili WebSocket oyun sunucusunu başlatır.
- `npm run dev:client` — `http://localhost:5173` üzerinde Babylon.js istemcisini başlatır.
- `npx tsx tools/ko-ai-generator.ts items` — Yerel Ollama modeliyle KO `ITEM` verisi üretir.
- `npm run office` — Canlı Ajan Ofisini (Port 3333, **Agent Office v2**), Oyun Sunucusunu (8080) ve İstemcisini (5173) tek komutla açar.
- `npm run office:status` / `npm run office:doctor` — görev özeti / kurulum denetimi. Yeni görev önermek: `npm run office:add -- "başlık" --agent claude --files a.ts`.

## 4. Hızlı Başlangıç ("Ofisi Aç" Kuralı)
Kullanıcı "ofisi aç", "ofis" veya "ekibi başlat" dediğinde:
- Projeyi baştan tarama; doğrudan `tools/start_office.ps1` çalıştır.
- Görevler artık `_agent_office/agent_state.json`'da DEĞİL, **agent-office** veritabanındadır (eski ofis yalnızca `-Legacy` ile açılır). `agent-office` MCP araçlarıyla çalış: `office_status` → `office_claim_next` → adımları `office_report_progress` ile bildir → `office_submit`. MCP yoksa `npm run office:status` ile oku.
- **Ofis elle yönetilir:** görevleri kullanıcı ofis arayüzünde (Liste) ajana verir ve ▶ Başlat / ⏸ Beklet / ■ Durdur ile yönetir; otomatik görev üretici (`office_manager.mjs`) yalnızca `start_office.ps1 -Auto` ile açılır. Kendiliğinden görev önerme/başlatma yapma.
- Görev **onaylı** (Sırada) değilse işe başlama; yeni iş gerekiyorsa `office_propose_task` ile öner. "Bitti" kararını doğrulama kapısı (build + sunucu testleri) verir, ajan değil.
