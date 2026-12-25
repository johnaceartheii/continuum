export interface StarSystem {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  starClass: StarClass;
  bodies: CelestialBodyData[];
  neighbors: string[];
  discovered: boolean;
  hasStation: boolean;
  station?: StationData;
  hasAnomaly: boolean;
}

export interface StationData {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  type: StationType;
  radius: number;
}

export interface CelestialBodyData {
  id: string;
  name: string;
  type: BodyType;
  orbitRadius: number;
  orbitPeriod: number;
  orbitInclination: number;
  orbitPhase: number;
  radius: number;
  biome?: Biome;
  hasLandableSurface: boolean;
}

export enum StarClass {
  O = 'O', B = 'B', A = 'A', F = 'F', G = 'G', K = 'K', M = 'M',
}

export enum BodyType {
  Star = 'star',
  Rocky = 'rocky',
  Ocean = 'ocean',
  Desert = 'desert',
  Tundra = 'tundra',
  GasGiant = 'gas_giant',
  Ice = 'ice',
  Moon = 'moon',
}

export enum Biome {
  Barren = 'barren',
  Desert = 'desert',
  Ocean = 'ocean',
  Tundra = 'tundra',
  Tropical = 'tropical',
  Volcanic = 'volcanic',
  Toxic = 'toxic',
}

export enum StationType {
  TradePort = 'trade_port',
  MiningOutpost = 'mining_outpost',
  ResearchLab = 'research_lab',
  FreePort = 'free_port',
}

const SYSTEM_NAME_PREFIXES = [
  'Tern', 'Kepler', 'Vega', 'Rigel', 'Sirius', 'Altair', 'Deneb', 'Antares',
  'Betelgeuse', 'Pollux', 'Castor', 'Arcturus', 'Capella', 'Aldebaran',
  'Spica', 'Regulus', 'Fomalhaut', 'Bellatrix', 'Mintaka', 'Alnilam',
  'Alnitak', 'Saiph', 'Bell', 'Navi', 'Sadr', 'Gienah', 'Algol', 'Mizar',
  'Alioth', 'Dubhe', 'Merak', 'Phecda', 'Megrez', 'Alioth', 'Alkaid',
];

const SYSTEM_NAME_SUFFIXES = [
  'Reach', 'Drift', 'Expanse', 'Verge', 'Deep', 'Hollow', 'Rift', 'Gate',
  'Crossing', 'Reach', 'Void', 'Song', 'Echo', 'Shard', 'Spire', 'Cradle',
];

const STATION_NAME_PREFIXES = [
  'Port', 'Station', 'Docks', 'Terminal', 'Exchange', 'Depot', 'Hub', 'Bay',
  'Yard', 'Anchor', 'Harbor', 'Marina',
];

const STATION_NAME_SUFFIXES = [
  'Alpha', 'Beta', 'Prime', 'Central', 'Main', 'Outer', 'Inner', 'Free',
  'Independent', 'Consortium', 'Guild', 'Union',
];

const STAR_CLASS_COLORS: Record<StarClass, string> = {
  O: '#9bb0ff', B: '#aabfff', A: '#cad7ff', F: '#f8f7ff',
  G: '#fff4ea', K: '#ffd2a1', M: '#ffcc6f',
};

const STAR_CLASS_TEMPERATURE: Record<StarClass, [number, number]> = {
  O: [30000, 60000], B: [10000, 30000], A: [7500, 10000], F: [6000, 7500],
  G: [5200, 6000], K: [3700, 5200], M: [2400, 3700],
};

