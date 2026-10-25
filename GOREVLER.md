# TRWEBKO - Aktif Görev Panosu ve Ajan Dağılımı (GOREVLER.md)

Bu dosya, **NVIDIA Orkestratör Ajanı** tarafından projenin anlık ihtiyaçlarına göre dinamik olarak güncellenir.
**🚨 KURAL: Kullanıcı onayı olmadan hiçbir görevin uygulanmasına başlanamaz!**

---

## 📊 Ajan Durum Özeti

| Ajan | Rol | Durum | Öncelik / Sıra |
|---|---|---|---|
| **🎯 NVIDIA NIM (550B Nemotron / R1)** | Orkestratör & Planlayıcı | **ÇALIŞIYOR** | Görevleri böler, analiz eder, kullanıcıya onaya sunar. |
| **🚀 Antigravity (Google DeepMind)** | Baş Oyun Motoru & İstemci Mimarı | **ÇALIŞIYOR (Oyun Canlıda: Port 5173)** | http://localhost:5173/ canlı tutma, Babylon.js 3D Sahne, 3D Ganimet Sandığı, Dükkân Arayüzü. |
| **💻 DeepSeek (`deepseek-chat` / `deepseek-coder`)** | Kodlama & Terminal İşçisi | **ÇALIŞIYOR** | Sunucu/istemci oyun mantığı, paket işleme ve Vitest testleri. |
| **🎨 ComfyUI Desktop (RTX 5060 Ti - Port 8000)** | 2D/3D Varlık Fabrikası | **ÇALIŞIYOR** | 2D altın çerçeveli arayüzler, 15 eşya ikonu ve 3D modeller. |
| **⏸️ Claude (Claude 3.5 / 3.7)** | Baş Denetçi & Sistem Mimarı | **DURUM: BEKLEMEDE (Yarın Devreye Alınacak - Baş Denetçi & İş Planlayıcı)** | Haftalık kota %95 dolu. Yarın kod denetimi ve mimari için açılacak. |

---

## 📋 ÖNERİLEN SIRADAKİ GÖREV DAĞILIMI (Kullanıcı Onayına Sunulan)

### 📌 MODÜL 1: PvE Canavar AI, Dinamik Spawn ve Ganimet Sandığı (Loot)
- **Hedef Dosyalar:** `server/src/monsters.ts`, `server/src/index.ts`, `packages/shared/src/index.ts`, `client/src/entities/AnimatedEntityController.ts`
- **Sorumlu Ajan:** 💻 **DeepSeek (Kodlama İşçisi)**
- **Detay:**
  1. 1200m KO haritasındaki dış bölgelere (Karus Ovası, El Morad Ovası, Karanlık Orman, Dağ Geçidi) yaratık spawn noktalarının bağlanması.
  2. Canavarlar için temel yapay zeka: devriye gezme (patrol), görüş menziline giren oyuncuya saldırı (aggro), geri dönme (leash distance).
  3. Canavar öldüğünde XP kazanımı, seviye atlama kontrolü ve yere KO tarzı sarı ganimet sandığı (Loot Box) düşürülmesi.
  4. Vitest birim testlerinin (`server/test/pve_ai.test.ts`) yazılması ve `npm run build` doğrulaması.

---

### 📌 MODÜL 2: Moradon Sundries / NPC Dükkan & Alışveriş Sistemi
- **Hedef Dosyalar:** `server/src/npc.ts`, `packages/shared/src/index.ts`, `client/src/ui/MerchantUi.ts`, `client/src/main.ts`
- **Sorumlu Ajan:** 💻 **DeepSeek (Kodlama İşçisi)**
- **Detay:**
  1. Sunucu tarafında `BUY_ITEM` ve `SELL_ITEM` paketlerinin işlenmesi, envanter Noah ve eşya slotu güncellemeleri.
  2. İstemci tarafında Sundries NPC'sine tıklandığında açılan, KO tarzı Pot/Ok/Scroll dükkan arayüzü (`MerchantUi.ts`).
  3. Envanter ile dükkan arasında sürükle-bırak veya sağ tık ile alım-satım etkileşimi.

---

### 📌 MODÜL 3: 2D Arayüz Grafikleri, Dükkan/Sandık İkonları ve 3D Çevre Varlıkları
- **Hedef Dizinler:** `client/public/assets/ui/`, `client/public/assets/icons/`, `client/public/models/props/`
- **Sorumlu Ajan:** 🎨 **Antigravity + Yerel ComfyUI Desktop**
- **Detay:**
  1. **2D Dükkan & NPC Çerçeveleri:** Knight Online estetiğinde altın işlemeli NPC alışveriş vitrini ve diyalog penceresi zemin grafikleri.
  2. **2D Eşya İkonları:** Eksik kalan 15 adet pot, ok torbası, parşömen ve temel takı ikonu (PNG, saydam arka plan).
  3. **3D Modeller:** Yere düşen sarı KO hazine sandığı (`loot_chest.glb`) ve Moradon meydanı için Pazar tezgahı (`prop_stall.glb`).

---

### 📌 MODÜL 4: Kod Denetimi, Anti-Cheat Doğrulaması ve Mimari İnceleme
- **Sorumlu Ajan:** ⏸️ **Claude (Baş Denetçi & Mimar)**
- **Durum:** **YARIN DEVREYE ALINACAK (BEKLEMEDE)**
- **Detay:**
  - DeepSeek tarafından yazılacak PvE ve Dükkan mekaniklerinin Zero Client Trust (sunucu otoritesi) ve bellek sızıntısı denetimi.
  - Yarın kota sıfırlandığında Claude Code oturumu ile `git diff` üzerinden tam Code Review yapılması.
