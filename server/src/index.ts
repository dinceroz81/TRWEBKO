import { WebSocketServer, WebSocket } from "ws";
import {
  GAME_CONFIG,
  Nation,
  CharacterClass,
  PlayerPublicState,
  ClientPacket,
  ServerPacket,
  getWorldHeight,
  resolveWorldCollision,
  resolveEntityCollision,
  convertCurrency,
  depositCurrency,
  withdrawCurrency,
  depositItemToBank,
  withdrawItemFromBank,
  SKILLS,
  isInsideCity,
} from "@trwebko/shared";
import { handlePlayerChat } from "./chat.js";
import {
  ConnectionLimiter,
  Heartbeat,
  InputGuard,
  IpBuckets,
  LogSampler,
  PlayerChatLimiter,
  dropIfBackedUp,
} from "./limits.js";
import { parseFrame } from "./validation.js";
import { BLOCKED_WHILE_DEAD, CombatHost, CombatState, clearInputOnRespawn, createCombatState, kill, useSkill } from "./combat.js";
import { Pve } from "./pve.js";
import { createProgress, Progress } from "./progression.js";
import {
  PlayerInventory,
  applyEquipment,
  createInventory,
  equipItem,
  inventoryPacket,
  isPotionSkill,
  takePotion,
  upgradeItem,
} from "./inventory.js";
import { PlayerStore, createPlayerStoreFromEnv, validateCharacter, validateCredentials } from "./db/storage.js";
import {
  PlayerStats,
  createDefaultStats,
  distributeStat,
  calculateStatBonuses,
} from "./stats.js";

interface ConnectedPlayer {
  inventory: PlayerInventory;
  combat: CombatState;
  ws: WebSocket;
  state: PlayerPublicState;
  targetX: number;
  targetZ: number;
  lastInputSeq: number;
  dirX: number;
  dirZ: number;
  guard: InputGuard;
  ip: string;
  account: string | null; // Girişli hesabın kullanıcı adı (null = misafir)
  authBusy: boolean;
  authFailures: number;
  progress: Progress;
  stats: PlayerStats;
}

const players = new Map<string, ConnectedPlayer>();
const connectionLimiter = new ConnectionLimiter(Number(process.env.TRWEBKO_MAX_PER_IP) || 8, Number(process.env.TRWEBKO_MAX_CONNECTIONS) || 200);
const ipBuckets = new IpBuckets();
const heartbeat = new Heartbeat();
const chatLimiter = new PlayerChatLimiter();
const invalidLog = new LogSampler();

// M4: hesap deposu (varsayılan bellek; MYSQL_URL ya da PLAYER_STORE=json ile kalıcı) ve hesap -> bağlantı eşlemesi.
let playerStore: PlayerStore | null = null;
const storeReady = createPlayerStoreFromEnv().then((s) => {
  playerStore = s;
  console.log(`[HESAP] Depo: ${s.kind}`);
});
const sessionsByAccount = new Map<string, ConnectedPlayer>();
const MAX_AUTH_FAILURES = 10;

/** Girişli oyuncunun envanterini kaydeder (kopya alınır; hata oyunu düşürmez). */
function saveAccount(p: ConnectedPlayer): void {
  if (!p.account || !playerStore) return;
  const inv = { ...p.inventory, items: [...p.inventory.items] };
  playerStore.saveInventory(p.account, inv).catch((err) => console.warn("[HESAP] Kayıt hatası:", (err as Error).message));
}

// Faz 2 test hedefleri: sunucu tarafında duran, iki ulustan da düşman manken (dummy) NPC'ler.
const npcs = new Map<string, PlayerPublicState>();
function spawnDummy(id: string, name: string, nation: Nation, x: number, z: number): void {
  npcs.set(id, {
    id,
    name,
    nation,
    charClass: CharacterClass.WARRIOR,
    position: { x, y: 0, z },
    rotationY: 0,
    hp: 5000,
    maxHp: 5000,
    mp: 0,
    maxMp: 0,
    isNpc: false, // DUMMIES / BOTLAR HEDEFLENEBİLİR VE SALDIRILABİLİR OLMALIDIR
    targetId: null,
    level: 1, // Eğitim Mankeni Seviyesi
  });
}
spawnDummy("dummy_1", "Karus Mankeni", Nation.KARUS, 10, 8);
spawnDummy("dummy_2", "Karus Mankeni", Nation.KARUS, -12, 6);
spawnDummy("dummy_3", "El Morad Mankeni", Nation.EL_MORAD, 8, -10);
spawnDummy("dummy_4", "El Morad Mankeni", Nation.EL_MORAD, -9, -12);

