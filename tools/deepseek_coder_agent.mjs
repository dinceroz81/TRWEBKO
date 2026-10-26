import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";
import { askDeepSeek } from "./deepseek_runner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

async function runDeepSeekTask5() {
  console.log("=== DEEPSEEK AKTİF KODLAMA: GÖREV #5 (STAT VE SKILL PUANI DAĞITIM SİSTEMİ) ===");

  const prompt = `TRWEBKO projesi için server/src/stats.ts dosyasını yazman gerekiyor.
Projede Zero-Client-Trust kuralı geçerlidir. İstemci sadece "{ type: 'DISTRIBUTE_STAT', stat: 'STR'|'HP'|'DEX'|'INT'|'MP', amount: number }" gönderir.
Tüm doğrulama, stat puanı kontrolü ve sınıf bazlı AP/AC/HP/MP hesaplaması sunucuda yapılır.

Karakter Sınıfları (CharacterClass):
- WARRIOR (101): STR başına yüksek AP artışı (+1.8), HP başına yüksek Can artışı (+15 HP)
- ROGUE (102): DEX başına yüksek AP artışı (+1.6) ve AC artışı, HP başına orta Can (+10 HP)
- MAGE (103): MP başına büyü hasarı (+2.0), INT başına yüksek Mana (+18 MP)
- PRIEST (104): INT başına yüksek Mana ve Heal gücü, STR başına fiziksel çekiç AP artışı, HP (+12 HP)

Gereksinimler:
1. "PlayerStats" arayüzü: str, hp, dex, int, mp, statPoints, skillPoints.
2. "createDefaultStats(charClass: CharacterClass): PlayerStats" fonksiyonu (1. seviye başlangıç statları: warrior: str: 60, hp: 55, dex: 50, int: 50, mp: 50; rogue: dex: 60, str: 50, hp: 55, int: 50, mp: 50; mage: mp: 65, int: 60, hp: 45, str: 45, dex: 45; priest: int: 65, hp: 60, str: 55, dex: 45, mp: 45).
3. "distributeStat(stats: PlayerStats, charClass: CharacterClass, statName: string, amount: number): { success: boolean, message: string }" fonksiyonu.
4. "calculateStatBonuses(stats: PlayerStats, charClass: CharacterClass): { apBonus: number, defBonus: number, maxHpBonus: number, maxMpBonus: number }" fonksiyonu.
5. "onLevelUpStats(stats: PlayerStats, levelsGained: number): void" (her seviye atlamada statPoints += 3 * levelsGained, skillPoints += 2 * levelsGained).

Lütfen geçerli, hatasız TypeScript kodunu tek bir kod bloğunda (\`\`\`typescript ... \`\`\`) ver. Başka açıklama yapma.`;

  const messages = [
    {
      role: "system",
      content: "Sen TRWEBKO MMORPG projesinin baş oyun motoru ve veritabanı yazılımcısısın. Zero Client Trust mimarisine tam uyumlu, temiz ve eksiksiz TypeScript kodu yazarsın."
    },
    {
      role: "user",
      content: prompt
    }
  ];

  const result = await askDeepSeek(messages, 0.2, 4000);
  console.log("\n[DeepSeek] Kod çıktısı ayrıştırılıyor...");

  const codeMatch = result.content.match(/```typescript\s*([\s\S]*?)\s*```/) || result.content.match(/```\s*([\s\S]*?)\s*```/);
  const tsCode = codeMatch ? codeMatch[1].trim() : result.content.trim();

  // Önce taslağa yaz; mevcut dosyayı ASLA ezme (hermes_worker.ps1 ile aynı kural)
  const stagedDir = path.join(ROOT, "assets_src", "deepseek_out", "stats");
  fs.mkdirSync(stagedDir, { recursive: true });
  const stagedPath = path.join(stagedDir, "stats.ts");
  fs.writeFileSync(stagedPath, tsCode, "utf8");
  console.log(`[TASLAK] ${path.relative(ROOT, stagedPath)} yazıldı (${tsCode.length} karakter)`);

  const targetPath = path.join(ROOT, "server", "src", "stats.ts");
  if (fs.existsSync(targetPath)) {
    console.log("[ATLA] server/src/stats.ts zaten var; taslağı elle inceleyip birleştirin.");
    return;
  }

  // Hedefe koy, sunucu testleri geçmezse geri al
  fs.copyFileSync(stagedPath, targetPath);
  const test = spawnSync("npm --workspace=@trwebko/server run test", { cwd: ROOT, shell: true, encoding: "utf8" });
  if (test.status !== 0) {
    fs.unlinkSync(targetPath);
    console.error("[RED] Testler geçmedi; server/src/stats.ts geri alındı. Taslak duruyor.");
    process.exit(1);
  }
  console.log("[BAŞARILI] server/src/stats.ts eklendi, testler geçti.");
}

runDeepSeekTask5().catch((err) => {
  console.error("DeepSeek Görev Hatası:", err);
  process.exit(1);
});
