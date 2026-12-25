import * as THREE from 'three';
import { Asteroid } from './Asteroid';
import { AsteroidField } from './AsteroidField';
import { CargoHold } from '../economy/Cargo';

export interface MiningTarget {
  asteroid: Asteroid;
  distance: number;
}

export class MiningSystem {
  // Mining parameters
  private laserRange = 150;
  private extractionRate = 8; // units per second
  private isMining = false;
  private currentTarget: Asteroid | null = null;

  // Laser visual
  private laserGlow?: THREE.Mesh;

  constructor(private scene: THREE.Scene) {
    this.createLaserVisual();
  }

  private createLaserVisual(): void {
    // Laser beam (thin cylinder from ship to target)
    const geometry = new THREE.CylinderGeometry(0.15, 0.15, 1, 6);
    geometry.translate(0, 0.5, 0); // Origin at base
    geometry.rotateX(Math.PI / 2); // Point along -Z... actually along +Y then rotate
    const material = new THREE.MeshBasicMaterial({
      color: 0x44ff88,
      transparent: true,
      opacity: 0.8,
    });
    this.laserGlow = new THREE.Mesh(geometry, material);
    this.laserGlow.visible = false;
    this.scene.add(this.laserGlow);

    // Impact glow at target
    const impactGeo = new THREE.SphereGeometry(1.5, 8, 8);
    const impactMat = new THREE.MeshBasicMaterial({
      color: 0x88ffaa,
      transparent: true,
      opacity: 0.6,
    });
    this.laserGlow.userData.impact = new THREE.Mesh(impactGeo, impactMat);
    (this.laserGlow.userData.impact as THREE.Mesh).visible = false;
    this.scene.add(this.laserGlow.userData.impact as THREE.Mesh);
  }

  // Find target in crosshair
  updateTarget(field: AsteroidField, shipPos: THREE.Vector3, forward: THREE.Vector3): MiningTarget | null {
    const asteroid = field.findInCrosshair(shipPos, forward, this.laserRange);
    if (!asteroid) {
      this.currentTarget = null;
      this.hideLaser();
      return null;
    }

    this.currentTarget = asteroid;
    const distance = shipPos.distanceTo(asteroid.mesh.position);
    return { asteroid, distance };
  }

  getCurrentTarget(): Asteroid | null {
    return this.currentTarget;
  }

  // Start/stop mining laser
  setMining(active: boolean): void {
    this.isMining = active;
    if (!active) {
      this.hideLaser();
    }
  }

  isMiningActive(): boolean {
    return this.isMining && this.currentTarget !== null && !this.currentTarget.isDepleted();
  }

  // Extract ore from current target into cargo. Returns amount extracted.
  mineTick(deltaTime: number, cargo: CargoHold): { extracted: number; commodityId: string; name: string } | null {
    if (!this.isMiningActive() || !this.currentTarget) return null;

    const asteroid = this.currentTarget;
    const wanted = this.extractionRate * deltaTime;

    // Check cargo space
    const freeSpace = cargo.getFreeCapacity();
    if (freeSpace < asteroid.commodity.volume) return null;

    const maxByCargo = Math.floor(freeSpace / asteroid.commodity.volume);
    const amount = Math.min(wanted, maxByCargo, asteroid.remainingYield);

    if (amount <= 0) return null;

    const extracted = asteroid.extract(amount);
    const addedToCargo = cargo.add(asteroid.commodity, extracted);

    // If cargo couldn't hold it all, put the rest back
    if (addedToCargo < extracted) {
      asteroid.remainingYield += extracted - addedToCargo;
    }

    if (addedToCargo > 0) {
      this.updateLaserVisual();
      return {
        extracted: addedToCargo,
        commodityId: asteroid.commodity.id,
        name: asteroid.commodity.name,
      };
    }

    return null;
  }

  private updateLaserVisual(): void {
    if (!this.laserGlow || !this.currentTarget) return;

    const impact = this.laserGlow.userData.impact as THREE.Mesh;
    // Laser visual is positioned by the Game each frame using ship + target positions
    impact.visible = true;
    impact.position.copy(this.currentTarget.mesh.position);
    this.laserGlow.visible = true;
  }

  // Position the laser beam between ship and target (called each frame from Game)
  positionLaser(shipPos: THREE.Vector3, shipForward: THREE.Vector3): void {
    if (!this.isMiningActive() || !this.currentTarget || !this.laserGlow) {
      this.hideLaser();
      return;
    }

    const targetPos = this.currentTarget.mesh.position;
    const startPos = shipPos.clone().addScaledVector(shipForward, 4); // Muzzle offset
    const direction = targetPos.clone().sub(startPos);
    const length = direction.length();

    this.laserGlow.position.copy(startPos);
    this.laserGlow.scale.set(1, 1, length);
    this.laserGlow.lookAt(targetPos);
    this.laserGlow.rotateX(Math.PI / 2); // Cylinder points along Z after lookAt

    const impact = this.laserGlow.userData.impact as THREE.Mesh;
    impact.position.copy(targetPos);
    impact.visible = true;
    this.laserGlow.visible = true;
  }

  private hideLaser(): void {
    if (this.laserGlow) this.laserGlow.visible = false;
    const impact = this.laserGlow?.userData.impact as THREE.Mesh | undefined;
    if (impact) impact.visible = false;
  }

  getLaserRange(): number {
    return this.laserRange;
  }

  dispose(): void {
    if (this.laserGlow) {
      this.scene.remove(this.laserGlow);
      this.laserGlow.geometry.dispose();
      (this.laserGlow.material as THREE.Material).dispose();
      const impact = this.laserGlow.userData.impact as THREE.Mesh;
      if (impact) {
        this.scene.remove(impact);
        impact.geometry.dispose();
        (impact.material as THREE.Material).dispose();
      }
    }
  }
}