function allEntities(): PlayerPublicState[] {
  return [...Array.from(players.values()).map((p) => p.state), ...npcs.values(), ...pve.entities()];
}

/** Y4: tek kimlik araması O(1) (oyuncu/manken Map'ten; yaratıklar bir kez indekslenir ve tick başına yenilenir). */
let monsterIndex = new Map<string, PlayerPublicState>();
function refreshMonsterIndex(): void {
  monsterIndex = new Map(pve.entities().map((e) => [e.id, e]));
}
function findEntity(id: string): PlayerPublicState | undefined {
  return players.get(id)?.state ?? npcs.get(id) ?? monsterIndex.get(id);
}

/** Z-Target: yaşayan en yakın varlıkları (canavar, bot/manken, rakip ulus veya arenadaki hedefler) mesafeye göre sıralar. */
function enemiesInRange(self: PlayerPublicState): PlayerPublicState[] {
  const all = allEntities()
    .filter((e) => {
      if (e.id === self.id) return false;
      if (e.dead === true || e.hp <= 0) return false;
      // Yalnızca barışçıl tüccar/dükkân NPC'leri (ör. Sundries, Heppa) Z ile seçilemez
      if (e.isNpc === true && !e.id.startsWith("dummy_")) return false;

      // Düşman tanımı: Canavarlar, karşı ulus oyuncuları ve eğitim kuklaları
      // Kendi ulusundan dost oyuncular Z ile düşman seçilemez!
      const isDummy = e.id.startsWith("dummy_");
      const isMonster = e.nation === Nation.MONSTER;
      const isEnemyNation = e.nation !== self.nation;

      return isMonster || isEnemyNation || isDummy;
    })
    .map((e) => ({
      e,
      d: Math.hypot(e.position.x - self.position.x, e.position.z - self.position.z),
    }))
    .filter((x) => x.d <= GAME_CONFIG.TARGET_MAX_RANGE)
    .sort((a, b) => a.d - b.d);

  // Kural: 20 metre içinde düşman varsa, kesinlikle uzaktakileri seçme!
  const NEAR_RANGE = 20.0;
  const nearList = all.filter((x) => x.d <= NEAR_RANGE);
  const candidates = nearList.length > 0 ? nearList : all;

  return candidates.map((x) => x.e);
}
let serverTick = 0;
let nextPlayerNum = 1;

function randomSpawn(): { x: number; z: number } {
  const a = Math.random() * Math.PI * 2;
  const r = 4 + Math.random() * 6;
  return { x: Number((Math.cos(a) * r).toFixed(2)), z: Number((Math.sin(a) * r).toFixed(2)) };
}

// M3: yaratıklar, XP/seviye, ganimet, dükkân (mantık server/src/pve.ts içinde)
const pve = new Pve({
  getPlayer: (id) => players.get(id),
  players: () => Array.from(players.values()),
  send: (id, packet) => {
    const p = players.get(id);
    if (p) sendPacket(p.ws, packet);
  },
  broadcast: (packet) => broadcast(packet),
  killPlayer: (victim, killerId) => kill(victim, killerId, { ...combatHostBase, reply: () => {} }),
});

refreshMonsterIndex();

const combatHostBase: Omit<CombatHost, "reply"> = {
  find: (id) => findEntity(id),
  isActive: (e) => findEntity(e.id) === e, // D4: kapanan bağlantı için hayalet ENTITY_RESPAWN yayma
  broadcast: (p) => broadcast(p),
  onRespawn: (e) => {
    // Oyuncular rastgele noktada, mankenler kendi yerinde dirilir
    const owner = players.get(e.id);
    if (owner) {
      const s = randomSpawn();
      e.position.x = s.x;
      e.position.z = s.z;
      clearInputOnRespawn(owner, e); // D3: eski yön/hedef girdisi doğar doğmaz geçerli kalmaz
    }
  },
  ...pve.hooks,
};

