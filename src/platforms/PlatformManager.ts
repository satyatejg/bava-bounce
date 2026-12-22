import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { QualityProfile } from '../game/DeviceQuality';
import { PlatformType } from '../game/types';
import {
  createBeveledSlab,
  createHelixSpring,
  createLoftedForm,
} from '../utils/meshSculptor';
import {
  createCoastalStoneMaps,
  createCrackedConcreteMaps,
  createTeakWoodMaps,
  createWetTileMaps,
  VIZAG_PALETTE,
} from '../utils/pbrTextures';

export interface PlatformEntity {
  id: number;
  type: PlatformType;
  root: TransformNode;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  // Dynamic states
  moveDir: number;
  moveSpeed: number;
  moveMinX: number;
  moveMaxX: number;
  crumbling: boolean;
  crumbleTimer: number;
  broken: boolean;
  springBounceAnim: number;
  landingDipAnim: number;
  springPadGroup?: TransformNode;
  springCoils?: Mesh[];
  crumbleChunks?: { mesh: Mesh; vx: number; vy: number; rotZ: number; rotX: number }[];
  movingWheels?: Mesh[];
  scoredLanding: boolean;
}

/**
 * Redesigned coastal platforms (v0.2):
 * Each platform type has a distinct 3D silhouette, construction style, and PBR material
 * while preserving exact collision footprints and reachability.
 */
export class PlatformManager {
  private readonly scene: Scene;
  private readonly shadowGenerator: ShadowGenerator | null;
  private readonly texSize: number;
  private readonly useNormalMaps: boolean;
  private readonly useClearCoat: boolean;
  private readonly platforms: PlatformEntity[] = [];
  private nextId: number = 1;
  private highestY: number = 0;
  private lastMainX: number = 0;
  private arenaHalfWidth: number = 5.4;
  private widthScale: number = 1.0;

  // Shared PBR Materials (secondary platform tiers lazy-initialized)
  private readonly stoneMat: PBRMaterial;
  private readonly stoneTrimMat: PBRMaterial;
  private readonly steelMat: PBRMaterial;
  private readonly springWireMat: PBRMaterial;
  private readonly rubberMat: PBRMaterial;
  private readonly springAccentMat: PBRMaterial;
  private readonly springCoreMat: PBRMaterial;
  private crumbleMat: PBRMaterial | null = null;
  private slipperyMats: { wetTileMat: PBRMaterial; wetCurbMat: PBRMaterial; waterDropMat: PBRMaterial } | null = null;
  private movingMats: { teakMat: PBRMaterial; tealMetalMat: PBRMaterial } | null = null;

  constructor(scene: Scene, shadowGenerator: ShadowGenerator | null, quality?: QualityProfile) {
    this.scene = scene;
    this.shadowGenerator = shadowGenerator;
    this.texSize = quality?.textureSize ?? 256;
    this.useNormalMaps = quality?.useNormalMaps ?? true;
    this.useClearCoat = quality?.useClearCoat ?? true;

    // 1. Coastal stone (Normal)
    const stoneMaps = createCoastalStoneMaps(scene, this.texSize, this.useNormalMaps);
    this.stoneMat = new PBRMaterial('platStonePBR', scene);
    this.stoneMat.albedoTexture = stoneMaps.albedo;
    if (stoneMaps.bump) {
      this.stoneMat.bumpTexture = stoneMaps.bump;
      this.stoneMat.bumpTexture.level = 0.7;
    }
    this.stoneMat.roughness = 0.86;
    this.stoneMat.metallic = 0.0;

    this.stoneTrimMat = this.makePBR('platStoneTrim', Color3.FromHexString(VIZAG_PALETTE.deepOceanTeal), 0.72, 0.05);

    // 2. Mechanical springboard (Spring)
    this.steelMat = this.makePBR('platSteelPBR', Color3.FromHexString('#5f6d78'), 0.32, 0.85);
    this.springWireMat = this.makePBR('platSpringWirePBR', Color3.FromHexString('#bcc6ce'), 0.22, 0.92);
    this.rubberMat = this.makePBR('platRubberPBR', Color3.FromHexString('#2d3740'), 0.74, 0.0);
    this.springAccentMat = this.makePBR('platSpringCoralPBR', Color3.FromHexString(VIZAG_PALETTE.mutedCoral), 0.55, 0.05);
    this.springCoreMat = this.makePBR('platSpringGoldPBR', Color3.FromHexString(VIZAG_PALETTE.warmSunlight), 0.45, 0.15);
  }

