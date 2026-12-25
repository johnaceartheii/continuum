import * as THREE from 'three';
import { StarSystem, CelestialBodyData, BodyType, GalaxyGraph } from '../galaxy/GalaxyGraph';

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

  constructor(
    private scene: THREE.Scene,
    private galaxy: GalaxyGraph,
  ) {
    this.starfield = this.createStarfield();
    scene.add(this.starfield);
  }

  private createStarfield(): THREE.Points {
    const starCount = 5000;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const color = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      // Random points on a large sphere
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 8000 + Math.random() * 2000;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      // Star colors: blue-white to orange
      const temp = Math.random();
      color.setHSL(0.6 - temp * 0.15, 0.3 + Math.random() * 0.5, 0.7 + Math.random() * 0.3);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 3,
      vertexColors: true,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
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

    this.scene.add(this.group);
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
    color.setHSL(hue, 0.5, 0.5);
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
  }

  getBodyWorldPosition(bodyId: string): THREE.Vector3 | null {
    const body = this.bodies.find((b) => b.data.id === bodyId);
    if (!body) return null;
    return body.mesh.position.clone();
  }

  getStarPosition(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, 0);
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
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.starfield);
    this.starfield.geometry.dispose();
    (this.starfield.material as THREE.Material).dispose();
  }
}