// Anti-cheat (docs/ANTICHEAT_REVIEW.md Y2): en büyük meşru paket CHAT_SEND (~450 bayt); varsayılan 100 MiB.
const wss = new WebSocketServer({
  port: Number(process.env.TRWEBKO_PORT) || GAME_CONFIG.SERVER_PORT,
  maxPayload: 2048,
  perMessageDeflate: false,
});
// K1: dinleyicisiz 'error' olayı süreci öldürür (ör. geçersiz UTF-8 çerçevesi).
wss.on("error", (err) => console.warn("[WSS HATA]", err.message));
process.on("uncaughtException", (err) => console.error("[KRİTİK] uncaughtException:", err));
process.on("unhandledRejection", (err) => console.error("[KRİTİK] unhandledRejection:", err));
heartbeat.start(30_000); // Y4: 30 sn'de bir ping; yanıtsız bağlantı terminate edilir

function sendPacket(ws: WebSocket, packet: ServerPacket): void {
  if (ws.readyState === WebSocket.OPEN && !dropIfBackedUp(ws)) {
    ws.send(JSON.stringify(packet));
  }
}

function broadcast(packet: ServerPacket, excludeId?: string): void {
  const payload = JSON.stringify(packet);
  for (const [id, client] of players.entries()) {
    if (id !== excludeId && client.ws.readyState === WebSocket.OPEN && !dropIfBackedUp(client.ws)) {
      client.ws.send(payload);
    }
  }
}

wss.on("listening", () => {
  console.log("====================================================");
  console.log("⚔️  TRWEBKO - Server-Authoritative Game Server (Faz 1)");
  console.log(`📡 WebSocket Dinleniyor : ws://localhost:${GAME_CONFIG.SERVER_PORT}`);
  console.log(`⏱️  Sunucu Tick Rate     : ${GAME_CONFIG.TICK_RATE_HZ} Hz (${1000 / GAME_CONFIG.TICK_RATE_HZ}ms)`);
  console.log("====================================================");
});

