import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT, ".env");
const STATE_PATH = path.join(ROOT, "_agent_office", "agent_state.json");

// .env dosyasından anahtarları oku
function loadEnv() {
  const env = {};
  if (fs.existsSync(ENV_PATH)) {
    const lines = fs.readFileSync(ENV_PATH, "utf8").split("\n");
    for (const line of lines) {
      const match = line.match(/^\s*([A-Za-z_]+)\s*=\s*(.+)$/);
      if (match) {
        env[match[1].trim()] = match[2].trim();
      }
    }
  }
  return env;
}

const env = loadEnv();
const API_KEY = env.DEEPSEEK_API_KEY;
const BASE_URL = env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";
const MODEL = env.DEEPSEEK_MODEL || "deepseek-chat";

if (!API_KEY) {
  console.error("HATA: .env dosyasında DEEPSEEK_API_KEY bulunamadı!");
  process.exit(1);
}

// DeepSeek API Çağrısı
export async function askDeepSeek(messages, temperature = 0.2, max_tokens = 4000) {
  console.log(`[DeepSeek] İstek gönderiliyor... (Model: ${MODEL}, Uç Nokta: ${BASE_URL})`);
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature,
      max_tokens,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek API Hatası (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const choice = data.choices[0];
  const usage = data.usage;

  console.log(`[DeepSeek] Yanıt alındı! Token Kullanımı: Girdi: ${usage.prompt_tokens}, Çıktı: ${usage.completion_tokens}, Toplam: ${usage.total_tokens}`);

  // agent_state.json güncelle (Gerçek harcanan kontör ve token)
  updateOfficeState(usage);

  return {
    content: choice.message.content || "",
    usage,
  };
}

// Ajan Ofisindeki DeepSeek jeton ve maliyet sayacını gerçek verilerle güncelle
function updateOfficeState(usage) {
  if (!fs.existsSync(STATE_PATH)) return;
  try {
    const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    const agent = state.agents?.deepseek;
    if (agent) {
      const promptCost = (usage.prompt_tokens / 1_000_000) * 0.14;
      const completionCost = (usage.completion_tokens / 1_000_000) * 0.28;
      const callCost = promptCost + completionCost;

      agent.tokens = (agent.tokens || 0) + usage.total_tokens;
      agent.cost = Number(((agent.cost || 0) + callCost).toFixed(5));
      agent.status = "coding";
      agent.statusText = `Aktif Çalışıyor (${agent.tokens.toLocaleString()} Token Harcandı)`;
      agent.speech = `DeepSeek API üzerinden ${usage.total_tokens} token harcayarak kod ürettim (Maliyet: $${callCost.toFixed(4)}).`;

      const nowStr = new Date().toTimeString().slice(0, 8);
      state.logs.unshift({
        time: nowStr,
        agent: "DeepSeek",
        text: `⚡ DeepSeek API çalıştı: ${usage.total_tokens} token tüketildi ($${callCost.toFixed(4)} harcandı).`,
      });
      if (state.logs.length > 50) state.logs = state.logs.slice(0, 50);

      fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf8");
    }
  } catch (err) {
    console.error("agent_state.json güncellenirken hata:", err.message);
  }
}

// Komut satırından doğrudan çalıştırma
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const promptArg = process.argv.slice(2).join(" ");
  if (!promptArg) {
    console.log("Kullanım: node tools/deepseek_runner.mjs <görev veya soru>");
    process.exit(0);
  }

  askDeepSeek([
    { role: "system", content: "Sen TRWEBKO MMORPG projesinin baş backend & oyun motoru kodlayıcısısın." },
    { role: "user", content: promptArg }
  ])
    .then((res) => {
      console.log("\n--- DEEPSEEK YANITI ---");
      console.log(res.content);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
