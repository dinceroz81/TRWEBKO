# TRWEBKO - Ajan Ortak Çalışma Kuralları

Bu projede şu ajanlar çalışır: **Claude** (Claude Code, yerel + bulut oturumları), **Antigravity** (Gemini) ve **Hermes / yerel LLM** (Ollama `qwen2.5:7b`). Önce `PROJECT_SPEC.md` ve `AGENT_BOARD.md` dosyalarını oku.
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
- **Hermes Agent (`hermes chat -q "<görev>" --yolo --in .`)**: İçindeki yerel dil modeli (`qwen2.5:7b` / yerel sağlayıcılar) ile hem izole TypeScript (`*.ts`) modülleri/bileşenleri kodlamak hem de veri/içerik üretmek için aktif olarak kullanılır; çakışmayı önlemek için diğer ajanlarla aynı anda aynı dosyaya yazmaz ve sonrasında `npm run build` ile doğrulanır.
- Toplu silme/yeniden yazma yapma.

## Kesin kurallar
- Zero Client Trust: istemci sadece girdi gönderir, tüm doğrulama ve hesap sunucudadır (`packages/shared` ortak tipler/tablolar).
- Değişiklikten sonra `npm run build` hatasız geçmeli.
- Sunucu `npm run dev:server` (8080), istemci `npm run dev:client` (5173). Çalışan süreçleri öldürme; kod değişince `tsx watch` zaten yeniler.
