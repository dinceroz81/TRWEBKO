import { askDeepSeek } from "./deepseek_runner.mjs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const prompt = `TRWEBKO projesi için Knight Online tarzı 3 kademeli Para ve Banka Sistemini tasarla.
Kullanıcı İsteği:
"gümüş ve altın olmalı, noah değil, 1000 gümüş 1 altın gibi, altı çok ender çıkmalı. gümüşleri eritip altın yapan kuyumcu olabilir. 1000 altında bir külçe altın olabilir, yine eritebilir. banka sistemi olacak oraya koyup saklayabilecek."

Gereksinimler:
1. Para Birimleri:
   - silver: number (Gümüş - temel para birimi)
   - gold: number (Altın - 1 Altın = 1000 Gümüş)
   - goldBar: number (Külçe Altın - 1 Külçe = 1000 Altın = 1.000.000 Gümüş)
2. Kuyumcu (Goldsmith / Jeweler) Dönüşüm Kuralları:
   - convertCurrency(wallet, from, to, count): Server-authoritative doğrulama
   - SILVER_TO_GOLD: 1000 gümüş -> 1 altın
   - GOLD_TO_SILVER: 1 altın -> 1000 gümüş
   - GOLD_TO_BAR: 1000 altın -> 1 külçe altın
   - BAR_TO_GOLD: 1 külçe altın -> 1000 altın
3. Banka (Inn Hostess / Warehouse) Sistemi:
   - bankSilver, bankGold, bankGoldBar
   - bankSlots: Array (en az 48 slot eşya kasası)
   - depositCurrency / withdrawCurrency fonksiyonları
4. Zero Client Trust kuralları ve TypeScript tipleri.

Lütfen doğrudan temiz, hatasız TypeScript kodu ve fonksiyonları üret.`;

  console.log("DeepSeek API: PARA SİSTEMİ Mimarisi başlatılıyor...");
  const result = await askDeepSeek([
    { role: "system", content: "Sen kıdemli MMORPG sunucu ve ekonomi mimarısın. TypeScript ile Knight Online ekonomi sistemleri yazıyorsun." },
    { role: "user", content: prompt }
  ], 0.2, 3500);

  fs.writeFileSync(path.join(__dirname, "deepseek_currency_solution.txt"), result.content, "utf-8");
  console.log("✅ DeepSeek API yanıtı başarıyla alındı ve tools/deepseek_currency_solution.txt dosyasına kaydedildi.");
}

main().catch(console.error);
