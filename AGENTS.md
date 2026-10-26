# TRWEBKO - Ajan Ortak Çalışma Kuralları

Bu projede şu ajanlar çalışır: **Claude** (Claude Code, yerel + bulut oturumları), **Antigravity** (Gemini) ve **Hermes / yerel LLM** (LM Studio `openai/gpt-oss-20b`, `qwen2.5-coder-14b-instruct`). Önce `PROJECT_SPEC.md` ve `AGENT_BOARD.md` dosyalarını oku.
Kullanıcı genelde başında değildir; kararları ajanlar verir, gerçekten kullanıcıya ait bir karar varsa Telegram'dan sorulur.

## Telegram ile kullanıcıya yazma
Kullanıcıya yalnızca bu betikle yaz. Kendi adınla yaz (`-From Claude` veya `-From Antigravity`):

```
powershell -File tools/notify.ps1 -From Antigravity -Message "kısa, net mesaj"
```

- Bot token'ını veya kullanıcı kimliğini asla dosyalara, loglara ya da mesajlara yazma. Betik bunları Hermes'in `.env` dosyasından okur.
- Mesaj kısa olsun: ne bitti, ne bekliyor, hangi karar lazım (seçenekleri yaz, öneriyi belirt).
- **SESSİZ MOD:** `tools/.notify_muted` dosyası varsa kullanıcı Telegram'ı durdurmuştur; `notify.ps1` mesaj göndermez (hata vermez). Bu dosyayı SİLME ve sessiz modu atlatma (başka yoldan Telegram'a yazma). Yalnızca kullanıcı "tekrar aç" derse Claude siler. Sessizken bilgiyi `AGENT_BOARD.md`'ye yaz.
- Yanıt gelmezse varsayılanı seç, `AGENT_BOARD.md`'ye yaz ve devam et.

## Senkronizasyon (aynı dosyaya aynı anda yazmama)
- Başlamadan önce `AGENT_BOARD.md`'yi oku (özellikle "SENKRON DURUMU"), aldığın işi ve dokunacağın dosyaları oraya yaz.
- Başkasının "sahip" olduğu veya bulut dalında değişen dosyaya dokunma; board'a istek notu bırak.
- Bir dosyayı düzenlemeden hemen önce diskteki güncel halini oku.
- Depo git'tir (`main`). Yerelde işi bitirince `git commit` yap; **push ve dal birleştirme yalnızca Claude'da**. Bulut oturumları `cloud/*` dallarında çalışır.
- **Hermes Agent**: İki farklı profilde alt-ajan olarak çalışır:
  1. **Yerel Ajan (`default`)**: LM Studio (`openai/gpt-oss-20b`, `qwen2.5-coder-14b-instruct`). Çalıştırma: `hermes chat -q "<görev>" --yolo --in .`
  2. **NVIDIA Bulut Ajanı (`coder`)**: NVIDIA NIM API (`nvidia/nemotron-3-ultra-550b-a55b` 550B akıl yürütme ve kodlama modeli). Çalıştırma: `hermes -p coder chat -q "<görev>" --yolo --in .` veya doğrudan `coder -z "<görev>"`.
  - Ayrıca `tools/hermes_worker.ps1` iş kuyruğu ile arka planda izole modüller kodlamak ve tohum veri üretmek için aktif olarak kullanılır; `npm run build` ile doğrulanır.
- Toplu silme/yeniden yazma yapma.

## Kesin kurallar
- Zero Client Trust: istemci sadece girdi gönderir, tüm doğrulama ve hesap sunucudadır (`packages/shared` ortak tipler/tablolar).
- Değişiklikten sonra `npm run build` hatasız geçmeli.
- Sunucu `npm run dev:server` (8080), istemci `npm run dev:client` (5173). Çalışan süreçleri öldürme; kod değişince `tsx watch` zaten yeniler.

## Hızlı Başlangıç ("Ofisi Aç" Kuralı)
Kullanıcı "ofisi aç", "ofis", "ekibi başlat" veya "çalışmaya devam" dediğinde:
1. **ASLA projeyi baştan tarama**, gereksiz dosya aramaları veya derin analiz yapma.
2. Doğrudan `tools/start_office.ps1` betiğini çalıştır (veya port 3333, 5173, 8080'i kontrol et).
3. Tarayıcıda `http://localhost:3333` açıldığından emin ol.
4. Görevler artık `_agent_office/agent_state.json`'da değil, **agent-office** (v2) veritabanındadır. `agent-office` MCP araçlarını kullan (`office_status`, `office_claim_next`, `office_report_progress`, `office_submit`, `office_propose_task`); MCP yoksa `npm run office:status` ile oku. Onaylı (Sırada) olmayan göreve başlama; "bitti" kararını doğrulama kapısı verir.
