# Agent Office v2 — Taşınabilir Ajan Yönetim Sistemi Planı

Durum: **A–F onaylandı (26.10.2026)** — ayrı klasör, SQLite yerel diskte, ajanlar şimdilik manual, her aşama sonunda onay. **A–F tamamlandı** (B–F: `Y:\GDrive\Projeller\agent-office`). TRWEBKO v2 ile çalışıyor; otomatik ajanlar, Telegram ve otomatik başlatma kullanıcı kararıyla kapalı.
Son inceleme: 26.10.2026 — canlı ofisin bir kopyası (port 3334) üzerinde uçtan uca deneme yapıldı; gerçek `agent_state.json` değiştirilmedi.

## 1. Tespit edilen sorunlar

### 1a. Ofis sunucusu (`_agent_office/server.js`)

| # | Sorun | Kanıt |
|---|---|---|
| 1 | **İlerleme sahte.** Görev yüzdesi her 3 sn'de rastgele %8–15 artıyor; hiçbir ajan bir şey çalıştırmıyor. Token/maliyet de her tikte uydurma +160 token / +$0.00025 ekleniyor, gerçek DeepSeek maliyetiyle karışıyor. | `server.js` 539–546 |
| 2 | **Tek görev kilitlenmesi (denendi).** Kuyrukta tek bekleyen görev varken 3 ajan onu sırayla birbirinden "çalıyor": görev %12'de 31 sn boyunca takıldı, DeepSeek'e verilen kod görevi ComfyUI'ye geçti, 30 sn'de 41 adet "MÜDÜR ATAMASI" logu üretildi ve 60'lık log geçmişinin tamamı silindi. | `server.js` 580–603 |
| 3 | **Sahte test sonucu.** "Testi koştur" 2,5 sn bekleyip her zaman "✅ 180 test geçti" yazıyor. | `server.js` 448–472 |
| 4 | **Sağlık kontrolü yok (denendi).** İnceleme anında Ollama, ComfyUI (8000/8188), LM Studio, oyun sunucusu (8080) ve istemci (5173) **kapalıydı**; ofis ve `GOREVLER.md` hepsini "AKTİF / ÇALIŞIYOR" gösteriyor. Ofis sunucusunun kendisi de kapalıydı. | port taraması |
| 5 | **Rol eşleşmesi yok.** Görev etiketi/yetenek kavramı olmadığı için kod görevi görsel ajana, görsel görevi kod ajanına gidebiliyor. | `server.js` 581–582 |
| 6 | **Durum dosyasına 4 ayrı yazıcı.** `server.js`, `update_state.js`, `tools/deepseek_runner.mjs`, `tools/deepseek_z_target.mjs` aynı JSON'a kilitsiz yazıyor; Google Drive senkronu araya giriyor. | grep `agent_state` |
| 7 | **Projeye gömülü sabitler.** NVIDIA/Moradon/masa koordinatları/"180 test"/"Claude kota %95 yarın uyanacak" metinleri kodda; başka projede kullanılamaz, Claude durumu da kalıcı olarak yanlış. | `APPROVE_TASKS`, `TOGGLE_CLAUDE` |
| 8 | **Ağ güvenliği.** `0.0.0.0` üzerinde, kimlik doğrulamasız; aynı ağdaki herkes görev ekleyip silebilir. (HTML kaçışı doğru yapılmış, XSS denemesi başarısız oldu — bu iyi.) | `server.listen` |
| 9 | **İstemci:** WebSocket kopunca yeniden bağlanmıyor; 1177 satırlık tek dosya; modül listesi (`modules[]`) güncellenmiyor, eski "WAITING_APPROVAL" durumları kalmış. | `office.js` |

### 1b. Ofisin etrafındaki araçlar (`tools/`)

