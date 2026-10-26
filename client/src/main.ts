import { CharacterClass, LootView, Nation, PlayerPublicState, SHOP_NPC, getLayoutZone, xpToNext } from "@trwebko/shared";
import { SoundEffects } from "./audio/SoundEffects";
import { NetworkClient } from "./network/NetworkClient";
import { ArenaScene } from "./scene/ArenaScene";
import { VfxManager } from "./scene/VfxManager";
import { CharacterQuestUi } from "./ui/CharacterQuestUi";
import { portraitForState, renderPortrait } from "./ui/Portraits";
import { CombatUi } from "./ui/CombatUi";
import { InventoryUi } from "./ui/InventoryUi";
import { JewelerUi } from "./ui/JewelerUi";
import { BankUi } from "./ui/BankUi";
import { LootUi } from "./ui/LootUi";
import { MinimapUi } from "./ui/MinimapUi";
import { ShopUi } from "./ui/ShopUi";
import { WorldMapUi } from "./ui/WorldMapUi";
import { ZoneBannerUi } from "./ui/ZoneBannerUi";
import { AuthPanel } from "./ui/AuthPanel";
import { SettingsUi } from "./ui/SettingsUi";
import { MusicPlayer, ZONE_TRACK } from "./audio/MusicPlayer";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;
const arena = new ArenaScene(canvas);
const net = new NetworkClient();
const sfx = new SoundEffects();
const music = new MusicPlayer();
music.play("login"); // giriş ekranı müziği; girişten sonra bölgeye göre değişir
function updateMusic(): void {
  const me = latestWorldPlayers.find((p) => p.id === net.playerId);
  music.play(me ? (ZONE_TRACK[getLayoutZone(me.position.x, me.position.z).id] ?? "fields") : "login");
}
const minimap = new MinimapUi();
const zoneBannerUi = new ZoneBannerUi(() => sfx.playZoneDiscovery());
const worldMapUi = new WorldMapUi({
  onOpen: () => sfx.playMapOpen(),
  onClose: () => sfx.playMapClose(),
});
const authPanel = new AuthPanel(net);
const fpsEl = document.createElement("div");
fpsEl.style.cssText = "position:fixed;top:6px;right:8px;z-index:900;padding:1px 6px;border-radius:3px;background:rgba(0,0,0,.55);color:#9fd69f;font:11px monospace;pointer-events:none;display:none";
document.body.appendChild(fpsEl);
let fpsAcc = 0;
arena.scene.onAfterRenderObservable.add(() => {
  if (fpsEl.style.display === "none") return;
  fpsAcc += arena.engine.getDeltaTime();
  if (fpsAcc < 500) return;
  fpsAcc = 0;
  fpsEl.textContent = `${Math.round(arena.engine.getFps())} FPS`;
});
const settingsUi = new SettingsUi((data) => {
  if (arena.engine) {
    // Çözünürlük ölçeği + sahne kalite profili (gölge/post-process); render/Quality.ts tek giriş noktasıdır
    arena.engine.setHardwareScalingLevel(data.graphics === "LOW" ? 1.4 : data.graphics === "MEDIUM" ? 1.2 : 1.0);
    arena.render.setQuality(data.graphics === "LOW" ? "low" : data.graphics === "MEDIUM" ? "medium" : "high");
  }
  sfx.setVolumes(data.masterVolume, data.sfxVolume, data.musicVolume);
  music.setVolume(data.masterVolume, data.musicVolume);
  fpsEl.style.display = data.showFps ? "block" : "none";
});

// UI Elemanları
const uiPlayerName = document.getElementById("ui-player-name")!;
const uiNationBadge = document.getElementById("ui-nation-badge")!;
const uiHpFill = document.getElementById("ui-hp-fill")!;
const uiHpText = document.getElementById("ui-hp-text")!;
const uiMpFill = document.getElementById("ui-mp-fill")!;
const uiMpText = document.getElementById("ui-mp-text")!;
const uiXpFill = document.getElementById("ui-xp-fill")!;
const uiXpText = document.getElementById("ui-xp-text")!;

