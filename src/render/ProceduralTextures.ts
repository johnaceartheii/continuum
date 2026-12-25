import * as THREE from 'three';

function createRNG(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Tileable 2D value noise: integer lattice wraps at `period` cells so the
// resulting texture repeats seamlessly.
function tileableNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const wrap = (v: number) => ((v % period) + period) % period;

  const hash = (hx: number, hy: number) => {
    let h = (Math.imul(wrap(hx), 374761393) + Math.imul(wrap(hy), 668265263) + Math.imul(seed, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  };

  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const v00 = hash(xi, yi);
  const v10 = hash(xi + 1, yi);
  const v01 = hash(xi, yi + 1);
  const v11 = hash(xi + 1, yi + 1);
  const v0 = v00 + (v10 - v00) * sx;
  const v1 = v01 + (v11 - v01) * sx;
  return v0 + (v1 - v0) * sy;
}

function fbmTexture(
  size: number,
  seed: number,
  baseFreq: number,
  octaves: number,
  contrast: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let amp = 1;
      let freq = baseFreq;
      let sum = 0;
      let maxAmp = 0;
      for (let o = 0; o < octaves; o++) {
        sum += amp * tileableNoise((x / size) * freq, (y / size) * freq, freq, seed + o * 97);
        maxAmp += amp;
        amp *= 0.5;
        freq *= 2;
      }
      const n = sum / maxAmp;
      // Map noise into [1-contrast, 1] so it multiplies over base colors
      const v = Math.round(255 * (1 - contrast + contrast * n));
      const i = (y * size + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Grayscale mottled noise for rock/terrain detail (multiplies over color). */
export function makeRockTexture(seed = 7, size = 256): THREE.CanvasTexture {
  return fbmTexture(size, seed, 4, 5, 0.45);
}

/** Sci-fi metal panels with seams, shade variation and rivets. */
export function makePanelTexture(baseColor: number, seed = 3, size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  const rng = createRNG(seed);
  const base = new THREE.Color(baseColor);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Panel grid with per-panel shade variation
  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;
  for (let py = 0; py < rows; py++) {
    for (let px = 0; px < cols; px++) {
      const shade = 0.85 + rng() * 0.3;
      const c = base.clone().multiplyScalar(shade);
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.fillRect(px * cw + 1, py * ch + 1, cw - 2, ch - 2);
    }
  }

  // Panel seams
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= cols; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cw, 0);
    ctx.lineTo(i * cw, size);
    ctx.stroke();
  }
  for (let i = 0; i <= rows; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * ch);
    ctx.lineTo(size, i * ch);
    ctx.stroke();
  }

  // Rivets along seams
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  for (let i = 0; i <= cols; i++) {
    for (let j = 0; j < 8; j++) {
      ctx.beginPath();
      ctx.arc(i * cw, (j + 0.5) * (size / 8), 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Grime speckle
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng() - 0.5) * 24;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
