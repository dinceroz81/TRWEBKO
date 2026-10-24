import { Nation, PlayerPublicState } from "@trwebko/shared";
import { SoundEffects } from "./audio/SoundEffects";
import { NetworkClient } from "./network/NetworkClient";
import { ArenaScene } from "./scene/ArenaScene";
import { CharacterQuestUi } from "./ui/CharacterQuestUi";
import { CombatUi } from "./ui/CombatUi";
import { InventoryUi } from "./ui/InventoryUi";
import { MinimapUi } from "./ui/MinimapUi";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;
const arena = new ArenaScene(canvas);
const net = new NetworkClient();
const sfx = new SoundEffects();
const minimap = new MinimapUi();

// UI Elemanları
const uiPlayerName = document.getElementById("ui-player-name")!;
const uiNationBadge = document.getElementById("ui-nation-badge")!;
const uiHpFill = document.getElementById("ui-hp-fill")!;
const uiHpText = document.getElementById("ui-hp-text")!;
const uiMpFill = document.getElementById("ui-mp-fill")!;
const uiMpText = document.getElementById("ui-mp-text")!;

const hudTargetBar = document.getElementById("hud-target-bar")!;
const uiTargetName = document.getElementById("ui-target-name")!;
const uiTargetNation = document.getElementById("ui-target-nation")!;
const uiTargetHpFill = document.getElementById("ui-target-hp-fill")!;
const uiTargetHpText = document.getElementById("ui-target-hp-text")!;

let currentTargetId: string | null = null;
let latestWorldPlayers: PlayerPublicState[] = [];

const netDot = document.getElementById("net-dot")!;
const netStatus = document.getElementById("net-status")!;
const uiPing = document.getElementById("ui-ping")!;
const uiFps = document.getElementById("ui-fps")!;
const uiTick = document.getElementById("ui-tick")!;
const uiTickRate = document.getElementById("ui-tickrate")!;
const uiPos = document.getElementById("ui-pos")!;
const uiOllama = document.getElementById("ui-ollama")!;

const chatLog = document.getElementById("chat-log")!;
const npcForm = document.getElementById("npc-chat-form") as HTMLFormElement;
const npcInput = document.getElementById("npc-input") as HTMLInputElement;

