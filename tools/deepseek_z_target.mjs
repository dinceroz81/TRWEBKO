import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { askDeepSeek } from "./deepseek_runner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const STATE_PATH = path.join(ROOT, "_agent_office", "agent_state.json");

async function main() {
  console.log("=== DEEPSEEK: Z DÜŞMAN SEÇME & HEDEF ALGORİTMASI ===");

  const prompt = `Sen TRWEBKO MMORPG projesinin Baş Yazılımcısısın.
Kullanıcı görev listesinde 1. sıraya şunu ekledi:
"z düşman seçme: z ile yakın nesneyi yada düşmanı seçmeli"

Mevcut Knight Online mekaniklerine göre sunucuda ve istemcide Z-Target seçim fonksiyonunu yazacaksın.
Gereksinimler:
1. self.position ve candidate.position arasındaki 2D hipotenüs mesafesini hesapla.
2. Sadece yaşayan (hp > 0 ve dead !== true) ve hedef alınabilir düşmanları (monsters, enemy nation players, training dummies) listele.
3. Barışçıl dükkan NPC'lerini (isNpc === true) ASLA seçme.
4. Sıralama en yakından en uzağa doğru olmalı (d <= 40 metre).
5. Z tuşuna tekrar tekrar basıldığında mevcut seçili hedeften bir sonrakine geçerek liste içinde dairesel döngü (cycling) yapmalı ((currentIndex + 1) % list.length).
6. TypeScript kodunu temiz, güvenli (Zero Client Trust) ve doğrudan server/src/index.ts içinde kullanılabilecek şekilde üret.

Lütfen doğrudan temiz TypeScript fonksiyonlarını ver.`;

  const messages = [
    { role: "system", content: "Sen kıdemli bir oyun sunucusu mimarısın. Yalnızca çalışan, hatasız TypeScript kodu üret." },
    { role: "user", content: prompt }
  ];

  const result = await askDeepSeek(messages, 0.2, 2000);
  console.log("\n--- DEEPSEEK YANITI ---");
  console.log(result.content);
  console.log(`\nToken Kullanımı: ${result.usage.total_tokens} (Prompt: ${result.usage.prompt_tokens}, Yanıt: ${result.usage.completion_tokens})`);
  console.log(`Tahmini Maliyet: $${result.cost.toFixed(6)}`);

  // Sonucu dosyaya kaydet
  const outPath = path.join(__dirname, "deepseek_z_target_solution.txt");
  fs.writeFileSync(outPath, result.content, "utf8");

  // agent_state.json güncelle
  if (fs.existsSync(STATE_PATH)) {
    const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    if (state.agents && state.agents.deepseek) {
      state.agents.deepseek.status = "coding";
      state.agents.deepseek.tokens = (state.agents.deepseek.tokens || 0) + result.usage.total_tokens;
      state.agents.deepseek.cost = (state.agents.deepseek.cost || 0) + result.cost;
      state.agents.deepseek.speech = `Z-Target seçim algoritmasını ${result.usage.total_tokens} token ile optimize ettim.`;
      state.agents.deepseek.activity = "Z düşman seçme algoritması optimize ediliyor.";
      state.agents.deepseek.statusText = `Aktif Çalışıyor (${state.agents.deepseek.tokens} Token)`;
    }
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf8");
    console.log("agent_state.json güncellendi.");
  }
}

main().catch(err => {
  console.error("HATA:", err);
  process.exit(1);
});