  private getCrumbleMat(): PBRMaterial {
    if (!this.crumbleMat) {
      const crumbleMaps = createCrackedConcreteMaps(this.scene, this.texSize, this.useNormalMaps);
      this.crumbleMat = new PBRMaterial('platCrumblePBR', this.scene);
      this.crumbleMat.albedoTexture = crumbleMaps.albedo;
      if (crumbleMaps.bump) {
        this.crumbleMat.bumpTexture = crumbleMaps.bump;
        this.crumbleMat.bumpTexture.level = 0.95;
      }
      this.crumbleMat.roughness = 0.92;
      this.crumbleMat.metallic = 0.0;
    }
    return this.crumbleMat;
  }

  private getSlipperyMats(): { wetTileMat: PBRMaterial; wetCurbMat: PBRMaterial; waterDropMat: PBRMaterial } {
    if (!this.slipperyMats) {
      const wetMaps = createWetTileMaps(this.scene, this.texSize, this.useNormalMaps);
      const wetTileMat = new PBRMaterial('platWetTilePBR', this.scene);
      wetTileMat.albedoTexture = wetMaps.albedo;
      if (wetMaps.bump) {
        wetTileMat.bumpTexture = wetMaps.bump;
        wetTileMat.bumpTexture.level = 0.75;
      }
      wetTileMat.roughness = 0.18;
      wetTileMat.metallic = 0.02;
      if (this.useClearCoat) {
        wetTileMat.clearCoat.isEnabled = true;
        wetTileMat.clearCoat.intensity = 0.95;
        wetTileMat.clearCoat.roughness = 0.06;
      }

      const wetCurbMat = this.makePBR('platWetCurbPBR', Color3.FromHexString(VIZAG_PALETTE.sunlitCream), 0.76, 0.0);
      const waterDropMat = new PBRMaterial('platWaterDropPBR', this.scene);
      waterDropMat.albedoColor = Color3.FromHexString('#a8e6e2');
      waterDropMat.roughness = 0.05;
      waterDropMat.metallic = 0.0;
      waterDropMat.alpha = 0.72;
      if (this.useClearCoat) {
        waterDropMat.clearCoat.isEnabled = true;
      }
      this.slipperyMats = { wetTileMat, wetCurbMat, waterDropMat };
    }
    return this.slipperyMats;
  }

  private getMovingMats(): { teakMat: PBRMaterial; tealMetalMat: PBRMaterial } {
    if (!this.movingMats) {
      const teakMaps = createTeakWoodMaps(this.scene, this.texSize, this.useNormalMaps);
      const teakMat = new PBRMaterial('platTeakPBR', this.scene);
      teakMat.albedoTexture = teakMaps.albedo;
      if (teakMaps.bump) {
        teakMat.bumpTexture = teakMaps.bump;
        teakMat.bumpTexture.level = 0.7;
      }
      teakMat.roughness = 0.68;
      teakMat.metallic = 0.0;
      const tealMetalMat = this.makePBR('platTealMetalPBR', Color3.FromHexString('#1c6a78'), 0.42, 0.55);
      this.movingMats = { teakMat, tealMetalMat };
    }
    return this.movingMats;
  }

  /** Pre-warms secondary platform tier materials after the main menu is already interactive. */
  public warmUpSecondaryMaterials(): void {
    this.getCrumbleMat();
    this.getSlipperyMats();
    this.getMovingMats();
  }

  private makePBR(name: string, color: Color3, roughness: number, metallic: number): PBRMaterial {
    const mat = new PBRMaterial(name, this.scene);
    mat.albedoColor = color;
    mat.roughness = roughness;
    mat.metallic = metallic;
    return mat;
  }

  public setPlayableBounds(arenaHalfWidth: number, widthScale: number): void {
    this.arenaHalfWidth = Math.max(2.0, arenaHalfWidth);
    this.widthScale = Math.max(0.68, Math.min(1.0, widthScale));
  }