// Simple seeded PRNG (mulberry32)
function createRNG(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class GalaxyGraph {
  private systems = new Map<string, StarSystem>();
  private rng: () => number;

  constructor(seed = 42) {
    this.rng = createRNG(seed);
    this.generateGalaxy();
  }

  private generateGalaxy(): void {
    const systemCount = 120; // Manageable for prototype; GDD says 2000-5000
    const galaxyRadius = 500;

    // Generate system positions in a spiral galaxy shape
    const positions: { x: number; y: number; z: number }[] = [];
    const arms = 4;
    const systemsPerArm = Math.floor(systemCount / arms);

    for (let arm = 0; arm < arms; arm++) {
      const armAngle = (arm / arms) * Math.PI * 2;
      for (let i = 0; i < systemsPerArm; i++) {
        const t = i / systemsPerArm;
        const radius = t * galaxyRadius;
        const angle = armAngle + t * Math.PI * 2 * 1.5; // Spiral twist
        const spread = (this.rng() - 0.5) * 40 * (1 - t * 0.5);
        positions.push({
          x: Math.cos(angle) * radius + spread,
          y: (this.rng() - 0.5) * 30 * (1 - t), // Thin disk
          z: Math.sin(angle) * radius + spread,
        });
      }
    }

    // Create systems
    for (let i = 0; i < positions.length; i++) {
      const id = `sys-${i}`;
      const pos = positions[i];
      const starClass = this.randomStarClass();
      const name = this.generateSystemName();

      const hasStation = i === 0 || this.rng() > 0.4;
      const station: StationData | undefined = hasStation
        ? {
            id: `${id}-station`,
            name: `${name} ${this.generateStationName()}`,
            position: {
              x: (this.rng() - 0.5) * 400,
              y: (this.rng() - 0.5) * 100,
              z: (this.rng() - 0.5) * 400,
            },
            type: this.randomStationType(),
            radius: 30 + this.rng() * 20,
          }
        : undefined;

      const system: StarSystem = {
        id,
        name,
        position: pos,
        starClass,
        bodies: this.generateBodies(id, starClass),
        neighbors: [],
        discovered: i === 0, // Starting system is discovered
        hasStation,
        station,
        hasAnomaly: this.rng() > 0.7,
      };

      this.systems.set(id, system);
    }

    // Connect neighbors (closest systems within range)
    const connectDistance = 80;
    const ids = Array.from(this.systems.keys());
    for (const id of ids) {
      const sys = this.systems.get(id)!;
      const distances: { id: string; dist: number }[] = [];
      for (const otherId of ids) {
        if (otherId === id) continue;
        const other = this.systems.get(otherId)!;
        const dx = sys.position.x - other.position.x;
        const dy = sys.position.y - other.position.y;
        const dz = sys.position.z - other.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < connectDistance) {
          distances.push({ id: otherId, dist });
        }
      }
      distances.sort((a, b) => a.dist - b.dist);
      // Connect to 3-6 nearest neighbors
      const numConnections = Math.min(3 + Math.floor(this.rng() * 4), distances.length);
      for (let i = 0; i < numConnections; i++) {
        sys.neighbors.push(distances[i].id);
        // Bidirectional
        const neighbor = this.systems.get(distances[i].id)!;
        if (!neighbor.neighbors.includes(id)) {
          neighbor.neighbors.push(id);
        }
      }
    }
  }

  private randomStarClass(): StarClass {
    const roll = this.rng();
    if (roll < 0.08) return StarClass.O;
    if (roll < 0.20) return StarClass.B;
    if (roll < 0.35) return StarClass.A;
    if (roll < 0.55) return StarClass.F;
    if (roll < 0.75) return StarClass.G;
    if (roll < 0.90) return StarClass.K;
    return StarClass.M;
  }

  private generateSystemName(): string {
    const prefix = SYSTEM_NAME_PREFIXES[Math.floor(this.rng() * SYSTEM_NAME_PREFIXES.length)];
    const suffix = SYSTEM_NAME_SUFFIXES[Math.floor(this.rng() * SYSTEM_NAME_SUFFIXES.length)];
    const num = Math.floor(this.rng() * 100);
    return `${prefix} ${suffix} ${num}`;
  }

  private generateStationName(): string {
    const prefix = STATION_NAME_PREFIXES[Math.floor(this.rng() * STATION_NAME_PREFIXES.length)];
    const suffix = STATION_NAME_SUFFIXES[Math.floor(this.rng() * STATION_NAME_SUFFIXES.length)];
    return `${prefix} ${suffix}`;
  }

  private randomStationType(): StationType {
    const roll = this.rng();
    if (roll < 0.4) return StationType.TradePort;
    if (roll < 0.6) return StationType.MiningOutpost;
    if (roll < 0.8) return StationType.ResearchLab;
    return StationType.FreePort;
  }

  private generateBodies(systemId: string, starClass: StarClass): CelestialBodyData[] {
    const rng = createRNG(hashString(systemId));
    const bodies: CelestialBodyData[] = [];
    const bodyCount = 3 + Math.floor(rng() * 7); // 3-9 bodies per GDD

    // The star itself
    const [tempMin, tempMax] = STAR_CLASS_TEMPERATURE[starClass];
    bodies.push({
      id: `${systemId}-star`,
      name: `${this.generateSystemName()} Primary`,
      type: BodyType.Star,
      orbitRadius: 0,
      orbitPeriod: 0,
      orbitInclination: 0,
      orbitPhase: 0,
      radius: 50 + rng() * 100,
      hasLandableSurface: false,
    });

    let currentOrbit = 200;
    for (let i = 0; i < bodyCount; i++) {
      currentOrbit += 150 + rng() * 300;
      const typeRoll = rng();
      let type: BodyType;
      let radius: number;
      let hasLandable = true;

      if (typeRoll < 0.15) {
        type = BodyType.GasGiant;
        radius = 80 + rng() * 120;
        hasLandable = false; // Aerostat stations only
      } else if (typeRoll < 0.25) {
        type = BodyType.Ice;
        radius = 20 + rng() * 40;
      } else if (typeRoll < 0.40) {
        type = BodyType.Ocean;
        radius = 30 + rng() * 50;
      } else if (typeRoll < 0.55) {
        type = BodyType.Desert;
        radius = 25 + rng() * 45;
      } else if (typeRoll < 0.70) {
        type = BodyType.Tundra;
        radius = 25 + rng() * 45;
      } else if (typeRoll < 0.85) {
        type = BodyType.Rocky;
        radius = 15 + rng() * 35;
      } else {
        type = BodyType.Moon;
        radius = 10 + rng() * 20;
      }

      let biome: Biome | undefined;
      if (hasLandable) {
        const temp = tempMin + rng() * (tempMax - tempMin);
        const distanceFactor = currentOrbit / 2000;
        const effectiveTemp = temp * (1 - distanceFactor * 0.5);
        if (type === BodyType.Ocean) biome = Biome.Ocean;
        else if (type === BodyType.Desert) biome = Biome.Desert;
        else if (type === BodyType.Tundra || type === BodyType.Ice) biome = Biome.Tundra;
        else if (effectiveTemp > 5000) biome = Biome.Volcanic;
        else if (effectiveTemp > 4000) biome = Biome.Tropical;
        else if (effectiveTemp > 3000) biome = Biome.Barren;
        else biome = Biome.Toxic;
      }

      bodies.push({
        id: `${systemId}-body-${i}`,
        name: `${this.generateSystemName()} ${String.fromCharCode(65 + i)}`,
        type,
        orbitRadius: currentOrbit,
        orbitPeriod: Math.pow(currentOrbit / 100, 1.5) * 3600, // Keplerian-ish
        orbitInclination: (rng() - 0.5) * 0.3,
        orbitPhase: rng() * Math.PI * 2,
        radius,
        biome,
        hasLandableSurface: hasLandable,
      });
    }

    return bodies;
  }

  getSystem(id: string): StarSystem | undefined {
    return this.systems.get(id);
  }

  getAllSystems(): StarSystem[] {
    return Array.from(this.systems.values());
  }

  getNeighbors(id: string): StarSystem[] {
    const sys = this.systems.get(id);
    if (!sys) return [];
    return sys.neighbors
      .map((nid) => this.systems.get(nid)!)
      .filter(Boolean);
  }

  findNearestSystem(pos: { x: number; y: number; z: number }): StarSystem | undefined {
    let nearest: StarSystem | undefined;
    let minDist = Infinity;
    for (const sys of this.systems.values()) {
      const dx = sys.position.x - pos.x;
      const dy = sys.position.y - pos.y;
      const dz = sys.position.z - pos.z;
      const dist = dx * dx + dy * dy + dz * dz;
      if (dist < minDist) {
        minDist = dist;
        nearest = sys;
      }
    }
    return nearest;
  }

  discoverSystem(id: string): void {
    const sys = this.systems.get(id);
    if (sys) sys.discovered = true;
  }

  getStarColor(starClass: StarClass): string {
    return STAR_CLASS_COLORS[starClass];
  }
}
