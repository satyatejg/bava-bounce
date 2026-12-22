import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

export interface PBRMapSet {
  albedo: DynamicTexture;
  bump: DynamicTexture | null;
}

/**
 * Sophisticated coastal Vizag palette constants.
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

interface CachedMaps {
  stone?: PBRMapSet;
  cracked?: PBRMapSet;
  wetTile?: PBRMapSet;
  teak?: PBRMapSet;
  shirt?: PBRMapSet;
  denim?: PBRMapSet;
  stuccoNormal?: DynamicTexture;
  palmBark?: PBRMapSet;
}

const sceneCache = new WeakMap<Scene, CachedMaps>();

function getCache(scene: Scene): CachedMaps {
  let entry = sceneCache.get(scene);
  if (!entry) {
    entry = {};
    sceneCache.set(scene, entry);
  }
  return entry;
}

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
    const ym = (y - 1 + size) & (size - 1);
    const yp = (y + 1) & (size - 1);
    const rowOff = y * size;
    const ymOff = ym * size;
    const ypOff = yp * size;

    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) & (size - 1);
      const xp = (x + 1) & (size - 1);

      const dx = (height[rowOff + xm] - height[rowOff + xp]) * strength;
      const dy = (height[ymOff + x] - height[ypOff + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1.0);

      const idx = (rowOff + x) * 4;
      data[idx] = ((dx * invLen) * 0.5 + 0.5) * 255;
      data[idx + 1] = ((dy * invLen) * 0.5 + 0.5) * 255;
      data[idx + 2] = (invLen * 0.5 + 0.5) * 255;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

/** Fast deterministic integer hash (avoids Math.sin overhead inside per-pixel loops). */
function hash2(x: number, y: number, seed = 13): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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
    smoothNoise(x, y, seed) * 0.58 +
    smoothNoise(x * 2.1, y * 2.1, seed + 5) * 0.28 +
    smoothNoise(x * 4.3, y * 4.3, seed + 11) * 0.14
  );
}

/**
 * Natural weathered coastal stone / painted concrete PBR maps (cached per scene).
 */
export function createCoastalStoneMaps(scene: Scene, size = 256, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.stone) return cache.stone;

  const albedo = new DynamicTexture('stoneAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = includeNormalMap ? new Float32Array(size * size) : null;
  const scale = 256 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = x * scale;
      const sy = y * scale;
      const n = fbm(sx * 0.045, sy * 0.045, 2);
      if (height) {
        height[y * size + x] = n * 0.8 + hash2(x, y, 9) * 0.08;
      }
      const edgeWear = Math.min(1, Math.min(sx, sy, 255 - sx, 255 - sy) / 18);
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

  const bump = height ? buildNormalMapFromHeight('stoneNormal', size, height, 3.2, scene) : null;
  cache.stone = { albedo, bump };
  return cache.stone;
}

/**
 * Weathered terracotta/concrete slab with jagged fissures & recessed fractures (cached per scene).
 */
export function createCrackedConcreteMaps(scene: Scene, size = 256, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.cracked) return cache.cracked;

  const albedo = new DynamicTexture('crumbleAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const height = includeNormalMap ? new Float32Array(size * size) : null;
  const scale = 256 / size;

  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * scale * 0.055, y * scale * 0.055, 7);
      if (height) height[y * size + x] = 0.65 + n * 0.35;
      const idx = (y * size + x) * 4;
      const s = 0.82 + n * 0.2;
      img.data[idx] = Math.round(204 * s);
      img.data[idx + 1] = Math.round(122 * s);
      img.data[idx + 2] = Math.round(92 * s);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const k = size / 256;
  ctx.strokeStyle = '#5a2b1e';
  ctx.lineWidth = Math.max(2, 4 * k);
  ctx.lineCap = 'round';
  const cracks = [
    [[35, 10], [78, 72], [62, 134], [104, 210], [92, 250]],
    [[178, 4], [148, 86], [182, 148], [154, 246]],
    [[78, 72], [148, 86]],
  ];
  for (const path of cracks) {
    ctx.beginPath();
    path.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px * k, py * k) : ctx.lineTo(px * k, py * k)));
    ctx.stroke();
  }

  if (height) {
    const cracked = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < size * size; i++) {
      if (cracked.data[i * 4] < 115) height[i] *= 0.25;
    }
  }

  albedo.update();
  const bump = height ? buildNormalMapFromHeight('crumbleNormal', size, height, 4.8, scene) : null;
  cache.cracked = { albedo, bump };
  return cache.cracked;
}

/**
 * Smooth wet glazed coastal ceramic tiles with bevelled mortar seams (cached per scene).
 */
export function createWetTileMaps(scene: Scene, size = 256, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.wetTile) return cache.wetTile;

  const albedo = new DynamicTexture('wetTileAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const height = includeNormalMap ? new Float32Array(size * size) : null;

  const tiles = 4;
  const tileSize = size / tiles;
  const grout = Math.max(2, Math.round(size / 52));

  ctx.fillStyle = '#cbe4e3';
  ctx.fillRect(0, 0, size, size);

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      ctx.fillStyle = (tx + ty) % 2 === 0 ? '#2b9ea2' : '#3eb5b3';
      ctx.fillRect(
        tx * tileSize + grout,
        ty * tileSize + grout,
        tileSize - grout * 2,
        tileSize - grout * 2
      );
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(
        tx * tileSize + grout + 2,
        ty * tileSize + grout + 2,
        tileSize - grout * 2 - 4,
        Math.max(4, Math.round(tileSize * 0.16))
      );
    }
  }

  if (height) {
    for (let y = 0; y < size; y++) {
      const ly = y % tileSize;
      for (let x = 0; x < size; x++) {
        const lx = x % tileSize;
        const edge = Math.min(lx, tileSize - lx, ly, tileSize - ly);
        height[y * size + x] = edge < grout ? 0.15 : Math.min(1, 0.6 + (edge - grout) * 0.08);
      }
    }
  }

  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  const bump = height ? buildNormalMapFromHeight('wetTileNormal', size, height, 3.6, scene) : null;
  cache.wetTile = { albedo, bump };
  return cache.wetTile;
}

