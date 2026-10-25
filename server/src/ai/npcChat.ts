import type { ClientPacket, ServerPacket } from "@trwebko/shared";
import { ChatDenial, NpcChatLimiter } from "../limits.js";
import { MAX_PLAYER_MESSAGE_CHARS, OllamaService } from "./OllamaService.js";
import { findNpc } from "./npcRegistry.js";

/** AI_NPC_CHAT işleyicisi (docs/ANTICHEAT_REVIEW.md Y3). İstemciye yansıyan NPC adı her zaman sunucu tablosundan gelir. */

const DENIAL_TEXT: Record<ChatDenial, string> = {
  IN_FLIGHT: "Bir önceki sorunun yanıtı henüz gelmedi, biraz sabret.",
  COOLDOWN: "Çok hızlı konuşuyorsun savaşçı, birkaç saniye bekle.",
  RATE: "Bu dakika için fazlasıyla konuştun, biraz dinlen.",
  BUSY: "Şu an meşgulüm, birazdan tekrar dene.",
};

export async function handleNpcChat(
  deps: { limiter: NpcChatLimiter; ollama: OllamaService; reply: (p: ServerPacket) => void },
  playerId: string,
  packet: Extract<ClientPacket, { type: "AI_NPC_CHAT" }>
): Promise<void> {
  const npc = findNpc(packet.npcName);
  if (!npc) {
    deps.reply({ type: "AI_NPC_REPLY", npcName: "Sunucu", reply: "Böyle bir NPC yok." });
    return;
  }
  const slot = deps.limiter.tryAcquire(playerId);
  if (!slot.ok) {
    deps.reply({ type: "AI_NPC_REPLY", npcName: npc.name, reply: `[${npc.name}]: ${DENIAL_TEXT[slot.reason]}` });
    return;
  }
  try {
    const reply = await deps.ollama.generateNpcReply(npc, packet.message.slice(0, MAX_PLAYER_MESSAGE_CHARS));
    deps.reply({ type: "AI_NPC_REPLY", npcName: npc.name, reply });
  } finally {
    slot.release();
  }
}
