import * as THREE from 'three';
import * as zlib from 'node:zlib';
import * as fs from 'node:fs';
import { PlanetSurface } from '../src/planet/PlanetSurface';
import { Biome } from '../src/galaxy/GalaxyGraph';

// --- Minimal PNG encoder (8-bit RGB) ---
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(width: number, height: number, rgb: Buffer): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    rgb.copy(raw, y * stride + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Generate using the REAL PlanetSurface code ---
const seed = Number(process.env.SEED ?? 2947);
const radius = Number(process.env.RADIUS ?? 400);
const biome = (process.env.BIOME ?? 'desert') as Biome;

const scene = new THREE.Scene();
const surface = new PlanetSurface(scene);
surface.loadPlanet(biome, seed, radius);

const W = 1024;
const H = 512;
const rgb = Buffer.alloc(W * H * 3);
const dir = new THREE.Vector3();
let hMin = Infinity;
let hMax = -Infinity;

for (let y = 0; y < H; y++) {
  const lat = (0.5 - (y + 0.5) / H) * Math.PI;
  for (let x = 0; x < W; x++) {
    const lon = ((x + 0.5) / W - 0.5) * Math.PI * 2;
    dir.set(
      Math.cos(lat) * Math.cos(lon),
      Math.sin(lat),
      Math.cos(lat) * Math.sin(lon),
    );
    const h = surface.terrainHeightAt(dir);
    hMin = Math.min(hMin, h);
    hMax = Math.max(hMax, h);

    // Color: water below sea level, else height gradient green->brown->white
    let r: number, g: number, b: number;
    if (h < 0) {
      const d = Math.min(1, -h / 30);
      r = 20 + 20 * (1 - d);
      g = 60 + 60 * (1 - d);
      b = 140 + 80 * (1 - d);
    } else {
      const t = Math.min(1, h / 60);
      r = 60 + 180 * t;
      g = 120 + 100 * t - 60 * t * t;
      b = 50 + 200 * Math.max(0, t - 0.6);
    }
    const i = (y * W + x) * 3;
    rgb[i] = Math.max(0, Math.min(255, r));
    rgb[i + 1] = Math.max(0, Math.min(255, g));
    rgb[i + 2] = Math.max(0, Math.min(255, b));
  }
}

fs.writeFileSync('/tmp/planet-heightmap.png', encodePNG(W, H, rgb));

// --- Local relief around the actual spawn point (first-person scale) ---
const spawn = surface.getPlayerObject().position.clone();
const spawnDir = spawn.clone().normalize();
let localMin = Infinity;
let localMax = -Infinity;
let localSum = 0;
let localCount = 0;
const probe = new THREE.Vector3();
const arcRadius = 50; // metres around the player
for (let i = 0; i < 2000; i++) {
  // random directions within arcRadius of spawnDir
  const angle = Math.random() * (arcRadius / radius);
  const phi = Math.random() * Math.PI * 2;
  const axis = new THREE.Vector3(
    Math.random() - 0.5,
    Math.random() - 0.5,
    Math.random() - 0.5,
  ).normalize();
  probe.copy(spawnDir).applyAxisAngle(axis, angle);
  const h = surface.terrainHeightAt(probe);
  localMin = Math.min(localMin, h);
  localMax = Math.max(localMax, h);
  localSum += h;
  localCount++;
}

// Mesh stats from the real generated geometry
const mesh = (surface as any).planetMesh as THREE.Mesh;
const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
let rMin = Infinity;
let rMax = -Infinity;
for (let i = 0; i < posAttr.count; i++) {
  const r = Math.sqrt(
    posAttr.getX(i) ** 2 + posAttr.getY(i) ** 2 + posAttr.getZ(i) ** 2,
  );
  rMin = Math.min(rMin, r);
  rMax = Math.max(rMax, r);
}

console.log(`planet radius: ${radius}, biome: ${biome}, seedOffset: ${seed % 10000}`);
console.log(`global height range: [${hMin.toFixed(1)}, ${hMax.toFixed(1)}]`);
console.log(`mesh vertex radius range: [${rMin.toFixed(1)}, ${rMax.toFixed(1)}] (${posAttr.count} verts)`);
console.log(`local relief within 50m of spawn: [${localMin.toFixed(1)}, ${localMax.toFixed(1)}], mean ${(localSum / localCount).toFixed(1)}`);
console.log(`spawn position: ${spawn.toArray().map((v) => v.toFixed(1)).join(', ')}`);
console.log('wrote /tmp/planet-heightmap.png');

// --- Local hillshaded relief map around spawn (~first-person scale) ---
// Top-down view of a 300x300m patch centered on the spawn point, shaded
// as if lit from the upper left, to visualize walkable terrain relief.
const PATCH = 300; // metres across
const RES = 512;
const localRgb = Buffer.alloc(RES * RES * 3);
const heights = new Float32Array(RES * RES);

// Build an orthonormal tangent frame at spawn
const north = new THREE.Vector3(0, 1, 0);
if (Math.abs(spawnDir.dot(north)) > 0.9) north.set(1, 0, 0);
const east = new THREE.Vector3().crossVectors(spawnDir, north).normalize();
const up2 = new THREE.Vector3().crossVectors(east, spawnDir).normalize();

for (let y = 0; y < RES; y++) {
  for (let x = 0; x < RES; x++) {
    const dx = ((x + 0.5) / RES - 0.5) * PATCH;
    const dy = ((y + 0.5) / RES - 0.5) * PATCH;
    // Move along the tangent plane, then project back onto the sphere
    const p = spawnDir
      .clone()
      .addScaledVector(east, dx / radius)
      .addScaledVector(up2, dy / radius)
      .normalize();
    heights[y * RES + x] = surface.terrainHeightAt(p);
  }
}

for (let y = 0; y < RES; y++) {
  for (let x = 0; x < RES; x++) {
    const hL = heights[y * RES + Math.max(0, x - 1)];
    const hR = heights[y * RES + Math.min(RES - 1, x + 1)];
    const hU = heights[Math.max(0, y - 1) * RES + x];
    const hD = heights[Math.min(RES - 1, y + 1) * RES + x];
    const cellSize = PATCH / RES;
    // Surface normal from height gradients
    const n = new THREE.Vector3(hL - hR, 2 * cellSize, hU - hD).normalize();
    const light = new THREE.Vector3(-0.5, 0.7, -0.5).normalize();
    const shade = Math.max(0.25, n.dot(light));
    const h = heights[y * RES + x];
    const t = Math.max(0, Math.min(1, (h + 20) / 60));
    const i = (y * RES + x) * 3;
    localRgb[i] = Math.min(255, (90 + 140 * t) * shade);
    localRgb[i + 1] = Math.min(255, (130 + 90 * t) * shade);
    localRgb[i + 2] = Math.min(255, (70 + 160 * Math.max(0, t - 0.5)) * shade);
  }
}
fs.writeFileSync('/tmp/planet-local-relief.png', encodePNG(RES, RES, localRgb));
console.log('wrote /tmp/planet-local-relief.png');
