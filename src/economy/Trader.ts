import { CargoHold } from './Cargo';
import { StationMarket } from './Market';
import { Commodity } from './Commodities';

export interface TradeResult {
  success: boolean;
  message: string;
  quantity: number;
  totalCredits: number;
}

export class Trader {
  private credits: number;
  private cargo: CargoHold;

  constructor(startingCredits = 1000, cargoCapacity = 100) {
    this.credits = startingCredits;
    this.cargo = new CargoHold(cargoCapacity);
  }

  getCredits(): number {
    return this.credits;
  }

  setCredits(amount: number): void {
    this.credits = Math.max(0, amount);
  }

  addCredits(amount: number): void {
    this.credits += amount;
  }

  spendCredits(amount: number): boolean {
    if (this.credits < amount) return false;
    this.credits -= amount;
    return true;
  }

  getCargo(): CargoHold {
    return this.cargo;
  }

  buyFromMarket(market: StationMarket, commodity: Commodity, quantity: number): TradeResult {
    const unitPrice = market.getBuyPrice(commodity.id);
    const maxAffordable = Math.floor(this.credits / unitPrice);
    const maxByCargo = Math.floor(this.cargo.getFreeCapacity() / commodity.volume);
    const actualQuantity = Math.min(quantity, maxAffordable, maxByCargo);

    if (actualQuantity <= 0) {
      let reason = 'Insufficient credits';
      if (maxAffordable <= 0 && this.credits < unitPrice) reason = 'Not enough credits';
      else if (maxByCargo <= 0) reason = 'Cargo hold full';
      return { success: false, message: reason, quantity: 0, totalCredits: 0 };
    }

    const result = market.buy(commodity.id, actualQuantity);
    if (!result.success) {
      return { success: false, message: 'Market transaction failed', quantity: 0, totalCredits: 0 };
    }

    const addedToCargo = this.cargo.add(commodity, result.actualQuantity);
    if (addedToCargo < result.actualQuantity) {
      // Return excess to market
      market.sell(commodity.id, result.actualQuantity - addedToCargo);
    }

    this.spendCredits(result.totalCost);

    return {
      success: true,
      message: `Bought ${addedToCargo}× ${commodity.name} for ${result.totalCost} cr`,
      quantity: addedToCargo,
      totalCredits: result.totalCost,
    };
  }

  sellToMarket(market: StationMarket, commodity: Commodity, quantity: number): TradeResult {
    const inCargo = this.cargo.getQuantity(commodity.id);
    const actualQuantity = Math.min(quantity, inCargo);

    if (actualQuantity <= 0) {
      return { success: false, message: `No ${commodity.name} in cargo`, quantity: 0, totalCredits: 0 };
    }

    const removed = this.cargo.remove(commodity.id, actualQuantity);
    const result = market.sell(commodity.id, removed);

    if (!result.success) {
      // Return items to cargo
      this.cargo.add(commodity, removed);
      return { success: false, message: 'Market transaction failed', quantity: 0, totalCredits: 0 };
    }

    this.addCredits(result.totalRevenue);

    return {
      success: true,
      message: `Sold ${result.actualQuantity}× ${commodity.name} for ${result.totalRevenue} cr`,
      quantity: result.actualQuantity,
      totalCredits: result.totalRevenue,
    };
  }

  serialize(): { credits: number; cargo: Record<string, number> } {
    return {
      credits: this.credits,
      cargo: this.cargo.serialize(),
    };
  }

  deserialize(data: { credits: number; cargo: Record<string, number> }): void {
    this.credits = data.credits;
    this.cargo.deserialize(data.cargo);
  }
}
