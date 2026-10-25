import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { askDeepSeek } from "./deepseek_runner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

async function runTask1() {
  console.log("=== DEEPSEEK AKTİF KODLAMA: GÖREV #1 (MOUSE SOL TIK SÜREKLİ BASILI KALMASI VE HAREKET) ===");

  const prompt = `TRWEBKO projesinde 1. öncelikli görev:
"zemine sol mouse ile basılı tutunca sürekli kayarak hedef yönümüz o yöne gitmeli"

İstemcide Babylon.js (ArenaScene.ts) ve WebSocket ağı (main.ts) bulunmaktadır.
Mevcut durumda sol tık sadece bir kez basıldığında (POINTERDOWN) tıklanan noktaya gidiyor.
İstenen:
1. Kullanıcı sol mouse tuşuna (button === 0) zemine basılı tuttuğunda (holding left mouse button), fare hareket ettikçe (POINTERMOVE) veya her render döngüsünde farenin işaret ettiği zemin koordinatına (tx, tz) doğru karakter sürekli akıcı şekilde koşmalı/hareket etmeli.
2. Sol mouse tuşu bırakıldığında (POINTERUP) veya pencere dışına çıkıldığında basılı tutma durumu sona ermeli.
3. Ağ paket spamını önlemek için (Throttle / Rate-limiting): Sunucuya saniyede en fazla 15-20 kez MOVE_INPUT gönderilmeli (örneğin son gönderimden en az 50-60ms geçmiş olmalı).
4. Eğer fare bir canavarın/ganimetin üzerindeyse zemin sürükleme iptal edilmeli.

Lütfen ArenaScene.ts içinde "setupPointerInput" ve zemin tıklama/sürükleme kontrolü için gereken TypeScript metodunu ve değişkenlerini net bir kod bloğunda yaz.`;

  const messages = [
    {
      role: "system",
      content: "Sen TRWEBKO MMORPG projesinin baş istemci & Babylon.js oyun mekaniği yazılımcısısın. Akıcı kontroller ve ağ optimizasyonu kurallarına göre kod yazarsın."
    },
    { role: "user", content: prompt }
  ];

  const result = await askDeepSeek(messages, 0.2, 3500);
  console.log("\n[DeepSeek] Yanıt başarıyla alındı ve jeton harcandı!");

  const targetPath = path.join(ROOT, "tools", "deepseek_task1_solution.txt");
  fs.writeFileSync(targetPath, result.content, "utf8");
  console.log(`[DeepSeek] Kod çözümü kaydedildi: ${targetPath}`);
}

runTask1().catch((err) => {
  console.error("DeepSeek Görev 1 Hatası:", err);
  process.exit(1);
});
