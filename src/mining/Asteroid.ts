import * as THREE from 'three';
import { getCommodity, Commodity } from '../economy/Commodities';
import { makeRockTexture } from '../render/ProceduralTextures';

let sharedRockTexture: THREE.CanvasTexture | null = null;
function getRockTexture(): THREE.CanvasTexture {
  if (!sharedRockTexture) {
    sharedRockTexture = makeRockTexture(7);
    sharedRockTexture.repeat.set(2, 2);
  }
  return sharedRockTexture;
}

export interface OreType {
  commodityId: string;
  name: string;
  color: number;
  rarity: number; // 0-1, affects spawn frequency
  yieldPerAsteroid: [number, number]; // min-max units
}

export const ORE_TYPES: OreType[] = [
  { commodityId: 'ice', name: 'Water Ice', color: 0xaaddff, rarity: 0.30, yieldPerAsteroid: [40, 120] },
  { commodityId: 'silicates', name: 'Silicates', color: 0xccaa88, rarity: 0.25, yieldPerAsteroid: [30, 90] },
  { commodityId: 'ferrite', name: 'Ferrite Dust', color: 0x998877, rarity: 0.20, yieldPerAsteroid: [20, 60] },
  { commodityId: 'iridium', name: 'Iridium Ore', color: 0xffdd66, rarity: 0.12, yieldPerAsteroid: [10, 30] },
  { commodityId: 'platinum', name: 'Platinum', color: 0xeeeedd, rarity: 0.08, yieldPerAsteroid: [5, 15] },
  { commodityId: 'exotic_matter', name: 'Exotic Matter', color: 0xcc66ff, rarity: 0.05, yieldPerAsteroid: [2, 8] },
];

export class Asteroid {
  readonly id: string;
  readonly mesh: THREE.Mesh;
  readonly oreType: OreType;
  readonly commodity: Commodity;
  remainingYield: number;
  readonly maxYield: number;
  readonly radius: number;
  private spinAxis: THREE.Vector3;
  private spinSpeed: number;

  constructor(id: string, position: THREE.Vector3, radius: number, oreType: OreType, rng: () => number) {
    this.id = id;
    this.oreType = oreType;
    this.commodity = getCommodity(oreType.commodityId)!;
    this.radius = radius;
    this.maxYield = Math.floor(
      oreType.yieldPerAsteroid[0] +
      rng() * (oreType.yieldPerAsteroid[1] - oreType.yieldPerAsteroid[0]),
    );
    this.remainingYield = this.maxYield;

    // Irregular rock geometry
    const geometry = new THREE.IcosahedronGeometry(radius, 1);
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const noise = 0.7 + rng() * 0.6;
      positions.setXYZ(
        i,
        positions.getX(i) * noise,
        positions.getY(i) * noise,
        positions.getZ(i) * noise,
      );
    }
    geometry.computeVertexNormals();

    // Color tinted by ore type
    const baseColor = new THREE.Color(0x555555);
    const oreColor = new THREE.Color(oreType.color);
    baseColor.lerp(oreColor, 0.35);

    const material = new THREE.MeshStandardMaterial({
      color: baseColor,
      map: getRockTexture(),
      roughness: 0.95,
      metalness: 0.2,
      flatShading: true,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(position);

    // Random spin
    this.spinAxis = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    this.spinSpeed = 0.1 + rng() * 0.3;
  }

  update(deltaTime: number): void {
    this.mesh.rotateOnAxis(this.spinAxis, this.spinSpeed * deltaTime);
  }

  // Extract up to `amount` units of ore. Returns actual amount extracted.
  extract(amount: number): number {
    const actual = Math.min(amount, this.remainingYield);
    this.remainingYield -= actual;
    return actual;
  }

  isDepleted(): boolean {
    return this.remainingYield <= 0;
  }

  getYieldRatio(): number {
    return this.remainingYield / this.maxYield;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

export function pickOreType(rng: () => number): OreType {
  const roll = rng();
  let cumulative = 0;
  for (const ore of ORE_TYPES) {
    cumulative += ore.rarity;
    if (roll <= cumulative) return ore;
  }
  return ORE_TYPES[0]; // Fallback: ice
}
