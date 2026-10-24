# TRWEBKO - Ajan Ortak Çalışma Kuralları

Bu projede iki ajan çalışır: **Claude** (Claude Code) ve **Antigravity**. Önce `PROJECT_SPEC.md` dosyasını oku.
Kullanıcı genelde başında değildir; kararları ajanlar verir, gerçekten kullanıcıya ait bir karar varsa Telegram'dan sorulur.

## Telegram ile kullanıcıya yazma
Kullanıcıya yalnızca bu betikle yaz. Kendi adınla yaz (Antigravity isen `-From Antigravity`):

```
powershell -File tools/notify.ps1 -From Antigravity -Message "kısa, net mesaj"
```

- Bot token'ını veya kullanıcı kimliğini asla dosyalara, loglara ya da mesajlara yazma. Betik bunları Hermes'in `.env` dosyasından okur.
- Mesaj kısa olsun: ne bitti, ne bekliyor, hangi karar lazım (seçenekleri yaz, öneriyi belirt).
- Kullanıcıdan yanıt Hermes gateway açıkken gelir; yanıt gelmezse varsayılanı seç, `AGENT_BOARD.md`'ye yaz ve devam et.

## Çakışmayı önleme (aynı dosyaya aynı anda yazma)
- Başlamadan önce `AGENT_BOARD.md`'yi oku, aldığın işi ve dokunacağın dosyaları oraya yaz.
- Başkasının "sahip" olduğu dosyayı düzenleme; board'a not bırak.
- Bir dosyayı düzenlemeden hemen önce diskteki güncel halini oku (diğer ajan değiştirmiş olabilir).
- Bu bir git deposu değil; yedek almadan toplu silme/yeniden yazma yapma.

## Kesin kurallar
- Zero Client Trust: istemci sadece girdi gönderir, tüm doğrulama ve hesap sunucudadır (`packages/shared` ortak tipler/tablolar).
- Değişiklikten sonra `npm run build` hatasız geçmeli.
- Sunucu `npm run dev:server` (8080), istemci `npm run dev:client` (5173). Çalışan süreçleri öldürme; kod değişince `tsx watch` zaten yeniler.