| # | Sorun | Kanıt |
|---|---|---|
| 10 | **Birbirinden kopuk 5 görev kaynağı:** `agent_state.json` görevleri, `tools/hermes_tasks/queue.json`, `tools/comfy/items_batch2.json`, `GOREVLER.md`, `AGENT_BOARD.md`. Hiçbiri diğerini bilmiyor. | dosyalar |
| 11 | **Güvensiz kod yazımı.** `deepseek_coder_agent.mjs` model çıktısını doğrulamadan `server/src/stats.ts` üzerine doğrudan yazıyor (build/test yok, mevcut dosyayı ezer). | satır 48–49 |
| 12 | **Yerel işçi hiç çalışmıyor.** `local_supervisor.ps1` varsayılan model `qwen3.5-cpu` istiyor, kurulu model `qwen2.5:7b`; `worker.log` sonsuza dek "bekleniyor" yazıyor. | `assets_src/hermes_out/worker.log` |
| 13 | **Port tutarsızlığı.** ComfyUI tüm betiklerde 8000, `agent_orchestrator.ps1` sağlık kontrolünde 8188 → her zaman "kapalı" raporlar. `agent_orchestrator.ps1` görev çalıştırma kısmı boş (sadece yazı basıyor). | satır 67, 78 |
| 14 | **Doküman kaosu ve bozuk karakterler.** Aynı bilgi 6+ dosyada; `CLAUDE.md`, `AGENTS.md`, `AGENT_BOARD.md` kısmen mojibake (Ã¼, �). | repo kökü |

### 1c. Zaten var olan **iyi** parçalar (yeniden kullanılacak)
- `hermes_worker.ps1`: taslağı ayrı klasöre yazar, JSON/test doğrulaması geçmeden hedefe koymaz, mevcut dosyayı ezmez → **runner modeli bu olacak.**
- `auto_merge.ps1`: geçici worktree'de birleştir → build + test → geçerse push → **doğrulama kapısı bu olacak.**
- `deepseek_runner.mjs`: gerçek token kullanımı ve maliyet hesabı.
- `notify.ps1`: Telegram bildirimi (sessiz mod dahil).
- `comfy/*.ps1`: ofis API'sine zaten log/durum gönderiyor.

## 2. Hedef

Herhangi bir projeye tek komutla eklenen, **gerçekten iş yürüten ve doğrulayan** görev panosu + ajan çalıştırıcı. Görsel ofis korunur ama yalnızca gerçek durumu gösterir.

## 3. Mimari

```
agent-office/                 (bağımsız paket / git deposu)
├─ core/      görev kuyruğu, durum makinesi, olay günlüğü (SQLite, tek yazıcı)
├─ runners/   shell | claude-code | openai-compat (DeepSeek, NVIDIA, Ollama, LM Studio) | comfyui | manual
├─ gates/     doğrulama: build, test, JSON şema, ekran görüntüsü; worktree'de çalışır
├─ health/    servis/port/model yoklaması (Ollama, ComfyUI, oyun, API anahtarları)
├─ mcp/       ajanların ofisle konuştuğu MCP sunucusu (list/claim/complete/log)
├─ notify/    Telegram (iki yönlü), masaüstü bildirimi
├─ server/    HTTP + WebSocket, 127.0.0.1 + token
├─ ui/        mevcut ofis görünümü, modüllere bölünmüş
└─ cli/       init | start | add | status | import
```
Projede yalnızca `office.config.json` (ajanlar, yetenekler, doğrulama komutları, portlar) ve git-ignore'lu `.office/` kalır.

**Görev yaşam döngüsü:** `PROPOSED → APPROVED → RUNNING → VERIFYING → REVIEW → DONE | FAILED | BLOCKED`
- İlerleme = gerçek adımlar (çalıştırıcı adımları / doğrulama aşamaları), rastgele değil.
- Her kod görevi kendi git dalında/worktree'sinde çalışır; doğrulama geçmeden ana dala girmez (`auto_merge.ps1` mantığı).
- Bir ajana atanmış görevi başka ajan alamaz; uygun ajan yoksa `BLOCKED` + bildirim.

## 4. Ek olarak yapabileceklerim

