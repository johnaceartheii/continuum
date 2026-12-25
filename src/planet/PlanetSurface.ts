import * as THREE from 'three';
import { Input } from '../core/Input';
import { Biome } from '../galaxy/GalaxyGraph';

export class PlanetSurface {
  private group = new THREE.Group();
  private terrainMesh?: THREE.Mesh;
  private playerObject: THREE.Object3D;
  private velocity = new THREE.Vector3();
  private onGround = false;

  // Player params
  private walkSpeed = 10;
  private jumpSpeed = 8;
  private gravity = -20;
  private eyeHeight = 1.7;

  // Jetpack
  private jetpackFuel = 100;

  // Terrain params
  private terrainSize = 2000;
  private terrainSegments = 256;
  private seaLevel = 0;
  private currentBiome: Biome = Biome.Barren;

  constructor(private scene: THREE.Scene) {
    this.playerObject = new THREE.Object3D();
    this.playerObject.position.set(0, 10, 0);
    scene.add(this.playerObject);

    // Player avatar marker (created once; loadPlanet must not re-add it)
    const playerGeo = new THREE.CapsuleGeometry(0.3, 1.2, 4, 8);
    const playerMat = new THREE.MeshStandardMaterial({ color: 0x44aaff });
    const playerMesh = new THREE.Mesh(playerGeo, playerMat);
    playerMesh.position.y = 0.9;
    this.playerObject.add(playerMesh);
  }

  loadPlanet(biome: Biome, seed: number): void {
    this.clear();
    this.currentBiome = biome;

    // Generate terrain
    const geometry = new THREE.PlaneGeometry(
      this.terrainSize,
      this.terrainSize,
      this.terrainSegments,
      this.terrainSegments,
    );
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const seedOffset = seed % 10000;

    // Generate height map using layered, centereds noise.
    // Each octave is remapped from [0,1] to [-1,1] so terrain has both
    // hills and valleys (negative heights) — required for oceans.
    const heights = new Float32Array(positions.count);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const height = (this.noise2D(x * 0.004 + seedOffset, z * 0.004 + seedOffset) - 0.5) * 2 * 45
        + (this.noise2D(x * 0.015 + seedOffset, z * 0.015 + seedOffset) - 0.5) * 2 * 18
        + (this.noise2D(x * 0.05 + seedOffset, z * 0.05 + seedOffset) - 0.5) * 2 * 6;
      heights[i] = height;
      positions.setY(i, height);
    }
    geometry.computeVertexNormals();

