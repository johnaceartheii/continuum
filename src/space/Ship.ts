import * as THREE from 'three';
import { Input } from '../core/Input';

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

    // Hull (cone pointing forward = -Z)
    const hullGeo = new THREE.ConeGeometry(2, 8, 8);
    hullGeo.rotateX(-Math.PI / 2);
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x8899aa,
      metalness: 0.7,
      roughness: 0.3,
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
      color: 0x667788,
      metalness: 0.6,
      roughness: 0.4,
    });
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-3.5, 0, 1);
    group.add(leftWing);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(3.5, 0, 1);
    group.add(rightWing);

    // Engine glow
    const engineGeo = new THREE.CylinderGeometry(0.8, 1.2, 2, 8);
    engineGeo.rotateX(Math.PI / 2);
    const engineMat = new THREE.MeshBasicMaterial({ color: 0x44aaff });
    const engine = new THREE.Mesh(engineGeo, engineMat);
    engine.position.set(0, 0, 4);
    group.add(engine);

    // Engine glow light
    const engineLight = new THREE.PointLight(0x44aaff, 1, 20);
    engineLight.position.set(0, 0, 5);
    group.add(engineLight);

    this.object.add(group);
  }

  update(deltaTime: number, input: Input): void {
    // === Rotation (pitch, yaw, roll) ===
    const mouseDelta = input.consumeMouseDelta();
    const sensitivity = 0.002;

    if (input.isPointerLocked()) {
      // Mouse steering (pitch and yaw)
      this.object.rotation.x -= mouseDelta.y * sensitivity;
      this.object.rotation.y -= mouseDelta.x * sensitivity;
    }

    // Keyboard rotation (Q/E for roll)
    const rotSpeed = this.rotationalThrust * deltaTime;
    if (input.isKeyDown('KeyA')) this.object.rotation.y += rotSpeed;
    if (input.isKeyDown('KeyD')) this.object.rotation.y -= rotSpeed;
    if (input.isKeyDown('KeyW')) this.object.rotation.x -= rotSpeed;
    if (input.isKeyDown('KeyS')) this.object.rotation.x += rotSpeed;
    if (input.isKeyDown('KeyQ')) this.object.rotation.z += rotSpeed;
    if (input.isKeyDown('KeyE')) this.object.rotation.z -= rotSpeed;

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
  }

  getObject(): THREE.Object3D {
    return this.object;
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
