import { Commodity, COMMODITIES } from './Commodities';

export interface MarketEntry {
  commodity: Commodity;
  stock: number; // Units available for sale
  demand: number; // Units wanted
  price: number; // Current unit price
}

// Simple seeded PRNG
function createRNG(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class StationMarket {
  private entries = new Map<string, MarketEntry>();

  constructor(stationId: string, systemId: string) {
    const rng = createRNG(hashString(stationId + systemId));

    // Each system has specializations that affect prices
    // e.g. mining systems have cheap ore, agri systems have cheap food
    const specializations = this.generateSpecializations(rng);

    for (const commodity of COMMODITIES) {
      const isProduced = specializations.produced.includes(commodity.id);
      const isDemanded = specializations.demanded.includes(commodity.id);

      let stock: number;
      let demand: number;
      let priceMultiplier: number;

      if (isProduced) {
        stock = 200 + Math.floor(rng() * 400);
        demand = 20 + Math.floor(rng() * 50);
        priceMultiplier = 0.5 + rng() * 0.2; // Cheap here
      } else if (isDemanded) {
        stock = 10 + Math.floor(rng() * 40);
        demand = 150 + Math.floor(rng() * 300);
        priceMultiplier = 1.6 + rng() * 0.6; // Expensive here
      } else {
        stock = 50 + Math.floor(rng() * 150);
        demand = 50 + Math.floor(rng() * 150);
        priceMultiplier = 0.9 + rng() * 0.3;
      }

      // Illegal goods are scarcer and pricier everywhere
      if (commodity.illegal) {
        stock = Math.floor(stock * 0.3);
        priceMultiplier *= 1.3;
      }

      const price = Math.round(commodity.basePrice * priceMultiplier);

      this.entries.set(commodity.id, {
        commodity,
        stock,
        demand,
        price,
      });
    }
  }

  private generateSpecializations(rng: () => number): { produced: string[]; demanded: string[] } {
    // Pick 2-3 production specializations and 2-3 demand specializations
    const allIds = COMMODITIES.map((c) => c.id);
    const produced: string[] = [];
    const demanded: string[] = [];

    const numProduced = 2 + Math.floor(rng() * 2);
    const numDemanded = 2 + Math.floor(rng() * 2);

    const shuffled = [...allIds].sort(() => rng() - 0.5);
    for (let i = 0; i < numProduced && i < shuffled.length; i++) {
      produced.push(shuffled[i]);
    }
    for (let i = numProduced; i < numProduced + numDemanded && i < shuffled.length; i++) {
      demanded.push(shuffled[i]);
    }

    return { produced, demanded };
  }

  getEntry(commodityId: string): MarketEntry | undefined {
    return this.entries.get(commodityId);
  }

  getAllEntries(): MarketEntry[] {
    return Array.from(this.entries.values());
  }

  getBuyPrice(commodityId: string): number {
    const entry = this.entries.get(commodityId);
    if (!entry) return Infinity;
    // Price increases as stock depletes
    const stockRatio = entry.stock / 200;
    const scarcityMultiplier = stockRatio < 0.2 ? 1.5 : stockRatio < 0.5 ? 1.2 : 1.0;
    return Math.round(entry.price * scarcityMultiplier);
  }

  getSellPrice(commodityId: string): number {
    const entry = this.entries.get(commodityId);
    if (!entry) return 0;
    // Price decreases as demand is satisfied
    const demandRatio = entry.demand / 200;
    const saturationMultiplier = demandRatio < 0.2 ? 0.5 : demandRatio < 0.5 ? 0.7 : 1.0;
    return Math.round(entry.price * saturationMultiplier * 0.85); // Station takes a cut
  }

  buy(commodityId: string, quantity: number): { success: boolean; totalCost: number; actualQuantity: number } {
    const entry = this.entries.get(commodityId);
    if (!entry) return { success: false, totalCost: 0, actualQuantity: 0 };

    const actualQuantity = Math.min(quantity, entry.stock);
    if (actualQuantity <= 0) return { success: false, totalCost: 0, actualQuantity: 0 };

    const unitPrice = this.getBuyPrice(commodityId);
    const totalCost = unitPrice * actualQuantity;

    entry.stock -= actualQuantity;
    entry.demand += Math.floor(actualQuantity * 0.3); // Buying creates some demand
    // Price drifts up as stock depletes
    entry.price = Math.round(entry.price * (1 + actualQuantity / 1000));

    return { success: true, totalCost, actualQuantity };
  }

  sell(commodityId: string, quantity: number): { success: boolean; totalRevenue: number; actualQuantity: number } {
    const entry = this.entries.get(commodityId);
    if (!entry) return { success: false, totalRevenue: 0, actualQuantity: 0 };

    const actualQuantity = Math.min(quantity, entry.demand + 100); // Stations always buy some
    if (actualQuantity <= 0) return { success: false, totalRevenue: 0, actualQuantity: 0 };

    const unitPrice = this.getSellPrice(commodityId);
    const totalRevenue = unitPrice * actualQuantity;

    entry.stock += actualQuantity;
    entry.demand = Math.max(0, entry.demand - actualQuantity);
    // Price drifts down as supply increases
    entry.price = Math.round(entry.price * (1 - actualQuantity / 2000));

    return { success: true, totalRevenue, actualQuantity };
  }
}