    // Vertex colors based on biome and height
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i++) {
      const height = heights[i];
      this.biomeColor(biome, height, color);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.1,
    });

    this.terrainMesh = new THREE.Mesh(geometry, material);
    this.group.add(this.terrainMesh);

    // Ocean worlds get a water plane at sea level
    if (biome === Biome.Ocean) {
      const waterGeo = new THREE.PlaneGeometry(this.terrainSize, this.terrainSize);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x1a4a8a,
        transparent: true,
        opacity: 0.75,
        roughness: 0.15,
        metalness: 0.4,
        side: THREE.DoubleSide,
      });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.y = this.seaLevel;
      this.group.add(water);
    }

    // Sky
    this.createSky(biome);

    // Lighting
    const sunLight = new THREE.DirectionalLight(0xffffff, 2);
    sunLight.position.set(100, 200, 50);
    this.group.add(sunLight);

    const ambient = new THREE.AmbientLight(0x404060, 0.5);
    this.group.add(ambient);

    // Spawn on dry land near the center: scan outward for a spot above
    // sea level, falling back to the highest point if the center is all water.
    const spawn = this.findSpawnPoint(heights);
    this.playerObject.position.set(spawn.x, spawn.y + 5, spawn.z);
    this.velocity.set(0, 0, 0);

    this.scene.add(this.group);
  }

  // Find a spawn point near the center with terrain above sea level.
  private findSpawnPoint(heights: Float32Array): { x: number; z: number; y: number } {
    const segments = this.terrainSegments;
    const size = this.terrainSize;
    const isOcean = this.currentBiome === Biome.Ocean;
    const minHeight = isOcean ? this.seaLevel + 2 : -Infinity;

    let best = { x: 0, z: 0, y: -Infinity };
    let bestDist = Infinity;

    for (let gz = 0; gz <= segments; gz++) {
      for (let gx = 0; gx <= segments; gx++) {
        const h = heights[gz * (segments + 1) + gx];
        if (h < minHeight) continue;
        const x = (gx / segments) * size - size / 2;
        const z = (gz / segments) * size - size / 2;
        const dist = x * x + z * z; // prefer points near center
        if (dist < bestDist) {
          bestDist = dist;
          best = { x, z, y: h };
        }
      }
    }

    if (bestDist === Infinity) {
      // No dry land found — spawn at the highest point
      for (let gz = 0; gz <= segments; gz++) {
        for (let gx = 0; gx <= segments; gx++) {
          const h = heights[gz * (segments + 1) + gx];
          if (h > best.y) {
            best = {
              x: (gx / segments) * size - size / 2,
              z: (gz / segments) * size - size / 2,
              y: h,
            };
          }
        }
      }
    }

    return best;
  }

  private noise2D(x: number, z: number): number {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const xf = x - xi;
    const zf = z - zi;

    const hash = (hx: number, hz: number) => {
      // Math.imul keeps 32-bit integer semantics — plain * overflows
      // double precision and biases the noise output.
      let h = (Math.imul(hx, 374761393) + Math.imul(hz, 668265263)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      h = h ^ (h >>> 16);
      return (h >>> 0) / 4294967296;
    };

    const v00 = hash(xi, zi);
    const v10 = hash(xi + 1, zi);
    const v01 = hash(xi, zi + 1);
    const v11 = hash(xi + 1, zi + 1);

    const sx = xf * xf * (3 - 2 * xf);
    const sz = zf * zf * (3 - 2 * zf);

    const v0 = v00 + (v10 - v00) * sx;
    const v1 = v01 + (v11 - v01) * sx;
    return v0 + (v1 - v0) * sz;
  }

  private biomeColor(biome: Biome, height: number, out: THREE.Color): void {
    const normalizedHeight = Math.max(0, Math.min(1, (height + 50) / 100));

    switch (biome) {
      case Biome.Ocean:
        if (height < this.seaLevel) {
          // Seabed — the water plane provides the blue, not the terrain
          out.setHSL(0.12, 0.35, 0.25 + normalizedHeight * 0.15);
        } else if (height < this.seaLevel + 5) {
          out.setHSL(0.15, 0.4, 0.7); // Beach
        } else {
          out.setHSL(0.3, 0.5, 0.3 + normalizedHeight * 0.3); // Grass/forest
        }
        break;
      case Biome.Desert:
        out.setHSL(0.1, 0.6, 0.5 + normalizedHeight * 0.3);
        break;
      case Biome.Tundra:
        if (height < 10) {
          out.setHSL(0.6, 0.3, 0.8);
        } else {
          out.setHSL(0.25, 0.2, 0.4);
        }
        break;
      case Biome.Volcanic:
        out.setHSL(0.02, 0.8, 0.2 + normalizedHeight * 0.2);
        break;
      case Biome.Tropical:
        out.setHSL(0.35, 0.6, 0.3 + normalizedHeight * 0.4);
        break;
      case Biome.Toxic:
        out.setHSL(0.25, 0.7, 0.3 + normalizedHeight * 0.2);
        break;
      default:
        out.setHSL(0.08, 0.2, 0.4 + normalizedHeight * 0.3);
    }
  }

  private createSky(biome: Biome): void {
    const skyColors: Record<Biome, [number, number]> = {
      [Biome.Ocean]: [0x87ceeb, 0x4682b4],
      [Biome.Desert]: [0xffdab9, 0xffa500],
      [Biome.Tundra]: [0xe0f0ff, 0xb0c4de],
      [Biome.Volcanic]: [0x331100, 0x661100],
      [Biome.Tropical]: [0x87ceeb, 0x20b2aa],
      [Biome.Toxic]: [0x90ee90, 0x32cd32],
      [Biome.Barren]: [0x708090, 0x2f4f4f],
    };
    const [top, bottom] = skyColors[biome] ?? skyColors[Biome.Barren];

    const skyGeo = new THREE.SphereGeometry(1500, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(top) },
        bottomColor: { value: new THREE.Color(bottom) },
        offset: { value: 100 },
        exponent: { value: 0.6 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(sky);
  }

  getHeightAt(x: number, z: number): number {
    if (!this.terrainMesh) return 0;
    const geometry = this.terrainMesh.geometry;
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const segments = this.terrainSegments;
    const size = this.terrainSize;

    const gridX = ((x + size / 2) / size) * segments;
    const gridZ = ((z + size / 2) / size) * segments;

    const x0 = Math.max(0, Math.min(segments - 1, Math.floor(gridX)));
    const z0 = Math.max(0, Math.min(segments - 1, Math.floor(gridZ)));
    const x1 = Math.min(x0 + 1, segments);
    const z1 = Math.min(z0 + 1, segments);

    const tx = Math.max(0, Math.min(1, gridX - x0));
    const tz = Math.max(0, Math.min(1, gridZ - z0));

    const idx = (gx: number, gz: number) => gz * (segments + 1) + gx;

    const h00 = positions.getY(idx(x0, z0));
    const h10 = positions.getY(idx(x1, z0));
    const h01 = positions.getY(idx(x0, z1));
    const h11 = positions.getY(idx(x1, z1));

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  update(deltaTime: number, input: Input, camera: THREE.PerspectiveCamera): void {
    // Movement direction relative to camera
    const forward = new THREE.Vector3(0, 0, -1);
    forward.applyQuaternion(camera.quaternion);
    forward.y = 0;
    forward.normalize();

    const right = new THREE.Vector3(1, 0, 0);
    right.applyQuaternion(camera.quaternion);
    right.y = 0;
    right.normalize();

    const moveDirection = new THREE.Vector3();
    if (input.isKeyDown('KeyW')) moveDirection.add(forward);
    if (input.isKeyDown('KeyS')) moveDirection.sub(forward);
    if (input.isKeyDown('KeyD')) moveDirection.add(right);
    if (input.isKeyDown('KeyA')) moveDirection.sub(right);

    if (moveDirection.lengthSq() > 0) {
      moveDirection.normalize();
      this.velocity.x = moveDirection.x * this.walkSpeed;
      this.velocity.z = moveDirection.z * this.walkSpeed;
    } else {
      this.velocity.x *= 0.8;
      this.velocity.z *= 0.8;
    }

    // Mouse look
    const mouseDelta = input.consumeMouseDelta();
    if (input.isPointerLocked()) {
      const sensitivity = 0.002;
      camera.rotation.y -= mouseDelta.x * sensitivity;
      camera.rotation.x -= mouseDelta.y * sensitivity;
      camera.rotation.x = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, camera.rotation.x));
    }

    // Jump / jetpack
    const groundHeight = this.getHeightAt(
      this.playerObject.position.x,
      this.playerObject.position.z,
    );
    const feetY = this.playerObject.position.y - this.eyeHeight;
    this.onGround = feetY <= groundHeight + 0.1;

    if (input.isKeyDown('Space')) {
      if (this.onGround) {
        this.velocity.y = this.jumpSpeed;
        this.onGround = false;
      } else if (this.jetpackFuel > 0) {
        this.velocity.y += 30 * deltaTime;
        this.jetpackFuel = Math.max(0, this.jetpackFuel - 20 * deltaTime);
      }
    } else {
      if (this.onGround) {
        this.jetpackFuel = Math.min(100, this.jetpackFuel + 10 * deltaTime);
      }
    }

    // Gravity
    if (!this.onGround || this.velocity.y > 0) {
      this.velocity.y += this.gravity * deltaTime;
    } else {
      this.velocity.y = 0;
    }

    // Apply movement
    this.playerObject.position.addScaledVector(this.velocity, deltaTime);

    // Ground collision
    const newGroundHeight = this.getHeightAt(
      this.playerObject.position.x,
      this.playerObject.position.z,
    );
    if (this.playerObject.position.y - this.eyeHeight < newGroundHeight) {
      this.playerObject.position.y = newGroundHeight + this.eyeHeight;
      this.velocity.y = 0;
      this.onGround = true;
    }

    // Terrain bounds
    const halfSize = this.terrainSize / 2 - 10;
    this.playerObject.position.x = Math.max(-halfSize, Math.min(halfSize, this.playerObject.position.x));
    this.playerObject.position.z = Math.max(-halfSize, Math.min(halfSize, this.playerObject.position.z));

    // Update camera to first-person
    camera.position.copy(this.playerObject.position);
  }

  getPlayerObject(): THREE.Object3D {
    return this.playerObject;
  }

  getJetpackFuel(): number {
    return this.jetpackFuel;
  }

  clear(): void {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (obj.material instanceof THREE.Material) {
          obj.material.dispose();
        }
      }
    });
    this.group.clear();
    this.terrainMesh = undefined;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.playerObject);
  }
}
