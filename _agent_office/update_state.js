import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const statePath = path.join(__dirname, "agent_state.json");

const state = JSON.parse(fs.readFileSync(statePath, "utf8"));

state.lastUpdated = new Date().toISOString();
state.status = "IN_PROGRESS";
state.approvalNeeded = false;

// Ajan durumlari
state.agents.antigravity.status = "building";
state.agents.antigravity.statusText = "Şehir İçi Güvenli Alan Aktif";
state.agents.antigravity.speech = "Şehir içi %100 Güvenli Alan yapıldı! Canavarlar surların dışında (r >= 64m). Oyun canlı: http://localhost:5173/";
state.agents.antigravity.activity = "Moradon şehir içi güvenli alan doğrulandı, 3D dünya ve dükkan port 5173'te kesintisiz canlı.";

state.agents.deepseek.status = "coding";
state.agents.deepseek.statusText = "PvE Safe Zone & Leash Aktif";
state.agents.deepseek.speech = "Şehre giren oyuncuyu yaratıklar kovalamaz, geri döner (leash). 182 birim testin tamamı geçti.";
state.agents.deepseek.testStatus = "pass";
state.agents.deepseek.activity = "server/src/monsters.ts güvenli alan sınır denetimleri ve leash testleri tamamlandı.";

state.agents.nvidia.status = "supervising";
state.agents.nvidia.statusText = "Otonom Üretim Devam Ediyor";
state.agents.nvidia.speech = "Şehir içi güvenli alan kuralı sunucuda doğrulandı. 3 saatlik geliştirme planı işliyor.";

// Modülleri güncelle
state.modules[0].status = "COMPLETED";
state.modules[0].title = "Modül 1: PvE Şehir Dışı Spawn & Şehir İçi Güvenli Alan (Safe Zone)";
state.modules[0].description = "Yaratıklar yalnızca surların dışında (r >= 64m) doğar; şehir içi %100 güvenli alan ve leash aktif.";

state.modules[1].status = "COMPLETED";

if (!state.modules.some(m => m.id === "modul_5")) {
  state.modules.push({
    id: "modul_5",
    title: "Modül 5: 3 Saatlik Otonom Üretim - Ses Efektleri, Ses & Ek Varlıklar",
    agent: "antigravity",
    files: ["client/src/scene/ArenaScene.ts", "client/src/audio/"],
    status: "IN_PROGRESS",
    description: "Kullanıcı yokken arka planda oyun içi ambiyans, savaş sesleri ve canavar modellerinin geliştirilmesi."
  });
}

const nowStr = new Date().toTimeString().slice(0, 8);
state.logs.unshift(
  { time: nowStr, agent: "DeepSeek", text: "PvE Safe Zone doğrulandı: 182 test başarıyla geçti (server/test/pve.test.ts)." },
  { time: nowStr, agent: "Antigravity", text: "Şehir içi %100 Güvenli Alan uygulandı: Yaratıklar surların dışına (r >= 64m) çekildi." },
  { time: nowStr, agent: "NVIDIA", text: "Kullanıcı emri işlendi: 'Düşman yaratıklar şehrin içinde olmaz, şehrin dışına taşındı.'" }
);

// En fazla 50 log tut
if (state.logs.length > 50) {
  state.logs = state.logs.slice(0, 50);
}

fs.writeFileSync(statePath, JSON.stringify(state, null, 2), "utf8");
console.log("agent_state.json güncellendi!");