| Özellik | Ne kazandırır |
|---|---|
| **Ofis MCP sunucusu** | Claude Code ve Antigravity, görevi araç olarak alıp (`claim_task`) bitirince (`complete_task`) kendileri raporlar. "Ofisi aç" dendiğinde ajan doğrudan sıradaki görevi çeker; elle JSON düzenleme biter. |
| **Claude Code hook'ları** | Oturum bittiğinde/commit atıldığında ofise otomatik durum + değişen dosyalar gönderilir. |
| **Telegram'dan onay** | Görev planı telefona gelir; `/onayla 12`, `/durdur`, `/durum` komutları. Bitti/başarısız bildirimleri. |
| **Planlayıcı** | "Pazar sistemi ekle" gibi tek cümleyi yerel model (Ollama) veya NVIDIA ile alt görevlere böler, `PROPOSED` olarak onayınıza sunar. |
| **Gerçek sağlık paneli** | Hangi servis açık/kapalı, hangi model yüklü, API anahtarı geçerli mi; tek tıkla başlat. |
| **Maliyet ve bütçe** | Ajan başına gerçek token/$ ve günlük üst sınır; sınır aşılınca ajan otomatik durur. |
| **Diff ve inceleme ekranı** | Görev kartından değişen dosyalar, diff, test çıktısı; ikinci bir ajan (örn. Claude) incelemesi zorunlu tutulabilir. |
| **Görsel doğrulama** | Oyun istemcisi görevlerinde Playwright ile 5173'ten ekran görüntüsü alıp karta ekler. |
| **Otomatik başlatma** | Windows zamanlanmış görevi; ofis çökünce yeniden başlar. |
| **Tek doğruluk kaynağı** | `GOREVLER.md` / `AGENT_BOARD.md` veritabanından otomatik üretilir; elle senkron gerekmez. Bozuk karakterli dosyalar UTF-8'e düzeltilir. |
| **İçe aktarma** | Mevcut `agent_state.json` + `hermes_tasks` + comfy kuyrukları tek kuyruğa taşınır. |

## 5. Yol haritası (her aşama sonunda onayınız)

| Aşama | İçerik | Süre |
|---|---|---|
| **A. Acil düzeltme (TRWEBKO'da)** | Sahte ilerleme/test/maliyeti kaldır; tek görev kilitlenmesini ve görev çalmayı düzelt; `127.0.0.1`; WS yeniden bağlanma; gerçek port sağlık kontrolü; Ollama model adı ve ComfyUI port düzeltmesi; `deepseek_coder_agent` için taslak+doğrulama. | 0,5 gün |
| **B. Çekirdek** | SQLite, durum makinesi, kilitler, olay günlüğü, REST/WS API + testler. | 1 gün |
| **C. Runner + kapılar** | shell, openai-compat, comfyui, manual, claude-code; worktree + build/test kapısı. | 1–1,5 gün |
| **D. MCP + hook + Telegram** | Ajanların ofisle konuşması, telefondan onay. | 1 gün |
| **E. UI** | Mevcut görünüm, gerçek veri; sağlık, maliyet, diff ekranları. | 1 gün |
| **F. Paketleme + TRWEBKO geçişi** | `init/start`, şablon config, içe aktarma, doküman birleştirme. | 1 gün |

## 6. Onayınıza bırakılan kararlar
1. **Kapsam:** Önce yalnızca A mı, yoksa A–F mi?
2. **Konum:** Ayrı klasör (`Y:\GDrive\Projeller\agent-office`) mi, TRWEBKO içinde `packages/agent-office` mi?
3. **Depolama:** SQLite (önerilen; veri Drive yerine yerel diskte, `%LOCALAPPDATA%\agent-office\<proje>`) mi, JSON mı?
4. **Gerçek ajan çalıştırma:** Claude Code headless (`claude -p`) ve DeepSeek/NVIDIA API'si otomatik çağrılabilir mi? Varsayılan: her çalıştırma tek tek onaylı + günlük bütçe sınırı.
5. **Antigravity / ComfyUI:** Otomatik mi, şimdilik "manual" mı (siz tetiklersiniz, ofis izler)?
6. **Telegram'dan onay** istiyor musunuz?
7. **Görsel ofis** aynen korunsun mu, sadeleştirilsin mi?

## 7. Riskler
- Drive üzerinde SQLite kilitlenmesi → veri yerel diskte.
- Otonom ajanın kodu bozması → ayrı worktree + doğrulama kapısı, ana dala onaysız giriş yok.
- Mevcut iş akışı → F aşamasına kadar eski `_agent_office` çalışmaya devam eder.
