import { Commodity, getCommodity } from './Commodities';

export interface CargoItem {
  commodity: Commodity;
  quantity: number;
}

export class CargoHold {
  private items = new Map<string, number>();
  private capacity: number;

  constructor(capacity = 100) {
    this.capacity = capacity;
  }

  getUsedCapacity(): number {
    let used = 0;
    for (const [id, qty] of this.items) {
      const commodity = getCommodity(id);
      if (commodity) used += commodity.volume * qty;
    }
    return used;
  }

  getFreeCapacity(): number {
    return this.capacity - this.getUsedCapacity();
  }

  getCapacity(): number {
    return this.capacity;
  }

  canFit(commodity: Commodity, quantity: number): boolean {
    return this.getFreeCapacity() >= commodity.volume * quantity;
  }

  add(commodity: Commodity, quantity: number): number {
    const maxFit = Math.floor(this.getFreeCapacity() / commodity.volume);
    const actual = Math.min(quantity, maxFit);
    if (actual <= 0) return 0;
    this.items.set(commodity.id, (this.items.get(commodity.id) ?? 0) + actual);
    return actual;
  }

  remove(commodityId: string, quantity: number): number {
    const current = this.items.get(commodityId) ?? 0;
    const actual = Math.min(quantity, current);
    if (actual <= 0) return 0;
    const remaining = current - actual;
    if (remaining <= 0) {
      this.items.delete(commodityId);
    } else {
      this.items.set(commodityId, remaining);
    }
    return actual;
  }

  getQuantity(commodityId: string): number {
    return this.items.get(commodityId) ?? 0;
  }

  getAllItems(): CargoItem[] {
    const result: CargoItem[] = [];
    for (const [id, qty] of this.items) {
      const commodity = getCommodity(id);
      if (commodity && qty > 0) {
        result.push({ commodity, quantity: qty });
      }
    }
    return result;
  }

  isEmpty(): boolean {
    return this.items.size === 0;
  }

  clear(): void {
    this.items.clear();
  }

  serialize(): Record<string, number> {
    return Object.fromEntries(this.items);
  }

  deserialize(data: Record<string, number>): void {
    this.items.clear();
    for (const [id, qty] of Object.entries(data)) {
      if (getCommodity(id) && qty > 0) {
        this.items.set(id, qty);
      }
    }
  }
}
