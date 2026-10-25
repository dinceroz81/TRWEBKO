import { WebSocketServer, WebSocket } from "ws";
import {
  GAME_CONFIG,
  Nation,
  CharacterClass,
  PlayerPublicState,
  ClientPacket,
  ServerPacket,
} from "@trwebko/shared";
import { OllamaService } from "./ai/OllamaService.js";
import { CombatHost, CombatState, createCombatState, kill, useSkill } from "./combat.js";
import { Pve } from "./pve.js";
import { createProgress, Progress } from "./progression.js";
import {
  PlayerInventory,
  applyEquipment,
  createInventory,
  equipItem,
  inventoryPacket,
  upgradeItem,
} from "./inventory.js";
import { PlayerStore, createPlayerStoreFromEnv, validateCharacter, validateCredentials } from "./db/storage.js";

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
  inputWindowStart: number;
  inputCount: number;
  account: string | null; // Girişli hesabın kullanıcı adı (null = misafir)
  authBusy: boolean;
  authFailures: number;
  progress: Progress;
}

const ollama = new OllamaService();
const players = new Map<string, ConnectedPlayer>();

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
    isNpc: true,
    targetId: null,
  });
}
spawnDummy("dummy_1", "Karus Mankeni", Nation.KARUS, 10, 8);
spawnDummy("dummy_2", "Karus Mankeni", Nation.KARUS, -12, 6);
spawnDummy("dummy_3", "El Morad Mankeni", Nation.EL_MORAD, 8, -10);
spawnDummy("dummy_4", "El Morad Mankeni", Nation.EL_MORAD, -9, -12);

function allEntities(): PlayerPublicState[] {
  return [...Array.from(players.values()).map((p) => p.state), ...npcs.values(), ...pve.entities()];
}

/** Z-Target: düşman ulustan, menzildeki en yakın varlıkları sıralar. */
function enemiesInRange(self: PlayerPublicState): PlayerPublicState[] {
  return allEntities()
    .filter((e) => e.id !== self.id && e.nation !== self.nation && e.hp > 0)
    .map((e) => ({ e, d: Math.hypot(e.position.x - self.position.x, e.position.z - self.position.z) }))
    .filter((x) => x.d <= GAME_CONFIG.TARGET_MAX_RANGE)
    .sort((a, b) => a.d - b.d)
    .map((x) => x.e);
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

const combatHostBase: Omit<CombatHost, "reply"> = {
  find: (id) => allEntities().find((e) => e.id === id),
  broadcast: (p) => broadcast(p),
  onRespawn: (e) => {
    // Oyuncular rastgele noktada, mankenler kendi yerinde dirilir
    const owner = players.get(e.id);
    if (owner) {
      const s = randomSpawn();
      e.position.x = s.x;
      e.position.z = s.z;
      owner.targetX = s.x;
      owner.targetZ = s.z;
    }
  },
  ...pve.hooks,
};

// Anti-cheat (docs/ANTICHEAT_REVIEW.md Y2): en büyük meşru paket AI_NPC_CHAT (~300 bayt); varsayılan 100 MiB.
const wss = new WebSocketServer({
  port: Number(process.env.TRWEBKO_PORT) || GAME_CONFIG.SERVER_PORT,
  maxPayload: 2048,
  perMessageDeflate: false,
});
// K1: dinleyicisiz 'error' olayı süreci öldürür (ör. geçersiz UTF-8 çerçevesi).
wss.on("error", (err) => console.warn("[WSS HATA]", err.message));
process.on("uncaughtException", (err) => console.error("[KRİTİK] uncaughtException:", err));
process.on("unhandledRejection", (err) => console.error("[KRİTİK] unhandledRejection:", err));
// Ollama durumu bağlantı yolunda değil, periyodik olarak yenilenir.
setInterval(() => void ollama.checkStatus(), 15_000).unref();

function sendPacket(ws: WebSocket, packet: ServerPacket): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(packet));
  }
}