function appendChat(text: string, cssClass = "chat-sys"): void {
  const div = document.createElement("div");
  div.className = `chat-line ${cssClass}`;
  div.textContent = text;
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function updateSelfHud(self: PlayerPublicState): void {
  uiPlayerName.textContent = self.name;
  uiNationBadge.textContent = self.nation === Nation.KARUS ? "KARUS" : "EL MORAD";
  uiNationBadge.style.background = self.nation === Nation.KARUS ? "#5c1616" : "#163561";
  uiNationBadge.style.borderColor = self.nation === Nation.KARUS ? "#d14343" : "#4385d1";

  const hpPct = Math.max(0, Math.min(100, (self.hp / self.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (self.mp / self.maxMp) * 100));
  uiHpFill.style.width = `${hpPct}%`;
  uiHpText.textContent = `${self.hp} / ${self.maxHp}`;
  uiMpFill.style.width = `${mpPct}%`;
  uiMpText.textContent = `${self.mp} / ${self.maxMp}`;
  uiPos.textContent = `X: ${self.position.x.toFixed(1)}, Z: ${self.position.z.toFixed(1)}`;
  charQuestUi.updateSelf(self);
}

function updateTargetHud(): void {
  if (!currentTargetId) {
    hudTargetBar.classList.remove("active");
    return;
  }
  const target = latestWorldPlayers.find((p) => p.id === currentTargetId);
  if (!target) {
    hudTargetBar.classList.remove("active");
    return;
  }
  hudTargetBar.classList.add("active");
  uiTargetName.textContent = target.name;
  uiTargetNation.textContent = target.nation === Nation.KARUS ? "KARUS" : "EL MORAD";
  uiTargetNation.style.background = target.nation === Nation.KARUS ? "#5c1616" : "#163561";
  uiTargetNation.style.borderColor = target.nation === Nation.KARUS ? "#d14343" : "#4385d1";

  const hpPct = Math.max(0, Math.min(100, (target.hp / target.maxHp) * 100));
  uiTargetHpFill.style.width = `${hpPct}%`;
  uiTargetHpText.textContent = `${target.hp} / ${target.maxHp}`;
}

const combatUi = new CombatUi((id) => net.sendUseSkill(id));

// Envanter: istemci yalnızca istek gönderir; liste, bakiye ve basma sonucu sunucudan gelir.
const inventoryUi = new InventoryUi({
  onEquip: (num) => net.sendEquip(num),
  onUpgrade: (num, useTrina) => net.sendUpgrade(num, useTrina),
});

const charQuestUi = new CharacterQuestUi({
  onAskNpc: (npcName, prompt) => {
    appendChat(`[Sen -> ${npcName}]: ${prompt}`, "chat-line");
    net.sendNpcChat(npcName, prompt);
  },
  onToggleInventory: () => inventoryUi.toggle(),
});

const DENY_TEXT: Record<string, string> = {
  NO_MP: "Yetersiz MP!",
  NO_TARGET: "Hedef seçili değil (Z).",
  OUT_OF_RANGE: "Hedef menzil dışında.",
  DEAD: "Ölüyken skill kullanamazsın.",
};

// Zemine Sol Tıklandığında Sunucuya Girdi Gönder (Zero Client Trust)
arena.onGroundClick = (x, z) => {
  net.sendMoveInput(x, z);
};

// Doğrudan Karakter/Bot Üzerine Sol Tıklandığında Hedef Seç
arena.onEntityClick = (targetId) => {
  net.sendSelectTarget("DIRECT", targetId);
};

// WASD (kamera-göreli) + Z-Target. İstemci yalnızca yön/niyet bildirir; hız ve konum sunucudadır.
const heldKeys = new Set<string>();
let lastDirX = 0;
let lastDirZ = 0;

function pushMoveDir(): void {
  const fwd = arena.getCameraForward();
  const right = { x: fwd.z, z: -fwd.x };
  const f = (heldKeys.has("w") ? 1 : 0) - (heldKeys.has("s") ? 1 : 0);
  const r = (heldKeys.has("d") ? 1 : 0) - (heldKeys.has("a") ? 1 : 0);
  const dx = Number((fwd.x * f + right.x * r).toFixed(3));
  const dz = Number((fwd.z * f + right.z * r).toFixed(3));
  if (dx === lastDirX && dz === lastDirZ) return;
  lastDirX = dx;
  lastDirZ = dz;
  net.sendMoveDir(dx, dz);
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement) return; // sohbet kutusunda yazarken oyun tuşları kapalı
  const k = e.key.toLowerCase();
  const skillId = combatUi.skillForKey(k);
  if (skillId !== null) {
    // R (temel saldırı) basılı tutulunca otomatik tekrar eder; sunucu cooldown'ı zaten sınırlar
    net.sendUseSkill(skillId);
    return;
  }
  if (k === "z" && !e.repeat) {
    net.sendSelectTarget("NEAREST");
  } else if (k === "m" && !e.repeat) {
    const muted = sfx.toggleMute();
    appendChat(`[Ses]: Ses efektleri ${muted ? "kapatıldı (M)" : "açıldı (M)"}.`, "chat-sys");
  } else if (k === "escape") {
    net.sendSelectTarget("CLEAR");
  } else if ("wasd".includes(k) && k.length === 1) {
    heldKeys.add(k);
    arena.hideMoveMarker();
    pushMoveDir();
  }
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (heldKeys.delete(k)) pushMoveDir();
});
window.addEventListener("blur", () => {
  heldKeys.clear();
  pushMoveDir();
});
// Tuş basılıyken kamera dönerse yön yeniden hesaplanır
window.setInterval(() => {
  if (heldKeys.size > 0) pushMoveDir();
}, 100);

