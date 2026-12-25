import * as THREE from 'three';
import { Input } from '../core/Input';
import { makePanelTexture } from '../render/ProceduralTextures';

export class Ship {
  private object: THREE.Object3D;
  private velocity = new THREE.Vector3();

  // Flight parameters
  private maxThrust = 50;
  private maxReverseThrust = 20;
  private rotationalThrust = 1.5;
  private damping = 0.98;
  private maxSpeed = 500;

  // Boost
  private boosting = false;
  private boostFactor = 3;
  private boostFuel = 100;
  private boostDrain = 30;
  private boostRegen = 10;

  // Ship state
  hull = 100;
  shield = 100;

  constructor(scene: THREE.Scene) {
    this.object = new THREE.Object3D();
    this.object.position.set(0, 0, 500);
    scene.add(this.object);

    this.createShipMesh();
  }

  private createShipMesh(): void {
    // Simple ship representation - a cone with wings
    const group = new THREE.Group();
    const panelTex = makePanelTexture(0x8899aa, 11);
    panelTex.repeat.set(2, 2);

    // Hull (cone pointing forward = -Z)
    const hullGeo = new THREE.ConeGeometry(2, 8, 8);
    hullGeo.rotateX(-Math.PI / 2);
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: panelTex,
      metalness: 0.7,
      roughness: 0.35,
    });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    group.add(hull);

    // Cockpit canopy
    const canopyGeo = new THREE.SphereGeometry(1.2, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x224466,
      metalness: 0.9,
      roughness: 0.1,
      transparent: true,
      opacity: 0.7,
    });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.8, -1);
    group.add(canopy);

    // Wings
    const wingGeo = new THREE.BoxGeometry(6, 0.3, 2);
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: panelTex,
      metalness: 0.6,
      roughness: 0.4,
    });
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-3.5, 0, 1);
    group.add(leftWing);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(3.5, 0, 1);
    group.add(rightWing);

    // Engine glow (bright core — blooms nicely with postprocessing)
    const engineGeo = new THREE.CylinderGeometry(0.8, 1.2, 2, 8);
    engineGeo.rotateX(Math.PI / 2);
    const engineMat = new THREE.MeshBasicMaterial({ color: 0x88ccff });
    const engine = new THREE.Mesh(engineGeo, engineMat);
    engine.position.set(0, 0, 4);
    group.add(engine);

    // Outer engine plume
    const plumeGeo = new THREE.ConeGeometry(1.4, 5, 8);
    plumeGeo.rotateX(-Math.PI / 2);
    plumeGeo.translate(0, 0, 6.5);
    const plumeMat = new THREE.MeshBasicMaterial({
      color: 0x44aaff,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    group.add(plume);
    this.enginePlume = plume;

    // Engine glow light
    const engineLight = new THREE.PointLight(0x44aaff, 2, 30);
    engineLight.position.set(0, 0, 5);
    group.add(engineLight);
    this.engineLight = engineLight;

    this.object.add(group);

    this.createTrail();
  }

  private enginePlume?: THREE.Mesh;
  private engineLight?: THREE.PointLight;

  // Particle trail emitted behind the ship when thrusting
  private trailParticles!: THREE.Points;
  private trailPositions!: Float32Array;
  private trailVelocities!: Float32Array;
  private trailLife!: Float32Array;
  private trailCursor = 0;
  private static TRAIL_COUNT = 200;

  private createTrail(): void {
    const count = Ship.TRAIL_COUNT;
    this.trailPositions = new Float32Array(count * 3);
    this.trailVelocities = new Float32Array(count * 3);
    this.trailLife = new Float32Array(count);
    // Park all particles far away initially
    for (let i = 0; i < count; i++) {
      this.trailPositions[i * 3 + 1] = -99999;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));

    const material = new THREE.PointsMaterial({
      color: 0x66bbff,
      size: 3,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.trailParticles = new THREE.Points(geometry, material);
    this.trailParticles.frustumCulled = false;
    this.object.parent?.add(this.trailParticles);
  }

  private emitTrailParticle(): void {
    const i = this.trailCursor;
    this.trailCursor = (this.trailCursor + 1) % Ship.TRAIL_COUNT;

    // Emit from engine position in world space
    const engineLocal = new THREE.Vector3(0, 0, 6);
    const engineWorld = engineLocal.applyQuaternion(this.object.quaternion).add(this.object.position);
    this.trailPositions[i * 3] = engineWorld.x;
    this.trailPositions[i * 3 + 1] = engineWorld.y;
    this.trailPositions[i * 3 + 2] = engineWorld.z;

    // Velocity: backward along ship forward + small random spread
    const backward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.object.quaternion);
    const speed = 15 + Math.random() * 10;
    this.trailVelocities[i * 3] = backward.x * speed + (Math.random() - 0.5) * 4;
    this.trailVelocities[i * 3 + 1] = backward.y * speed + (Math.random() - 0.5) * 4;
    this.trailVelocities[i * 3 + 2] = backward.z * speed + (Math.random() - 0.5) * 4;

    this.trailLife[i] = 1.0;
  }

  private updateTrail(deltaTime: number, thrusting: boolean): void {
    if (thrusting) {
      this.emitTrailParticle();
      if (this.boosting) this.emitTrailParticle();
    }

    const positions = this.trailParticles.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < Ship.TRAIL_COUNT; i++) {
      if (this.trailLife[i] <= 0) continue;
      this.trailLife[i] -= deltaTime * 1.5;
      if (this.trailLife[i] <= 0) {
        this.trailPositions[i * 3 + 1] = -99999;
        continue;
      }
      this.trailPositions[i * 3] += this.trailVelocities[i * 3] * deltaTime;
      this.trailPositions[i * 3 + 1] += this.trailVelocities[i * 3 + 1] * deltaTime;
      this.trailPositions[i * 3 + 2] += this.trailVelocities[i * 3 + 2] * deltaTime;
    }
    positions.needsUpdate = true;
  }

  update(deltaTime: number, input: Input): void {
    // === Rotation (pitch, yaw, roll) — local-axis quaternion rotation ===
    // Local-axis rotation keeps each axis predictable regardless of current
    // orientation (Euler angles can make yaw look like roll when pitched).
    const mouseDelta = input.consumeMouseDelta();
    const sensitivity = 0.002;

    const pitchAxis = new THREE.Vector3(1, 0, 0);
    const yawAxis = new THREE.Vector3(0, 1, 0);
    const rollAxis = new THREE.Vector3(0, 0, 1);

    const rotateLocal = (axis: THREE.Vector3, angle: number) => {
      this.object.quaternion.multiply(
        new THREE.Quaternion().setFromAxisAngle(axis, angle),
      );
    };

    if (input.isPointerLocked()) {
      // Mouse steering (pitch and yaw around local axes)
      rotateLocal(pitchAxis, -mouseDelta.y * sensitivity);
      rotateLocal(yawAxis, -mouseDelta.x * sensitivity);
    }

    // Keyboard rotation
    const rotSpeed = this.rotationalThrust * deltaTime;
    if (input.isKeyDown('KeyA')) rotateLocal(yawAxis, rotSpeed);   // yaw left
    if (input.isKeyDown('KeyD')) rotateLocal(yawAxis, -rotSpeed);  // yaw right
    if (input.isKeyDown('KeyW')) rotateLocal(pitchAxis, -rotSpeed); // pitch down
    if (input.isKeyDown('KeyS')) rotateLocal(pitchAxis, rotSpeed);  // pitch up
    if (input.isKeyDown('KeyQ')) rotateLocal(rollAxis, rotSpeed);   // roll left
    if (input.isKeyDown('KeyE')) rotateLocal(rollAxis, -rotSpeed);  // roll right

    // === Translation (thrust) ===
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.object.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.object.quaternion);

    // Boost
    this.boosting = input.isKeyDown('ShiftLeft') && this.boostFuel > 0;
    if (this.boosting) {
      this.boostFuel = Math.max(0, this.boostFuel - this.boostDrain * deltaTime);
    } else {
      this.boostFuel = Math.min(100, this.boostFuel + this.boostRegen * deltaTime);
    }

    const thrustPower = this.boosting ? this.maxThrust * this.boostFactor : this.maxThrust;

    if (input.isKeyDown('Space')) {
      // Main thrust forward
      this.velocity.addScaledVector(forward, thrustPower * deltaTime);
    }
    if (input.isKeyDown('ControlLeft') || input.isKeyDown('KeyC')) {
      // Retro thrust
      this.velocity.addScaledVector(forward, -this.maxReverseThrust * deltaTime);
    }
    if (input.isKeyDown('KeyR')) {
      // Up strafe
      this.velocity.addScaledVector(up, thrustPower * 0.5 * deltaTime);
    }
    if (input.isKeyDown('KeyF')) {
      // Down strafe
      this.velocity.addScaledVector(up, -thrustPower * 0.5 * deltaTime);
    }

    // === Damping ===
    this.velocity.multiplyScalar(Math.pow(this.damping, deltaTime * 60));

    // Clamp speed
    const speed = this.velocity.length();
    const currentMaxSpeed = this.boosting ? this.maxSpeed * this.boostFactor : this.maxSpeed;
    if (speed > currentMaxSpeed) {
      this.velocity.normalize().multiplyScalar(currentMaxSpeed);
    }

    // === Apply velocity ===
    this.object.position.addScaledVector(this.velocity, deltaTime);

    // === Engine visuals ===
    const thrusting = input.isKeyDown('Space');
    this.updateTrail(deltaTime, thrusting);

    if (this.enginePlume) {
      const targetScale = this.boosting ? 2.2 : thrusting ? 1.4 : 0.6;
      const current = this.enginePlume.scale.z;
      const next = current + (targetScale - current) * Math.min(1, deltaTime * 8);
      this.enginePlume.scale.set(1, 1, next);
      (this.enginePlume.material as THREE.MeshBasicMaterial).opacity =
        this.boosting ? 0.6 : thrusting ? 0.4 : 0.2;
    }
    if (this.engineLight) {
      this.engineLight.intensity = this.boosting ? 4 : thrusting ? 2.5 : 1;
    }
  }

  getObject(): THREE.Object3D {
    return this.object;
  }

  setVisible(visible: boolean): void {
    this.object.visible = visible;
    if (this.trailParticles) this.trailParticles.visible = visible;
  }

  getPosition(): THREE.Vector3 {
    return this.object.position;
  }

  getVelocity(): THREE.Vector3 {
    return this.velocity;
  }

  getSpeed(): number {
    return this.velocity.length();
  }

  getForward(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.object.quaternion);
  }

  getBoostFuel(): number {
    return this.boostFuel;
  }

  isBoosting(): boolean {
    return this.boosting;
  }

  setPosition(pos: THREE.Vector3): void {
    this.object.position.copy(pos);
    this.velocity.set(0, 0, 0);
  }

  reset(): void {
    this.object.position.set(0, 0, 500);
    this.object.rotation.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
  }
}
