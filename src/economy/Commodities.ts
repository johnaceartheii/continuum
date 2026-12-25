export interface Commodity {
  id: string;
  name: string;
  basePrice: number;
  category: CommodityCategory;
  volume: number; // Cargo space per unit
  illegal: boolean;
}

export enum CommodityCategory {
  Raw = 'raw',
  Industrial = 'industrial',
  Food = 'food',
  Medicine = 'medicine',
  Luxury = 'luxury',
  Technology = 'technology',
  Contraband = 'contraband',
}

export const COMMODITIES: Commodity[] = [
  // Raw resources
  { id: 'ice', name: 'Water Ice', basePrice: 20, category: CommodityCategory.Raw, volume: 1, illegal: false },
  { id: 'silicates', name: 'Silicates', basePrice: 35, category: CommodityCategory.Raw, volume: 1, illegal: false },
  { id: 'ferrite', name: 'Ferrite Dust', basePrice: 50, category: CommodityCategory.Raw, volume: 1, illegal: false },
  { id: 'iridium', name: 'Iridium Ore', basePrice: 180, category: CommodityCategory.Raw, volume: 1, illegal: false },
  { id: 'platinum', name: 'Platinum', basePrice: 320, category: CommodityCategory.Raw, volume: 1, illegal: false },
  { id: 'exotic_matter', name: 'Exotic Matter', basePrice: 850, category: CommodityCategory.Raw, volume: 2, illegal: false },

  // Industrial
  { id: 'steel', name: 'Steel Alloys', basePrice: 120, category: CommodityCategory.Industrial, volume: 1, illegal: false },
  { id: 'concrete', name: 'Hab Concrete', basePrice: 60, category: CommodityCategory.Industrial, volume: 1, illegal: false },
  { id: 'fuels', name: 'Refined Fuels', basePrice: 90, category: CommodityCategory.Industrial, volume: 1, illegal: false },
  { id: 'components', name: 'Machine Components', basePrice: 240, category: CommodityCategory.Industrial, volume: 1, illegal: false },

  // Food
  { id: 'protein', name: 'Protein Paste', basePrice: 45, category: CommodityCategory.Food, volume: 1, illegal: false },
  { id: 'produce', name: 'Hydroponic Produce', basePrice: 70, category: CommodityCategory.Food, volume: 1, illegal: false },
  { id: 'liquor', name: 'Imported Liquor', basePrice: 150, category: CommodityCategory.Food, volume: 1, illegal: false },

  // Medicine
  { id: 'medicine', name: 'Medical Supplies', basePrice: 200, category: CommodityCategory.Medicine, volume: 1, illegal: false },
  { id: 'nanites', name: 'Nanite Swarm', basePrice: 450, category: CommodityCategory.Medicine, volume: 1, illegal: false },

  // Luxury
  { id: 'jewelry', name: 'Exotic Jewelry', basePrice: 600, category: CommodityCategory.Luxury, volume: 1, illegal: false },
  { id: 'art', name: 'Ancient Art', basePrice: 900, category: CommodityCategory.Luxury, volume: 2, illegal: false },

  // Technology
  { id: 'electronics', name: 'Electronics', basePrice: 300, category: CommodityCategory.Technology, volume: 1, illegal: false },
  { id: 'ai_core', name: 'AI Core', basePrice: 1200, category: CommodityCategory.Technology, volume: 2, illegal: false },

  // Contraband
  { id: 'narcotics', name: 'Narcotics', basePrice: 500, category: CommodityCategory.Contraband, volume: 1, illegal: true },
  { id: 'weapons', name: 'Unregistered Weapons', basePrice: 700, category: CommodityCategory.Contraband, volume: 1, illegal: true },
];

export function getCommodity(id: string): Commodity | undefined {
  return COMMODITIES.find((c) => c.id === id);
}