/**
 * Natural honey-teak wooden planks (cached per scene).
 */
export function createTeakWoodMaps(scene: Scene, size = 256, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.teak) return cache.teak;

  const albedo = new DynamicTexture('teakAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = includeNormalMap ? new Float32Array(size * size) : null;
  const scale = 256 / size;

  const plankH = size / 4;
  for (let y = 0; y < size; y++) {
    const plankIdx = Math.floor(y / plankH);
    const py = y % plankH;
    const isSeam = py < Math.max(1, Math.round(3 / scale)) || py > plankH - Math.max(1, Math.round(3 / scale));
    const plankTint = 0.92 + (plankIdx % 3) * 0.05;

    for (let x = 0; x < size; x++) {
      const grain = fbm(x * scale * 0.02, y * scale * 0.16 + plankIdx * 4.7, 3);
      if (height) height[y * size + x] = isSeam ? 0.15 : 0.72 + grain * 0.25;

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

  const bump = height ? buildNormalMapFromHeight('teakNormal', size, height, 3.4, scene) : null;
  cache.teak = { albedo, bump };
  return cache.teak;
}

/**
 * Bava's coral cotton Henley T-shirt with cream & deep-teal stripe (cached per scene).
 */
export function createBavaShirtMaps(scene: Scene, size = 256, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.shirt) return cache.shirt;

  const albedo = new DynamicTexture('bavaShirtAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const height = includeNormalMap ? new Float32Array(size * size) : null;
  const k = size / 256;

  ctx.fillStyle = VIZAG_PALETTE.mutedCoral;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = VIZAG_PALETTE.deepOceanTeal;
  ctx.fillRect(0, Math.round(102 * k), size, Math.round(28 * k));
  ctx.fillStyle = VIZAG_PALETTE.sunlitCream;
  ctx.fillRect(0, Math.round(132 * k), size, Math.max(4, Math.round(10 * k)));

  if (height) {
    for (let y = 0; y < size; y++) {
      const yWeave = y % 3 === 0 ? 0.2 : 0;
      for (let x = 0; x < size; x++) {
        height[y * size + x] = 0.5 + (x % 3 === 0 ? 0.2 : 0) + yWeave + hash2(x, y, 1) * 0.14;
      }
    }
  }

  albedo.update();
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  const bump = height ? buildNormalMapFromHeight('bavaShirtNormal', size, height, 1.6, scene) : null;
  cache.shirt = { albedo, bump };
  return cache.shirt;
}

/**
 * Indigo-slate twill denim texture (cached per scene).
 */
export function createDenimMaps(scene: Scene, size = 256, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.denim) return cache.denim;

  const albedo = new DynamicTexture('denimAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = includeNormalMap ? new Float32Array(size * size) : null;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const twill = ((x + y) & 3) === 0 ? 0.35 : 0.7 + hash2(x, y, 4) * 0.14;
      if (height) height[y * size + x] = twill;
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

  const bump = height ? buildNormalMapFromHeight('denimNormal', size, height, 1.9, scene) : null;
  cache.denim = { albedo, bump };
  return cache.denim;
}

/**
 * Subtle coastal stucco plaster normal map (cached per scene).
 */
export function createStuccoNormalMap(scene: Scene, size = 128): DynamicTexture {
  const cache = getCache(scene);
  if (cache.stuccoNormal) return cache.stuccoNormal;

  const height = new Float32Array(size * size);
  const scale = 128 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      height[y * size + x] = fbm(x * scale * 0.08, y * scale * 0.08, 12);
    }
  }
  cache.stuccoNormal = buildNormalMapFromHeight('stuccoNormal', size, height, 1.8, scene);
  return cache.stuccoNormal;
}

/**
 * Fibrous ringed palm bark PBR maps (cached once per scene across all palm trees!).
 */
export function createPalmBarkMaps(scene: Scene, size = 128, includeNormalMap = true): PBRMapSet {
  const cache = getCache(scene);
  if (cache.palmBark) return cache.palmBark;

  const albedo = new DynamicTexture('palmBarkAlbedo', { width: size, height: size }, scene, true);
  const ctx = albedo.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const height = includeNormalMap ? new Float32Array(size * size) : null;
  const scale = 128 / size;

  for (let y = 0; y < size; y++) {
    const ring = ((y * scale) % 18) / 18;
    const ridge = ring < 0.25 ? 0.35 : 0.85;
    for (let x = 0; x < size; x++) {
      const fiber = fbm(x * scale * 0.2, y * scale * 0.06, 5);
      if (height) height[y * size + x] = ridge * 0.7 + fiber * 0.3;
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
  const bump = height ? buildNormalMapFromHeight('palmBarkNormal', size, height, 3.0, scene) : null;
  cache.palmBark = { albedo, bump };
  return cache.palmBark;
}
