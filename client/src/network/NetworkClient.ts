import { CharacterClass, ClientPacket, ServerPacket, GAME_CONFIG, Nation } from "@trwebko/shared";

export type PacketListener = (packet: ServerPacket) => void;

export class NetworkClient {
  private ws: WebSocket | null = null;
  private listeners: PacketListener[] = [];
  private pingTimer: number | null = null;
  private seq = 0;

  public isConnected = false;
  public pingMs = 0;
  public serverTick = 0;
  public playerId: string | null = null;

  constructor(private readonly url = `ws://${window.location.hostname || "localhost"}:${GAME_CONFIG.SERVER_PORT}`) {}

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.ws = new WebSocket(this.url);

    this.ws.addEventListener("open", () => {
      this.isConnected = true;
      this.startPingLoop();
    });

    this.ws.addEventListener("message", (event) => {
      try {
        const packet = JSON.parse(String(event.data)) as ServerPacket;

        if (packet.type === "WELCOME") {
          this.playerId = packet.playerId;
          this.serverTick = packet.serverTick;
        } else if (packet.type === "PONG") {
          this.pingMs = Math.max(0, Date.now() - packet.clientTime);
          this.serverTick = packet.serverTick;
        } else if (packet.type === "WORLD_STATE") {
          this.serverTick = packet.serverTick;
        }

        for (const listener of this.listeners) {
          listener(packet);
        }
      } catch (err) {
        console.error("[NetworkClient] Paket ayrıştırma hatası:", err);
      }
    });

    this.ws.addEventListener("close", () => {
      this.isConnected = false;
      this.stopPingLoop();
      // 2 saniye sonra otomatik yeniden bağlanmayı dene
      window.setTimeout(() => this.connect(), 2000);
    });
  }

  public onPacket(listener: PacketListener): void {
    this.listeners.push(listener);
  }

  public send(packet: ClientPacket): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(packet));
    }
  }

  public sendMoveInput(targetX: number, targetZ: number): void {
    this.seq++;
    this.send({
      type: "MOVE_INPUT",
      targetX: Number(targetX.toFixed(2)),
      targetZ: Number(targetZ.toFixed(2)),
      seq: this.seq,
    });
  }

  public sendMoveDir(dirX: number, dirZ: number): void {
    this.seq++;
    this.send({ type: "MOVE_DIR", dirX, dirZ, seq: this.seq });
  }

  public sendSelectTarget(mode: "NEAREST" | "CLEAR" | "DIRECT", targetId?: string): void {
    this.send({ type: "SELECT_TARGET", mode, targetId });
  }

  public sendRegister(username: string, password: string, nation: Nation, charClass: CharacterClass): void {
    this.send({ type: "REGISTER", username, password, nation, charClass });
  }

  public sendLogin(username: string, password: string): void {
    this.send({ type: "LOGIN", username, password });
  }

  public requestInventory(): void {
    this.send({ type: "REQUEST_INVENTORY" });
  }

  public sendEquip(itemNum: number): void {
    this.send({ type: "EQUIP_ITEM", itemNum });
  }

  public sendUpgrade(itemNum: number, useTrina: boolean): void {
    this.send({ type: "UPGRADE_ITEM", itemNum, useTrina });
  }

  public sendUseSkill(skillId: number): void {
    this.send({ type: "USE_SKILL", skillId });
  }

  // M3: yalnızca niyet; mesafe, sahiplik, fiyat ve Noah sunucuda doğrulanır.
  public sendPickupLoot(lootId: string): void {
    this.send({ type: "PICKUP_LOOT", lootId });
  }

  public requestShop(npcId: string): void {
    this.send({ type: "NPC_SHOP_LIST", npcId });
  }

  public sendBuy(npcId: string, itemNum: number, qty: number): void {
    this.send({ type: "BUY_ITEM", npcId, itemNum, qty });
  }

  public sendSell(npcId: string, itemNum: number, qty: number): void {
    this.send({ type: "SELL_ITEM", npcId, itemNum, qty });
  }

  public sendNpcChat(npcName: string, message: string): void {
    this.send({
      type: "AI_NPC_CHAT",
      npcName,
      message,
    });
  }

  public sendRequestStats(): void {
    this.send({ type: "REQUEST_STATS" });
  }

  public sendDistributeStat(stat: "STR" | "HP" | "DEX" | "INT" | "MP", amount = 1): void {
    this.send({ type: "DISTRIBUTE_STAT", stat, amount });
  }

  // Para ve Kuyumcu / Banka Sistemi
  public sendConvertCurrency(rule: "SILVER_TO_GOLD" | "GOLD_TO_SILVER" | "GOLD_TO_BAR" | "BAR_TO_GOLD", count: number): void {
    this.send({ type: "CONVERT_CURRENCY", rule, count });
  }

  public sendRequestBank(): void {
    this.send({ type: "REQUEST_BANK" });
  }

  public sendBankDeposit(kind: "silver" | "gold" | "goldBar", count: number): void {
    this.send({ type: "BANK_DEPOSIT", kind, count });
  }

  public sendBankWithdraw(kind: "silver" | "gold" | "goldBar", count: number): void {
    this.send({ type: "BANK_WITHDRAW", kind, count });
  }

  public sendBankDepositItem(itemNum: number, count = 1): void {
    this.send({ type: "BANK_DEPOSIT_ITEM", itemNum, count });
  }

  public sendBankWithdrawItem(bankSlotIndex: number, count = 1): void {
    this.send({ type: "BANK_WITHDRAW_ITEM", bankSlotIndex, count });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.send({ type: "PING", clientTime: Date.now() });
    this.pingTimer = window.setInterval(() => {
      this.send({ type: "PING", clientTime: Date.now() });
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