const hudTargetBar = document.getElementById("hud-target-bar")!;
const uiTargetName = document.getElementById("ui-target-name")!;
const uiTargetPortrait = document.getElementById("ui-target-portrait")!;
let lastTargetPortraitKey = "";
const uiTargetNation = document.getElementById("ui-target-nation")!;
const uiTargetHpFill = document.getElementById("ui-target-hp-fill")!;
const uiTargetHpText = document.getElementById("ui-target-hp-text")!;

let currentTargetId: string | null = null;
let latestWorldPlayers: PlayerPublicState[] = [];
let latestWorldLoot: readonly LootView[] = [];
let lastKnownLevel = 0;

const netDot = document.getElementById("net-dot")!;
const netStatus = document.getElementById("net-status")!;
const uiPing = document.getElementById("ui-ping")!;
const uiFps = document.getElementById("ui-fps")!;
const uiTick = document.getElementById("ui-tick")!;
const uiTickRate = document.getElementById("ui-tickrate")!;
const uiPos = document.getElementById("ui-pos")!;

const chatLog = document.getElementById("chat-log")!;
const chatForm = document.getElementById("player-chat-form") as HTMLFormElement;
const chatInput = document.getElementById("chat-input") as HTMLInputElement;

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
  if (self.level !== undefined) {
    const need = xpToNext(self.level);
    const xp = self.xp ?? 0;
    uiXpFill.style.width = `${Math.max(0, Math.min(100, (xp / need) * 100))}%`;
    uiXpText.textContent = `Sv. ${self.level} | XP ${xp} / ${need}`;
  }
  lootUi.setPosition(self.position.x, self.position.z);
  const currentZone = getLayoutZone(self.position.x, self.position.z);
  zoneBannerUi.updateZone(currentZone);
  worldMapUi.updatePlayer(self.position.x, self.position.z, self.rotationY);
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
  const portraitKey = target.monsterType ?? `class:${target.charClass}`;
  if (portraitKey !== lastTargetPortraitKey) {
    lastTargetPortraitKey = portraitKey;
    renderPortrait(uiTargetPortrait, portraitForState(target));
  }
  if (target.nation === Nation.MONSTER) {
    uiTargetNation.textContent = `YARATIK Sv.${target.level ?? "?"}`;
    uiTargetNation.style.background = "#3a3d14";
    uiTargetNation.style.borderColor = "#a3a83a";
  } else {
    uiTargetNation.textContent = target.nation === Nation.KARUS ? "KARUS" : "EL MORAD";
    uiTargetNation.style.background = target.nation === Nation.KARUS ? "#5c1616" : "#163561";
    uiTargetNation.style.borderColor = target.nation === Nation.KARUS ? "#d14343" : "#4385d1";
  }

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

// Kuyumcu & Külçe Eritme Arayüzü [K]
const jewelerUi = new JewelerUi({
  onConvert: (rule, count) => net.sendConvertCurrency(rule, count),
});

// Inn Hostess / Banka Kasası Arayüzü [B]
const bankUi = new BankUi({
  onDepositCurrency: (kind, count) => net.sendBankDeposit(kind, count),
  onWithdrawCurrency: (kind, count) => net.sendBankWithdraw(kind, count),
  onWithdrawItem: (slotIndex) => net.sendBankWithdrawItem(slotIndex),
  onDepositItem: (itemNum) => net.sendBankDepositItem(itemNum),
});

const charQuestUi = new CharacterQuestUi({
  onToggleInventory: () => inventoryUi.toggle(),
  onToggleWorldMap: () => worldMapUi.toggle(),
  onQuestCompleteSound: () => sfx.playLevelUp(),
  onDistributeStat: (stat, amount) => net.sendDistributeStat(stat, amount),
});

