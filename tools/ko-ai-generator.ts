/**
 * TRWEBKO - Yerel Dil Modeli (Ollama) Veri ve İçerik Üretim Aracı
 * RTX 5060 Ti (16GB VRAM) üzerinde çalışan yerel LLM'i (`qwen2.5:7b`) kullanarak:
 * - Klasik KO tarzı ITEM / MAGIC / QUEST veritabanı tohumları (JSON) üretir
 * - Çıktıyı `server/data/<mode>.json` dosyasına kaydeder.
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const DEFAULT_MODEL = process.env.OLLAMA_MODEL || "qwen2.5:7b";

const PROMPTS: Record<string, string> = {
  items: `Klasik Knight Online (1299/1453) ITEM tablosu mantığına uygun (num, strName, Kind, Slot, Class, Damage, Delay, Range, Weight, Duration, BuyPrice, Ac, FlameDamage, GlacierDamage, LightningDamage, PoisonDamage, ReqStr, ReqDex, UpgradeGrade, GlowType) 8 ikonik eşya (Shard +8, Shard +9, Raptor +8, Raptor +9, Iron Bow +8, Mirage Dagger +8, Elixir Staff +8, Chitin Shell Pauldron +8) için geçerli bir JSON nesnesi {"items": [...]} üret. Sadece JSON döndür.`,
  magic: `Klasik Knight Online (1299/1453) MAGIC tablosu mantığına uygun (MagicNum, EnName, TrName, Class, Moral, Msp, CastTime, ReCastTime, Range, DamagePercent, FlatBonus, HealAmount) 8 ikonik yetenek (Spike, Thrust, Pierce, Hell Blade, Hoodwink, Minor Healing, Water of Favors 720 HP, Potion of Soul 1920 MP) için geçerli bir JSON nesnesi {"magic": [...]} üret. Sadece JSON döndür.`,
  quests: `Klasik Knight Online Moradon'daki [Blacksmith] Heppa, [Captain] Kunabarl ve [Grand Merchant] Kaishan için Türkçe diyaloglar ve görevler içeren geçerli bir JSON nesnesi {"npcs": [{"npcId": 19001, "name": "...", "greeting": "...", "quests": [{"id": 1, "title": "...", "dialog": "...", "rewardNoah": 250000}]}]} üret. Sadece JSON döndür.`,
};

async function generateOne(mode: string) {
  const prompt = PROMPTS[mode] || PROMPTS.items;
  console.log(`[TRWEBKO-AI] Yerel Ollama (${OLLAMA_URL} - ${DEFAULT_MODEL}) üzerinden '${mode}' üretiliyor...`);

  const res = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: DEFAULT_MODEL,
      prompt,
      format: "json",
      stream: false,
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama API hatası: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as { response: string };
  const outDir = resolve(process.cwd(), "server", "data");
  mkdirSync(outDir, { recursive: true });
  const outFile = resolve(outDir, `${mode}.json`);
  writeFileSync(outFile, data.response, "utf-8");
  console.log(`[TRWEBKO-AI] Kaydedildi -> ${outFile}`);
}

async function runGenerator() {
  const arg = process.argv[2] || "all";
  if (arg === "all") {
    for (const mode of ["items", "magic", "quests"]) {
      await generateOne(mode);
    }
  } else {
    await generateOne(arg);
  }
}

runGenerator().catch((err) => {
  console.error("[TRWEBKO-AI] Hata:", err.message);
  process.exit(1);
});
