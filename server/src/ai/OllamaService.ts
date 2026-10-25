/**
 * Yerel Dil Modeli (Ollama) Servisi - RTX 5060 Ti (16GB VRAM) üzerinde çalışır.
 * Oyun içi NPC diyalogları (Demirci Heppa, Sundries, Kunabarl vb.), görev metinleri
 * ve KO ITEM/MAGIC tablo verisi üretimi için kullanılır.
 *
 * Anti-cheat (docs/ANTICHEAT_REVIEW.md Y3): `/api/generate` 15 sn zaman aşımlı, durum denetimi 15 sn önbellekli,
 * sistem istemi sunucuda `npcRegistry` ile üretilir, yanıt uzunluğu kesilir.
 */

import { NpcDef, buildSystemPrompt } from "./npcRegistry.js";

export const GENERATE_TIMEOUT_MS = 15_000;
export const STATUS_CACHE_MS = 15_000;
export const MAX_REPLY_CHARS = 400;
export const MAX_PLAYER_MESSAGE_CHARS = 250;

export interface OllamaOptions {
  baseUrl?: string;
  fetchFn?: typeof fetch;
  now?: () => number;
}

export class OllamaService {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  public isAvailable = false;
  public activeModel = "qwen2.5:7b";
  private checkedAt = -Infinity;
  private inflightCheck: Promise<boolean> | null = null;

  constructor(opts: OllamaOptions = {}) {
    this.baseUrl = opts.baseUrl ?? "http://127.0.0.1:11434";
    this.fetchFn = opts.fetchFn ?? fetch;
    this.now = opts.now ?? Date.now;
  }

  /** Durumu 15 sn önbellekler; `force` (periyodik yenileme) önbelleği yok sayar. Eşzamanlı çağrılar tek istekte birleşir. */
  async checkStatus(force = false): Promise<boolean> {
    if (!force && this.now() - this.checkedAt < STATUS_CACHE_MS) return this.isAvailable;
    if (this.inflightCheck) return this.inflightCheck;
    this.inflightCheck = this.probe().finally(() => {
      this.checkedAt = this.now();
      this.inflightCheck = null;
    });
    return this.inflightCheck;
  }

  private async probe(): Promise<boolean> {
    try {
      const res = await this.fetchFn(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) {
        this.isAvailable = false;
        return false;
      }
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      const models = data.models ?? [];
      if (models.length > 0) {
        this.activeModel = models[0].name;
        this.isAvailable = true;
      } else {
        this.isAvailable = false;
      }
      return this.isAvailable;
    } catch {
      this.isAvailable = false;
      return false;
    }
  }

  /** `npc` istemciden değil, sunucudaki izinli NPC tablosundan gelir. */
  async generateNpcReply(npc: NpcDef, playerMessage: string): Promise<string> {
    const ok = await this.checkStatus();
    if (!ok) {
      return `[${npc.name}]: Selam savaşçı! (Yerel Ollama modeli henüz aktif değil veya indiriliyor...)`;
    }

    try {
      const res = await this.fetchFn(`${this.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
        body: JSON.stringify({
          model: this.activeModel,
          system: buildSystemPrompt(npc),
          prompt: playerMessage.slice(0, MAX_PLAYER_MESSAGE_CHARS),
          stream: false,
          options: {
            temperature: 0.7,
            num_predict: 120,
          },
        }),
      });
      if (!res.ok) {
        return `[${npc.name}]: Anvil'in ateşi bugün çok harlı savaşçı!`;
      }
      const json = (await res.json()) as { response?: unknown };
      const text = typeof json.response === "string" ? json.response.trim().slice(0, MAX_REPLY_CHARS) : "";
      return text || `[${npc.name}]: Yolun açık olsun şövalye.`;
    } catch {
      return `[${npc.name}]: Moradon rüzgarları sert esiyor...`;
    }
  }
}
