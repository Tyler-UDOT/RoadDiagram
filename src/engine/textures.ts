/**
 * Deterministic seeded canvas-generated seamless texture tiles (PNG data URIs).
 * Zero SVG <filter> usage ensures universal browser rendering, crisp SVG downloads,
 * and reliable high-DPI PDF exports.
 */

export interface TextureBundle {
  asphalt: string;
  asphaltDark: string;
  concrete: string;
  grass: string;
  apronBrick: string;
  water: string;
  rock: string;
  gravel: string;
}

let cachedBundle: TextureBundle | null = null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoiseTile(
  size: number,
  seed: number,
  base: [number, number, number],
  spread: number,
  speckleRate = 0.08,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rng = mulberry32(seed);

  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 2 * spread;
    let boost = 0;
    if (rng() < speckleRate) {
      boost = rng() > 0.45 ? spread * 0.9 : -spread * 0.85;
    }
    data[i] = Math.max(0, Math.min(255, base[0] + n + boost));
    data[i + 1] = Math.max(0, Math.min(255, base[1] + n + boost));
    data[i + 2] = Math.max(0, Math.min(255, base[2] + n + boost));
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function makeGrassTile(size: number, seed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rng = mulberry32(seed);

  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 18;
    const warm = (rng() - 0.5) * 10;
    data[i] = Math.max(0, Math.min(255, 118 + n + warm));
    data[i + 1] = Math.max(0, Math.min(255, 148 + n));
    data[i + 2] = Math.max(0, Math.min(255, 86 + n * 0.7));
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = 'rgba(72, 98, 46, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 4, y - 2 - rng() * 3);
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

function makeApronBrickTile(size: number, seed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const rng = mulberry32(seed);
  ctx.fillStyle = '#9C6B53';
  ctx.fillRect(0, 0, size, size);

  const brickW = 16;
  const brickH = 8;
  for (let row = 0; row < size / brickH; row++) {
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let col = -1; col < size / brickW + 1; col++) {
      const shade = Math.round((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${156 + shade}, ${105 + Math.round(shade * 0.7)}, ${82 + Math.round(shade * 0.5)})`;
      ctx.fillRect(col * brickW + offset + 1, row * brickH + 1, brickW - 2, brickH - 2);
    }
  }
  return canvas.toDataURL('image/png');
}

function makeWaterTile(size: number, seed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const rng = mulberry32(seed);
  ctx.fillStyle = '#4B8BB5';
  ctx.fillRect(0, 0, size, size);

  // Subtle flowing current bands & light ripples
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 12 + rng() * 24;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(220, 242, 255, 0.34)' : 'rgba(38, 86, 122, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.5, y + (rng() - 0.5) * 4, x + w, y);
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

function makeCanyonRockTile(size: number, seed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const rng = mulberry32(seed);
  // Utah canyon warm granite / red-rock sandstone strata
  ctx.fillStyle = '#9D8370';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rw = 10 + rng() * 26;
    const rh = 4 + rng() * 10;
    const s = Math.round((rng() - 0.5) * 34);
    ctx.fillStyle = `rgb(${154 + s}, ${126 + Math.round(s * 0.8)}, ${106 + Math.round(s * 0.6)})`;
    ctx.fillRect(x, y, rw, rh);
  }
  return canvas.toDataURL('image/png');
}

function makeGravelTile(size: number, seed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const rng = mulberry32(seed);
  ctx.fillStyle = '#B9AEA0';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.2;
    const shade = Math.round(145 + rng() * 75);
    ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}

export function getTextureBundle(): TextureBundle | null {
  if (typeof document === 'undefined') return null;
  if (cachedBundle) return cachedBundle;
  cachedBundle = {
    asphalt: makeNoiseTile(128, 101, [126, 129, 133], 15, 0.12),
    asphaltDark: makeNoiseTile(128, 202, [106, 109, 114], 14, 0.12),
    concrete: makeNoiseTile(128, 303, [202, 204, 202], 9, 0.06),
    grass: makeGrassTile(128, 404),
    apronBrick: makeApronBrickTile(64, 505),
    water: makeWaterTile(128, 606),
    rock: makeCanyonRockTile(128, 707),
    gravel: makeGravelTile(96, 808),
  };
  return cachedBundle;
}

/**
 * Builds the texture tiles during browser idle time so the first switch to the
 * "textured" style doesn't block the main thread. Safe to call repeatedly.
 */
export function prewarmTextureBundle(): void {
  if (typeof window === 'undefined' || cachedBundle) return;
  const w = window as unknown as {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  };
  if (w.requestIdleCallback) w.requestIdleCallback(() => getTextureBundle(), { timeout: 4000 });
  else window.setTimeout(() => getTextureBundle(), 1500);
}
