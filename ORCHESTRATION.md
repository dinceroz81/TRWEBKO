# TRWEBKO Çoklu Ajan (Multi-Agent) Orkestrasyon Mimarisi

Bu doküman, TRWEBKO projesinde yer alan otonom ajanların rollerini, yetkilerini, iletişim kanallarını ve yürütme protokollerini tanımlar.

---

## 🎭 Ajan Rolleri ve Dağılımı

| Ajan Rolü | Sağlayıcı / Altyapı | Model / Uç Nokta | Durum | Temel Sorumluluk |
|---|---|---|---|---|
| **🎯 Orkestratör Ajan** | NVIDIA NIM API | `nvidia/nemotron-3-ultra-550b-a55b` veya `deepseek-ai/deepseek-r1` (`https://integrate.api.nvidia.com/v1`) | **AKTİF** | Projeyi analiz etmek, işleri parçalara bölmek, kullanıcı onayına sunmak, onaylanan işleri işçilere dağıtmak ve doğrulamak. |
| **🚀 Baş Oyun Motoru & İstemci Mimarı** | Antigravity (Google DeepMind) | Gemini 3.8 Flash (Medium) / Pro | **AKTİF** | Babylon.js 3D dünya & sahne entegrasyonu, VFX partikülleri, Web Audio ses motoru, UI pencereleri ve sistem orkestrasyonu. |
| **💻 Kodlama & Terminal İşçisi** | DeepSeek API / OpenRouter | `deepseek-chat` / `deepseek-coder` (`https://api.deepseek.com` veya `openrouter.ai`) | **AKTİF** | Onaylanan oyun mekaniklerini, sunucu/istemci TypeScript kodlarını yazmak, bug temizlemek, Vitest testlerini koşturmak. |
| **🎨 2D Görsel & 3D Model Fabrikası** | ComfyUI Desktop (RTX 5060 Ti) | `http://127.0.0.1:8000` + Trellis / SDXL Pipeline | **AKTİF** | 2D UI çerçeveleri, skill/eşya ikonları, zemin/gökyüzü dokuları, 3D prop/yaratık modelleri (`client/public/assets/`, `client/public/models/`). |
| **⏸️ Baş Denetçi & Mimar** | Claude (Claude Code / Bulut) | Claude 3.5 Sonnet / Claude 3.7 | **DURUM: BEKLEMEDE (Yarın Devreye Alınacak - Baş Denetçi & İş Planlayıcı)** | Haftalık kota %95 dolu olduğu için bugün pasif. Yarın kota sıfırlanınca kod denetimi (Code Review) ve mimari onay için devreye girecek. |

---

## 🔒 Güvenlik ve Anahtar Yönetimi

1. **API Anahtarları:**
   - Projenin kök dizinindeki `.env` dosyasında ve Windows Kullanıcı Ortam Değişkenlerinde (`[System.Environment]::GetEnvironmentVariable`) saklanır.
   - `.gitignore` dosyası `.env` ve türevlerini kesin olarak engeller; API anahtarları asla Git commit veya mesaj loglarına açık yazılmaz.
2. **Kullanıcı Onayı İlkesi (Zero Blind Execution):**
   - Hiçbir ajan kullanıcı onayı almadan yeni kod yazamaz, mimariyi değiştiremez veya toplu görsel üretimi başlatamaz.
   - Tüm planlar önce `GOREVLER.md` üzerinde listelenir ve kullanıcıya sunulur.
3. **ComfyUI Koruma Kalkanı:**
   - Eski yerel LLM (Ollama, LM Studio) temizliği sırasında ComfyUI Desktop dizinlerine (`AppData\Local\Programs\@comfyorgcomfyui-electron` vb.) ve modellerine kesinlikle dokunulmaz.
4. **Sistem Doğrulama:**
   - Her kod üretiminden sonra `npm run build` ve `npm --workspace=@trwebko/server run test` çalıştırılarak sıfır hata prensibi korunur.
