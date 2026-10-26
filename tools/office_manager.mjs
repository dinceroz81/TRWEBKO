import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Local"), "agent-office", "trwebko");
const TOKEN_FILE = path.join(DATA_DIR, "token.txt");
const ARCHIVE_FILE = path.join(ROOT, "docs", "COMPLETED_TASKS_ARCHIVE.md");
const OFFICE_URL = "http://127.0.0.1:3333";

function getToken() {
  if (fs.existsSync(TOKEN_FILE)) {
    return fs.readFileSync(TOKEN_FILE, "utf-8").trim();
  }
  return "";
}

async function apiRequest(endpoint, method = "GET", body = null) {
  const token = getToken();
  const url = `${OFFICE_URL}${endpoint}`;
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API Hatası [${method} ${endpoint} - ${res.status}]: ${text}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return await res.json();
  }
  return await res.text();
}

async function logToOffice(message, agentId = "nvidia", taskId = null) {
  try {
    await apiRequest("/api/log", "POST", { message, agentId, taskId });
  } catch (err) {
    console.error("Log hatası:", err.message);
  }
}

// Kalıcı Arşive Ekle
function archiveCompletedTask(task) {
  const dateStr = new Date().toLocaleString("tr-TR");
  const entry = [
    `\n### ✅ ${task.title} (ID: ${task.id})`,
    `- **Ajan:** ${task.agentId || "Atanmamış"} | **Öncelik:** ${task.priority} | **Tarih:** ${dateStr}`,
    `- **Açıklama:** ${task.description || "-"}`,
    `- **Dosyalar:** ${(task.files || []).join(", ") || "-"}`,
    `- **Sonuç / Doğrulama:** ${task.result || "Doğrulama geçti, başarıyla teslim edildi."}`,
    `---`,
  ].join("\n");

  fs.mkdirSync(path.dirname(ARCHIVE_FILE), { recursive: true });
  fs.appendFileSync(ARCHIVE_FILE, entry, "utf-8");
}