wss.on("connection", (ws: WebSocket, req) => {
  // K1: ilk satır, hiçbir await'ten önce. Hatalı bağlantıyı sessizce kes.
  ws.on("error", () => ws.terminate());

  // Y4: toplam ve IP başına bağlantı sınırı (oyuncu oluşturulmadan önce).
  const ip = req.socket.remoteAddress ?? "unknown";
  if (!connectionLimiter.tryAcquire(ip)) {
    ws.close(1013, "server busy");
    return;
  }
  const ipBucket = ipBuckets.acquire(ip);
  heartbeat.track(ws);

  const playerId = `player_${nextPlayerNum++}`;
  const isKarus = nextPlayerNum % 2 === 0;

  // Arena içinde güvenli başlangıç doğrulaması (Spawn: havuz dışı açık meydan)
  const spawnAngle = Math.random() * Math.PI * 2;
  const spawnRadius = 14 + Math.random() * 6;
  const startX = Number((Math.cos(spawnAngle) * spawnRadius).toFixed(2));
  const startZ = Number((Math.sin(spawnAngle) * spawnRadius).toFixed(2));

  const initialState: PlayerPublicState = {
    id: playerId,
    name: isKarus ? `KarusWarrior_${nextPlayerNum - 1}` : `ElMoradRogue_${nextPlayerNum - 1}`,
    nation: isKarus ? Nation.KARUS : Nation.EL_MORAD,
    charClass: isKarus ? CharacterClass.WARRIOR : CharacterClass.ROGUE,
    position: { x: startX, y: 0, z: startZ },
    rotationY: 0,
    hp: 2450,
    maxHp: 2450,
    mp: 1200,
    maxMp: 1200,
    targetId: null,
    level: 1,
    xp: 0,
  };

  const connectedPlayer: ConnectedPlayer = {
    inventory: createInventory(initialState.charClass),
    combat: createCombatState(),
    ws,
    state: initialState,
    targetX: startX,
    targetZ: startZ,
    lastInputSeq: 0,
    dirX: 0,
    dirZ: 0,
    guard: new InputGuard(ipBucket, { refillPerSec: GAME_CONFIG.MAX_INPUT_PER_SEC }),
    ip,
    account: null,
    authBusy: false,
    authFailures: 0,
    progress: createProgress(),
    stats: createDefaultStats(initialState.charClass),
  };

  connectedPlayer.combat.weaponDamage = applyEquipment(connectedPlayer.inventory, initialState);
  // Y1/O1: bağlantı yolunda await yok; message/close dinleyicileri senkron bağlanır.
  players.set(playerId, connectedPlayer);

  console.log(`[BAĞLANTI] ${initialState.name} (${playerId}) Arena'ya katıldı. Toplam: ${players.size}`);

  // Yeni bağlanan istemciye WELCOME paketi gönder
  sendPacket(ws, {
    type: "WELCOME",
    playerId,
    serverTick,
    tickRateHz: GAME_CONFIG.TICK_RATE_HZ,
    selfState: initialState,
    players: allEntities(),
  });

  const initBonuses = calculateStatBonuses(connectedPlayer.stats, initialState.charClass);
  sendPacket(ws, {
    type: "STAT_UPDATE",
    stats: {
      ...connectedPlayer.stats,
      ...initBonuses,
    },
  });

  pve.onPlayerJoin(connectedPlayer); // seviye/XP ve yerdeki ganimet (WELCOME sonrası)

  // Diğer oyunculara yeni oyuncuyu bildir
  broadcast(
    {
      type: "PLAYER_JOINED",
      player: initialState,
    },
    playerId
  );

  ws.on("message", async (rawData, isBinary) => {
    try {
      // O7: jeton kovası (bağlantı + IP) ve ihlalde atma. Ayrıştırmadan önce çerçeve başına 1 jeton.
      const kick = () => ws.terminate();
      const frame = connectedPlayer.guard.admitFrame();
      if (frame === "kick") return kick();
      if (frame === "limited") return;

      // O6: tek giriş noktası; ikili çerçeve, bozuk JSON, bilinmeyen tür/alan, tip/aralık hatası => geçersiz
      const packet = isBinary ? null : parseFrame(rawData.toString());
      if (!packet) {
        const log = invalidLog.next(`[UYARI] Geçersiz paket (${playerId})`);
        if (log) console.warn(log); // girdi içeriği loglanmaz
        if (connectedPlayer.guard.invalid() === "kick") kick();
        return;
      }
      const verdict = connectedPlayer.guard.admitPacket(packet.type); // tür başına ağırlık
      if (verdict === "kick") return kick();
      if (verdict === "limited") return;
      if (connectedPlayer.state.dead === true && BLOCKED_WHILE_DEAD.has(packet.type)) return; // D3

      switch (packet.type) {
        case "MOVE_DIR": {
          if (Number.isFinite(packet.dirX) && Number.isFinite(packet.dirZ)) {
            const len = Math.hypot(packet.dirX, packet.dirZ);
            // Yön her zaman sunucuda normalize edilir; istemci hızı belirleyemez.
            connectedPlayer.dirX = len > 0 ? packet.dirX / len : 0;
            connectedPlayer.dirZ = len > 0 ? packet.dirZ / len : 0;
            // Tuş bırakılınca (len = 0) karakter bulunduğu yerde durur
            connectedPlayer.targetX = connectedPlayer.state.position.x;
            connectedPlayer.targetZ = connectedPlayer.state.position.z;
            connectedPlayer.lastInputSeq = packet.seq;
          }
          break;
        }

        case "SELECT_TARGET": {
          const self = connectedPlayer.state;
          if (packet.mode === "CLEAR") {
            self.targetId = null;
          } else if (packet.mode === "DIRECT" && packet.targetId) {
            const candidate = findEntity(packet.targetId);
            if (
              candidate &&
              candidate.id !== self.id &&
              candidate.hp > 0 &&
              candidate.dead !== true
            ) {
              const dist = Math.hypot(
                candidate.position.x - self.position.x,
                candidate.position.z - self.position.z
              );
              if (dist <= GAME_CONFIG.TARGET_MAX_RANGE) {
                self.targetId = candidate.id;
              }
            }
          } else {
            // Z Tuşu / NEAREST: en yakın düşmanı seçer; halihazırda seçiliyse bir sonrakine geçer (KO Z-Cycle)
            const list = enemiesInRange(self);
            if (list.length === 0) {
              self.targetId = null;
            } else if (!self.targetId) {
              self.targetId = list[0].id;
            } else {
              const curIdx = list.findIndex((e) => e.id === self.targetId);
              if (curIdx === -1 || curIdx >= list.length - 1) {
                self.targetId = list[0].id;
              } else {
                self.targetId = list[curIdx + 1].id;
              }
            }
          }
          sendPacket(ws, { type: "TARGET_UPDATE", targetId: self.targetId ?? null });
          break;
        }

        case "REGISTER":
        case "LOGIN": {
          await handleAuth(connectedPlayer, packet);
          break;
        }

        case "REQUEST_INVENTORY": {
          sendPacket(ws, inventoryPacket(connectedPlayer.inventory));
          break;
        }

        case "EQUIP_ITEM": {
          if (equipItem(connectedPlayer.inventory, connectedPlayer.state, packet.itemNum)) {
            connectedPlayer.combat.weaponDamage = applyEquipment(connectedPlayer.inventory, connectedPlayer.state);
            saveAccount(connectedPlayer);
          }
          sendPacket(ws, inventoryPacket(connectedPlayer.inventory));
          break;
        }

        case "UPGRADE_ITEM": {
          const result = upgradeItem(connectedPlayer.inventory, packet.itemNum, packet.useTrina === true);
          connectedPlayer.combat.weaponDamage = applyEquipment(connectedPlayer.inventory, connectedPlayer.state);
          saveAccount(connectedPlayer);
          sendPacket(ws, result);
          sendPacket(ws, inventoryPacket(connectedPlayer.inventory));
          // +8/+9 basıldıysa herkese duyur (klasik KO sunucu mesajı)
          if (result.success && result.newItemNum !== null) {
            const grade = result.newItemNum % 10;
            if (grade >= 8) {
              broadcast({ type: "CHAT_MESSAGE", channel: "SYSTEM", senderId: "system", senderName: "Sunucu", text: `${connectedPlayer.state.name}, +${grade} basmayı başardı!` });
            }
          }
          break;
        }

        case "USE_SKILL": {
          // Moradon şehir içi barış / güvenli bölge kontrolü (Zero Client Trust):
          // Şehir surları içinde (Merkez Kasaba) savaşma/saldırı yapılamaz (potlar hariç).
          const skill = SKILLS[packet.skillId];
          if (skill && skill.kind === "ATTACK") {
            const isAttackerInCity = isInsideCity(connectedPlayer.state.position.x, connectedPlayer.state.position.z);
            let isTargetInCity = false;
            if (connectedPlayer.state.targetId) {
              const target = players.get(connectedPlayer.state.targetId)?.state ??
                pve.monsters.entities().find((e) => e.id === connectedPlayer.state.targetId);
              if (target) {
                isTargetInCity = isInsideCity(target.position.x, target.position.z);
              }
            }
            if (isAttackerInCity || isTargetInCity) {
              sendPacket(ws, { type: "ACTION_DENIED", skillId: packet.skillId, reason: "NOT_ALLOWED" });
              break;
            }
          }

          useSkill(connectedPlayer.state, connectedPlayer.combat, packet.skillId, {
            ...combatHostBase,
            reply: (p) => sendPacket(ws, p),
            consume: (skillId) => takePotion(connectedPlayer.inventory, skillId), // O3
          }, Date.now());
          if (isPotionSkill(packet.skillId)) sendPacket(ws, inventoryPacket(connectedPlayer.inventory));
          break;
        }

        case "PING": {
          sendPacket(ws, {
            type: "PONG",
            clientTime: packet.clientTime,
            serverTime: Date.now(),
            serverTick,
          });
          break;
        }

        case "MOVE_INPUT": {
          // ZERO CLIENT TRUST: İstemci yalnızca gitmek istediği hedefi bildirir.
          // Sunucu arena sınırlarını (Clamp) ve hız limitini kendisi uygular.
          if (
            typeof packet.targetX === "number" &&
            typeof packet.targetZ === "number" &&
            Number.isFinite(packet.targetX) &&
            Number.isFinite(packet.targetZ)
          ) {
            const distFromCenter = Math.hypot(packet.targetX, packet.targetZ);
            const maxR = GAME_CONFIG.ARENA_RADIUS - 1.5;
            if (distFromCenter > maxR) {
              const scale = maxR / distFromCenter;
              connectedPlayer.targetX = packet.targetX * scale;
              connectedPlayer.targetZ = packet.targetZ * scale;
            } else {
              connectedPlayer.targetX = packet.targetX;
              connectedPlayer.targetZ = packet.targetZ;
            }
            connectedPlayer.dirX = 0;
            connectedPlayer.dirZ = 0;
            connectedPlayer.lastInputSeq = packet.seq;
          }
          break;
        }

        // M3: ganimet / dükkân (şema doğrulaması ve hız sınırı pve.ts içinde)
        case "PICKUP_LOOT":
        case "NPC_SHOP_LIST":
        case "BUY_ITEM":
        case "SELL_ITEM": {
          pve.handlePacket(playerId, packet);
          break;
        }

        case "REQUEST_STATS": {
          const bonuses = calculateStatBonuses(connectedPlayer.stats, connectedPlayer.state.charClass);
          sendPacket(ws, {
            type: "STAT_UPDATE",
            stats: {
              ...connectedPlayer.stats,
              ...bonuses,
            },
          });
          break;
        }

        case "DISTRIBUTE_STAT": {
          const res = distributeStat(
            connectedPlayer.stats,
            connectedPlayer.state.charClass,
            packet.stat,
            packet.amount || 1
          );
          const bonuses = calculateStatBonuses(connectedPlayer.stats, connectedPlayer.state.charClass);
          if (res.success) {
            connectedPlayer.state.maxHp = 2450 + Math.round(bonuses.maxHpBonus);
            connectedPlayer.state.maxMp = 1200 + Math.round(bonuses.maxMpBonus);
          }
          sendPacket(ws, {
            type: "STAT_UPDATE",
            stats: {
              ...connectedPlayer.stats,
              ...bonuses,
            },
            message: res.message,
          });
          break;
        }

        case "CONVERT_CURRENCY": {
          const inv = connectedPlayer.inventory;
          const res = convertCurrency(inv.wallet, packet.rule, packet.count);
          if (res.success) {
            inv.wallet = res.wallet;
            inv.gold = res.wallet.silver;
            saveAccount(connectedPlayer);
          }
          sendPacket(ws, {
            type: "CURRENCY_RESULT",
            op: "CONVERT",
            success: res.success,
            message: res.message,
            wallet: inv.wallet,
          });
          sendPacket(ws, inventoryPacket(inv));
          break;
        }

        case "REQUEST_BANK": {
          const inv = connectedPlayer.inventory;
          sendPacket(ws, {
            type: "BANK_STATE",
            bank: inv.bank,
          });
          break;
        }

        case "BANK_DEPOSIT": {
          const inv = connectedPlayer.inventory;
          const res = depositCurrency(inv.wallet, inv.bank, packet.kind, packet.count);
          if (res.success) {
            inv.wallet = res.wallet;
            inv.bank = res.bank;
            inv.gold = res.wallet.silver;
            saveAccount(connectedPlayer);
          }
          sendPacket(ws, {
            type: "CURRENCY_RESULT",
            op: "DEPOSIT",
            success: res.success,
            message: res.message,
            wallet: inv.wallet,
            bank: inv.bank,
          });
          sendPacket(ws, { type: "BANK_STATE", bank: inv.bank });
          sendPacket(ws, inventoryPacket(inv));
          break;
        }

        case "BANK_WITHDRAW": {
          const inv = connectedPlayer.inventory;
          const res = withdrawCurrency(inv.wallet, inv.bank, packet.kind, packet.count);
          if (res.success) {
            inv.wallet = res.wallet;
            inv.bank = res.bank;
            inv.gold = res.wallet.silver;
            saveAccount(connectedPlayer);
          }
          sendPacket(ws, {
            type: "CURRENCY_RESULT",
            op: "WITHDRAW",
            success: res.success,
            message: res.message,
            wallet: inv.wallet,
            bank: inv.bank,
          });
          sendPacket(ws, { type: "BANK_STATE", bank: inv.bank });
          sendPacket(ws, inventoryPacket(inv));
          break;
        }

        case "BANK_DEPOSIT_ITEM": {
          const inv = connectedPlayer.inventory;
          const itemIdx = inv.items.indexOf(packet.itemNum);
          if (itemIdx === -1) {
            sendPacket(ws, { type: "CURRENCY_RESULT", op: "DEPOSIT", success: false, message: "Envanterde bu eşya bulunamadı." });
            break;
          }
          if (inv.equippedNum === packet.itemNum) {
            sendPacket(ws, { type: "CURRENCY_RESULT", op: "DEPOSIT", success: false, message: "Kuşanılmış eşyayı doğrudan kasaya koyamazsın. Önce çıkar." });
            break;
          }
          const res = depositItemToBank(inv.bank, { itemId: packet.itemNum, count: packet.count || 1 });
          if (res.success) {
            inv.bank = res.bank;
            inv.items.splice(itemIdx, 1);
            saveAccount(connectedPlayer);
          }
          sendPacket(ws, {
            type: "CURRENCY_RESULT",
            op: "DEPOSIT",
            success: res.success,
            message: res.message,
            bank: inv.bank,
          });
          sendPacket(ws, { type: "BANK_STATE", bank: inv.bank });
          sendPacket(ws, inventoryPacket(inv));
          break;
        }

        case "BANK_WITHDRAW_ITEM": {
          const inv = connectedPlayer.inventory;
          const res = withdrawItemFromBank(inv.bank, packet.bankSlotIndex);
          if (res.success && res.item) {
            inv.bank = res.bank;
            inv.items.push(res.item.itemId);
            saveAccount(connectedPlayer);
          }
          sendPacket(ws, {
            type: "CURRENCY_RESULT",
            op: "WITHDRAW",
            success: res.success,
            message: res.message,
            bank: inv.bank,
          });
          sendPacket(ws, { type: "BANK_STATE", bank: inv.bank });
          sendPacket(ws, inventoryPacket(inv));
          break;
        }

        case "CHAT_SEND": {
          handlePlayerChat(
            {
              limiter: chatLimiter,
              participants: () =>
                [...players.entries()].map(([id, p]) => ({
                  id,
                  name: p.state.name,
                  nation: p.state.nation,
                  x: p.state.position.x,
                  z: p.state.position.z,
                  send: (pkt) => sendPacket(p.ws, pkt),
                })),
            },
            playerId,
            packet,
            (message) => sendPacket(ws, { type: "CHAT_MESSAGE", channel: "SYSTEM", senderId: "system", senderName: "Sistem", text: message })
          );
          break;
        }
      }
    } catch (err) {
      const log = invalidLog.next(`[UYARI] Paket işlenirken hata (${playerId}): ${(err as Error).name}`);
      if (log) console.warn(log);
    }
  });

  ws.on("close", () => {
    saveAccount(connectedPlayer);
    if (connectedPlayer.account && sessionsByAccount.get(connectedPlayer.account) === connectedPlayer) {
      sessionsByAccount.delete(connectedPlayer.account);
    }
    players.delete(playerId);
    pve.onPlayerLeave(playerId);
    chatLimiter.forget(playerId);
    connectionLimiter.release(ip);
    ipBuckets.release(ip);
    console.log(`[AYRILDI] ${initialState.name} (${playerId}) çıktı. Kalan: ${players.size}`);
    broadcast({
      type: "PLAYER_LEFT",
      playerId,
    });
  });
});

