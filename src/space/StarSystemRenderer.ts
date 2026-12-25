import * as THREE from 'three';
import { StarSystem, CelestialBodyData, BodyType, Biome, GalaxyGraph } from '../galaxy/GalaxyGraph';
import { AsteroidField } from '../mining/AsteroidField';
import { makePanelTexture } from '../render/ProceduralTextures';

interface BodyMesh {
  data: CelestialBodyData;
  mesh: THREE.Mesh;
  orbitAngle: number;
}

export class StarSystemRenderer {
  private group = new THREE.Group();
  private starMesh?: THREE.Mesh;
  private starLight?: THREE.PointLight;
  private bodies: BodyMesh[] = [];
  private starfield: THREE.Points;
  private stationMesh?: THREE.Group;
  private asteroidField?: AsteroidField;
  private nebula: THREE.Mesh;

  constructor(
    private scene: THREE.Scene,
    private galaxy: GalaxyGraph,
  ) {
    this.starfield = this.createStarfield();
    scene.add(this.starfield);
    this.nebula = this.createNebula();
    scene.add(this.nebula);
  }

  private createNebula(): THREE.Mesh {
    // Large background sphere with a procedural nebula gradient shader
    const geometry = new THREE.SphereGeometry(15000, 32, 16);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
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
        varying vec3 vWorldPosition;
        // Cheap 3D value noise
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.0;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 dir = normalize(vWorldPosition);
          float n = fbm(dir * 3.0);
          float n2 = fbm(dir * 6.0 + 10.0);
          // Deep space palette: dark blue/purple with magenta hints
          vec3 colA = vec3(0.005, 0.008, 0.02);
          vec3 colB = vec3(0.03, 0.01, 0.06);
          vec3 colC = vec3(0.08, 0.02, 0.10);
          vec3 col = mix(colA, colB, smoothstep(0.3, 0.7, n));
          col = mix(col, colC, smoothstep(0.5, 0.9, n2) * 0.6);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    return new THREE.Mesh(geometry, material);
  }

  private createStarfield(): THREE.Points {
    const starCount = 12000;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const color = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      // Random points on a large sphere
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 8000 + Math.random() * 2000;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      // Star colors: blue-white to orange, with a few bright ones
      const temp = Math.random();
      const bright = Math.random() > 0.97;
      color.setHSL(0.6 - temp * 0.15, 0.3 + Math.random() * 0.5, bright ? 1.0 : 0.5 + Math.random() * 0.4);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;

      sizes[i] = bright ? 10 + Math.random() * 10 : 3 + Math.random() * 3;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (5000.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          float alpha = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return new THREE.Points(geometry, material);
  }

  loadSystem(system: StarSystem): void {
    this.clear();

    const starData = system.bodies.find((b) => b.type === BodyType.Star);
    if (!starData) return;

    const starColor = this.galaxy.getStarColor(system.starClass);

    // Create the star
    const starGeometry = new THREE.SphereGeometry(starData.radius, 32, 32);
    const starMaterial = new THREE.MeshBasicMaterial({ color: starColor });
    this.starMesh = new THREE.Mesh(starGeometry, starMaterial);
    this.group.add(this.starMesh);

    // Star glow
    const glowGeometry = new THREE.SphereGeometry(starData.radius * 1.5, 32, 32);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: starColor,
      transparent: true,
      opacity: 0.15,
      side: THREE.BackSide,
    });
    const glowMesh = new THREE.Mesh(glowGeometry, glowMaterial);
    this.group.add(glowMesh);

    // Star light
    this.starLight = new THREE.PointLight(starColor, 3, 0, 0.5);
    this.group.add(this.starLight);

    // Ambient light so dark sides aren't pure black
    const ambient = new THREE.AmbientLight(0x222244, 0.5);
    this.group.add(ambient);

