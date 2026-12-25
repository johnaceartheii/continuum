export class HUD {
  private systemEl: HTMLElement;
  private velocityEl: HTMLElement;
  private hullEl: HTMLElement;
  private shieldEl: HTMLElement;
  private ftlEl: HTMLElement;
  private creditsEl: HTMLElement;
  private messageEl: HTMLElement;
  private messageTimeout: number | null = null;

  constructor() {
    this.systemEl = document.getElementById('hud-system')!;
    this.velocityEl = document.getElementById('hud-velocity')!;
    this.hullEl = document.getElementById('hud-hull')!;
    this.shieldEl = document.getElementById('hud-shield')!;
    this.ftlEl = document.getElementById('hud-ftl')!;
    this.creditsEl = document.getElementById('hud-credits')!;
    this.messageEl = document.getElementById('hud-center')!;
  }

  setSystem(name: string): void {
    this.systemEl.textContent = name;
  }

  setVelocity(speed: number): void {
    this.velocityEl.textContent = `${Math.round(speed)} m/s`;
  }

  setCredits(credits: number): void {
    this.creditsEl.textContent = `${credits.toLocaleString()} cr`;
  }

  setHull(value: number): void {
    this.hullEl.textContent = `${Math.round(value)}%`;
    this.hullEl.style.color = value > 50 ? '#4af' : value > 25 ? '#fd4' : '#f44';
  }

  setShield(value: number): void {
    this.shieldEl.textContent = `${Math.round(value)}%`;
    this.shieldEl.style.color = value > 50 ? '#4af' : value > 25 ? '#fd4' : '#f44';
  }

  setFTL(status: 'READY' | 'CHARGING' | 'JUMP' | 'COOLDOWN', progress = 0): void {
    this.ftlEl.textContent = status;
    if (status === 'CHARGING') {
      this.ftlEl.textContent = `CHARGING ${Math.round(progress * 100)}%`;
      this.ftlEl.style.color = '#fd4';
    } else if (status === 'JUMP') {
      this.ftlEl.textContent = '⟫ JUMP ⟪';
      this.ftlEl.style.color = '#4f8';
    } else if (status === 'COOLDOWN') {
      this.ftlEl.textContent = `COOLDOWN ${Math.round(progress * 100)}%`;
      this.ftlEl.style.color = '#f84';
    } else {
      this.ftlEl.style.color = '#4af';
    }
  }

  showMessage(text: string, durationMs = 3000): void {
    this.messageEl.textContent = text;
    this.messageEl.style.display = 'block';
    if (this.messageTimeout) {
      clearTimeout(this.messageTimeout);
    }
    this.messageTimeout = window.setTimeout(() => {
      this.messageEl.style.display = 'none';
    }, durationMs);
  }

  hideMessage(): void {
    this.messageEl.style.display = 'none';
  }
}