/** REGISTER / LOGIN: parola düz metin olarak asla loglanmaz ya da saklanmaz. */
async function handleAuth(
  p: ConnectedPlayer,
  packet: Extract<ClientPacket, { type: "REGISTER" | "LOGIN" }>
): Promise<void> {
  const reply = (success: boolean, message: string, username?: string) =>
    sendPacket(p.ws, { type: "AUTH_RESULT", success, message, username });
  if (p.authBusy) return;
  if (p.account) return reply(false, "Zaten giriş yaptın.");
  if (p.authFailures >= MAX_AUTH_FAILURES) {
    p.ws.close(1008, "too many auth attempts");
    return;
  }
  p.authBusy = true;
  try {
    await storeReady;
    const store = playerStore!;
    const bad = validateCredentials(packet.username, packet.password);
    if (bad) {
      p.authFailures++;
      return reply(false, bad);
    }
    let outcome;
    if (packet.type === "REGISTER") {
      const badChar = validateCharacter(packet.nation, packet.charClass);
      if (badChar) return reply(false, badChar);
      outcome = await store.register(packet.username, packet.password, packet.nation, packet.charClass, createInventory(packet.charClass));
    } else {
      outcome = await store.login(packet.username, packet.password);
    }
    if (!outcome.ok) {
      p.authFailures++;
      return reply(false, outcome.error);
    }
    if (p.ws.readyState !== WebSocket.OPEN) return; // Bekleme sırasında koptu
    const rec = outcome.record;
    // O4: aynı hesabın ikinci girişi ilkini atar; eski oturum bir daha kaydetmez.
    const old = sessionsByAccount.get(rec.username.toLowerCase());
    if (old && old !== p) {
      old.account = null;
      old.ws.close(4001, "logged in elsewhere");
    }
    p.account = rec.username.toLowerCase();
    sessionsByAccount.set(p.account, p);
    p.inventory = rec.inventory;
    p.state.name = rec.username;
    p.state.nation = rec.nation;
    p.state.charClass = rec.charClass;
    p.combat.weaponDamage = applyEquipment(p.inventory, p.state);
    console.log(`[HESAP] ${rec.username} giriş yaptı (${p.state.id})`);
    reply(true, packet.type === "REGISTER" ? "Hesap oluşturuldu." : "Giriş başarılı.", rec.username);
    sendPacket(p.ws, inventoryPacket(p.inventory));
  } catch (err) {
    console.warn("[HESAP] Kimlik doğrulama hatası:", (err as Error).message);
    reply(false, "Sunucu hatası, daha sonra tekrar dene.");
  } finally {
    p.authBusy = false;
  }
}