  public clampUpcomingPlatformsToBounds(cameraY: number): void {
    for (const p of this.platforms) {
      if (p.broken || p.y < cameraY - 2.0) continue;
      const edgeLimit = Math.max(0.35, this.arenaHalfWidth - p.width * 0.5 - 0.12);
      if (p.x > edgeLimit) {
        p.x = edgeLimit;
        p.root.position.x = p.x;
      } else if (p.x < -edgeLimit) {
        p.x = -edgeLimit;
        p.root.position.x = p.x;
      }
      p.moveMinX = Math.max(-edgeLimit, p.moveMinX);
      p.moveMaxX = Math.min(edgeLimit, p.moveMaxX);
      if (p.moveMinX > p.moveMaxX) {
        p.moveMinX = p.x;
        p.moveMaxX = p.x;
      }
    }
    const maxCenter = Math.max(0.5, this.arenaHalfWidth - 1.2);
    this.lastMainX = Math.max(-maxCenter, Math.min(maxCenter, this.lastMainX));
  }

  public reset(): void {
    for (const p of this.platforms) {
      p.root.dispose();
    }
    this.platforms.length = 0;
    this.nextId = 1;
    this.highestY = 0;
    this.lastMainX = 0;

    // Starting RK Beach Promenade Pier sized cleanly inside active viewport
    const startWidth = Math.min(5.0, Math.max(3.2, (this.arenaHalfWidth - 0.16) * 1.8));
    this.spawnPlatform(0, 0, startWidth, 'normal');
    this.generateUpTo(26);
  }

  public setTitleMode(isTitle: boolean): void {
    for (const p of this.platforms) {
      if (p.y > 0.5) {
        p.root.setEnabled(!isTitle);
      }
    }
  }

  public generateUpTo(targetY: number): void {
    while (this.highestY < targetY) {
      const progress = Math.min(1, this.highestY / 260);
      const minGap = 1.45 + progress * 0.45;
      const maxGap = 2.15 + progress * 0.62;
      const gapY = minGap + Math.random() * (maxGap - minGap);
      const nextY = this.highestY + gapY;

      const width = Math.max(1.58, (3.15 - progress * 1.05) * this.widthScale);
      const edgeLimit = Math.max(0.35, this.arenaHalfWidth - width * 0.5 - 0.14);
      const maxDx = Math.min(3.55, Math.max(1.5, edgeLimit * 1.65));
      let nextX = this.lastMainX + (Math.random() * 2 - 1) * maxDx;
      if (nextX > edgeLimit) nextX = edgeLimit - Math.random() * Math.min(1.1, edgeLimit * 0.45);
      if (nextX < -edgeLimit) nextX = -edgeLimit + Math.random() * Math.min(1.1, edgeLimit * 0.45);
      nextX = Math.max(-edgeLimit, Math.min(edgeLimit, nextX));

      const type = this.pickPlatformType(nextY);
      this.spawnPlatform(nextX, nextY, width, type);

      if (nextY > 10 && Math.random() < 0.28 && edgeLimit > 1.35) {
        const sideWidth = width * 0.88;
        const sideEdgeLimit = Math.max(0.35, this.arenaHalfWidth - sideWidth * 0.5 - 0.14);
        const sideX = nextX > 0
          ? -Math.min(sideEdgeLimit, 1.1 + Math.random() * 2.0)
          : Math.min(sideEdgeLimit, 1.1 + Math.random() * 2.0);
        if (Math.abs(sideX - nextX) > sideWidth * 0.85 + 0.55) {
          const bonusType: PlatformType = Math.random() < 0.35 ? 'spring' : 'normal';
          this.spawnPlatform(sideX, nextY + (Math.random() * 0.55 - 0.27), sideWidth, bonusType);
        }
      }

      this.highestY = nextY;
      this.lastMainX = nextX;
    }
  }

  private pickPlatformType(heightY: number): PlatformType {
    const r = Math.random();
    if (heightY < 14) {
      return r < 0.14 ? 'spring' : 'normal';
    }
    if (heightY < 45) {
      if (r < 0.13) return 'spring';
      if (r < 0.28) return 'crumbling';
      return 'normal';
    }
    if (heightY < 85) {
      if (r < 0.12) return 'spring';
      if (r < 0.28) return 'crumbling';
      if (r < 0.42) return 'slippery';
      return 'normal';
    }
    if (r < 0.11) return 'spring';
    if (r < 0.27) return 'crumbling';
    if (r < 0.42) return 'slippery';
    if (r < 0.6) return 'moving';
    return 'normal';
  }