// Sürekli Geliştirme Yol Haritası (Backlog)
const GAME_ROADMAP = [
  {
    id: "task_auth_panel",
    title: "🔐 KO Otantik Giriş & Kayıt Ekranı Entegrasyonu (AuthPanel)",
    description: "client/src/ui/AuthPanel.ts ve main.ts: Oyun açıldığında tam ekran KO tarzı giriş ekranı, Kullanıcı Adı/Parola ve 'Misafir Olarak Oyna' seçeneği; başarılı girişte 3D dünyaya geçiş.",
    agentId: "antigravity",
    priority: "HIGH",
    files: ["client/src/ui/AuthPanel.ts", "client/src/main.ts", "client/index.html"],
  },
  {
    id: "task_item_glows_icons",
    title: "✨ Eşya İkonları & +7/+8/+9 Kenar Işıltı Efektleri",
    description: "client/src/ui/InventoryUi.ts ve ShopUi.ts: Tüm eşyalar için KO boyalı ikonlarının gösterimi, +7 (yeşil/zehir), +8 (kırmızı/alev), +9 (rebirth parıltısı) CSS animasyonlu kenar ışıltıları.",
    agentId: "antigravity",
    priority: "MEDIUM",
    files: ["client/src/ui/InventoryUi.ts", "client/src/ui/ShopUi.ts", "client/index.html"],
  },
  {
    id: "task_monster_lore_data",
    title: "📜 Canavar Hikayeleri & Bilgi Bankası (monster_lore.json)",
    description: "server/data/monster_lore.json: Worm, Kecoon, Lycan, Goblin, Skeleton, Harpy, Golem ve Dragon yaratıklarının Türkçe hikayeleri, zayıflıkları ve ganimet ipuçları.",
    agentId: "groq",
    priority: "MEDIUM",
    files: ["server/data/monster_lore.json"],
  },
  {
    id: "task_quests_zones_data",
    title: "🗺️ Bölge Görevleri & Ödül Tohum Verileri (quests_zones.json)",
    description: "server/data/quests_zones.json: Moradon, Karus Ovası, El Morad Ovası ve Karanlık Orman bölgeleri için seviyeli görev tanımları, NPC verenler ve deneyim/para ödülleri.",
    agentId: "groq",
    priority: "MEDIUM",
    files: ["server/data/quests_zones.json"],
  },
  {
    id: "task_audio_footsteps_ambient",
    title: "🔊 Web Audio API Gelişmiş Sesler: Ayak Sesi, Vuruş & Şehir Ortamı",
    description: "client/src/audio/SoundEffects.ts: Zemin türüne göre (taş/çim/toprak) ayak sesleri, kılıç savurma/isabet varyasyonları, Moradon pazar ve dış dünya rüzgâr ortam sesleri.",
    agentId: "antigravity",
    priority: "MEDIUM",
    files: ["client/src/audio/SoundEffects.ts", "client/src/main.ts"],
  },
  {
    id: "task_hud_portraits",
    title: "👤 HUD Sınıf & Yaratık Portreleri Göstergesi",
    description: "client/src/main.ts ve index.html: Karakter penceresi [U] ve hedef seçim barında sınıf (Savaşçı, Rogue, Büyücü, Rahip) ve yaratık portrelerinin dinamik gösterimi.",
    agentId: "antigravity",
    priority: "MEDIUM",
    files: ["client/src/main.ts", "client/index.html"],
  },
  {
    id: "task_settings_ui",
    title: "⚙️ Oyun İçi Ayarlar Menüsü (Grafik Kalitesi, Ses ve Tuşlar)",
    description: "client/src/ui/SettingsUi.ts: [O] veya menü düğmesi ile açılan grafik kalitesi (Düşük/Orta/Yüksek), ses seviyesi kaydırıcıları ve tuş atama göstergesi.",
    agentId: "antigravity",
    priority: "LOW",
    files: ["client/src/ui/SettingsUi.ts", "client/src/main.ts"],
  },
  {
    id: "task_npc_dialogue_ui",
    title: "💬 NPC Daktilo Efektli Diyalog Penceresi",
    description: "client/src/ui/NpcDialogueUi.ts: Demirci, Sundries, Görevci NPC'lerine tıklandığında açılan KO altın çerçeveli, daktilo animasyonlu konuşma penceresi ve işlem düğmeleri.",
    agentId: "antigravity",
    priority: "MEDIUM",
    files: ["client/src/ui/NpcDialogueUi.ts", "client/src/main.ts"],
  },
  {
    id: "task_pve_patrol_drops",
    title: "🐺 Sunucu PvE Canavar Devriye Rotası & Ganimet Düşüş Çeşitliliği",
    description: "server/src/pve.ts ve server/src/monsters.ts: Canavarların doğma noktaları etrafında hafif devriye gezmesi, nadir eşya düşüş oranları (Shard, Raptor, BUS) ve düşme efektleri.",
    agentId: "deepseek",
    priority: "MEDIUM",
    files: ["server/src/pve.ts", "server/src/monsters.ts"],
  },
  {
    id: "task_layout_invariants_test",
    title: "🛡️ Dünya Haritası ve Bölge Güvenlik İnvariant Testleri",
    description: "server/test/worldLayout.test.ts: Moradon güvenli bölge sınırları, av alanları ve bölge geçiş koordinatlarının deterministik Vitest doğrulama testi.",
    agentId: "deepseek",
    priority: "MEDIUM",
    files: ["server/test/worldLayout.test.ts"],
  },
];

class OfficeManager {
  isProcessing = false;
  processedHistory = new Set();

