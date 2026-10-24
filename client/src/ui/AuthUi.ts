import { CharacterClass, Nation } from "@trwebko/shared";

/**
 * Klasik Knight Online Giriş / Kayıt ve Ulus (Karus / El Morad) + Sınıf (Warrior / Rogue)
 * Seçim Ekranı (`cloud/accounts` dalı birleştiğinde doğrudan LOGIN / REGISTER paketleriyle çalışır).
 */

export interface AuthSubmitPayload {
  mode: "LOGIN" | "REGISTER";
  username: string;
  password: string;
  nation: Nation;
  charClass: CharacterClass;
}

const AUTH_STYLE = `
#ko-auth-overlay {
  position: fixed;
  inset: 0;
  background: radial-gradient(circle at center, rgba(16, 14, 12, 0.78) 0%, rgba(5, 5, 8, 0.94) 100%);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 100;
}
#ko-auth-overlay.open {
  display: flex;
}
.ko-auth-card {
  width: 360px;
  background: linear-gradient(180deg, #1e1812 0%, #0e0b08 100%);
  border: 2px solid #a88444;
  border-radius: 6px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.95), inset 0 0 14px rgba(168, 132, 68, 0.3);
  padding: 18px;
  color: #e6d8a8;
}
.ko-auth-title {
  text-align: center;
  font-size: 16px;
  font-weight: 800;
  color: #ffd97d;
  letter-spacing: 0.8px;
  margin-bottom: 12px;
  text-shadow: 1px 1px 3px #000;
}
.ko-auth-field {
  margin-bottom: 10px;
}
.ko-auth-field label {
  display: block;
  font-size: 11px;
  color: #c9b991;
  margin-bottom: 4px;
}
.ko-auth-field input, .ko-auth-field select {
  width: 100%;
  background: #120f0c;
  border: 1px solid #6b532b;
  color: #fff;
  padding: 7px 9px;
  border-radius: 3px;
  font-size: 12px;
  outline: none;
}
.ko-auth-btns {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.ko-auth-btn {
  flex: 1;
  background: linear-gradient(180deg, #8c6f3e 0%, #523d1c 100%);
  border: 1px solid #c9a35e;
  color: #fff;
  font-weight: 700;
  font-size: 12px;
  padding: 8px;
  cursor: pointer;
  border-radius: 3px;
}
#ko-auth-error {
  margin-top: 8px;
  font-size: 11px;
  color: #ff5c5c;
  text-align: center;
  min-height: 15px;
}
`;

export class AuthUi {
  private overlay: HTMLDivElement;
  private errEl: HTMLDivElement;

  constructor(private readonly onSubmit: (payload: AuthSubmitPayload) => void) {
    const style = document.createElement("style");
    style.textContent = AUTH_STYLE;
    document.head.appendChild(style);

    this.overlay = document.createElement("div");
    this.overlay.id = "ko-auth-overlay";
    this.overlay.innerHTML = `
      <div class="ko-auth-card">
        <div class="ko-auth-title">⚔️ KNIGHT ONLINE - GİRİŞ</div>
        <div class="ko-auth-field">
          <label>Kullanıcı Adı</label>
          <input id="ko-auth-user" type="text" placeholder="Örn: Patheoz" maxlength="20" />
        </div>
        <div class="ko-auth-field">
          <label>Şifre</label>
          <input id="ko-auth-pass" type="password" placeholder="••••••" maxlength="32" />
        </div>
        <div class="ko-auth-field">
          <label>Ulus (Kayıt İçin)</label>
          <select id="ko-auth-nation">
            <option value="${Nation.KARUS}">KARUS (Luferson)</option>
            <option value="${Nation.EL_MORAD}">EL MORAD (El Morad Castle)</option>
          </select>
        </div>
        <div class="ko-auth-field">
          <label>Sınıf (Kayıt İçin)</label>
          <select id="ko-auth-class">
            <option value="${CharacterClass.ROGUE}">ROGUE (Assassin / Archer)</option>
            <option value="${CharacterClass.WARRIOR}">WARRIOR (Berserker Hero)</option>
          </select>
        </div>
        <div class="ko-auth-btns">
          <button class="ko-auth-btn" id="ko-btn-login">Giriş Yap</button>
          <button class="ko-auth-btn" id="ko-btn-register">Kayıt Ol</button>
        </div>
        <div id="ko-auth-error"></div>
      </div>
    `;
    document.body.appendChild(this.overlay);
    this.errEl = this.overlay.querySelector("#ko-auth-error") as HTMLDivElement;

    const send = (mode: "LOGIN" | "REGISTER") => {
      const username = (this.overlay.querySelector("#ko-auth-user") as HTMLInputElement).value.trim();
      const password = (this.overlay.querySelector("#ko-auth-pass") as HTMLInputElement).value;
      const nation = Number((this.overlay.querySelector("#ko-auth-nation") as HTMLSelectElement).value) as Nation;
      const charClass = Number((this.overlay.querySelector("#ko-auth-class") as HTMLSelectElement).value) as CharacterClass;
      if (!username || !password) {
        this.showError("Kullanıcı adı ve şifre gerekli.");
        return;
      }
      this.onSubmit({ mode, username, password, nation, charClass });
    };

    this.overlay.querySelector("#ko-btn-login")?.addEventListener("click", () => send("LOGIN"));
    this.overlay.querySelector("#ko-btn-register")?.addEventListener("click", () => send("REGISTER"));
  }

  public show(open = true): void {
    this.overlay.classList.toggle("open", open);
  }

  public showError(msg: string): void {
    this.errEl.textContent = msg;
  }
}
