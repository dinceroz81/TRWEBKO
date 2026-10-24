import { LOOT_CONFIG, LootView } from "@trwebko/shared";

/**
 * M3 - Yerdeki ganimet paneli. Yakındaki ganimetleri listeler; tıklama veya F tuşu yalnızca
 * `PICKUP_LOOT { lootId }` niyetini gönderir. Mesafe/sahiplik kontrolü sunucudadır.
 */
export class LootUi {
  private panel: HTMLDivElement;
  private loot: LootView[] = [];
  private selfId: string | null = null;
  private pos = { x: 0, z: 0 };

  constructor(private readonly onPickup: (lootId: string) => void) {
    this.panel = document.createElement("div");
    this.panel.style.cssText =
      "position:absolute;bottom:230px;right:16px;min-width:190px;display:none;z-index:25;padding:6px;font-size:12px;" +
      "background:rgba(14,11,8,.9);border:1px solid #a88444;border-radius:4px;color:#e6d8a8;";
    document.body.appendChild(this.panel);
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat || e.key.toLowerCase() !== "f") return;
      const nearest = this.nearby()[0];
      if (nearest) this.onPickup(nearest.id);
    });
  }

  public setSelf(id: string | null): void {
    this.selfId = id;
  }

  public setLoot(loot: LootView[]): void {
    this.loot = loot;
    this.render();
  }

  public setPosition(x: number, z: number): void {
    this.pos = { x, z };
    this.render();
  }

  private nearby(): LootView[] {
    return this.loot
      .map((l) => ({ l, d: Math.hypot(l.x - this.pos.x, l.z - this.pos.z) }))
      .filter((o) => o.d <= LOOT_CONFIG.PICKUP_RANGE)
      .sort((a, b) => a.d - b.d)
      .map((o) => o.l);
  }

  private render(): void {
    const list = this.nearby();
    this.panel.style.display = list.length ? "block" : "none";
    this.panel.innerHTML = list.length ? `<div style="color:#ffd97d;font-weight:700;margin-bottom:3px">Ganimet [F]</div>` : "";
    for (const l of list) {
      const row = document.createElement("div");
      const mine = l.ownerId === null || l.ownerId === this.selfId;
      row.textContent = `${l.kind === "NOAH" ? "💰" : "🎁"} ${l.name}${mine ? "" : " (kilitli)"}`;
      row.style.cssText = `cursor:pointer;padding:2px 0;color:${mine ? "#f5e6a8" : "#8a7d5c"}`;
      row.addEventListener("click", () => this.onPickup(l.id));
      this.panel.appendChild(row);
    }
  }
}
