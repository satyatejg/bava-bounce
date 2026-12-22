import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  /** Optional flattening/shaping factor for front (-Z) vs back (+Z), e.g., shoe flat bottom */
  flatBottom?: boolean;
  /** Asymmetric Z offset for front/back shaping */
  tiltX?: number;
}

/**
 * Smoothly interpolates a list of cross-section rings using Catmull-Rom / cubic smoothing
 * and builds an organic, smooth-shaded 3D Mesh (torso, head, limbs, boat hull, sneakers, etc.).
 */
export function createLoftedForm(
  name: string,
  rings: LoftRing[],
  scene: Scene,
  options: {
    radialSegments?: number;
    verticalSubdivisions?: number;
    capBottom?: boolean;
    capTop?: boolean;
  } = {}
): Mesh {
  const radSeg = options.radialSegments ?? 20;
  const vSub = options.verticalSubdivisions ?? 2;
  const capBottom = options.capBottom ?? true;
  const capTop = options.capTop ?? true;

  // Subdivide rings smoothly along vertical profile
  const denseRings: LoftRing[] = [];
  if (vSub <= 1 || rings.length < 2) {
    denseRings.push(...rings);
  } else {
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[Math.max(0, i - 1)];
      const r1 = rings[i];
      const r2 = rings[i + 1];
      const r3 = rings[Math.min(rings.length - 1, i + 2)];

      for (let s = 0; s < vSub; s++) {
        const t = s / vSub;
        denseRings.push({
          y: catmull(r0.y, r1.y, r2.y, r3.y, t),
          rx: Math.max(0.002, catmull(r0.rx, r1.rx, r2.rx, r3.rx, t)),
          rz: Math.max(0.002, catmull(r0.rz, r1.rz, r2.rz, r3.rz, t)),
          cx: catmull(r0.cx ?? 0, r1.cx ?? 0, r2.cx ?? 0, r3.cx ?? 0, t),
          cz: catmull(r0.cz ?? 0, r1.cz ?? 0, r2.cz ?? 0, r3.cz ?? 0, t),
          tiltX: catmull(r0.tiltX ?? 0, r1.tiltX ?? 0, r2.tiltX ?? 0, r3.tiltX ?? 0, t),
        });
      }
    }
    denseRings.push(rings[rings.length - 1]);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const minY = denseRings[0].y;
  const maxY = denseRings[denseRings.length - 1].y;
  const spanY = Math.max(0.001, maxY - minY);

  for (let r = 0; r < denseRings.length; r++) {
    const ring = denseRings[r];
    const v = (ring.y - minY) / spanY;
    const cx = ring.cx ?? 0;
    const cz = ring.cz ?? 0;
    const tilt = ring.tiltX ?? 0;

    for (let j = 0; j <= radSeg; j++) {
      const u = j / radSeg;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const x = cx + cosT * ring.rx;
      const z = cz + sinT * ring.rz;
      const y = ring.y + sinT * tilt * ring.rz;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = radSeg + 1;
  for (let r = 0; r < denseRings.length - 1; r++) {
    for (let j = 0; j < radSeg; j++) {
      const a = r * stride + j;
      const b = a + 1;
      const c = (r + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  if (capBottom) {
    const first = denseRings[0];
    const centerIdx = positions.length / 3;
    positions.push(first.cx ?? 0, first.y - 0.015, first.cz ?? 0);
    uvs.push(0.5, 0);
    for (let j = 0; j < radSeg; j++) {
      indices.push(centerIdx, j, j + 1);
    }
  }

  if (capTop) {
    const lastIdx = denseRings.length - 1;
    const last = denseRings[lastIdx];
    const centerIdx = positions.length / 3;
    positions.push(last.cx ?? 0, last.y + 0.015, last.cz ?? 0);
    uvs.push(0.5, 1);
    const base = lastIdx * stride;
    for (let j = 0; j < radSeg; j++) {
      indices.push(centerIdx, base + j + 1, base + j);
    }
  }

  return buildMeshFromData(name, positions, indices, uvs, scene);
}

/**
 * Creates an organic, rounded/bevelled slab (stone ledge, concrete tile, terrace, roof)
 * with optional natural edge irregularity so zero objects look like hard-edged cubes.
 */
export function createBeveledSlab(
  name: string,
  width: number,
  height: number,
  depth: number,
  scene: Scene,
  options: {
    bevel?: number;
    edgeNoise?: number;
    seed?: number;
    segmentsX?: number;
    segmentsZ?: number;
  } = {}
): Mesh {
  const bevel = Math.min(options.bevel ?? 0.08, Math.min(width, height, depth) * 0.45);
  const noiseAmp = options.edgeNoise ?? 0;
  const seed = options.seed ?? 1.7;
  const segX = options.segmentsX ?? 12;
  const segZ = options.segmentsZ ?? 8;

  // Procedural lofted bevelled-rectangle prism with rounded corners and top/bottom chamfers
  const rings = 5; // bottom center-ish, bottom bevel, mid, top bevel, top center-ish
  const perimeterPts = (segX + segZ) * 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const hw = width * 0.5;
  const hh = height * 0.5;
  const hd = depth * 0.5;
  const cornerR = Math.min(bevel * 1.6, Math.min(hw, hd) * 0.48);

  const ringProfiles = [
    { y: -hh, inset: bevel, scale: 1 },
    { y: -hh + bevel * 0.72, inset: bevel * 0.15, scale: 1 },
    { y: 0, inset: 0, scale: 1 },
    { y: hh - bevel * 0.72, inset: bevel * 0.15, scale: 1 },
    { y: hh, inset: bevel, scale: 1 },
  ];

  const basePerimeter = generateRoundedRectPerimeter(hw, hd, cornerR, perimeterPts);

  for (let r = 0; r < rings; r++) {
    const prof = ringProfiles[r];
    const v = r / (rings - 1);
    for (let i = 0; i <= basePerimeter.length; i++) {
      const pt = basePerimeter[i % basePerimeter.length];
      const len = Math.hypot(pt.x, pt.z) || 1;
      const nx = pt.x / len;
      const nz = pt.z / len;

      const organic =
        noiseAmp > 0
          ? Math.sin(pt.angle * 5 + seed * 3.1) * noiseAmp +
            Math.cos(pt.angle * 9 - seed * 1.7) * (noiseAmp * 0.5)
          : 0;

      const px = pt.x - nx * prof.inset + nx * organic;
      const pz = pt.z - nz * prof.inset + nz * organic;
      const py = prof.y + (r === 2 && noiseAmp > 0 ? organic * 0.15 : 0);

      positions.push(px, py, pz);
      uvs.push(i / basePerimeter.length, v);
    }
  }

  const stride = basePerimeter.length + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < basePerimeter.length; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = (r + 1) * stride + i;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Cap bottom & top
  const botCenter = positions.length / 3;
  positions.push(0, -hh, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < basePerimeter.length; i++) {
    indices.push(botCenter, i, i + 1);
  }

  const topCenter = positions.length / 3;
  positions.push(0, hh, 0);
  uvs.push(0.5, 0.5);
  const topBase = (rings - 1) * stride;
  for (let i = 0; i < basePerimeter.length; i++) {
    indices.push(topCenter, topBase + i + 1, topBase + i);
  }

  return buildMeshFromData(name, positions, indices, uvs, scene);
}

/**
 * Creates a natural curved, drooping, serrated-edge palm frond with V-ridge spine.
 */
export function createCurvedPalmFrond(
  name: string,
  length: number,
  maxWidth: number,
  droop: number,
  scene: Scene
): Mesh {
  const segs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = t * length;
    const archY = Math.sin(t * Math.PI * 0.72) * (droop * 0.38) - t * t * droop;

    // Serrated feather-leaf silhouette tapering gracefully to tip
    const baseEnv = Math.sin(Math.pow(t, 0.65) * Math.PI) * maxWidth;
    const leafletNotch = i > 0 && i < segs && i % 2 === 1 ? 0.78 : 1.0;
    const halfW = Math.max(0.015, baseEnv * leafletNotch * 0.5);
    const vCrease = halfW * 0.28;

    // Left edge, center spine (slightly raised), right edge
    positions.push(x, archY - vCrease, -halfW);
    positions.push(x, archY + 0.02, 0);
    positions.push(x, archY - vCrease, halfW);

    uvs.push(t, 0);
    uvs.push(t, 0.5);
    uvs.push(t, 1);
  }

  for (let i = 0; i < segs; i++) {
    const row = i * 3;
    const next = (i + 1) * 3;
    // Left blade strip (CCW facing +Y)
    indices.push(row + 0, row + 1, next + 0);
    indices.push(row + 1, next + 1, next + 0);
    // Right blade strip (CCW facing +Y)
    indices.push(row + 1, row + 2, next + 1);
    indices.push(row + 2, next + 2, next + 1);
  }

  const mesh = buildMeshFromData(name, positions, indices, uvs, scene);
  return mesh;
}

/**
 * Creates a true 3D helical coil spring mesh.
 */
export function createHelixSpring(
  name: string,
  coilRadius: number,
  wireRadius: number,
  turns: number,
  height: number,
  scene: Scene
): Mesh {
  const pts: Vector3[] = [];
  const totalSteps = Math.round(turns * 16);
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const ang = t * turns * Math.PI * 2;
    pts.push(new Vector3(Math.cos(ang) * coilRadius, t * height, Math.sin(ang) * coilRadius));
  }
  return CreateTube(name, { path: pts, radius: wireRadius, tessellation: 10, cap: Mesh.CAP_ALL }, scene);
}

/**
 * Creates an organic undulating coastal hill ridge mesh (replacing boxy/spherical hills).
 */
export function createCoastalHillRidge(
  name: string,
  width: number,
  depth: number,
  maxHeight: number,
  seed: number,
  scene: Scene
): Mesh {
  const segX = 36;
  const segZ = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const z = (vz - 0.5) * depth;
    const zEnv = Math.sin(vz * Math.PI);

    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const x = (ux - 0.5) * width;
      const xEnv = Math.pow(Math.sin(ux * Math.PI), 0.7);

      // Multi-octave organic ridge silhouette
      const ridge =
        0.55 +
        0.28 * Math.sin(ux * Math.PI * 3.1 + seed) +
        0.18 * Math.cos(ux * Math.PI * 6.4 - seed * 1.4) +
        0.12 * Math.sin(vz * Math.PI * 3.0 + ux * 5.0);

      const y = Math.max(0, xEnv * zEnv * ridge * maxHeight);
      positions.push(x, y, z);
      uvs.push(ux * 3, vz * 2);
    }
  }

  const stride = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = (iz + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  return buildMeshFromData(name, positions, indices, uvs, scene);
}

/**
 * Creates a rounded-rectangle perimeter for bevelled slabs and architectural cornices.
 */
function generateRoundedRectPerimeter(
  hw: number,
  hd: number,
  r: number,
  count: number
): { x: number; z: number; angle: number }[] {
  const pts: { x: number; z: number; angle: number }[] = [];
  const innerW = Math.max(0.01, hw - r);
  const innerD = Math.max(0.01, hd - r);

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    // Map superellipse / rounded-box projection cleanly
    const cx = Math.cos(angle);
    const cz = Math.sin(angle);
    // Clamp to inner rectangle then extend by corner radius
    const sx = cx >= 0 ? 1 : -1;
    const sz = cz >= 0 ? 1 : -1;
    const t = Math.min(
      Math.abs(cx) > 1e-4 ? hw / Math.abs(cx) : 1e6,
      Math.abs(cz) > 1e-4 ? hd / Math.abs(cz) : 1e6
    );
    let x = cx * t;
    let z = cz * t;

    if (Math.abs(x) > innerW && Math.abs(z) > innerD) {
      const dx = x - sx * innerW;
      const dz = z - sz * innerD;
      const dLen = Math.hypot(dx, dz) || 1;
      x = sx * innerW + (dx / dLen) * r;
      z = sz * innerD + (dz / dLen) * r;
    }

    pts.push({ x, z, angle });
  }
  return pts;
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildMeshFromData(
  name: string,
  positions: number[],
  indices: number[],
  uvs: number[],
  scene: Scene
): Mesh {
  const mesh = new Mesh(name, scene);
  const normals = new Array<number>(positions.length).fill(0);
  VertexData.ComputeNormals(positions, indices, normals);

  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.applyToMesh(mesh, false);
  return mesh;
}