// Sunucudan Gelen Paketleri Dinle
net.onPacket((packet) => {
  switch (packet.type) {
    case "WELCOME": {
      netDot.classList.add("online");
      netStatus.textContent = "Sunucu Bağlı (Yetkili Mod)";
      uiTickRate.textContent = String(packet.tickRateHz);
      uiOllama.textContent = packet.ollamaAvailable
        ? `Aktif (${packet.ollamaModel})`
        : "Hazırlanıyor / Model Bekleniyor";

      updateSelfHud(packet.selfState);
      net.requestInventory();
      latestWorldPlayers = packet.players;
      arena.syncWorldState(packet.playerId, packet.players);
      minimap.render(packet.playerId, currentTargetId, packet.players);
      updateTargetHud();
      appendChat(
        `[Sunucu]: Hoş geldin ${packet.selfState.name}! Sunucu Tick: ${packet.serverTick}`,
        "chat-sys"
      );
      break;
    }

    case "WORLD_STATE": {
      latestWorldPlayers = packet.players;
      arena.syncWorldState(net.playerId, packet.players);
      minimap.render(net.playerId, currentTargetId, packet.players);
      const me = packet.players.find((p) => p.id === net.playerId);
      if (me) {
        updateSelfHud(me);
      }
      updateTargetHud();
      break;
    }

    case "TARGET_UPDATE": {
      currentTargetId = packet.targetId;
      arena.setTarget(packet.targetId);
      minimap.render(net.playerId, currentTargetId, latestWorldPlayers);
      if (packet.targetId) sfx.playTargetLock();
      updateTargetHud();
      const targetObj = latestWorldPlayers.find((p) => p.id === packet.targetId);
      appendChat(
        targetObj
          ? `[Hedef]: ${targetObj.name} (${targetObj.hp}/${targetObj.maxHp} HP) seçildi`
          : "[Hedef]: Hedef bırakıldı",
        "chat-sys"
      );
      break;
    }

    case "INVENTORY": {
      inventoryUi.setState(packet.items, packet.gold, packet.busCount);
      break;
    }

    case "ANVIL_RESULT": {
      sfx.playAnvilResult(packet.success);
      arena.playAnvilVfx(packet.success);
      inventoryUi.showAnvilMessage(packet.message, packet.success);
      appendChat(packet.message, packet.success ? "chat-npc" : "chat-sys");
      break;
    }

    case "ACTION": {
      arena.playAction(packet.entityId, packet.animMs);
      if (packet.entityId === net.playerId) {
        sfx.playSwing(packet.skillId);
        combatUi.startCooldown(packet.skillId, packet.cooldownMs);
        combatUi.showCombo(packet.combo);
      }
      break;
    }

    case "DAMAGE": {
      arena.playHitVfx(packet.targetId, packet.crit);
      const pos = arena.projectEntity(packet.targetId);
      const mine = packet.attackerId === net.playerId;
      const taken = packet.targetId === net.playerId;
      if (mine || taken) {
        sfx.playHit(packet.crit);
      }
      if (pos) {
        const color = packet.crit ? "#ff7a00" : taken ? "#ff4d4d" : mine ? "#ffe066" : "#ffffff";
        combatUi.floatText(pos.x, pos.y, `${packet.crit ? "💥 " : ""}-${packet.amount}`, color, packet.crit);
      }
      break;
    }

    case "HEAL": {
      if (packet.amount > 0) {
        arena.playHealVfx(packet.targetId, packet.kind);
      }
      const pos = arena.projectEntity(packet.targetId);
      if (packet.targetId === net.playerId && packet.amount > 0) {
        sfx.playHeal(packet.kind);
      }
      if (pos && packet.amount > 0) {
        combatUi.floatText(pos.x, pos.y, `+${packet.amount}`, packet.kind === "HP" ? "#5cff7a" : "#5ca8ff");
      }
      break;
    }

    case "ACTION_DENIED": {
      combatUi.flashDenied(packet.skillId);
      const msg = DENY_TEXT[packet.reason];
      if (msg) appendChat(`[Savaş]: ${msg}`, "chat-sys");
      break;
    }

    case "ENTITY_DIED": {
      const victim = latestWorldPlayers.find((p) => p.id === packet.entityId);
      const killer = latestWorldPlayers.find((p) => p.id === packet.killerId);
      appendChat(`[Savaş]: ${victim?.name ?? packet.entityId}, ${killer?.name ?? packet.killerId} tarafından öldürüldü.`, "chat-sys");
      break;
    }

    case "ENTITY_RESPAWN": {
      if (packet.entityId === net.playerId) appendChat("[Savaş]: Yeniden doğdun.", "chat-sys");
      break;
    }

    case "PLAYER_JOINED": {
      appendChat(`[Arena]: ${packet.player.name} savaşa katıldı!`, "chat-sys");
      break;
    }

    case "PLAYER_LEFT": {
      appendChat(`[Arena]: Oyuncu (${packet.playerId}) arenadan ayrıldı.`, "chat-sys");
      break;
    }

    case "AI_NPC_REPLY": {
      appendChat(packet.reply, "chat-npc");
      break;
    }
  }
});

// Demirci Heppa (Yerel LLM) Sohbet Gönderimi
npcForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const msg = npcInput.value.trim();
  if (!msg) return;
  appendChat(`[Sen -> Demirci Heppa]: ${msg}`, "chat-line");
  net.sendNpcChat("Demirci Heppa", msg);
  npcInput.value = "";
});

// Telemetri Sayacı (FPS & Ping)
window.setInterval(() => {
  uiFps.textContent = String(Math.round(arena.engine.getFps()));
  uiPing.textContent = String(net.pingMs);
  uiTick.textContent = String(net.serverTick);
  if (!net.isConnected) {
    netDot.classList.remove("online");
    netStatus.textContent = "Yeniden Bağlanılıyor...";
  }
}, 250);

net.connect();