    // Create orbiting bodies
    for (const bodyData of system.bodies) {
      if (bodyData.type === BodyType.Star) continue;

      const geometry = new THREE.SphereGeometry(bodyData.radius, 24, 24);
      const material = this.createBodyMaterial(bodyData);
      const mesh = new THREE.Mesh(geometry, material);

      this.group.add(mesh);

      // Atmosphere rim glow for planets with atmospheres
      if (this.hasAtmosphere(bodyData)) {
        const atmoColor = this.atmosphereColor(bodyData);
        const atmoGeo = new THREE.SphereGeometry(bodyData.radius * 1.12, 24, 24);
        const atmoMat = new THREE.ShaderMaterial({
          uniforms: {
            glowColor: { value: new THREE.Color(atmoColor) },
          },
          vertexShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
              vNormal = normalize(mat3(modelMatrix) * normal);
              vViewDir = normalize(cameraPosition - worldPos.xyz);
              gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
          `,
          fragmentShader: `
            uniform vec3 glowColor;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float rim = 1.0 - max(dot(vNormal, vViewDir), 0.0);
              float intensity = pow(rim, 3.0) * 0.9;
              gl_FragColor = vec4(glowColor * intensity, intensity);
            }
          `,
          transparent: true,
          blending: THREE.AdditiveBlending,
          side: THREE.FrontSide,
          depthWrite: false,
        });
        const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
        mesh.add(atmoMesh); // Follows planet position/rotation
      }

      this.bodies.push({
        data: bodyData,
        mesh,
        orbitAngle: bodyData.orbitPhase,
      });

      // Orbit line
      const orbitPoints: THREE.Vector3[] = [];
      const segments = 64;
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        orbitPoints.push(new THREE.Vector3(
          Math.cos(angle) * bodyData.orbitRadius,
          0,
          Math.sin(angle) * bodyData.orbitRadius,
        ));
      }
      const orbitGeometry = new THREE.BufferGeometry().setFromPoints(orbitPoints);
      const orbitMaterial = new THREE.LineBasicMaterial({
        color: 0x334455,
        transparent: true,
        opacity: 0.3,
      });
      const orbitLine = new THREE.Line(orbitGeometry, orbitMaterial);
      orbitLine.rotation.x = bodyData.orbitInclination;
      this.group.add(orbitLine);
    }

    // Create station if the system has one
    if (system.station) {
      this.stationMesh = this.createStationMesh(system.station);
      this.stationMesh.position.set(
        system.station.position.x,
        system.station.position.y,
        system.station.position.z,
      );
      this.group.add(this.stationMesh);
    }

    // Create asteroid belts between planetary orbits
    const orbitRadii = system.bodies
      .filter((b) => b.type !== BodyType.Star)
      .map((b) => b.orbitRadius);
    this.asteroidField = new AsteroidField(system.id, orbitRadii);
    this.group.add(this.asteroidField.group);

    this.scene.add(this.group);
  }

  private createStationMesh(station: { radius: number; type: string }): THREE.Group {
    const g = new THREE.Group();
    const r = station.radius;
    const panelTex = makePanelTexture(0x8899aa, 23);
    panelTex.repeat.set(4, 2);

    // Main habitat ring
    const ringGeo = new THREE.TorusGeometry(r, r * 0.15, 16, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: panelTex,
      metalness: 0.8,
      roughness: 0.35,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    // Central spindle
    const spindleGeo = new THREE.CylinderGeometry(r * 0.2, r * 0.3, r * 2.5, 8);
    const spindleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: panelTex,
      metalness: 0.7,
      roughness: 0.4,
    });
    const spindle = new THREE.Mesh(spindleGeo, spindleMat);
    g.add(spindle);

    // Docking arms
    const armCount = 4;
    for (let i = 0; i < armCount; i++) {
      const angle = (i / armCount) * Math.PI * 2;
      const armGeo = new THREE.BoxGeometry(r * 0.8, r * 0.1, r * 0.15);
      const arm = new THREE.Mesh(armGeo, spindleMat);
      arm.position.set(Math.cos(angle) * r * 0.6, 0, Math.sin(angle) * r * 0.6);
      arm.rotation.y = -angle;
      g.add(arm);
    }

    // Navigation lights
    const lightColors = [0xff4444, 0x44ff44, 0x4444ff, 0xffff44];
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const lightGeo = new THREE.SphereGeometry(r * 0.05, 8, 8);
      const lightMat = new THREE.MeshBasicMaterial({ color: lightColors[i] });
      const light = new THREE.Mesh(lightGeo, lightMat);
      light.position.set(Math.cos(angle) * r, r * 0.2, Math.sin(angle) * r);
      g.add(light);

      const pointLight = new THREE.PointLight(lightColors[i], 0.5, r * 3);
      pointLight.position.copy(light.position);
      g.add(pointLight);
    }

    // Station type indicator color
    const typeColors: Record<string, number> = {
      trade_port: 0x44aaff,
      mining_outpost: 0xffaa44,
      research_lab: 0xaa44ff,
      free_port: 0x44ff88,
    };
    const beaconGeo = new THREE.SphereGeometry(r * 0.1, 8, 8);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: typeColors[station.type] ?? 0xffffff,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = r * 1.5;
    g.add(beacon);

    return g;
  }

  private hasAtmosphere(data: CelestialBodyData): boolean {
    if (data.type === BodyType.Ocean
      || data.type === BodyType.Desert
      || data.type === BodyType.Tundra
      || data.type === BodyType.GasGiant) return true;
    return data.biome === Biome.Toxic || data.biome === Biome.Tropical;
  }

  private atmosphereColor(data: CelestialBodyData): number {
    if (data.biome === Biome.Toxic) return 0x88ff88;
    if (data.biome === Biome.Tropical) return 0x88ffcc;
    switch (data.type) {
      case BodyType.Ocean: return 0x66aaff;
      case BodyType.Desert: return 0xffcc88;
      case BodyType.Tundra: return 0xaaccff;
      case BodyType.GasGiant: return 0xffaa66;
      default: return 0x8899bb;
    }
  }

  private createBodyMaterial(data: CelestialBodyData): THREE.Material {
    switch (data.type) {
      case BodyType.GasGiant:
        return new THREE.MeshStandardMaterial({
          color: this.gasGiantColor(data.id),
          roughness: 0.9,
          metalness: 0.1,
        });
      case BodyType.Ocean:
        return new THREE.MeshStandardMaterial({
          color: 0x2266aa,
          roughness: 0.3,
          metalness: 0.1,
          emissive: 0x112244,
          emissiveIntensity: 0.3,
        });
      case BodyType.Desert:
        return new THREE.MeshStandardMaterial({
          color: 0xccaa66,
          roughness: 0.95,
        });
      case BodyType.Tundra:
      case BodyType.Ice:
        return new THREE.MeshStandardMaterial({
          color: 0xddeeff,
          roughness: 0.4,
          metalness: 0.1,
        });
      case BodyType.Rocky:
      case BodyType.Moon:
        return new THREE.MeshStandardMaterial({
          color: 0x888877,
          roughness: 1.0,
        });
      default:
        return new THREE.MeshStandardMaterial({ color: 0x888888 });
    }
  }

  private gasGiantColor(id: string): number {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = id.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = ((hash % 360) + 360) % 360 / 360;
    const color = new THREE.Color();
    color.setHSL(hue, 0.5, 0.5, THREE.SRGBColorSpace);
    return color.getHex();
  }

  update(deltaTime: number): void {
    // Rotate star
    if (this.starMesh) {
      this.starMesh.rotation.y += deltaTime * 0.01;
    }

    // Orbit bodies
    for (const body of this.bodies) {
      body.orbitAngle += deltaTime * (Math.PI * 2 / body.data.orbitPeriod) * 100;
      const x = Math.cos(body.orbitAngle) * body.data.orbitRadius;
      const z = Math.sin(body.orbitAngle) * body.data.orbitRadius;
      body.mesh.position.set(x, 0, z);
      body.mesh.rotation.y += deltaTime * 0.1;
    }

    // Slow starfield rotation for parallax
    this.starfield.rotation.y += deltaTime * 0.001;

    // Rotate station ring
    if (this.stationMesh) {
      this.stationMesh.rotation.y += deltaTime * 0.05;
    }

    // Update asteroids
    if (this.asteroidField) {
      this.asteroidField.update(deltaTime);
    }
  }

  getBodyWorldPosition(bodyId: string): THREE.Vector3 | null {
    const body = this.bodies.find((b) => b.data.id === bodyId);
    if (!body) return null;
    return body.mesh.position.clone();
  }

  getStarPosition(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, 0);
  }

  getStationWorldPosition(): THREE.Vector3 | null {
    if (!this.stationMesh) return null;
    return this.stationMesh.position.clone();
  }

  getAsteroidField(): AsteroidField | null {
    return this.asteroidField ?? null;
  }

  /** Hide the space starfield/nebula when on a planet surface. */
  setSpaceBackgroundVisible(visible: boolean): void {
    this.starfield.visible = visible;
    this.nebula.visible = visible;
  }

  getGroup(): THREE.Group {
    return this.group;
  }

  clear(): void {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (obj.material instanceof THREE.Material) {
          obj.material.dispose();
        } else if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        }
      }
    });
    this.group.clear();
    this.bodies = [];
    this.starMesh = undefined;
    this.starLight = undefined;
    this.stationMesh = undefined;
    if (this.asteroidField) {
      this.asteroidField.clear();
      this.asteroidField = undefined;
    }
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.starfield);
    this.starfield.geometry.dispose();
    (this.starfield.material as THREE.Material).dispose();
    this.scene.remove(this.nebula);
    this.nebula.geometry.dispose();
    (this.nebula.material as THREE.Material).dispose();
  }
}