// =========================================================
// SUNUCU YETKİLİ FİZİK / HAREKET DÖNGÜSÜ (Server Tick Loop)
// =========================================================
const tickIntervalMs = 1000 / GAME_CONFIG.TICK_RATE_HZ;
const dt = 1 / GAME_CONFIG.TICK_RATE_HZ;

setInterval(() => {
  serverTick++;
  pve.update(dt);
  refreshMonsterIndex();

  // Pasif yenilenme: saniyede bir (MP %1, HP %0.5)
  const regenTick = serverTick % GAME_CONFIG.TICK_RATE_HZ === 0;

  for (const player of players.values()) {
    if (player.state.dead) {
      player.dirX = 0;
      player.dirZ = 0;
      player.targetX = player.state.position.x;
      player.targetZ = player.state.position.z;
      continue;
    }
    if (regenTick) {
      player.state.mp = Math.min(player.state.maxMp, player.state.mp + Math.ceil(player.state.maxMp * 0.01));
      player.state.hp = Math.min(player.state.maxHp, player.state.hp + Math.ceil(player.state.maxHp * 0.005));
    }
    // WASD yönü varsa sunucu hedef noktayı yönün ilerisine koyar; hız yine sunucu sabitidir.
    if (player.dirX !== 0 || player.dirZ !== 0) {
      const lookAhead = GAME_CONFIG.DEFAULT_MOVE_SPEED * dt * 2;
      let nx = player.state.position.x + player.dirX * lookAhead;
      let nz = player.state.position.z + player.dirZ * lookAhead;
      const maxR = GAME_CONFIG.ARENA_RADIUS - 1.5;
      const r = Math.hypot(nx, nz);
      if (r > maxR) {
        nx *= maxR / r;
        nz *= maxR / r;
      }
      player.targetX = nx;
      player.targetZ = nz;
    }

    // Hedef ölürse / menzil dışına çıkarsa bırak
    const tid = player.state.targetId;
    if (tid) {
      const t = findEntity(tid);
      if (!t || t.hp <= 0) {
        player.state.targetId = null;
        sendPacket(player.ws, { type: "TARGET_UPDATE", targetId: null });
      }
    }

    const dx = player.targetX - player.state.position.x;
    const dz = player.targetZ - player.state.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.05) {
      const maxStep = GAME_CONFIG.DEFAULT_MOVE_SPEED * dt;
      const step = Math.min(dist, maxStep);
      const rawNextX = player.state.position.x + (dx / dist) * step;
      const rawNextZ = player.state.position.z + (dz / dist) * step;

      // ZERO CLIENT TRUST: Sunucu nesne çarpışmalarını (binalar, sur duvarı, anvil) uygular
      let resolved = resolveWorldCollision(
        player.state.position.x,
        player.state.position.z,
        rawNextX,
        rawNextZ,
        0.6
      );

      // Karakter-Karakter ve Karakter-Yaratık Çarpışması: Birbirinin içinden geçemez
      resolved = resolveEntityCollision(
        player.state.id,
        player.state.position.x,
        player.state.position.z,
        resolved.x,
        resolved.z,
        allEntities(),
        0.95
      );

      player.state.position.x = Number(resolved.x.toFixed(3));
      player.state.position.z = Number(resolved.z.toFixed(3));
      player.state.position.y = Number(getWorldHeight(player.state.position.x, player.state.position.z).toFixed(3));
      player.state.rotationY = Number(Math.atan2(dx, dz).toFixed(3));
    }
  }

  if (players.size > 0) {
    const snapshot: ServerPacket = {
      type: "WORLD_STATE",
      serverTick,
      players: allEntities(),
    };
    broadcast(snapshot);
  }
}, tickIntervalMs);