// M3: ganimet ve dükkân (yalnızca niyet gönderir; sonuçlar sunucudan gelir)
const lootUi = new LootUi((id) => net.sendPickupLoot(id));
const shopUi = new ShopUi({
  onOpen: () => net.requestShop(SHOP_NPC.id),
  onBuy: (npc, num, qty) => net.sendBuy(npc, num, qty),
  onSell: (npc, num, qty) => net.sendSell(npc, num, qty),
});

const DENY_TEXT: Record<string, string> = {
  NO_MP: "Yetersiz MP!",
  NO_TARGET: "Hedef seçili değil (Z).",
  OUT_OF_RANGE: "Hedef menzil dışında.",
  DEAD: "Ölüyken skill kullanamazsın.",
  NOT_ALLOWED: "Güvenli bölgede (Moradon) savaşamazsın veya bu eylem geçersiz!",
  NO_STOCK: "Stokta yeterli pot yok!",
};

// Otomatik 'R' Temel Saldırı Durumu (R tuşuna veya hedefe çift tıklandığında başlar)
let autoAttackTargetId: string | null = null;
let lastAutoAttackAt = 0;

function stopAutoAttack(reason?: string): void {
  if (autoAttackTargetId) {
    autoAttackTargetId = null;
    if (reason) appendChat(`[Oto-Atak]: ${reason}`, "chat-sys");
  }
}

function isRangedCombatant(me: PlayerPublicState): boolean {
  if (me.charClass === CharacterClass.MAGE) return true;
  if (me.charClass === CharacterClass.ROGUE) {
    const equipped = inventoryUi.getEquippedItems();
    return equipped.some((item) => {
      const n = item.strName.toLowerCase();
      return n.includes("bow") || n.includes("yay");
    });
  }
  return false;
}

// Zemine Sol Tıklandığında Sunucuya Girdi Gönder (Zero Client Trust)
arena.onGroundClick = (x, z) => {
  stopAutoAttack("Yere tıklandı, otomatik saldırı iptal.");
  net.sendMoveInput(x, z);
};

// Doğrudan Karakter/Bot Üzerine Tek Tıklandığında Hedef Seç
arena.onEntityClick = (targetId) => {
  net.sendSelectTarget("DIRECT", targetId);
};

// Doğrudan Düşmana Çift Tıklandığında Hedef Seç ve Karakter Ölene Kadar Otomatik 'R' Başlat
arena.onEntityDoubleClick = (targetId) => {
  net.sendSelectTarget("DIRECT", targetId);
  const target = latestWorldPlayers.find((p) => p.id === targetId);
  if (target && !target.dead && target.hp > 0) {
    autoAttackTargetId = targetId;
    appendChat(`[Oto-Atak]: ${target.name} hedefine kilitlenildi! Otomatik 'R' saldırısı devrede.`, "chat-npc");
    net.sendUseSkill(0);
  }
};

