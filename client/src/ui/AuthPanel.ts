import { CharacterClass, Nation } from "@trwebko/shared";
import type { NetworkClient } from "../network/NetworkClient";

/**
 * Basit giriş / kayıt formu (M4). Parola yalnızca LOGIN / REGISTER paketiyle gönderilir,
 * hiçbir yerde saklanmaz ya da loglanmaz. Girişsiz oynamak (misafir) için kapatılabilir.
 */
export class AuthPanel {
  private readonly root: HTMLDivElement;
  private readonly status: HTMLDivElement;

  constructor(private readonly net: NetworkClient, parent: HTMLElement = document.body) {
    this.root = document.createElement("div");
    this.root.style.cssText =
      "position:fixed;top:12px;right:12px;z-index:90;background:rgba(10,10,14,.85);color:#e8dcc0;" +
      "padding:10px;border:1px solid #6b5a3a;border-radius:6px;font:12px sans-serif;display:flex;flex-direction:column;gap:6px;width:200px";
    this.root.innerHTML = `
      <input data-f="user" placeholder="Kullanıcı adı" maxlength="16" autocomplete="username" />
      <input data-f="pass" type="password" placeholder="Parola (8+)" maxlength="64" autocomplete="current-password" />
      <select data-f="nation"><option value="${Nation.KARUS}">Karus</option><option value="${Nation.EL_MORAD}">El Morad</option></select>
      <select data-f="class"><option value="${CharacterClass.WARRIOR}">Warrior</option><option value="${CharacterClass.ROGUE}">Rogue</option></select>
      <div style="display:flex;gap:6px"><button data-a="login">Giriş</button><button data-a="register">Kayıt</button><button data-a="guest">Misafir</button></div>
      <div data-f="status" style="min-height:14px"></div>`;
    this.status = this.root.querySelector('[data-f="status"]') as HTMLDivElement;
    parent.appendChild(this.root);

    const field = (f: string) => this.root.querySelector(`[data-f="${f}"]`) as HTMLInputElement;
    // Klavye olayları oyun kısayollarına (WASD vb.) gitmesin
    this.root.addEventListener("keydown", (e) => e.stopPropagation());
    this.root.querySelector('[data-a="login"]')!.addEventListener("click", () => {
      this.net.sendLogin(field("user").value, field("pass").value);
      field("pass").value = "";
    });
    this.root.querySelector('[data-a="register"]')!.addEventListener("click", () => {
      this.net.sendRegister(field("user").value, field("pass").value, Number(field("nation").value), Number(field("class").value));
      field("pass").value = "";
    });
    this.root.querySelector('[data-a="guest"]')!.addEventListener("click", () => this.hide());

    this.net.onPacket((p) => {
      if (p.type !== "AUTH_RESULT") return;
      this.status.textContent = p.message;
      if (p.success) window.setTimeout(() => this.hide(), 800);
    });
  }

  public hide(): void {
    this.root.style.display = "none";
  }
}
