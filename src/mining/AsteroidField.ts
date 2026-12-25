import * as THREE from 'three';
import { Asteroid, pickOreType } from './Asteroid';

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

export class AsteroidField {
  readonly group = new THREE.Group();
  private asteroids: Asteroid[] = [];

  constructor(systemId: string, orbitRadii: number[]) {
    const rng = createRNG(hashString(systemId + '-belts'));

    // Place 1-3 belts between planetary orbits
    const sortedOrbits = [...orbitRadii].sort((a, b) => a - b);
    const beltGaps: number[] = [];

    for (let i = 0; i < sortedOrbits.length - 1; i++) {
      const gap = sortedOrbits[i + 1] - sortedOrbits[i];
      if (gap > 200) {
        // Belt sits in the middle of wide gaps
        beltGaps.push((sortedOrbits[i] + sortedOrbits[i + 1]) / 2);
      }
    }

    // Always add at least one belt if there's room
    if (beltGaps.length === 0 && sortedOrbits.length > 0) {
      beltGaps.push(sortedOrbits[0] * 1.5 + 100);
    }
    if (beltGaps.length === 0) {
      beltGaps.push(400);
    }

    // Limit to 3 belts
    const numBelts = Math.min(beltGaps.length, 1 + Math.floor(rng() * 3), 3);

    for (let b = 0; b < numBelts; b++) {
      const beltRadius = beltGaps[b];
      const beltWidth = 40 + rng() * 60;
      const asteroidCount = 25 + Math.floor(rng() * 30);

      for (let i = 0; i < asteroidCount; i++) {
        const angle = rng() * Math.PI * 2;
        const r = beltRadius + (rng() - 0.5) * beltWidth * 2;
        const y = (rng() - 0.5) * 30; // Thin disk
        const position = new THREE.Vector3(
          Math.cos(angle) * r,
          y,
          Math.sin(angle) * r,
        );

        const sizeRoll = rng();
        const radius = sizeRoll < 0.6 ? 2 + rng() * 4 : sizeRoll < 0.9 ? 6 + rng() * 6 : 12 + rng() * 10;

        const oreType = pickOreType(rng);
        const asteroid = new Asteroid(
          `${systemId}-belt-${b}-rock-${i}`,
          position,
          radius,
          oreType,
          rng,
        );

        this.asteroids.push(asteroid);
        this.group.add(asteroid.mesh);
      }
    }
  }

  update(deltaTime: number): void {
    for (const asteroid of this.asteroids) {
      asteroid.update(deltaTime);
    }
  }

  // Find the asteroid nearest to a world position within maxDistance
  findNearest(position: THREE.Vector3, maxDistance: number): Asteroid | null {
    let nearest: Asteroid | null = null;
    let minDist = maxDistance;

    for (const asteroid of this.asteroids) {
      if (asteroid.isDepleted()) continue;
      const dist = position.distanceTo(asteroid.mesh.position);
      // Account for asteroid radius so you can target from outside the rock
      const effectiveDist = Math.max(0, dist - asteroid.radius);
      if (effectiveDist < minDist) {
        minDist = effectiveDist;
        nearest = asteroid;
      }
    }

    return nearest;
  }

  // Find asteroid closest to the ship's forward ray (within angle threshold)
  findInCrosshair(shipPos: THREE.Vector3, forward: THREE.Vector3, maxDistance: number, maxAngleDeg = 15): Asteroid | null {
    let best: Asteroid | null = null;
    let bestScore = Infinity;
    const maxAngle = (maxAngleDeg * Math.PI) / 180;

    for (const asteroid of this.asteroids) {
      if (asteroid.isDepleted()) continue;
      const toAsteroid = asteroid.mesh.position.clone().sub(shipPos);
      const dist = toAsteroid.length();
      if (dist > maxDistance) continue;

      toAsteroid.normalize();
      const angle = forward.angleTo(toAsteroid);
      if (angle > maxAngle) continue;

      // Score: prefer closer to crosshair center, then closer distance
      const score = angle * 1000 + dist * 0.01;
      if (score < bestScore) {
        bestScore = score;
        best = asteroid;
      }
    }

    return best;
  }

  getAsteroids(): Asteroid[] {
    return this.asteroids;
  }

  getActiveCount(): number {
    return this.asteroids.filter((a) => !a.isDepleted()).length;
  }

  clear(): void {
    for (const asteroid of this.asteroids) {
      this.group.remove(asteroid.mesh);
      asteroid.dispose();
    }
    this.asteroids = [];
    this.group.clear();
  }
}
