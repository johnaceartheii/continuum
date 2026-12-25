import { StationMarket, MarketEntry } from '../economy/Market';
import { Trader } from '../economy/Trader';
import { COMMODITIES, CommodityCategory } from '../economy/Commodities';

export interface StationUICallbacks {
  onUndock: () => void;
  onTrade: (message: string) => void;
}

export class StationUI {
  private container: HTMLElement;
  private market: StationMarket | null = null;
  private trader: Trader;
  private callbacks: StationUICallbacks;
  private selectedCategory: CommodityCategory | 'all' = 'all';

  // DOM elements
  private creditsEl!: HTMLElement;
  private cargoEl!: HTMLElement;
  private marketListEl!: HTMLElement;
  private cargoListEl!: HTMLElement;
  private messageEl!: HTMLElement;

  constructor(trader: Trader, callbacks: StationUICallbacks) {
    this.trader = trader;
    this.callbacks = callbacks;
    this.container = document.getElementById('station-ui')!;
    this.createDOM();
  }

  private createDOM(): void {
    this.container.innerHTML = `
      <div id="station-panel">
        <div id="station-header">
          <div id="station-title">STATION</div>
          <div id="station-subtitle"></div>
          <button id="undock-btn">Undock (U)</button>
        </div>
        <div id="station-wallet">
          <span class="wallet-label">Credits:</span>
          <span id="credits-value">0</span>
          <span class="wallet-label" style="margin-left:24px">Cargo:</span>
          <span id="cargo-value">0/100</span>
        </div>
        <div id="station-message"></div>
        <div id="station-tabs">
          <button class="tab-btn active" data-category="all">All Goods</button>
          <button class="tab-btn" data-category="raw">Raw</button>
          <button class="tab-btn" data-category="industrial">Industrial</button>
          <button class="tab-btn" data-category="food">Food</button>
          <button class="tab-btn" data-category="medicine">Medicine</button>
          <button class="tab-btn" data-category="luxury">Luxury</button>
          <button class="tab-btn" data-category="technology">Tech</button>
          <button class="tab-btn" data-category="contraband">Contraband</button>
        </div>
        <div id="station-content">
          <div id="market-section">
            <div class="section-title">MARKET — Buy</div>
            <div id="market-list"></div>
          </div>
          <div id="cargo-section">
            <div class="section-title">CARGO HOLD — Sell</div>
            <div id="cargo-list"></div>
          </div>
        </div>
      </div>
    `;

    // Cache elements
    this.creditsEl = document.getElementById('credits-value')!;
    this.cargoEl = document.getElementById('cargo-value')!;
    this.marketListEl = document.getElementById('market-list')!;
    this.cargoListEl = document.getElementById('cargo-list')!;
    this.messageEl = document.getElementById('station-message')!;

    // Wire up events
    document.getElementById('undock-btn')!.addEventListener('click', () => {
      this.callbacks.onUndock();
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedCategory = btn.getAttribute('data-category') as CommodityCategory | 'all';
        this.refreshMarketList();
      });
    });
  }

  show(market: StationMarket, stationName: string, systemName: string): void {
    this.market = market;
    document.getElementById('station-title')!.textContent = stationName.toUpperCase();
    document.getElementById('station-subtitle')!.textContent = `${systemName} · ${market.getAllEntries().length} commodities`;
    this.container.classList.add('active');
    this.refreshAll();
  }

  hide(): void {
    this.hideMiningTutorial();
    this.container.classList.remove('active');
    this.market = null;
  }

  isVisible(): boolean {
    return this.container.classList.contains('active');
  }

  // === Mining tutorial overlay ===
  showMiningTutorial(): void {
    this.hideMiningTutorial();

    const overlay = document.createElement('div');
    overlay.id = 'mining-tutorial-overlay';
    overlay.innerHTML = `
      <div id="mining-tutorial-card">
        <div id="mining-tutorial-title">⛏ Miners deliver!</div>
        <div id="mining-tutorial-body">
          You've mined ore into your cargo hold. <strong>Sell it in the highlighted panel on the right</strong> to earn credits.<br><br>
          <span style="opacity:0.7">Tip: prices vary by station. Mine in one system, FTL to a system
          that <em>demands</em> your ore, and sell high for bigger profits.</span>
        </div>
        <button id="mining-tutorial-dismiss">Got it</button>
      </div>
    `;
    this.container.appendChild(overlay);

    // Highlight the cargo section
    const cargoSection = document.getElementById('cargo-section');
    if (cargoSection) cargoSection.classList.add('tutorial-highlight');

    document.getElementById('mining-tutorial-dismiss')!.addEventListener('click', () => {
      this.hideMiningTutorial();
    });
  }

  hideMiningTutorial(): void {
    const overlay = document.getElementById('mining-tutorial-overlay');
    if (overlay) overlay.remove();
    const cargoSection = document.getElementById('cargo-section');
    if (cargoSection) cargoSection.classList.remove('tutorial-highlight');
  }

  private refreshAll(): void {
    this.refreshWallet();
    this.refreshMarketList();
    this.refreshCargoList();
  }

  private refreshWallet(): void {
    this.creditsEl.textContent = this.trader.getCredits().toLocaleString();
    const cargo = this.trader.getCargo();
    this.cargoEl.textContent = `${cargo.getUsedCapacity()}/${cargo.getCapacity()}`;
  }

  private refreshMarketList(): void {
    if (!this.market) return;
    this.marketListEl.innerHTML = '';

    const entries = this.market.getAllEntries().filter((e) => {
      if (this.selectedCategory === 'all') return true;
      return e.commodity.category === this.selectedCategory;
    });

    for (const entry of entries) {
      const row = this.createMarketRow(entry);
      this.marketListEl.appendChild(row);
    }
  }

  private createMarketRow(entry: MarketEntry): HTMLElement {
    const row = document.createElement('div');
    row.className = 'market-row';

    const buyPrice = this.market!.getBuyPrice(entry.commodity.id);
    const canAfford = this.trader.getCredits() >= buyPrice;
    const hasSpace = this.trader.getCargo().canFit(entry.commodity, 1);
    const disabled = !canAfford || !hasSpace || entry.stock <= 0;

    const illegalTag = entry.commodity.illegal ? '<span class="illegal-tag">ILLEGAL</span>' : '';

    row.innerHTML = `
      <div class="commodity-info">
        <span class="commodity-name">${entry.commodity.name}</span>
        ${illegalTag}
        <span class="commodity-stock">Stock: ${entry.stock}</span>
      </div>
      <div class="commodity-price">${buyPrice} cr</div>
      <div class="trade-controls">
        <button class="trade-btn buy-btn" data-qty="1" ${disabled ? 'disabled' : ''}>Buy 1</button>
        <button class="trade-btn buy-btn" data-qty="10" ${disabled ? 'disabled' : ''}>Buy 10</button>
      </div>
    `;

    row.querySelectorAll('.buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qty = parseInt(btn.getAttribute('data-qty')!, 10);
        const result = this.trader.buyFromMarket(this.market!, entry.commodity, qty);
        this.showMessage(result.message, result.success);
        this.refreshAll();
        this.callbacks.onTrade(result.message);
      });
    });

    return row;
  }

  private refreshCargoList(): void {
    this.cargoListEl.innerHTML = '';

    const items = this.trader.getCargo().getAllItems();
    if (items.length === 0) {
      this.cargoListEl.innerHTML = '<div class="empty-cargo">Cargo hold empty</div>';
      return;
    }

    for (const item of items) {
      const row = this.createCargoRow(item.commodity, item.quantity);
      this.cargoListEl.appendChild(row);
    }
  }

  private createCargoRow(commodity: (typeof COMMODITIES)[number], quantity: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'market-row cargo-row';

    const sellPrice = this.market ? this.market.getSellPrice(commodity.id) : 0;

    row.innerHTML = `
      <div class="commodity-info">
        <span class="commodity-name">${commodity.name}</span>
        <span class="commodity-stock">Qty: ${quantity}</span>
      </div>
      <div class="commodity-price">${sellPrice} cr</div>
      <div class="trade-controls">
        <button class="trade-btn sell-btn" data-qty="1">Sell 1</button>
        <button class="trade-btn sell-btn" data-qty="all">Sell All</button>
      </div>
    `;

    row.querySelectorAll('.sell-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.market) return;
        const qtyAttr = btn.getAttribute('data-qty')!;
        const qty = qtyAttr === 'all' ? quantity : parseInt(qtyAttr, 10);
        const result = this.trader.sellToMarket(this.market, commodity, qty);
        this.showMessage(result.message, result.success);
        this.refreshAll();
        this.callbacks.onTrade(result.message);
      });
    });

    return row;
  }

  private showMessage(text: string, success: boolean): void {
    this.messageEl.textContent = text;
    this.messageEl.className = success ? 'success' : 'error';
    setTimeout(() => {
      this.messageEl.textContent = '';
      this.messageEl.className = '';
    }, 3000);
  }
}