  private spawnPlatform(x: number, y: number, width: number, type: PlatformType): PlatformEntity {
    const depth = 1.42;
    const height = 0.34;
    const id = this.nextId++;
    const root = new TransformNode(`platform_${id}`, this.scene);
    root.position = new Vector3(x, y, 0);

    let springPadGroup: TransformNode | undefined;
    let springCoils: Mesh[] | undefined;
    let crumbleChunks: PlatformEntity['crumbleChunks'];
    let movingWheels: Mesh[] | undefined;
    const shadowMeshes: Mesh[] = [];

    if (type === 'normal') {
      // Natural rounded coastal sandstone ledge with weathered irregular edges & stone corbels
      const slab = createBeveledSlab(`platStone_${id}`, width, height, depth, this.scene, {
        bevel: 0.09,
        edgeNoise: 0.032,
        seed: id * 1.37,
        segmentsX: 12,
        segmentsZ: 6,
      });
      slab.position.y = -height * 0.5;
      slab.material = this.stoneMat;
      slab.receiveShadows = true;
      slab.parent = root;
      shadowMeshes.push(slab);

      // Painted sea-teal architectural under-band & two sculpted stone corbels
      const trim = createBeveledSlab(`platTrim_${id}`, width * 0.88, 0.1, depth * 0.82, this.scene, {
        bevel: 0.035,
      });
      trim.position.y = -height - 0.02;
      trim.material = this.stoneTrimMat;
      trim.parent = root;

      for (const side of [-1, 1]) {
        const corbel = createLoftedForm(
          `platCorbel_${id}_${side}`,
          [
            { y: -0.18, rx: 0.07, rz: 0.12 },
            { y: 0.0, rx: 0.15, rz: 0.28 },
          ],
          this.scene,
          { radialSegments: 10, verticalSubdivisions: 1 }
        );
        corbel.position = new Vector3(side * (width * 0.3), -height - 0.04, 0);
        corbel.material = this.stoneMat;
        corbel.parent = root;
      }
    } else if (type === 'spring') {
      // Mechanical springboard: brushed steel base + dual 3D helical springs + cushioned rubber trampoline pad
      const baseTray = createBeveledSlab(`platSpringBase_${id}`, width, 0.14, depth * 0.9, this.scene, {
        bevel: 0.05,
      });
      baseTray.position.y = -0.18;
      baseTray.material = this.steelMat;
      baseTray.receiveShadows = true;
      baseTray.parent = root;
      shadowMeshes.push(baseTray);

      springCoils = [];
      const coilSpan = Math.min(0.68, width * 0.24);
      for (const cx of [-coilSpan, coilSpan]) {
        const coil = createHelixSpring(`platHelix_${id}_${cx}`, 0.16, 0.036, 3.2, 0.22, this.scene);
        coil.position = new Vector3(cx, -0.11, 0);
        coil.material = this.springWireMat;
        coil.parent = root;
        springCoils.push(coil);
      }

      springPadGroup = new TransformNode(`platSpringPadGrp_${id}`, this.scene);
      springPadGroup.position.y = 0.11;
      springPadGroup.parent = root;

      // Rubber cushioned oval trampoline deck matching collision width cleanly
      const padWidth = Math.min(width * 0.92, 2.35);
      const pad = createBeveledSlab(`platSpringRubber_${id}`, padWidth, 0.14, depth * 0.88, this.scene, {
        bevel: 0.065,
      });
      pad.material = this.rubberMat;
      pad.receiveShadows = true;
      pad.parent = springPadGroup;
      shadowMeshes.push(pad);

      // Muted coral bounce ring & golden center cap (flat on trampoline surface)
      const ring = CreateTorus(
        `platSpringRing_${id}`,
        { diameter: Math.min(padWidth * 0.64, 1.05), thickness: 0.045, tessellation: 20 },
        this.scene
      );
      ring.position.y = 0.072;
      ring.material = this.springAccentMat;
      ring.parent = springPadGroup;

      const cap = createLoftedForm(
        `platSpringCap_${id}`,
        [
          { y: 0.0, rx: 0.22, rz: 0.22 },
          { y: 0.045, rx: 0.18, rz: 0.18 },
        ],
        this.scene,
        { radialSegments: 16, verticalSubdivisions: 1 }
      );
      cap.position.y = 0.06;
      cap.material = this.springCoreMat;
      cap.parent = springPadGroup;
    } else if (type === 'crumbling') {
      const crumbleMat = this.getCrumbleMat();
      // Fractured 3-chunk weathered terracotta-concrete slab with visible gap cracks
      crumbleChunks = [];
      const ratios = [0.33, 0.34, 0.33];
      let cursorX = -width * 0.5;
      for (let c = 0; c < 3; c++) {
        const cw = width * ratios[c] - 0.04;
        const cx = cursorX + (width * ratios[c]) * 0.5;
        cursorX += width * ratios[c];

        const chunk = createBeveledSlab(`platChunk_${id}_${c}`, cw, height * 0.92, depth * (0.94 - (c % 2) * 0.06), this.scene, {
          bevel: 0.06,
          edgeNoise: 0.045,
          seed: id * 3 + c * 7.1,
          segmentsX: 6,
          segmentsZ: 5,
        });
        chunk.position = new Vector3(cx, -height * 0.48, 0);
        chunk.material = crumbleMat;
        chunk.receiveShadows = true;
        chunk.parent = root;
        shadowMeshes.push(chunk);

        crumbleChunks.push({
          mesh: chunk,
          vx: (c - 1) * 1.6 + (Math.random() - 0.5) * 0.6,
          vy: -0.8 - Math.random() * 1.2,
          rotZ: (c - 1) * 2.8,
          rotX: (Math.random() - 0.5) * 2.4,
        });
      }
    } else if (type === 'slippery') {
      const { wetTileMat, wetCurbMat, waterDropMat } = this.getSlipperyMats();
      // Smooth wet glazed sea-glass tile deck inside a cream stone curb with water sheen & droplets
      const curb = createBeveledSlab(`platSlipCurb_${id}`, width, height * 0.9, depth, this.scene, {
        bevel: 0.07,
      });
      curb.position.y = -height * 0.52;
      curb.material = wetCurbMat;
      curb.parent = root;

      const tileTop = createBeveledSlab(`platWetTile_${id}`, width * 0.93, 0.12, depth * 0.88, this.scene, {
        bevel: 0.035,
      });
      tileTop.position.y = -0.04;
      tileTop.material = wetTileMat;
      tileTop.receiveShadows = true;
      tileTop.parent = root;
      shadowMeshes.push(tileTop);

      // Glistening water beads along the front lip
      for (let d = -2; d <= 2; d++) {
        const drop = CreateSphere(`platDrop_${id}_${d}`, { diameterX: 0.11, diameterY: 0.07, diameterZ: 0.09, segments: 8 }, this.scene);
        drop.position = new Vector3(d * (width * 0.18), -0.06, -depth * 0.44);
        drop.material = waterDropMat;
        drop.parent = root;
      }
    } else if (type === 'moving') {
      const { teakMat, tealMetalMat } = this.getMovingMats();
      // Teak coastal cable-ferry deck inside brushed teal-steel frame with twin side pulley wheels
      const frame = createBeveledSlab(`platMoveFrame_${id}`, width, height * 0.72, depth * 0.94, this.scene, {
        bevel: 0.06,
      });
      frame.position.y = -height * 0.58;
      frame.material = tealMetalMat;
      frame.parent = root;

      const teakDeck = createBeveledSlab(`platMoveTeak_${id}`, width * 0.92, 0.14, depth * 0.84, this.scene, {
        bevel: 0.03,
      });
      teakDeck.position.y = -0.07;
      teakDeck.material = teakMat;
      teakDeck.receiveShadows = true;
      teakDeck.parent = root;
      shadowMeshes.push(teakDeck);

      movingWheels = [];
      for (const side of [-1, 1]) {
        const wheel = CreateTorus(
          `platWheel_${id}_${side}`,
          { diameter: 0.28, thickness: 0.065, tessellation: 14 },
          this.scene
        );
        wheel.position = new Vector3(side * (width * 0.5 + 0.04), -0.18, 0);
        wheel.material = this.steelMat;
        wheel.parent = root;
        movingWheels.push(wheel);
      }
    }

    if (this.shadowGenerator) {
      for (const m of shadowMeshes) {
        this.shadowGenerator.addShadowCaster(m, false);
      }
    }

    const moveSpan = Math.min(2.0 + Math.random() * 1.4, Math.max(0.8, this.arenaHalfWidth * 0.6));
    const edgeLimit = Math.max(0.35, this.arenaHalfWidth - width * 0.5 - 0.14);
    const moveMinX = Math.max(-edgeLimit, x - moveSpan);
    const moveMaxX = Math.min(edgeLimit, x + moveSpan);

    const entity: PlatformEntity = {
      id,
      type,
      root,
      x,
      y,
      width,
      depth,
      height,
      moveDir: Math.random() < 0.5 ? 1 : -1,
      moveSpeed: 1.9 + Math.min(2.2, y * 0.008),
      moveMinX,
      moveMaxX,
      crumbling: false,
      crumbleTimer: 0,
      broken: false,
      springBounceAnim: 0,
      landingDipAnim: 0,
      springPadGroup,
      springCoils,
      crumbleChunks,
      movingWheels,
      scoredLanding: y === 0,
    };

    this.platforms.push(entity);
    return entity;
  }

