# Antigravity / Gemini için

Önce `AGENTS.md` ve `AGENT_BOARD.md` dosyalarını oku ve oradaki kurallara uy.
Kullanıcıya Telegram'dan yazarken `tools/notify.ps1` betiğini `-From Antigravity` ile kullan.

## Hızlı Başlangıç ("Ofisi Aç" Kuralı)
Kullanıcı "ofisi aç", "ofis", "ekibi başlat" veya "çalışmaya devam" dediğinde:
1. **ASLA projeyi baştan tarama**, gereksiz dosya aramaları veya derin analiz yapma.
2. Doğrudan `tools/start_office.ps1` betiğini çalıştır (veya port 3333, 5173, 8080'i kontrol et).
3. Tarayıcıda `http://localhost:3333` açıldığından emin ol.
4. Durumu `_agent_office/agent_state.json` dosyasından doğrudan oku ve en üst öncelikli görevden kaldığı yerden tüm ekiple devam et.