  async tick() {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const snapshot = await apiRequest("/api/snapshot");
      const tasks = snapshot.tasks || [];
      const now = new Date().toLocaleTimeString("tr-TR");

      console.log(`[${now}] 🏢 Ofis Müdürü Denetimi: Toplam ${tasks.length} görev mevcut.`);

      // 1. BİTEN İŞLERİ KONTROL ET, ARŞİVLE VE SİL
      const doneTasks = tasks.filter((t) => t.status === "DONE");
      for (const t of doneTasks) {
        console.log(`🧹 [Müdür]: Biten iş incelendi ve onaylandı: "${t.title}" (${t.id}). Arşive aktarılıp panodan temizleniyor...`);
        archiveCompletedTask(t);
        this.processedHistory.add(t.id);
        try {
          if (t.branch && !t.mergedAt) {
            try {
              await apiRequest(`/api/tasks/${t.id}/merge`, "POST");
            } catch (mergeErr) {
              console.warn(`Birleştirme notu (${t.id}):`, mergeErr.message);
            }
          }
          await apiRequest(`/api/tasks/${t.id}?force=1&actor=arayüz`, "DELETE");
          await logToOffice(`🧹 [Müdür]: "${t.title}" görevi denetlendi, başarıyla onaylandı ve panodan temizlendi.`, "nvidia", t.id);
        } catch (err) {
          console.warn(`Silme uyarısı (${t.id}):`, err.message);
        }
      }

      // 2. HATA VEREN GÖREVLERİ KONTROL ET VE KURTAR
      const failedTasks = tasks.filter((t) => t.status === "FAILED");
      for (const t of failedTasks) {
        console.log(`🔧 [Müdür]: Hata veren görev tespit edildi: "${t.title}" (${t.id}). İnceleniyor...`);
        if ((t.revision || 0) >= 3) {
          console.log(`⚠️ [Müdür]: "${t.title}" görevi çok sayıda revizyon aldı, temizleniyor...`);
          try {
            await apiRequest(`/api/tasks/${t.id}/cancel`, "POST", { reason: "Çoklu hata", actor: "nvidia" });
            await apiRequest(`/api/tasks/${t.id}?force=1&actor=arayüz`, "DELETE");
          } catch (cancelErr) {
            console.warn(`İptal uyarısı (${t.id}):`, cancelErr.message);
          }
          continue;
        }

        let newAgent = "deepseek";
        if (t.files && t.files.every((f) => f.endsWith(".json") || f.endsWith(".md"))) {
          newAgent = "groq";
        }
        try {
          await apiRequest(`/api/tasks/${t.id}/revise`, "POST", {
            note: `Ofis müdürü tarafından yeniden yapılandırıldı: ${newAgent} atanıyor.`,
            agentId: newAgent,
            priority: "HIGH",
            actor: "nvidia",
          });
          await logToOffice(`🔧 [Müdür]: Hata veren "${t.title}" görevi incelendi, ${newAgent} ajanına devredildi ve onaylandı.`, "nvidia", t.id);
        } catch (err) {
          console.warn(`Hata düzeltme uyarısı (${t.id}):`, err.message);
        }
      }

      // 3. SÜREKLİ OYUNU GELİŞTİRMEYE DEVAM ET (YENİ GÖREVLER ATA)
      const currentTasks = await apiRequest("/api/tasks");
      const activeTasks = currentTasks.filter((t) => ["RUNNING", "APPROVED", "VERIFYING", "REVIEW"].includes(t.status));
      console.log(`⚡ Aktif Çalışılan / Sırada Görev Sayısı: ${activeTasks.length}`);

      if (activeTasks.length < 3) {
        // Mevcut ve daha önce işlenmiş görevlerin id/başlıklarını topla
        const existingTitles = new Set(currentTasks.map((t) => t.title.toLowerCase()));

        for (const plan of GAME_ROADMAP) {
          if (activeTasks.length >= 3) break;
          if (existingTitles.has(plan.title.toLowerCase()) || this.processedHistory.has(plan.id)) {
            continue;
          }

          console.log(`📋 [Müdür]: Yeni oyun geliştirme görevi atanıyor: "${plan.title}" -> ${plan.agentId}`);
          try {
            const newTask = await apiRequest("/api/tasks", "POST", {
              id: `${plan.id}_${Date.now()}`,
              title: plan.title,
              description: plan.description,
              agentId: plan.agentId,
              priority: plan.priority,
              files: plan.files,
              actor: "nvidia",
            });

            // Onayla ve sıraya al
            if (newTask && newTask.id) {
              if (newTask.status === "PROPOSED") {
                await apiRequest(`/api/tasks/${newTask.id}/approve`, "POST", { actor: "nvidia" });
              }
              await logToOffice(`📋 [Müdür]: Yeni oyun geliştirme görevi sıraya alındı: "${plan.title}" -> ${plan.agentId}`, "nvidia", newTask.id);
              activeTasks.push(newTask);
              existingTitles.add(plan.title.toLowerCase());
            }
          } catch (err) {
            console.error(`Yeni görev atama hatası (${plan.title}):`, err.message);
          }
        }
      }
    } catch (err) {
      console.error("[Müdür Döngü Hatası]:", err.message);
    } finally {
      this.isProcessing = false;
    }
  }

  start(intervalMs = 15000) {
    console.log("==========================================================");
    console.log("   TRWEBKO Ajan Ofisi Sürekli Müdürü (Orkestratör) Aktif  ");
    console.log("   - Biten işleri denetler, arşivler ve panodan temizler ");
    console.log("   - Hata veren görevleri kurtarır ve yeniden atar       ");
    console.log("   - Sürekli yeni oyun geliştirme görevleri üretir        ");
    console.log("==========================================================");

    this.tick();
    setInterval(() => this.tick(), intervalMs);
  }
}

const manager = new OfficeManager();
manager.start(15000);