// 3D Ganimet Sandığına Tıklandığında Topla (Zero Client Trust)
arena.onLootClick = (lootId) => {
  const loot = latestWorldLoot.find((l) => l.id === lootId);
  const me = latestWorldPlayers.find((p) => p.id === net.playerId);
  if (loot && me) {
    const dist = Math.hypot(loot.x - me.position.x, loot.z - me.position.z);
    if (dist > 11.0) {
      net.sendMoveInput(loot.x, loot.z);
      appendChat(`[Ganimet]: Sandığa doğru koşuluyor (${dist.toFixed(1)}m)...`, "chat-sys");
    }
  }
  net.sendPickupLoot(lootId);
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

// Admin paneli (yalnızca geliştirme, F4): harita düzenleyici + model kütüphanesi
if ((import.meta as any).env?.DEV) void import("./admin/AdminPanel").then((m) => m.installAdminPanel());

window.addEventListener("keydown", (e) => {
  if (document.body.dataset.adminOpen) return; // admin paneli açıkken oyun tuşları kapalı
  if (e.target instanceof HTMLInputElement) return; // sohbet kutusunda yazarken oyun tuşları kapalı
  const k = e.key.toLowerCase();
  const skillId = combatUi.skillForKey(k);
  if (skillId !== null) {
    // R (temel saldırı): hedef seçiliyse otomatik saldırı döngüsünü başlatır
    if (skillId === 0) {
      if (!currentTargetId) {
        appendChat("[Savaş]: Hedef seçili değil (Önce Z ile düşman seçin).", "chat-sys");
      } else {
        const target = latestWorldPlayers.find((p) => p.id === currentTargetId);
        if (target && !target.dead && target.hp > 0) {
          autoAttackTargetId = currentTargetId;
          appendChat(`[Oto-Atak]: ${target.name} hedefine 'R' otomatik saldırısı devrede.`, "chat-npc");
        }
      }
    }
    net.sendUseSkill(skillId);
    return;
  }
  if (k === "z" && !e.repeat) {
    // Z sadece en yakındaki düşmanı seçer (asla otomatik saldırmaz)
    const me = latestWorldPlayers.find((p) => p.id === net.playerId);
    if (me) {
      // Sadece yaşayan düşmanlar: Canavarlar (Nation.MONSTER), eğitim kuklaları (dummy_*) ve karşı ulus oyuncuları
      const allEnemies = latestWorldPlayers
        .filter((p) => {
          if (p.id === me.id || p.dead || p.hp <= 0) return false;
          // Barışçıl dükkan/tüccar NPC'leri seçilemez
          if (p.id.startsWith("npc_")) return false;
          // Canavarlar (Ork, Kurt, Solucan vb.) ve eğitim kuklaları her zaman hedeflenebilir
          if (p.nation === Nation.MONSTER || p.id.startsWith("dummy_")) return true;
          // Karşı ulus oyuncuları hedeflenebilir (kendi ulusundan dost oyuncular seçilmez)
          if (!p.isNpc && p.nation !== me.nation) return true;
          return false;
        })
        .map((p) => ({
          p,
          d: Math.hypot(p.position.x - me.position.x, p.position.z - me.position.z),
        }))
        .filter((x) => x.d <= 40)
        .sort((a, b) => a.d - b.d);

      // Kural: 20 metre içinde düşman varsa, kesinlikle uzaktakileri (20m+) seçme!
      // Z-Cycle döngüsü yalnızca bu yakın havuz içinde döner.
      const NEAR_RANGE = 20.0;
      const nearEnemies = allEnemies.filter((x) => x.d <= NEAR_RANGE);
      const validEnemies = nearEnemies.length > 0 ? nearEnemies : allEnemies;

      if (validEnemies.length > 0) {
        let chosenId = validEnemies[0].p.id;
        // Eğer zaten geçerli yakın havuzdaki bir düşman seçiliyse, sonrakine geç (Z-Cycle), sonuncudaysa başa dön
        if (currentTargetId) {
          const curIdx = validEnemies.findIndex((x) => x.p.id === currentTargetId);
          if (curIdx !== -1) {
            const nextIdx = (curIdx + 1) % validEnemies.length;
            chosenId = validEnemies[nextIdx].p.id;
          }
        }
        currentTargetId = chosenId;
        arena.setTarget(chosenId);
        minimap.render(net.playerId, currentTargetId, latestWorldPlayers);
        sfx.playTargetLock();
        updateTargetHud();
        net.sendSelectTarget("DIRECT", chosenId);
        return;
      }
    }
    net.sendSelectTarget("NEAREST");
  } else if (((e.ctrlKey || e.metaKey) && k === "m") || (k === "n" && !e.repeat)) {
    const muted = sfx.toggleMute();
    if (music.muted !== muted) music.toggleMute();
    appendChat(`[Ses]: Ses efektleri ve müzik ${muted ? "kapatıldı" : "açıldı"} (N / Ctrl+M).`, "chat-sys");
  } else if (k === "m" && !e.repeat && !e.ctrlKey && !e.metaKey) {
    worldMapUi.toggle();
  } else if (k === "escape") {
    stopAutoAttack("Hedef ve otomatik saldırı iptal edildi.");
    if (worldMapUi.isOpen()) {
      worldMapUi.hide();
    } else {
      net.sendSelectTarget("CLEAR");
    }
  } else if ("wasd".includes(k) && k.length === 1) {
    stopAutoAttack();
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

// Otomatik 'R' Takip ve Saldırı Döngüsü (~120ms)
let lastMoveTargetId: string | null = null;
let lastMoveTargetPos = { x: 0, z: 0 };

window.setInterval(() => {
  if (!autoAttackTargetId) return;

  const target = latestWorldPlayers.find((p) => p.id === autoAttackTargetId);
  const me = latestWorldPlayers.find((p) => p.id === net.playerId);

  if (!target || target.dead || target.hp <= 0 || !me || me.dead) {
    stopAutoAttack("Hedef öldü veya menzilden çıktı.");
    return;
  }

  const dx = target.position.x - me.position.x;
  const dz = target.position.z - me.position.z;
  const dist = Math.hypot(dx, dz);

  // Kural: "okçu yada büyücü değilse yanına koşup ölene kadar saldırmalı"
  const isRanged = isRangedCombatant(me);
  const desiredRange = isRanged ? 12.0 : 2.2;
  const hitRange = isRanged ? 15.0 : 3.5;

  // Menzil dışındaysa hedefin dibine koş
  if (dist > desiredRange) {
    const targetMoved =
      lastMoveTargetId !== target.id ||
      Math.hypot(target.position.x - lastMoveTargetPos.x, target.position.z - lastMoveTargetPos.z) > 0.4;

    if (targetMoved) {
      lastMoveTargetId = target.id;
      lastMoveTargetPos = { x: target.position.x, z: target.position.z };
      net.sendMoveInput(target.position.x, target.position.z);
    }
  } else {
    if (lastMoveTargetId) {
      lastMoveTargetId = null;
    }
  }

  // Saldırı menzilindeyse 'R' (Temel Saldırı) vur
  if (dist <= hitRange) {
    const now = performance.now();
    if (now - lastAutoAttackAt >= 650) {
      lastAutoAttackAt = now;
      net.sendUseSkill(0);
    }
  }
}, 120);

// Sunucudan Gelen Paketleri Dinle
net.onPacket((packet) => {
  switch (packet.type) {
    case "WELCOME": {
      netDot.classList.add("online");
      netStatus.textContent = "Sunucu Bağlı (Yetkili Mod)";
      uiTickRate.textContent = String(packet.tickRateHz);

      updateSelfHud(packet.selfState);
      net.requestInventory();
      net.sendRequestBank();
      latestWorldPlayers = packet.players;
      updateMusic();
      arena.syncWorldState(packet.playerId, packet.players);
      minimap.render(packet.playerId, currentTargetId, packet.players);
      updateTargetHud();
      appendChat(
        `[Sunucu]: Hoş geldin ${packet.selfState.name}! Sunucu Tick: ${packet.serverTick}`,
        "chat-sys"
      );
      appendChat(`[İpucu]: M: Harita | I: Envanter & Anvil | K: Kuyumcu | B: Banka Kasası | U: Karakter | Q: Görevler | N: Ses Aç/Kapat | F: Ganimet | Enter: Sohbet (/u = ulus).`, "chat-sys");
      break;
    }

    case "AUTH_RESULT": {
      if (packet.success) {
        appendChat(`[Giriş]: Hoş geldin, ${packet.username ?? "Savaşçı"}! Giriş başarılı.`, "chat-npc");
      } else {
        appendChat(`[Giriş]: ${packet.message}`, "chat-sys");
      }
      break;
    }

    case "WORLD_STATE": {
      latestWorldPlayers = packet.players;
      updateMusic();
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
      if (!packet.targetId) {
        stopAutoAttack();
      }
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
      inventoryUi.setState(packet.items, packet.gold, packet.busCount, packet.wallet);
      shopUi.setInventory(packet.items, packet.gold);
      combatUi.setPotCounts({ hp: packet.hpPotCount, mp: packet.mpPotCount, minor: packet.minorCount });
      if (packet.wallet) {
        jewelerUi.setWallet(packet.wallet.silver, packet.wallet.gold, packet.wallet.goldBar);
        bankUi.setWallet(packet.wallet.silver, packet.wallet.gold, packet.wallet.goldBar);
      }
      break;
    }

    case "CURRENCY_UPDATE": {
      if (packet.wallet) {
        jewelerUi.setWallet(packet.wallet.silver, packet.wallet.gold, packet.wallet.goldBar);
        bankUi.setWallet(packet.wallet.silver, packet.wallet.gold, packet.wallet.goldBar);
      }
      break;
    }

    case "BANK_STATE": {
      bankUi.setBankState(packet.bank);
      break;
    }

    case "CURRENCY_RESULT": {
      if (packet.op === "CONVERT") {
        jewelerUi.showMessage(packet.message, packet.success);
      } else {
        bankUi.showMessage(packet.message, packet.success);
      }
      if (packet.wallet) {
        jewelerUi.setWallet(packet.wallet.silver, packet.wallet.gold, packet.wallet.goldBar);
        bankUi.setWallet(packet.wallet.silver, packet.wallet.gold, packet.wallet.goldBar);
      }
      if (packet.bank) {
        bankUi.setBankState(packet.bank);
      }
      appendChat(`[Para/Kasa]: ${packet.message}`, packet.success ? "chat-npc" : "chat-sys");
      break;
    }

    case "PLAYER_PROGRESS": {
      uiXpFill.style.width = `${Math.min(100, (packet.xp / packet.xpToNext) * 100)}%`;
      uiXpText.textContent = `Sv. ${packet.level} | XP ${packet.xp} / ${packet.xpToNext}`;
      lastKnownLevel = packet.level; // seviye atlama efekti LEVEL_UP paketinde (çift oynatma olmasın)
      if (packet.gained > 0) appendChat(`[XP]: +${packet.gained} deneyim kazandın.`, "chat-sys");
      break;
    }

    case "LEVEL_UP": {
      VfxManager.current?.playLevelUp(packet.entityId);
      if (packet.entityId === net.playerId) {
        sfx.playLevelUp();
        appendChat(`[Seviye]: TEBRİKLER! Seviye ${packet.level} oldun!`, "chat-npc");
      }
      break;
    }

    case "STAT_UPDATE": {
      charQuestUi.setStats(packet.stats);
      if (packet.message) {
        appendChat(`[Stat]: ${packet.message}`, "chat-npc");
      }
      break;
    }

    case "LOOT_STATE": {
      latestWorldLoot = packet.loot;
      lootUi.setSelf(net.playerId);
      lootUi.setLoot(packet.loot);
      arena.updateLootChests(packet.loot.map((l) => ({ id: l.id, x: l.x, z: l.z })));
      break;
    }

    case "LOOT_RESULT": {
      appendChat(`[Ganimet]: ${packet.message}`, packet.success ? "chat-npc" : "chat-sys");
      if (packet.success) {
        sfx.playTargetLock();
      }
      break;
    }

    case "SHOP_LIST": {
      shopUi.setList(packet.npcId, packet.name, packet.sellRatePct, packet.items);
      break;
    }

    case "SHOP_RESULT": {
      shopUi.showResult(packet.message, packet.success);
      appendChat(`[Dükkân]: ${packet.message}`, packet.success ? "chat-npc" : "chat-sys");
      break;
    }

    case "ANVIL_RESULT": {
      sfx.playAnvilResult(packet.success);
      arena.playAnvilVfx(packet.success);
      inventoryUi.showAnvilMessage(packet.message, packet.success);
      appendChat(packet.message, packet.success ? "chat-npc" : "chat-sys");
      if (packet.success) {
        const questRes = charQuestUi.onUpgrade();
        if (questRes) {
          appendChat(`[Görev]: '${questRes.questTitle}' tamamlandı! 🎁 Ödül: ${questRes.reward}`, "chat-npc");
        }
      }
      break;
    }

    case "ACTION": {
      arena.playAction(packet.entityId, packet.animMs, packet.skillId);
      VfxManager.current?.playSkillEffect(
        packet.skillId,
        packet.entityId,
        packet.entityId === net.playerId ? currentTargetId ?? undefined : undefined
      );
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
      if (autoAttackTargetId === packet.entityId) {
        stopAutoAttack("Hedef öldürüldü!");
      }
      VfxManager.current?.playDeath(packet.entityId);
      arena.setEntityDead(packet.entityId, true);
      const victim = latestWorldPlayers.find((p) => p.id === packet.entityId);
      const killer = latestWorldPlayers.find((p) => p.id === packet.killerId);
      appendChat(`[Savaş]: ${victim?.name ?? packet.entityId}, ${killer?.name ?? packet.killerId} tarafından öldürüldü.`, "chat-sys");
      if (packet.killerId === net.playerId && victim) {
        const nameLower = victim.name.toLowerCase();
        let mKind: string | null = null;
        if (nameLower.includes("kurt") || nameLower.includes("wolf")) mKind = "wolf";
        else if (nameLower.includes("iskelet") || nameLower.includes("skeleton")) mKind = "skeleton";
        else if (nameLower.includes("goblin")) mKind = "goblin";
        else if (nameLower.includes("örümcek") || nameLower.includes("spider")) mKind = "spider";
        else if (nameLower.includes("ork") || nameLower.includes("orc")) mKind = "orc";

        if (mKind) {
          const questRes = charQuestUi.onKillMonster(mKind);
          if (questRes) {
            appendChat(`[Görev]: '${questRes.questTitle}' tamamlandı! 🎁 Ödül: ${questRes.reward}`, "chat-npc");
          }
        }
      }
      break;
    }

    case "ENTITY_RESPAWN": {
      arena.setEntityDead(packet.entityId, false);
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

    case "CHAT_MESSAGE": {
      // Metin yalnızca textContent ile eklenir (appendChat); sunucu zaten temizlemiştir
      if (packet.channel === "SYSTEM") appendChat(`[${packet.senderName}]: ${packet.text}`, "chat-sys");
      else if (packet.channel === "NATION") appendChat(`[Ulus] ${packet.senderName}: ${packet.text}`, "chat-nation");
      else appendChat(`[Yakın] ${packet.senderName}: ${packet.text}`, "chat-near");
      break;
    }
  }
});

// Oyuncu sohbeti: "/u mesaj" ulusa, düz yazı çevredekilere gider. Alıcıları ve metni sunucu belirler.
chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const raw = chatInput.value.trim();
  if (!raw) return;
  const nation = /^\/(u|ulus)\s+/i.exec(raw);
  const text = nation ? raw.slice(nation[0].length).trim() : raw;
  if (text) net.sendChat(nation ? "NATION" : "NEAR", text);
  chatInput.value = "";
  chatInput.blur(); // oyun tuşları (WASD vb.) tekrar çalışsın
});

// Enter sohbeti açar, Esc kapatır (oyun tuşları kutuda yazarken kapalı)
window.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !(e.target instanceof HTMLInputElement)) {
    e.preventDefault();
    chatInput.focus();
  } else if (e.key === "Escape" && e.target === chatInput) {
    chatInput.blur();
  }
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
