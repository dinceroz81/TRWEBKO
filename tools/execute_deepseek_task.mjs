import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { askDeepSeek } from "./deepseek_runner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

async function runTask() {
  console.log("=== DEEPSEEK GÖREVİ BAŞLATILIYOR (GÖREV #2: PvE CANAVAR VE DROP TABLOLARI) ===");

  const monstersJsonPath = path.join(ROOT, "server", "data", "monsters.json");
  const currentMonsters = fs.readFileSync(monstersJsonPath, "utf8");

  const prompt = `TRWEBKO projesi için server/data/monsters.json tablosuna klasik 1299 Knight Online Moradon başlangıç yaratıklarını eklememiz gerekiyor.
Şu anki monsters.json içeriği:
${currentMonsters}

İstenen:
1. "worm" (Solucan) ekle:
   - level: 1, hp: 80, ap: 12, defense: 4, moveSpeed: 2.2, aggroRange: 0 (pasif yaratık!), attackRange: 1.5, attackCooldownMs: 2500, leashRange: 15, wanderRadius: 4, respawnMs: 10000, xp: 15
   - noah: min 20, max 80
   - loot: Shard +1 (111210001) %1.5 şans, Mirage Dagger +1 (111150001) %1.5 şans
2. "kecoon" (Kecoon) ekle:
   - level: 3, hp: 180, ap: 25, defense: 12, moveSpeed: 3.4, aggroRange: 7, attackRange: 1.8, attackCooldownMs: 2000, leashRange: 22, wanderRadius: 5, respawnMs: 12000, xp: 45
   - noah: min 80, max 350
   - loot: Shard +1 (111210001) %2.5 şans, Iron Bow +1 (168210001) %1.8 şans
3. "lycan" (Lycan) ekle:
   - level: 6, hp: 700, ap: 65, defense: 35, moveSpeed: 4.8, aggroRange: 11, attackRange: 2.4, attackCooldownMs: 1700, leashRange: 32, wanderRadius: 6, respawnMs: 18000, xp: 150
   - noah: min 500, max 2200
   - loot: Shard +1 (111210001) %4 şans, Raptor +1 (156210001) %3 şans, BUS (379021000) %1.2 şans
4. Mevcut "wolf", "skeleton", "goblin", "spider", "orc" yaratıklarını da koruyarak mantıklı ve dengeli bir JSON yapısı oluştur.

YALNIZCA geçerli bir JSON formatında (kod bloğu \`\`\`json ... \`\`\` içinde) yanıt ver, başka hiçbir metin yazma.`;

  const messages = [
    {
      role: "system",
      content: "Sen TRWEBKO MMORPG projesinin baş backend & oyun motoru kodlayıcısısın. Zero Client Trust kurallarına ve kesin JSON formatına sadık kalırsın."
    },
    {
      role: "user",
      content: prompt
    }
  ];

  const result = await askDeepSeek(messages, 0.2, 4000);
  console.log("\n[DeepSeek] Kod çıktısı ayrıştırılıyor...");

  // Kod bloğundan JSON'ı çek
  const jsonMatch = result.content.match(/```json\s*([\s\S]*?)\s*```/) || result.content.match(/```\s*([\s\S]*?)\s*```/);
  const jsonString = jsonMatch ? jsonMatch[1].trim() : result.content.trim();

  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed.monsters || !Array.isArray(parsed.monsters)) {
      throw new Error("Geçersiz format: 'monsters' dizisi bulunamadı");
    }

    fs.writeFileSync(monstersJsonPath, JSON.stringify(parsed, null, 2), "utf8");
    console.log(`[BAŞARILI] server/data/monsters.json güncellendi! Toplam ${parsed.monsters.length} canavar tanımlandı.`);
  } catch (err) {
    console.error("JSON ayrıştırma hatası:", err.message);
    console.log("Ham Yanıt:", result.content);
    process.exit(1);
  }
}

runTask().catch((err) => {
  console.error("Görev yürütme hatası:", err);
  process.exit(1);
});
