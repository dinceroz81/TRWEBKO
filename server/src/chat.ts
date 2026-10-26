import { CHAT_CONFIG, type ChatChannel, type ClientPacket, type Nation, type ServerPacket } from "@trwebko/shared";
import { ChatDenial, PlayerChatLimiter } from "./limits.js";

/**
 * Oyuncular arası sohbet (Zero Client Trust): istemci yalnızca kanal + metin gönderir. Gönderen adı, ulusu ve konumu
 * sunucu durumundan alınır; metin burada temizlenir; alıcılar (mesafe/ulus) sunucuda seçilir. Yapay zeka / bot yanıtı yoktur.
 */

export interface ChatParticipant {
  id: string;
  name: string;
  nation: Nation;
  x: number;
  z: number;
  send: (packet: ServerPacket) => void;
}

export interface ChatDeps {
  limiter: PlayerChatLimiter;
  /** Bağlı tüm oyuncular (gönderen dahil). Yaratık/NPC yoktur. */
  participants: () => Iterable<ChatParticipant>;
}

const DENIAL_TEXT: Record<ChatDenial, string> = {
  COOLDOWN: "Çok hızlı yazıyorsun, biraz bekle.",
  RATE: "Dakikada çok fazla mesaj gönderdin, biraz bekle.",
  DUPLICATE: "Aynı mesajı tekrar gönderemezsin.",
};

// Kontrol karakterleri, sıfır genişlikli ve yön değiştiren (bidi) karakterler: metni gizlemek/bozmak için kullanılır.
// Kaynak dosyada görünmez karakter bulunmasın diye aralıklar sayı olarak yazılır.
const INVISIBLE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x001f], // C0 kontrol
  [0x007f, 0x009f], // DEL + C1 kontrol
  [0x200b, 0x200f], // sıfır genişlikli boşluk, ZWJ/ZWNJ, LRM/RLM
  [0x2028, 0x2029], // satır/paragraf ayırıcı
  [0x202a, 0x202e], // bidi gömme/geçersiz kılma
  [0x2060, 0x2064], // word joiner vb.
  [0x2066, 0x2069], // bidi izolasyon
  [0xfeff, 0xfeff], // BOM / sıfır genişlikli no-break
];

function isInvisible(code: number): boolean {
  return INVISIBLE_RANGES.some(([lo, hi]) => code >= lo && code <= hi);
}

/** Metni gösterilebilir tek satıra indirir; boş kalırsa null. */
export function sanitizeChatText(raw: string): string | null {
  let visible = "";
  for (const ch of raw) visible += isInvisible(ch.codePointAt(0)!) ? " " : ch;
  const text = visible.replace(/\s+/g, " ").trim().slice(0, CHAT_CONFIG.MAX_TEXT).trim();
  return text.length > 0 ? text : null;
}
/** Ağın dışında kalan kanal: gönderenin duyduğu kişiler. */
export function audienceFor(channel: ChatChannel, sender: ChatParticipant, all: Iterable<ChatParticipant>): ChatParticipant[] {
  const out: ChatParticipant[] = [];
  for (const p of all) {
    if (channel === "NATION") {
      if (p.nation === sender.nation) out.push(p);
    } else if (Math.hypot(p.x - sender.x, p.z - sender.z) <= CHAT_CONFIG.NEAR_RADIUS) {
      out.push(p);
    }
  }
  return out;
}

/** CHAT_SEND işleyicisi. Reddedilen mesaj yalnızca göndericiye kısa bir sistem uyarısı olarak döner. */
export function handlePlayerChat(
  deps: ChatDeps,
  senderId: string,
  packet: Extract<ClientPacket, { type: "CHAT_SEND" }>,
  warn: (message: string) => void
): void {
  const all = [...deps.participants()];
  const sender = all.find((p) => p.id === senderId);
  if (!sender) return;

  const text = sanitizeChatText(packet.text);
  if (text === null) return; // boş/görünmez mesaj: sessizce yok sayılır

  const verdict = deps.limiter.check(senderId, `${packet.channel}:${text.toLowerCase()}`);
  if (!verdict.ok) {
    warn(DENIAL_TEXT[verdict.reason]);
    return;
  }

  const message: ServerPacket = {
    type: "CHAT_MESSAGE",
    channel: packet.channel,
    senderId: sender.id,
    senderName: sender.name,
    nation: sender.nation,
    text,
  };
  for (const p of audienceFor(packet.channel, sender, all)) p.send(message);
}
