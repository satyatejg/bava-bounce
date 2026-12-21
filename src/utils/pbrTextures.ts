import { DynamicTexture, Scene, Texture } from '@babylonjs/core';

export interface PBRMapSet {
  albedo: DynamicTexture;
  bump: DynamicTexture;
  metallicRoughness?: DynamicTexture;
}

/**
 * Sophisticated coastal Vizag palette constants (no harsh neon/rainbow clutter).
 */
export const VIZAG_PALETTE = {
  deepOceanTeal: '#0f5c6e',
  seaGlassTurquoise: '#2ca3a6',
  softSeafoam: '#7fd1cb',
  warmSandBeige: '#e6d1aa',
  sunlitCream: '#f4ede0',
  softOffWhite: '#eae2d3',
  mutedCoral: '#d96f59',
  terracotta: '#c25a41',
  naturalPalmGreen: '#3b7a48',
  foliageOliveGreen: '#558f50',
  softSkyBlue: '#76b9de',
  warmSunlight: '#ffd994',
  indigoDenim: '#2f4c6e',
  teakWood: '#b8834d',
  coastalSlate: '#475b6d',
} as const;

/**
 * Converts a scalar height buffer [0..1] into a tangent-space normal map DynamicTexture.
 */
function buildNormalMapFromHeight(
  name: string,
  size: number,
  height: Float32Array,
  strength: number,
  scene: Scene
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hU = height[ym * size + x];
      const hD = height[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

function hash2(x: number, y: number, seed = 13.37): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed = 1): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed = 1): number {
  return (
    smoothNoise(x, y, seed) * 0.55 +
    smoothNoise(x * 2.1, y * 2.1, seed + 5) * 0.3 +
    smoothNoise(x * 4.3, y * 4.3, seed + 11) * 0.15
  );
}

/**
 * Natural weathered coastal stone / painted concrete PBR maps.
 */
export function createCoastalStoneMaps(scene: Scene): PBRMapSet {
  const size = 256;
  const albedo = new DynamicTexture('stoneAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.045, y * 0.045, 2.4);
      const grain = hash2(x, y, 9.1) * 0.08;
      const edgeWear = Math.min(1, Math.min(x, y, size - 1 - x, size - 1 - y) / 18);
      const h = n * 0.8 + grain;
      height[y * size + x] = h;

      // Warm limestone-cream with subtle weathered sand-olive undertones
      const shade = 0.84 + n * 0.16 - (1 - edgeWear) * 0.1;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.round(234 * shade));
      img.data[idx + 1] = Math.min(255, Math.round(223 * shade));
      img.data[idx + 2] = Math.min(255, Math.round(202 * shade));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;

  const bump = buildNormalMapFromHeight('stoneNormal', size, height, 3.2, scene);
  return { albedo, bump };
}

/**
 * Weathered terracotta/concrete slab with jagged fissures & recessed fractures.
 */
export function createCrackedConcreteMaps(scene: Scene): PBRMapSet {
  const size = 256;
  const albedo = new DynamicTexture('crumbleAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const height = new Float32Array(size * size);

  // Base dusty terracotta-sandstone tone
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.055, y * 0.055, 7.2);
      height[y * size + x] = 0.65 + n * 0.35;
      const idx = (y * size + x) * 4;
      const s = 0.82 + n * 0.2;
      img.data[idx] = Math.round(204 * s);
      img.data[idx + 1] = Math.round(122 * s);
      img.data[idx + 2] = Math.round(92 * s);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Paint deep cracks & carve them into height buffer
  ctx.strokeStyle = '#5a2b1e';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const cracks = [
    [
      [35, 10],
      [78, 72],
      [62, 134],
      [104, 210],
      [92, 250],
    ],
    [
      [178, 4],
      [148, 86],
      [182, 148],
      [154, 246],
    ],
    [
      [78, 72],
      [148, 86],
    ],
  ];
  for (const path of cracks) {
    ctx.beginPath();
    path.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  }

  // Extract crack darkness back into height map for deep normal-mapped fractures
  const cracked = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < size * size; i++) {
    const lum = cracked.data[i * 4] / 255;
    if (lum < 0.45) {
      height[i] *= 0.25;
    }
  }

  albedo.update();
  const bump = buildNormalMapFromHeight('crumbleNormal', size, height, 4.8, scene);
  return { albedo, bump };
}

/**
 * Smooth wet glazed coastal ceramic tiles with bevelled mortar seams.
 */
