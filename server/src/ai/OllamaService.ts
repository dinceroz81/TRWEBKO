/**
 * Yerel Dil Modeli (Ollama) Servisi - RTX 5060 Ti (16GB VRAM) üzerinde çalışır.
 * Oyun içi NPC diyalogları (Demirci Heppa, Sundries, Kunabarl vb.), görev metinleri
 * ve KO ITEM/MAGIC tablo verisi üretimi için kullanılır.
 */

export class OllamaService {
  private baseUrl = "http://127.0.0.1:11434";
  public isAvailable = false;
  public activeModel = "qwen2.5:7b";

  async checkStatus(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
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

  async generateNpcReply(npcName: string, playerMessage: string): Promise<string> {
    const ok = await this.checkStatus();
    if (!ok) {
      return `[${npcName}]: Selam savaşçı! (Yerel Ollama modeli henüz aktif değil veya indiriliyor...)`;
    }

    const systemPrompt =
      `Sen klasik Knight Online (1299/1453 Moradon ve Ronark Land dönemi) dünyasında yaşayan "${npcName}" adlı NPC'sin. ` +
      `Oyuncularla Türkçe, kısa (1-2 cümle), atmosferik ve gerçek bir Knight Online NPC'si gibi konuş. ` +
      `+8/+9 item basma (Anvil), Blessed Upgrade Scroll (BUS), Shard, Raptor, Iron Bow, Chitin Shell, Cz PK ve Logos atmosferine hakimsin.`;

    try {
      const res = await fetch(`${this.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.activeModel,
          system: systemPrompt,
          prompt: playerMessage,
          stream: false,
          options: {
            temperature: 0.7,
            num_predict: 120,
          },
        }),
      });
      if (!res.ok) {
        return `[${npcName}]: Anvil'in ateşi bugün çok harlı savaşçı!`;
      }
      const json = (await res.json()) as { response?: string };
      return json.response?.trim() || `[${npcName}]: Yolun açık olsun şövalye.`;
    } catch {
      return `[${npcName}]: Moradon rüzgarları sert esiyor...`;
    }
  }
}
