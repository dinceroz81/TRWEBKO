import { BASIC_ATTACK_ID, SKILLS } from "@trwebko/shared";

/** Skill bar (1-3, 5-7, R) + uçan hasar yazıları. Tamamı görsel; doğrulama sunucudadır. */

const STYLE = `
#skill-bar{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:6px;pointer-events:auto;z-index:20}
.skill-slot{position:relative;width:54px;height:54px;background:linear-gradient(180deg,#2a2218,#120e0a);border:2px solid #8c6f3e;border-radius:4px;color:#ffd97d;font-size:10px;text-align:center;cursor:pointer;overflow:hidden;box-shadow:0 2px 8px #000}
.skill-slot .ico{position:absolute;top:2px;left:50%;transform:translateX(-50%);width:40px;height:40px;border-radius:3px;object-fit:cover;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.85)}
.skill-slot .k{position:absolute;top:1px;left:4px;font-weight:700;font-size:11px;color:#fff;text-shadow:1px 1px 2px #000,0 0 4px #000;z-index:2}
.skill-slot .n{position:absolute;bottom:1px;left:0;right:0;line-height:1.05;font-size:9px;text-shadow:1px 1px 2px #000,0 0 3px #000;background:rgba(10,8,6,.68);padding:1px 0;z-index:2}
.skill-slot .cd{position:absolute;left:0;right:0;bottom:0;height:0;background:rgba(0,0,0,.72);z-index:3}
.skill-slot.denied{border-color:#e03228}
#combo-badge{position:absolute;bottom:80px;left:50%;transform:translateX(-50%);font-size:22px;font-weight:800;color:#ffb347;text-shadow:2px 2px 4px #000;pointer-events:none;opacity:0;transition:opacity .2s;z-index:20}
.float-dmg{position:absolute;pointer-events:none;font-weight:800;font-size:20px;text-shadow:2px 2px 3px #000;z-index:25;transform:translate(-50%,-50%);will-change:transform,opacity}
`;

const SKILL_ICONS: Record<number, string> = {
  0: "/assets/icons/icon_r_basic.png",
  1: "/assets/icons/icon_1_quick.png",
  2: "/assets/icons/icon_2_heavy.png",
  3: "/assets/icons/icon_3_arrows.png",
  5: "/assets/icons/icon_5_hp_pot.png",
  6: "/assets/icons/icon_6_mp_pot.png",
  7: "/assets/icons/icon_7_minor.png",
};

const BAR_ORDER = [BASIC_ATTACK_ID, 1, 2, 3, 5, 6, 7];

export class CombatUi {
  private slots = new Map<number, { el: HTMLDivElement; cd: HTMLDivElement; until: number; total: number }>();
  private comboEl: HTMLDivElement;
  private raf = 0;

  constructor(private readonly onUse: (skillId: number) => void) {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);

    const bar = document.createElement("div");
    bar.id = "skill-bar";
    for (const id of BAR_ORDER) {
      const def = SKILLS[id];
      const el = document.createElement("div");
      el.className = "skill-slot";
      el.title = def.name;
      const iconSrc = SKILL_ICONS[id] ?? "/assets/icons/icon_r_basic.png";
      el.innerHTML = `<span class="k">${def.key}</span><img class="ico" src="${iconSrc}" alt="${def.name}" draggable="false" /><span class="n">${def.name}</span><div class="cd"></div>`;
      el.addEventListener("click", () => this.onUse(id));
      bar.appendChild(el);
      this.slots.set(id, { el, cd: el.querySelector(".cd") as HTMLDivElement, until: 0, total: 1 });
    }
    document.body.appendChild(bar);

    this.comboEl = document.createElement("div");
    this.comboEl.id = "combo-badge";
    document.body.appendChild(this.comboEl);

    this.tick();
  }

  /** O3: sunucunun bildirdiği pot stoğu (INVENTORY paketi) skill çubuğunda sayı olarak gösterilir. */
  public setPotCounts(counts: { hp: number; mp: number; minor: number }): void {
    const map: Array<[number, number]> = [[5, counts.hp], [6, counts.mp], [7, counts.minor]];
    for (const [id, n] of map) {
      const el = this.slots.get(id)?.el;
      if (!el) continue;
      let badge = el.querySelector(".pot-count") as HTMLSpanElement | null;
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "pot-count";
        badge.style.cssText = "position:absolute;right:3px;bottom:2px;font:700 11px sans-serif;color:#fff;text-shadow:0 0 3px #000;pointer-events:none;";
        el.appendChild(badge);
      }
      badge.textContent = String(n);
      badge.style.color = n > 0 ? "#fff" : "#ff6b6b";
    }
  }

  /** Tuş -> skill id (R, 1-3, 5-7). Eşleşme yoksa null. */
  public skillForKey(key: string): number | null {
    for (const id of BAR_ORDER) if (SKILLS[id].key.toLowerCase() === key.toLowerCase()) return id;
    return null;
  }

  /** Sunucu ACTION onayladığında: cooldown görseli + kombo rozeti. */
  public startCooldown(skillId: number, cooldownMs: number): void {
    const s = this.slots.get(skillId);
    if (!s) return;
    s.until = performance.now() + cooldownMs;
    s.total = cooldownMs;
  }

  public showCombo(combo: number): void {
    if (combo < 1) return;
    this.comboEl.textContent = `KOMBO x${combo + 1}`;
    this.comboEl.style.opacity = "1";
    window.clearTimeout(this.comboTimer);
    this.comboTimer = window.setTimeout(() => (this.comboEl.style.opacity = "0"), 1500);
  }
  private comboTimer = 0;

  public flashDenied(skillId: number): void {
    const s = this.slots.get(skillId);
    if (!s) return;
    s.el.classList.add("denied");
    window.setTimeout(() => s.el.classList.remove("denied"), 180);
  }

  /** Verilen ekran noktasında yukarı süzülen yazı. */
  public floatText(x: number, y: number, text: string, color: string, big = false): void {
    const el = document.createElement("div");
    el.className = "float-dmg";
    el.textContent = text;
    el.style.color = color;
    el.style.left = `${x + (Math.random() * 30 - 15)}px`;
    el.style.top = `${y}px`;
    if (big) el.style.fontSize = "30px";
    document.body.appendChild(el);
    const start = performance.now();
    const step = (now: number): void => {
      const t = (now - start) / 1100;
      if (t >= 1) {
        el.remove();
        return;
      }
      el.style.transform = `translate(-50%, ${-50 - t * 60}px)`;
      el.style.opacity = String(1 - t * t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private tick = (): void => {
    const now = performance.now();
    for (const s of this.slots.values()) {
      const left = Math.max(0, s.until - now);
      s.cd.style.height = left > 0 ? `${(left / s.total) * 100}%` : "0";
    }
    this.raf = requestAnimationFrame(this.tick);
  };
}
