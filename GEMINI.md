# Antigravity / Gemini için

Önce `AGENTS.md` ve `AGENT_BOARD.md` dosyalarını oku ve oradaki kurallara uy.
Kullanıcıya Telegram'dan yazarken `tools/notify.ps1` betiğini `-From Antigravity` ile kullan.

## Hızlı Başlangıç ("Ofisi Aç" Kuralı)
Kullanıcı "ofisi aç", "ofis", "ekibi başlat" veya "çalışmaya devam" dediğinde:
1. **ASLA projeyi baştan tarama**, gereksiz dosya aramaları veya derin analiz yapma.
2. Doğrudan `tools/start_office.ps1` betiğini çalıştır (veya port 3333, 5173, 8080'i kontrol et).
3. Tarayıcıda `http://localhost:3333` açıldığından emin ol.
4. Görevler artık `_agent_office/agent_state.json`'da değil, **agent-office** (v2) veritabanındadır. Durumu `npm run office:status` ile oku; MCP sunucusunu tanımlayabiliyorsan komut: `node <repo>/../agent-office/bin/agent-office.mjs mcp --project <repo> --agent antigravity` (araçlar: `office_status`, `office_claim_next`, `office_report_progress`, `office_submit`). Onaylı (Sırada) olmayan göreve başlama; "bitti" kararını doğrulama kapısı verir.
