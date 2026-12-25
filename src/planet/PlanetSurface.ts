import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Input } from '../core/Input';
import { Biome } from '../galaxy/GalaxyGraph';
import { AudioSystem } from '../audio/AudioSystem';

export class PlanetSurface {
  private group = new THREE.Group();
  private planetMesh?: THREE.Mesh;
  private playerObject: THREE.Object3D;
  private velocity = new THREE.Vector3();
  private onGround = false;
  private lastTangentForward = new THREE.Vector3(0, 0, -1);

  // Player params
  private walkSpeed = 10;
  private jumpSpeed = 14;
  private gravity = 20;
  private eyeHeight = 1.7;

  // Jetpack
  private jetpackFuel = 100;

  // Planet params
  private planetRadius = 400;
  private terrainAmplitude = 50;
  private seaLevel = 0;
  // Three.js r170 IcosahedronGeometry detail n subdivides each face into
  // (n+1)^2 triangles — detail 63 yields ~82k faces / ~41k vertices
  // (edge ~7.5 units at radius 400), enough to resolve the terrain below.
  // detail 6 (what this was before) yields only 980 faces / 513 vertices,
  // which renders as a flat faceted ball up close.
  private sphereDetail = 63;
  // Fractal noise parameters (frequencies are in direction space, so
  // feature sizes scale with planet radius)
  private noiseBaseFrequency = 4.0;
  private noiseLacunarity = 1.8;
  private noiseOctaves = 4;
  private noisePersistence = 0.5;
  private seedOffset = 0;

  // Footstep audio: accumulate distance walked on the ground
  private audio?: AudioSystem;
  private stepDistance = 0;

  constructor(private scene: THREE.Scene, audio?: AudioSystem) {
    this.audio = audio;
    this.playerObject = new THREE.Object3D();
    scene.add(this.playerObject);

    // Player avatar marker (created once; loadPlanet must not re-add it)
    const playerGeo = new THREE.CapsuleGeometry(0.3, 1.2, 4, 8);
    const playerMat = new THREE.MeshStandardMaterial({ color: 0x44aaff });
    const playerMesh = new THREE.Mesh(playerGeo, playerMat);
    playerMesh.position.y = 0.9;
    this.playerObject.add(playerMesh);
  }

  loadPlanet(biome: Biome, seed: number, radius = 400): void {
    this.clear();
    this.planetRadius = radius;
    this.seedOffset = seed;

    // Spherical terrain: an icosahedron sphere whose vertices are displaced
    // along their normal by fractal noise sampled at the vertex direction.
    // Noise is a pure function of direction, so it is seamless across the
    // whole planet with no edges — the same approach as reference generators
    // (e.g. dgreenheck/threejs-procedural-planets), but evaluated on the CPU
    // so collision queries can use the exact same height function.
    let geometry: THREE.BufferGeometry = new THREE.IcosahedronGeometry(
      this.planetRadius,
      this.sphereDetail,
    );
    geometry = mergeVertices(geometry);

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();
    const dir = new THREE.Vector3();

    for (let i = 0; i < positions.count; i++) {
      dir.set(positions.getX(i), positions.getY(i), positions.getZ(i)).normalize();
      const h = this.terrainHeightAt(dir);
      const r = this.planetRadius + h;
      positions.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
      this.biomeColor(biome, h, color);
      // High-frequency mottling breaks up flat vertex colors with natural
      // variation — no UV seams, unlike a detail texture on the sphere.
      const s = this.seedOffset;
      const mottle = 0.85 + 0.3 * this.noise3D(dir.x * 25 + s, dir.y * 25 + s, dir.z * 25 + s);
      colors[i * 3] = Math.min(1, color.r * mottle);
      colors[i * 3 + 1] = Math.min(1, color.g * mottle);
      colors[i * 3 + 2] = Math.min(1, color.b * mottle);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.1,
    });

    this.planetMesh = new THREE.Mesh(geometry, material);
    this.group.add(this.planetMesh);

