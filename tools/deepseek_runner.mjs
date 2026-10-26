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
const OFFICE_API = env.OFFICE_API || "http://127.0.0.1:3333/api";
// 1M token başına $ (girdi / çıktı); fiyat değişirse .env'den verilebilir
const PRICE_IN = Number(env.DEEPSEEK_PRICE_IN || 0.14);
const PRICE_OUT = Number(env.DEEPSEEK_PRICE_OUT || 0.28);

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

  const cost = (usage.prompt_tokens / 1_000_000) * PRICE_IN + (usage.completion_tokens / 1_000_000) * PRICE_OUT;

  // Ajan Ofisine gerçek harcanan token ve maliyeti bildir
  await reportToOffice(usage, cost);

  return {
    content: choice.message.content || "",
    usage,
    cost,
  };
}

// Ofis sunucusu açıksa API ile bildirir (sunucu tek yazıcıdır); kapalıysa dosyaya yazar
async function reportToOffice(usage, cost) {
  const text = `⚡ DeepSeek API çalıştı: ${usage.total_tokens} token ($${cost.toFixed(4)}).`;
  try {
    const post = (p, body) => fetch(`${OFFICE_API}${p}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    await post("/agent", { key: "deepseek", tokens: usage.total_tokens, cost });
    await post("/log", { agent: "DeepSeek", text });
    return;
  } catch {
    // Ofis kapalı: doğrudan dosyaya yaz
  }
  if (!fs.existsSync(STATE_PATH)) return;
  try {
    const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    const agent = state.agents?.deepseek;
    if (agent) {
      agent.tokens = (agent.tokens || 0) + usage.total_tokens;
      agent.cost = Number(((agent.cost || 0) + cost).toFixed(5));
      state.logs.unshift({ time: new Date().toTimeString().slice(0, 8), agent: "DeepSeek", text });
      if (state.logs.length > 100) state.logs = state.logs.slice(0, 100);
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
