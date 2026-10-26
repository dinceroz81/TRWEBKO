import { CharacterClass, Nation } from "@trwebko/shared";
import type { NetworkClient } from "../network/NetworkClient";

/**
 * Faz 5 & M4 - Knight Online Otantik Giriş & Kayıt Ekranı (AuthPanel).
 * Zero Client Trust: Parola asla bellekte tutulmaz ya da loglanmaz;
 * sunucu doğrulamasının ardından başarılıysa 3D oyun sahnesine aktarır.
 */
export class AuthPanel {
  private readonly root: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private activeTab: "login" | "register" = "login";

  constructor(private readonly net: NetworkClient, parent: HTMLElement = document.body) {
    this.root = document.createElement("div");
    this.root.id = "ko-auth-overlay";
    this.root.innerHTML = `
      <style>
        #ko-auth-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: radial-gradient(circle at center, rgba(16, 12, 10, 0.88) 0%, rgba(4, 3, 2, 0.96) 100%);
          backdrop-filter: blur(8px);
          z-index: 10000;
          display: flex;
          justify-content: center;
          align-items: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Cinzel", serif;
          user-select: none;
          transition: opacity 0.4s ease, visibility 0.4s ease;
        }
        #ko-auth-overlay.hidden {
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
        }
        .ko-auth-card {
          width: 440px;
          background: linear-gradient(180deg, #1c1611 0%, #0d0a08 100%);
          border: 2px solid #a88444;
          border-radius: 6px;
          box-shadow: 0 16px 48px rgba(0,0,0,0.9), 0 0 24px rgba(168,132,68,0.25), inset 0 0 16px rgba(0,0,0,0.8);
          overflow: hidden;
          position: relative;
        }
        .ko-auth-header {
          padding: 20px 24px 12px;
          text-align: center;
          border-bottom: 1px solid #4a381d;
          background: linear-gradient(180deg, rgba(74,56,29,0.35) 0%, rgba(0,0,0,0) 100%);
        }
        .ko-auth-logo {
          font-size: 24px;
          font-weight: 800;
          color: #ffd97d;
          text-shadow: 0 0 12px rgba(255,217,125,0.6), 0 2px 4px #000;
          letter-spacing: 2px;
          margin: 0;
        }
        .ko-auth-subtitle {
          font-size: 11px;
          color: #a89476;
          margin-top: 4px;
          letter-spacing: 1px;
          text-transform: uppercase;
        }
        .ko-auth-tabs {
          display: flex;
          background: #110e0b;
          border-bottom: 1px solid #4a381d;
        }
        .ko-auth-tab {
          flex: 1;
          padding: 10px 0;
          text-align: center;
          font-size: 13px;
          font-weight: 700;
          color: #8c7653;
          background: transparent;
          border: none;
          cursor: pointer;
          transition: all 0.2s;
        }
        .ko-auth-tab:hover {
          color: #ffd97d;
        }
        .ko-auth-tab.active {
          color: #ffd97d;
          background: #1c1611;
          box-shadow: inset 0 -2px 0 #ffd97d;
        }
        .ko-auth-body {
          padding: 20px 28px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .ko-form-group {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .ko-form-label {
          font-size: 11px;
          font-weight: 600;
          color: #d4c09b;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .ko-input-control {
          background: #080605;
          border: 1px solid #5c4524;
          border-radius: 4px;
          color: #fff;
          padding: 9px 12px;
          font-size: 13px;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .ko-input-control:focus {
          border-color: #ffd97d;
          box-shadow: 0 0 8px rgba(255,217,125,0.3);
        }
        .ko-select-row {
          display: flex;
          gap: 10px;
        }
        .ko-select-row .ko-form-group {
          flex: 1;
        }
        .ko-select-control {
          background: #080605;
          border: 1px solid #5c4524;
          border-radius: 4px;
          color: #fff;
          padding: 8px 10px;
          font-size: 12px;
          outline: none;
          cursor: pointer;
        }
        .ko-select-control:focus {
          border-color: #ffd97d;
        }
        .ko-auth-btn-primary {
          margin-top: 6px;
          background: linear-gradient(180deg, #b8860b 0%, #7b5804 100%);
          border: 1px solid #ffd97d;
          border-radius: 4px;
          color: #fff;
          padding: 11px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          text-shadow: 0 1px 2px #000;
          box-shadow: 0 4px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.3);
          transition: filter 0.2s, transform 0.1s;
        }
        .ko-auth-btn-primary:hover {
          filter: brightness(1.15);
        }
        .ko-auth-btn-primary:active {
          transform: translateY(1px);
        }
        .ko-auth-btn-guest {
          background: transparent;
          border: 1px solid #4a381d;
          color: #a89476;
          border-radius: 4px;
          padding: 8px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: -4px;
        }
        .ko-auth-btn-guest:hover {
          background: rgba(168,148,118,0.1);
          color: #ffd97d;
          border-color: #8c7653;
        }
        .ko-auth-status {
          min-height: 20px;
          font-size: 12px;
          text-align: center;
          font-weight: 600;
          color: #ff6b6b;
          transition: all 0.2s;
        }
        .ko-auth-status.success {
          color: #5cff7a;
        }
      </style>

      <div class="ko-auth-card">
        <div class="ko-auth-header">
          <h1 class="ko-auth-logo">TRWEBKO</h1>
          <div class="ko-auth-subtitle">Clean-Room Server Authoritative MMORPG</div>
        </div>

        <div class="ko-auth-tabs">
          <button type="button" class="ko-auth-tab active" data-tab="login">GİRİŞ YAP</button>
          <button type="button" class="ko-auth-tab" data-tab="register">HESAP OLUŞTUR</button>
        </div>

        <div class="ko-auth-body">
          <div class="ko-form-group">
            <label class="ko-form-label">Kullanıcı Adı</label>
            <input class="ko-input-control" data-f="user" placeholder="Oyuncu adınız (3-16 karakter)" maxlength="16" autocomplete="username" />
          </div>

          <div class="ko-form-group">
            <label class="ko-form-label">Parola</label>
            <input class="ko-input-control" data-f="pass" type="password" placeholder="Parolanız (6+ karakter)" maxlength="64" autocomplete="current-password" />
          </div>

          <div class="ko-select-row" data-wrap="register-fields" style="display: none;">
            <div class="ko-form-group">
              <label class="ko-form-label">Ulus</label>
              <select class="ko-select-control" data-f="nation">
                <option value="${Nation.KARUS}">Karus (Ork Irkı)</option>
                <option value="${Nation.EL_MORAD}">El Morad (İnsan)</option>
              </select>
            </div>
            <div class="ko-form-group">
              <label class="ko-form-label">Sınıf</label>
              <select class="ko-select-control" data-f="class">
                <option value="${CharacterClass.WARRIOR}">Warrior (Savaşçı)</option>
                <option value="${CharacterClass.ROGUE}">Rogue (Okçu/Assasin)</option>
                <option value="${CharacterClass.MAGE}">Mage (Büyücü)</option>
                <option value="${CharacterClass.PRIEST}">Priest (Rahip)</option>
              </select>
            </div>
          </div>

          <div class="ko-auth-status" data-f="status"></div>

          <button type="button" class="ko-auth-btn-primary" data-a="submit">⚔️ OYUNA GİRİŞ YAP</button>
          <button type="button" class="ko-auth-btn-guest" data-a="guest">🛡️ Misafir Olarak Doğrudan Oyna</button>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.statusEl = this.root.querySelector('[data-f="status"]') as HTMLDivElement;
    const tabLogin = this.root.querySelector('[data-tab="login"]') as HTMLButtonElement;
    const tabRegister = this.root.querySelector('[data-tab="register"]') as HTMLButtonElement;
    const regWrap = this.root.querySelector('[data-wrap="register-fields"]') as HTMLDivElement;
    const submitBtn = this.root.querySelector('[data-a="submit"]') as HTMLButtonElement;
    const guestBtn = this.root.querySelector('[data-a="guest"]') as HTMLButtonElement;

    const userInput = this.root.querySelector('[data-f="user"]') as HTMLInputElement;
    const passInput = this.root.querySelector('[data-f="pass"]') as HTMLInputElement;
    const nationSelect = this.root.querySelector('[data-f="nation"]') as HTMLSelectElement;
    const classSelect = this.root.querySelector('[data-f="class"]') as HTMLSelectElement;

    // Sekme Değişimi
    tabLogin.addEventListener("click", () => {
      this.activeTab = "login";
      tabLogin.classList.add("active");
      tabRegister.classList.remove("active");
      regWrap.style.display = "none";
      submitBtn.textContent = "⚔️ OYUNA GİRİŞ YAP";
      this.clearStatus();
    });

    tabRegister.addEventListener("click", () => {
      this.activeTab = "register";
      tabRegister.classList.add("active");
      tabLogin.classList.remove("active");
      regWrap.style.display = "flex";
      submitBtn.textContent = "📜 HESAP OLUŞTUR VE GİRİŞ YAP";
      this.clearStatus();
    });

    // Form Gönderimi
    const doSubmit = () => {
      const user = userInput.value.trim();
      const pass = passInput.value;

      if (user.length < 3) {
        this.showError("Kullanıcı adı en az 3 karakter olmalıdır.");
        return;
      }
      if (pass.length < 6) {
        this.showError("Parola en az 6 karakter olmalıdır.");
        return;
      }

      this.showStatus("Sunucuya bağlanılıyor...", false);

      if (this.activeTab === "login") {
        this.net.sendLogin(user, pass);
      } else {
        const nation = Number(nationSelect.value);
        const charClass = Number(classSelect.value);
        this.net.sendRegister(user, pass, nation, charClass);
      }
      passInput.value = "";
    };

    submitBtn.addEventListener("click", doSubmit);
    guestBtn.addEventListener("click", () => {
      this.hide();
    });

    // Enter Tuşu ile Giriş
    this.root.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        doSubmit();
      } else if (e.key === "Escape") {
        this.hide();
      }
    });

    // Sunucu Yanıtı Dinle
    this.net.onPacket((p) => {
      if (p.type !== "AUTH_RESULT") return;
      if (p.success) {
        this.showStatus(`✅ ${p.message || "Giriş başarılı! Dünyaya aktarılıyor..."}`, true);
        window.setTimeout(() => this.hide(), 600);
      } else {
        this.showError(`❌ ${p.message || "Giriş başarısız!"}`);
      }
    });
  }

  private clearStatus(): void {
    this.statusEl.textContent = "";
    this.statusEl.className = "ko-auth-status";
  }

  private showError(msg: string): void {
    this.statusEl.textContent = msg;
    this.statusEl.className = "ko-auth-status";
  }

  private showStatus(msg: string, success = false): void {
    this.statusEl.textContent = msg;
    this.statusEl.className = `ko-auth-status ${success ? "success" : ""}`;
  }

  public show(): void {
    this.root.classList.remove("hidden");
    const userInput = this.root.querySelector('[data-f="user"]') as HTMLInputElement;
    userInput?.focus();
  }

  public hide(): void {
    this.root.classList.add("hidden");
  }
}