  public update(dt: number, cameraY: number): void {
    const cullY = cameraY - 12;

    for (let i = this.platforms.length - 1; i >= 0; i--) {
      const p = this.platforms[i];

      if (p.y < cullY || (p.broken && p.crumbleTimer > 0.85)) {
        p.root.dispose();
        this.platforms.splice(i, 1);
        continue;
      }

      if (p.type === 'moving' && !p.broken) {
        p.x += p.moveDir * p.moveSpeed * dt;
        if (p.x >= p.moveMaxX) {
          p.x = p.moveMaxX;
          p.moveDir = -1;
        } else if (p.x <= p.moveMinX) {
          p.x = p.moveMinX;
          p.moveDir = 1;
        }
        p.root.position.x = p.x;
        if (p.movingWheels) {
          for (const w of p.movingWheels) {
            w.rotation.z -= p.moveDir * p.moveSpeed * dt * 3.5;
          }
        }
      }

      if (p.crumbling) {
        p.crumbleTimer += dt;
        if (p.crumbleTimer < 0.12) {
          p.root.position.x = p.x + Math.sin(p.crumbleTimer * 95) * 0.09;
        } else {
          p.broken = true;
          if (p.crumbleChunks) {
            for (const c of p.crumbleChunks) {
              c.vy -= 18 * dt;
              c.mesh.position.x += c.vx * dt;
              c.mesh.position.y += c.vy * dt;
              c.mesh.rotation.z += c.rotZ * dt;
              c.mesh.rotation.x += c.rotX * dt;
            }
          }
        }
      }

      if (p.springBounceAnim > 0 && p.springPadGroup) {
        p.springBounceAnim = Math.max(0, p.springBounceAnim - dt * 4.2);
        // Quick compression down then lively spring pop upward
        const phase = 1 - p.springBounceAnim;
        const offset = phase < 0.25 ? -Math.sin((phase / 0.25) * Math.PI) * 0.09 : Math.sin(((phase - 0.25) / 0.75) * Math.PI) * 0.2;
        p.springPadGroup.position.y = 0.11 + offset;
        if (p.springCoils) {
          const coilScaleY = Math.max(0.55, 1 + offset * 4.2);
          for (const coil of p.springCoils) {
            coil.scaling.y = coilScaleY;
          }
        }
      }

      if (p.landingDipAnim > 0 && !p.crumbling) {
        p.landingDipAnim = Math.max(0, p.landingDipAnim - dt * 5.2);
        const dip = Math.sin(p.landingDipAnim * Math.PI) * 0.085;
        p.root.position.y = p.y - dip;
      } else if (!p.crumbling) {
        p.root.position.y = p.y;
      }
    }

    this.generateUpTo(cameraY + 34);
  }

  public getPlatforms(): readonly PlatformEntity[] {
    return this.platforms;
  }

  public findSurfaceBelow(x: number, y: number): number | null {
    let bestY: number | null = null;
    for (const p of this.platforms) {
      if (p.broken) continue;
      if (p.y <= y + 0.15 && Math.abs(x - p.x) <= p.width * 0.55) {
        if (bestY === null || p.y > bestY) {
          bestY = p.y;
        }
      }
    }
    return bestY;
  }
}