    // Ocean worlds get a water sphere at sea level
    if (biome === Biome.Ocean) {
      const waterGeo = new THREE.SphereGeometry(this.planetRadius + this.seaLevel, 48, 32);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x1a4a8a,
        transparent: true,
        opacity: 0.75,
        roughness: 0.15,
        metalness: 0.4,
        side: THREE.DoubleSide,
      });
      this.group.add(new THREE.Mesh(waterGeo, waterMat));
    }

    // Sky centered on the planet
    this.createSky(biome);

    // Lighting — kept modest so vertex colors stay saturated (bright
    // directional light + ACES tone mapping washes terrain out to gray)
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
    sunLight.position.set(100, 200, 50);
    this.group.add(sunLight);

    const ambient = new THREE.AmbientLight(0x404060, 0.3);
    this.group.add(ambient);

    // Spawn on dry land
    const spawnDir = this.findSpawnDirection();
    const spawnH = this.terrainHeightAt(spawnDir);
    this.playerObject.position
      .copy(spawnDir)
      .multiplyScalar(this.planetRadius + spawnH);
    this.velocity.set(0, 0, 0);
    this.onGround = true;

    this.scene.add(this.group);
  }

  // === Noise (3D value noise, Math.imul hash for correct 32-bit mixing) ===

  private noise3D(x: number, y: number, z: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = x - xi;
    const yf = y - yi;
    const zf = z - zi;

    const hash = (hx: number, hy: number, hz: number) => {
      let h = (Math.imul(hx, 374761393) + Math.imul(hy, 668265263) + Math.imul(hz, 1440662683)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      h = h ^ (h >>> 16);
      return (h >>> 0) / 4294967296;
    };

    const c000 = hash(xi, yi, zi);
    const c100 = hash(xi + 1, yi, zi);
    const c010 = hash(xi, yi + 1, zi);
    const c110 = hash(xi + 1, yi + 1, zi);
    const c001 = hash(xi, yi, zi + 1);
    const c101 = hash(xi + 1, yi, zi + 1);
    const c011 = hash(xi, yi + 1, zi + 1);
    const c111 = hash(xi + 1, yi + 1, zi + 1);

    const sx = xf * xf * (3 - 2 * xf);
    const sy = yf * yf * (3 - 2 * yf);
    const sz = zf * zf * (3 - 2 * zf);

    const x00 = c000 + (c100 - c000) * sx;
    const x10 = c010 + (c110 - c010) * sx;
    const x01 = c001 + (c101 - c001) * sx;
    const x11 = c011 + (c111 - c011) * sx;
    const y0 = x00 + (x10 - x00) * sy;
    const y1 = x01 + (x11 - x01) * sy;
    return y0 + (y1 - y0) * sz;
  }

  // Fractal terrain height at a unit direction, in world units relative to
  // the base radius. Shared by mesh displacement and player collision so
  // the visual surface and the walkable surface always match.
  terrainHeightAt(dir: THREE.Vector3): number {
    const s = this.seedOffset;
    let amp = 1;
    let freq = this.noiseBaseFrequency;
    let sum = 0;
    let maxAmp = 0;
    for (let o = 0; o < this.noiseOctaves; o++) {
      sum += amp * (this.noise3D(dir.x * freq + s, dir.y * freq + s, dir.z * freq + s) * 2 - 1);
      maxAmp += amp;
      amp *= this.noisePersistence;
      freq *= this.noiseLacunarity;
    }
    return (sum / maxAmp) * this.terrainAmplitude;
  }

  // Pick a spawn direction on dry land (above sea level), falling back to
  // the highest point if the whole planet is water.
  private findSpawnDirection(): THREE.Vector3 {
    const N = 512;
    let best: THREE.Vector3 | null = null;
    let bestHeight = -Infinity;
    const dir = new THREE.Vector3();

    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963;
      dir.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
      const h = this.terrainHeightAt(dir);
      if (h > bestHeight) bestHeight = h;
      if (h >= this.seaLevel + 2 && !best) {
        best = dir.clone();
      }
    }

    if (best) return best;
    // All water: spawn at the highest point
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963;
      dir.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
      const h = this.terrainHeightAt(dir);
      if (h >= bestHeight - 0.001) return dir.clone();
    }
    return new THREE.Vector3(0, 1, 0);
  }

  private biomeColor(biome: Biome, height: number, out: THREE.Color): void {
    const normalizedHeight = Math.max(0, Math.min(1, (height + 50) / 100));

    switch (biome) {
      case Biome.Ocean:
        if (height < this.seaLevel) {
          // Seabed — the water sphere provides the blue, not the terrain
          out.setHSL(0.12, 0.35, 0.25 + normalizedHeight * 0.15, THREE.SRGBColorSpace);
        } else if (height < this.seaLevel + 5) {
          out.setHSL(0.15, 0.4, 0.7, THREE.SRGBColorSpace); // Beach
        } else {
          out.setHSL(0.3, 0.5, 0.3 + normalizedHeight * 0.3, THREE.SRGBColorSpace); // Grass/forest
        }
        break;
      case Biome.Desert:
        out.setHSL(0.1, 0.6, 0.5 + normalizedHeight * 0.3, THREE.SRGBColorSpace);
        break;
      case Biome.Tundra:
        if (height < 10) {
          out.setHSL(0.6, 0.3, 0.8, THREE.SRGBColorSpace);
        } else {
          out.setHSL(0.25, 0.2, 0.4, THREE.SRGBColorSpace);
        }
        break;
      case Biome.Volcanic:
        out.setHSL(0.02, 0.8, 0.2 + normalizedHeight * 0.2, THREE.SRGBColorSpace);
        break;
      case Biome.Tropical:
        out.setHSL(0.35, 0.6, 0.3 + normalizedHeight * 0.4, THREE.SRGBColorSpace);
        break;
      case Biome.Toxic:
        out.setHSL(0.25, 0.7, 0.3 + normalizedHeight * 0.2, THREE.SRGBColorSpace);
        break;
      default:
        out.setHSL(0.08, 0.2, 0.4 + normalizedHeight * 0.3, THREE.SRGBColorSpace);
    }
  }

  private skyMesh?: THREE.Mesh;
  private skyMaterial?: THREE.ShaderMaterial;
  // Matches the directional light position in loadPlanet
  private static SUN_DIRECTION = new THREE.Vector3(100, 200, 50).normalize();

  private createSky(biome: Biome): void {
    const skyColors: Record<Biome, { top: number; horizon: number; ground: number; sun: number }> = {
      [Biome.Ocean]: { top: 0x1f5a9e, horizon: 0x9db8d0, ground: 0x6f8496, sun: 0xfff4e0 },
      [Biome.Desert]: { top: 0x2f63a0, horizon: 0xc4ab7a, ground: 0xa08048, sun: 0xfff0d0 },
      [Biome.Tundra]: { top: 0x46709e, horizon: 0xb8c4d0, ground: 0x96a2b0, sun: 0xfff8ec },
      [Biome.Volcanic]: { top: 0x1a1010, horizon: 0x6a2a12, ground: 0x3a180c, sun: 0xffaa66 },
      [Biome.Tropical]: { top: 0x1878b8, horizon: 0xa8c8d8, ground: 0x7a9880, sun: 0xfff8e0 },
      [Biome.Toxic]: { top: 0x2f5522, horizon: 0x96b45e, ground: 0x5f7a38, sun: 0xf0ffd0 },
      [Biome.Barren]: { top: 0x3a485c, horizon: 0x8890a0, ground: 0x646c78, sun: 0xf0f0f0 },
    };
    const colors = skyColors[biome] ?? skyColors[Biome.Barren];

    const skyGeo = new THREE.SphereGeometry(this.planetRadius * 4, 32, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(colors.top) },
        horizonColor: { value: new THREE.Color(colors.horizon) },
        groundColor: { value: new THREE.Color(colors.ground) },
        sunColor: { value: new THREE.Color(colors.sun) },
        sunDirection: { value: PlanetSurface.SUN_DIRECTION.clone() },
        upVector: { value: new THREE.Vector3(0, 1, 0) },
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
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunColor;
        uniform vec3 sunDirection;
        uniform vec3 upVector;
        varying vec3 vWorldPosition;
        void main() {
          vec3 dir = normalize(vWorldPosition - cameraPosition);
          float elevation = dot(dir, upVector);

          // Sky gradient relative to the player's local horizon
          vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.55, elevation));
          // Haze below the horizon
          col = mix(groundColor, col, smoothstep(-0.25, 0.02, elevation));

          // Day/night: dim the sky when the local sun is below the horizon
          float sunHeight = dot(upVector, sunDirection);
          float dayFactor = smoothstep(-0.25, 0.25, sunHeight);
          col *= 0.12 + 0.88 * dayFactor;

          // Sun disc + glow
          float cosAngle = max(dot(dir, sunDirection), 0.0);
          float disc = smoothstep(0.9993, 0.9997, cosAngle);
          float glow = pow(cosAngle, 200.0) * 0.6 + pow(cosAngle, 12.0) * 0.25;
          float sunVisible = smoothstep(-0.1, 0.05, sunHeight);
          col += sunColor * (disc * 3.0 + glow) * sunVisible * dayFactor;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.group.add(this.skyMesh);

    // Atmospheric fog matched to the horizon, darkened so distance fades
    // into haze instead of washing terrain out to white
    const fogColor = new THREE.Color(colors.horizon).multiplyScalar(0.5);
    this.scene.fog = new THREE.FogExp2(fogColor, 0.0016);
  }

  update(deltaTime: number, input: Input, camera: THREE.PerspectiveCamera): void {
    const pos = this.playerObject.position;
    const up = pos.clone().normalize(); // surface normal / local "down" is -up

    // === Look: local-axis quaternion rotation (no Euler gimbal snapping) ===
    const mouseDelta = input.consumeMouseDelta();
    if (input.isPointerLocked()) {
      const sensitivity = 0.002;
      if (mouseDelta.x !== 0) {
        // Yaw around the surface normal in world space
        camera.quaternion.premultiply(
          new THREE.Quaternion().setFromAxisAngle(up, -mouseDelta.x * sensitivity),
        );
      }
      if (mouseDelta.y !== 0) {
        // Pitch around the camera's local right axis, clamped to ±85°
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const prev = camera.quaternion.clone();
        camera.quaternion.multiply(
          new THREE.Quaternion().setFromAxisAngle(right, -mouseDelta.y * sensitivity),
        );
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        if (Math.abs(forward.dot(up)) > 0.996) camera.quaternion.copy(prev);
      }
    }

    // === Keep the horizon level: ease camera up toward the surface normal ===
    const currentUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const alignAxis = new THREE.Vector3().crossVectors(currentUp, up);
    const alignAngle = currentUp.angleTo(up);
    if (alignAxis.lengthSq() > 1e-8 && alignAngle > 1e-4) {
      alignAxis.normalize();
      camera.quaternion.premultiply(
        new THREE.Quaternion().setFromAxisAngle(
          alignAxis,
          alignAngle * Math.min(1, deltaTime * 6),
        ),
      );
    }

    // === Movement on the local tangent plane ===
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const tangentForward = forward.clone().addScaledVector(up, -forward.dot(up));
    if (tangentForward.lengthSq() > 1e-6) {
      tangentForward.normalize();
      this.lastTangentForward.copy(tangentForward);
    } else {
      tangentForward.copy(this.lastTangentForward);
    }
    const right = new THREE.Vector3().crossVectors(tangentForward, up).normalize();

    const move = new THREE.Vector3();
    if (input.isKeyDown('KeyW')) move.add(tangentForward);
    if (input.isKeyDown('KeyS')) move.sub(tangentForward);
    if (input.isKeyDown('KeyD')) move.add(right);
    if (input.isKeyDown('KeyA')) move.sub(right);

    // Split velocity into radial and tangent components
    const radialSpeed = this.velocity.dot(up);
    const tangentVel = this.velocity.clone().addScaledVector(up, -radialSpeed);
    if (move.lengthSq() > 0) {
      tangentVel.copy(move.normalize().multiplyScalar(this.walkSpeed));
    } else {
      tangentVel.multiplyScalar(0.8);
    }
    this.velocity.copy(tangentVel).addScaledVector(up, radialSpeed);

    // === Jump / jetpack / gravity (toward planet center) ===
    if (input.isKeyDown('Space')) {
      if (this.onGround) {
        this.velocity.addScaledVector(up, this.jumpSpeed);
        this.onGround = false;
      } else if (this.jetpackFuel > 0) {
        this.velocity.addScaledVector(up, 30 * deltaTime);
        this.jetpackFuel = Math.max(0, this.jetpackFuel - 20 * deltaTime);
      }
    } else if (this.onGround) {
      this.jetpackFuel = Math.min(100, this.jetpackFuel + 10 * deltaTime);
    }
    this.velocity.addScaledVector(up, -this.gravity * deltaTime);

    // === Integrate and collide with the planet surface ===
    pos.addScaledVector(this.velocity, deltaTime);

    const dir = pos.clone().normalize();
    const groundRadius = this.planetRadius + this.terrainHeightAt(dir);
    this.onGround = false;
    if (pos.length() <= groundRadius) {
      pos.copy(dir).multiplyScalar(groundRadius);
      const radial = this.velocity.dot(dir);
      if (radial < 0) this.velocity.addScaledVector(dir, -radial);
      this.onGround = true;
    }

    // Avatar stands upright relative to the surface
    this.playerObject.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    // Footsteps based on distance walked
    if (this.onGround) {
      const tangentSpeed = tangentVel.length();
      this.stepDistance += tangentSpeed * deltaTime;
      if (this.stepDistance > 2.2) {
        this.stepDistance = 0;
        this.audio?.footstep();
      }
    }

    // First-person camera
    camera.position.copy(pos).addScaledVector(dir, this.eyeHeight);

    // Sky follows the camera and tracks the local horizon
    if (this.skyMesh && this.skyMaterial) {
      this.skyMesh.position.copy(camera.position);
      (this.skyMaterial.uniforms.upVector.value as THREE.Vector3).copy(dir);
    }
  }

  getPlayerObject(): THREE.Object3D {
    return this.playerObject;
  }

  getJetpackFuel(): number {
    return this.jetpackFuel;
  }

  clear(): void {
    this.scene.remove(this.group);
    this.scene.fog = null;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (obj.material instanceof THREE.Material) {
          obj.material.dispose();
        }
      }
    });
    this.group.clear();
    this.planetMesh = undefined;
    this.skyMesh = undefined;
    this.skyMaterial = undefined;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.playerObject);
  }
}