export function createWetTileMaps(scene: Scene): PBRMapSet {
  const size = 256;
  const albedo = new DynamicTexture('wetTileAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const height = new Float32Array(size * size);

  const tiles = 4;
  const tileSize = size / tiles;
  const grout = 5;

  // Grout background
  ctx.fillStyle = '#cbe4e3';
  ctx.fillRect(0, 0, size, size);

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = (tx + ty) % 2 === 0 ? '#2b9ea2' : '#3eb5b3';
      ctx.fillStyle = shade;
      ctx.fillRect(
        tx * tileSize + grout,
        ty * tileSize + grout,
        tileSize - grout * 2,
        tileSize - grout * 2
      );

      // Subtle inner tile glaze gradient
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(
        tx * tileSize + grout + 3,
        ty * tileSize + grout + 3,
        tileSize - grout * 2 - 6,
        10
      );
    }
  }

  // Height map: raised smooth tiles, recessed grout lines
  for (let y = 0; y < size; y++) {
    const ly = y % tileSize;
    for (let x = 0; x < size; x++) {
      const lx = x % tileSize;
      const dx = Math.min(lx, tileSize - lx);
      const dy = Math.min(ly, tileSize - ly);
      const edge = Math.min(dx, dy);
      const h = edge < grout ? 0.15 : Math.min(1, 0.6 + (edge - grout) * 0.08);
      height[y * size + x] = h;
    }
  }

  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  const bump = buildNormalMapFromHeight('wetTileNormal', size, height, 3.6, scene);
  return { albedo, bump };
}

/**
 * Natural honey-teak wooden planks for moving ferry-deck platforms & pier.
 */
export function createTeakWoodMaps(scene: Scene): PBRMapSet {
  const size = 256;
  const albedo = new DynamicTexture('teakAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const plankH = 64;
  for (let y = 0; y < size; y++) {
    const plankIdx = Math.floor(y / plankH);
    const py = y % plankH;
    const isSeam = py < 3 || py > plankH - 3;
    const plankTint = 0.92 + (plankIdx % 3) * 0.05;

    for (let x = 0; x < size; x++) {
      const grain = fbm(x * 0.02, y * 0.16 + plankIdx * 4.7, 3.3);
      const h = isSeam ? 0.15 : 0.72 + grain * 0.25;
      height[y * size + x] = h;

      const s = isSeam ? 0.45 : (0.85 + grain * 0.22) * plankTint;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.round(188 * s));
      img.data[idx + 1] = Math.min(255, Math.round(133 * s));
      img.data[idx + 2] = Math.min(255, Math.round(78 * s));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;

  const bump = buildNormalMapFromHeight('teakNormal', size, height, 3.4, scene);
  return { albedo, bump };
}

/**
 * Bava's tasteful muted-coral cotton Henley T-shirt with subtle cream & deep-teal stripe.
 */
export function createBavaShirtMaps(scene: Scene): PBRMapSet {
  const size = 256;
  const albedo = new DynamicTexture('bavaShirtAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const height = new Float32Array(size * size);

  // Muted coastal coral base
  ctx.fillStyle = VIZAG_PALETTE.mutedCoral;
  ctx.fillRect(0, 0, size, size);

  // Clean architectural chest band (deep ocean teal + warm cream)
  ctx.fillStyle = VIZAG_PALETTE.deepOceanTeal;
  ctx.fillRect(0, 102, size, 28);
  ctx.fillStyle = VIZAG_PALETTE.sunlitCream;
  ctx.fillRect(0, 132, size, 10);

  // Subtle cotton weave micro-texture
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const weave = ((x % 3 === 0 ? 0.5 : 0) + (y % 3 === 0 ? 0.5 : 0)) * 0.4 + hash2(x, y, 1.9) * 0.15;
      height[y * size + x] = 0.5 + weave;
    }
  }

  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  const bump = buildNormalMapFromHeight('bavaShirtNormal', size, height, 1.6, scene);
  return { albedo, bump };
}

/**
 * Indigo-slate twill denim texture for Bava's casual trousers.
 */
export function createDenimMaps(scene: Scene): PBRMapSet {
  const size = 256;
  const albedo = new DynamicTexture('denimAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const twill = ((x + y) % 4 === 0 ? 0.35 : 0.7) + hash2(x, y, 4.4) * 0.15;
      height[y * size + x] = twill;
      const shade = 0.88 + twill * 0.16;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(48 * shade);
      img.data[idx + 1] = Math.round(77 * shade);
      img.data[idx + 2] = Math.round(112 * shade);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;

  const bump = buildNormalMapFromHeight('denimNormal', size, height, 1.9, scene);
  return { albedo, bump };
}

/**
 * Subtle coastal stucco plaster texture for Vizag buildings.
 */
export function createStuccoNormalMap(scene: Scene): DynamicTexture {
  const size = 128;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      height[y * size + x] = fbm(x * 0.08, y * 0.08, 12.1);
    }
  }
  return buildNormalMapFromHeight('stuccoNormal', size, height, 1.8, scene);
}

/**
 * Fibrous ringed palm bark PBR maps.
 */
export function createPalmBarkMaps(scene: Scene): PBRMapSet {
  const size = 128;
  const albedo = new DynamicTexture('palmBarkAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const ring = (y % 18) / 18;
    const ridge = ring < 0.25 ? 0.35 : 0.85;
    for (let x = 0; x < size; x++) {
      const fiber = fbm(x * 0.2, y * 0.06, 5.5);
      height[y * size + x] = ridge * 0.7 + fiber * 0.3;
      const s = 0.75 + ridge * 0.2 + fiber * 0.12;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(138 * s);
      img.data[idx + 1] = Math.round(98 * s);
      img.data[idx + 2] = Math.round(64 * s);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  const bump = buildNormalMapFromHeight('palmBarkNormal', size, height, 3.0, scene);
  return { albedo, bump };
}