function broadcast(packet: ServerPacket, excludeId?: string): void {
  const payload = JSON.stringify(packet);
  for (const [id, client] of players.entries()) {
    if (id !== excludeId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

wss.on("listening", async () => {
  const aiReady = await ollama.checkStatus();
  console.log("====================================================");
  console.log("⚔️  TRWEBKO - Server-Authoritative Game Server (Faz 1)");
  console.log(`📡 WebSocket Dinleniyor : ws://localhost:${GAME_CONFIG.SERVER_PORT}`);
  console.log(`⏱️  Sunucu Tick Rate     : ${GAME_CONFIG.TICK_RATE_HZ} Hz (${1000 / GAME_CONFIG.TICK_RATE_HZ}ms)`);
  console.log(
    `🤖 Yerel AI (Ollama)    : ${aiReady ? `Aktif (${ollama.activeModel})` : "Beklemede (Kurulum sonrası aktifleşir)"}`
  );
  console.log("====================================================");
});

wss.on("connection", (ws: WebSocket) => {
  // K1: ilk satır, hiçbir await'ten önce. Hatalı bağlantıyı sessizce kes.
  ws.on("error", () => ws.terminate());

  const playerId = `player_${nextPlayerNum++}`;
  const isKarus = nextPlayerNum % 2 === 0;

  // Arena içinde güvenli başlangıç doğrulaması (Spawn)
  const spawnAngle = Math.random() * Math.PI * 2;
  const spawnRadius = 4 + Math.random() * 6;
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
    inputWindowStart: Date.now(),
    inputCount: 0,
    account: null,
    authBusy: false,
    authFailures: 0,
    progress: createProgress(),
  };

  connectedPlayer.combat.weaponDamage = applyEquipment(connectedPlayer.inventory, initialState);
  // Y1/O1: bağlantı yolunda await yok; message/close dinleyicileri senkron bağlanır (Ollama durumu önbellekten okunur).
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
    ollamaAvailable: ollama.isAvailable,
    ollamaModel: ollama.activeModel,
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

  ws.on("message", async (rawData) => {
    try {
      // Girdi hız sınırı (flood / speedhack paketi engeli)
      const now = Date.now();
      if (now - connectedPlayer.inputWindowStart >= 1000) {
        connectedPlayer.inputWindowStart = now;
        connectedPlayer.inputCount = 0;
      }
      if (++connectedPlayer.inputCount > GAME_CONFIG.MAX_INPUT_PER_SEC) return;

      const packet = JSON.parse(rawData.toString()) as ClientPacket;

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
            const candidate = allEntities().find(
              (e) => e.id === packet.targetId && e.id !== self.id && e.hp > 0
            );
            if (candidate) {
              const dist = Math.hypot(
                candidate.position.x - self.position.x,
                candidate.position.z - self.position.z
              );
              if (dist <= GAME_CONFIG.TARGET_MAX_RANGE) {
                self.targetId = candidate.id;
              }
            }
          } else {
            const list = enemiesInRange(self);
            const idx = list.findIndex((e) => e.id === self.targetId);
            // Aynı hedef seçiliyse listedeki sonrakine geç (Z ile döngü)
            self.targetId = list.length ? list[(idx + 1) % list.length].id : null;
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
              broadcast({ type: "AI_NPC_REPLY", npcName: "Sunucu", reply: `${connectedPlayer.state.name}, +${grade} basmayı başardı!` });
            }
          }
          break;
        }

        case "USE_SKILL": {
          useSkill(connectedPlayer.state, connectedPlayer.combat, packet.skillId, {
            ...combatHostBase,
            reply: (p) => sendPacket(ws, p),
          }, Date.now());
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

        case "AI_NPC_CHAT": {
          const reply = await ollama.generateNpcReply(
            packet.npcName || "Demirci Heppa",
            packet.message.slice(0, 250)
          );
          sendPacket(ws, {
            type: "AI_NPC_REPLY",
            npcName: packet.npcName || "Demirci Heppa",
            reply,
          });
          break;
        }
      }
    } catch (err) {
      console.warn(`[UYARI] Geçersiz paket (${playerId}):`, err);
    }
  });

  ws.on("close", () => {
    saveAccount(connectedPlayer);
    if (connectedPlayer.account && sessionsByAccount.get(connectedPlayer.account) === connectedPlayer) {
      sessionsByAccount.delete(connectedPlayer.account);
    }
    players.delete(playerId);
    pve.onPlayerLeave(playerId);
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
      const t = allEntities().find((e) => e.id === tid);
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
      player.state.position.x = Number((player.state.position.x + (dx / dist) * step).toFixed(3));
      player.state.position.z = Number((player.state.position.z + (dz / dist) * step).toFixed(3));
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
