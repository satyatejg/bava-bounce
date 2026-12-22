import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { GAME_CONSTANTS } from '../game/constants';
import { HazardType, HazardWarning } from '../game/types';
import { createBeveledSlab, createCurvedPalmFrond, createLoftedForm } from '../utils/meshSculptor';
import { VIZAG_PALETTE } from '../utils/pbrTextures';
import { createBeachBallTexture } from '../utils/proceduralTextures';

interface HazardEntity {
  id: number;
  type: HazardType;
  root: TransformNode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  warningTime: number;
  active: boolean;
  nearMissed: boolean;
  minDistSeen: number;
  age: number;
  baseY: number;
  leftWing?: Mesh;
  rightWing?: Mesh;
}

export interface HazardCheckResult {
  hitType: HazardType | null;
  nearMissTriggered: boolean;
  nearMissX: number;
  nearMissY: number;
}

interface HazardMaterials {
  crowMat: PBRMaterial;
  beakMat: PBRMaterial;
  eyeWhiteMat: PBRMaterial;
  chappalSoleMat: PBRMaterial;
  chappalStrapMat: PBRMaterial;
  coconutMat: PBRMaterial;
  coconutHuskMat: PBRMaterial;
  beachBallMat: PBRMaterial;
}

/**
 * Coastal Andhra themed 3D hazards (v0.2) with sculpted organic models,
 * PBR materials, pre-entry edge warnings, and fair predictable trajectories.
 */
export class HazardManager {
  private readonly scene: Scene;
  private readonly hazards: HazardEntity[] = [];
  private nextId: number = 1;
  private spawnCooldown: number = 2.5;
  private arenaHalfWidth: number = 5.4;
  private visibleHalfWidth: number = 9.5;

  private mats: HazardMaterials | null = null;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  public warmUpMaterials(): void {
    this.ensureMaterials();
  }

  private ensureMaterials(): HazardMaterials {
    if (!this.mats) {
      const beachBallMat = new PBRMaterial('hzBeachBallPBR', this.scene);
      beachBallMat.albedoTexture = createBeachBallTexture(this.scene);
      beachBallMat.roughness = 0.26;
      beachBallMat.metallic = 0.0;

      this.mats = {
        crowMat: this.makePBR('hzCrowPBR', '#23262e', 0.52, 0.08),
        beakMat: this.makePBR('hzBeakPBR', '#e0a43b', 0.48, 0.05),
        eyeWhiteMat: this.makePBR('hzEyePBR', '#faf7f0', 0.25, 0.0),
        chappalSoleMat: this.makePBR('hzChappalSolePBR', VIZAG_PALETTE.seaGlassTurquoise, 0.72, 0.0),
        chappalStrapMat: this.makePBR('hzChappalStrapPBR', VIZAG_PALETTE.mutedCoral, 0.68, 0.0),
        coconutMat: this.makePBR('hzCoconutPBR', '#6e4527', 0.86, 0.0),
        coconutHuskMat: this.makePBR('hzCocoHuskPBR', VIZAG_PALETTE.naturalPalmGreen, 0.78, 0.0),
        beachBallMat,
      };
    }
    return this.mats;
  }

  private makePBR(name: string, hex: string, roughness: number, metallic: number): PBRMaterial {
    const mat = new PBRMaterial(name, this.scene);
    mat.albedoColor = Color3.FromHexString(hex);
    mat.roughness = roughness;
    mat.metallic = metallic;
    return mat;
  }

  public setPlayableBounds(arenaHalfWidth: number, visibleHalfWidth: number): void {
    this.arenaHalfWidth = Math.max(2.0, arenaHalfWidth);
    this.visibleHalfWidth = Math.max(2.8, visibleHalfWidth);
  }

  public reset(): void {
    for (const h of this.hazards) {
      h.root.dispose();
    }
    this.hazards.length = 0;
    this.nextId = 1;
    this.spawnCooldown = 2.0;
  }

  public update(dt: number, cameraY: number, heightMeters: number, onWarning?: () => void): void {
    if (heightMeters >= 36) {
      this.spawnCooldown -= dt;
      if (this.spawnCooldown <= 0 && this.hazards.length < 3) {
        this.spawnRandomHazard(cameraY, heightMeters);
        if (onWarning) onWarning();
        const difficulty = Math.min(1, (heightMeters - 36) / 320);
        this.spawnCooldown = 5.0 - difficulty * 2.3 + Math.random() * 1.4;
      }
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.age += dt;

      if (!h.active) {
        h.warningTime -= dt;
        if (h.type === 'coconut') {
          h.y = cameraY + 8.6;
          h.root.position.y = h.y;
        }
        if (h.warningTime <= 0) {
          h.active = true;
          h.root.setEnabled(true);
        }
        continue;
      }

      h.x += h.vx * dt;
      h.y += h.vy * dt;

      if (h.type === 'crow') {
        h.y = h.baseY + Math.sin(h.age * 4.2) * 0.45;
        const flap = Math.sin(h.age * 16) * 0.55;
        if (h.leftWing) h.leftWing.rotation.z = flap;
        if (h.rightWing) h.rightWing.rotation.z = flap;
      } else if (h.type === 'chappal') {
        h.root.rotation.z += dt * 11.5;
        h.root.rotation.x += dt * 4.0;
      } else if (h.type === 'beachball') {
        h.y = h.baseY + Math.abs(Math.sin(h.age * 3.4)) * 1.35;
        h.root.rotation.z -= Math.sign(h.vx) * dt * 4.5;
      } else if (h.type === 'coconut') {
        h.root.rotation.z += dt * 5.0;
      }

      h.root.position.set(h.x, h.y, 0);

      const cullX = this.visibleHalfWidth + 3.2;
      if (h.x < -cullX || h.x > cullX || h.y < cameraY - 12.5) {
        h.root.dispose();
        this.hazards.splice(i, 1);
      }
    }
  }

  private spawnRandomHazard(cameraY: number, heightMeters: number): void {
    const types: HazardType[] =
      heightMeters < 95 ? ['crow', 'beachball'] : ['crow', 'chappal', 'coconut', 'beachball'];
    const type = types[Math.floor(Math.random() * types.length)];
    const id = this.nextId++;
    const root = new TransformNode(`hazard_${id}_${type}`, this.scene);

    let x = 0;
    let y = cameraY + 2.5 + Math.random() * 4.2;
    let vx = 0;
    let vy = 0;
    let radius = 0.44;
    let leftWing: Mesh | undefined;
    let rightWing: Mesh | undefined;

    const fromLeft = Math.random() < 0.5;
    const speedBoost = Math.min(1.8, heightMeters * 0.004);
    const entryOffset = this.visibleHalfWidth + 1.1;

    if (type === 'crow') {
      x = fromLeft ? -entryOffset : entryOffset;
      vx = (fromLeft ? 1 : -1) * (3.6 + speedBoost);
      radius = 0.42;
      const built = this.buildCrowMesh(root, fromLeft ? 1 : -1);
      leftWing = built.leftWing;
      rightWing = built.rightWing;
    } else if (type === 'chappal') {
      x = fromLeft ? -entryOffset : entryOffset;
      vx = (fromLeft ? 1 : -1) * (4.4 + speedBoost);
      vy = -0.55;
      radius = 0.4;
      this.buildChappalMesh(root);
    } else if (type === 'beachball') {
      x = fromLeft ? -entryOffset : entryOffset;
      vx = (fromLeft ? 1 : -1) * (3.1 + speedBoost * 0.8);
      radius = 0.48;
      this.buildBeachBallMesh(root);
    } else {
      const cocoLimit = Math.max(0.8, this.arenaHalfWidth - 0.5);
      x = (Math.random() * 2 - 1) * cocoLimit;
      y = cameraY + 8.6;
      vy = -(6.4 + speedBoost * 1.1);
      radius = 0.4;
      this.buildCoconutMesh(root);
    }

    root.position.set(x, y, 0);
    root.setEnabled(false);

    this.hazards.push({
      id,
      type,
      root,
      x,
      y,
      vx,
      vy,
      radius,
      warningTime: 1.05,
      active: false,
      nearMissed: false,
      minDistSeen: 99,
      age: 0,
      baseY: y,
      leftWing,
      rightWing,
    });
  }

  private buildCrowMesh(root: TransformNode, dir: number): { leftWing: Mesh; rightWing: Mesh } {
    const m = this.ensureMaterials();
    const body = createLoftedForm(
      'crowBody',
      [
        { y: -0.4, rx: 0.06, rz: 0.08 }, // tail
        { y: -0.1, rx: 0.19, rz: 0.18 },
        { y: 0.18, rx: 0.21, rz: 0.19 },
        { y: 0.38, rx: 0.12, rz: 0.12, cz: -0.05 }, // head
      ],
      this.scene,
      { radialSegments: 14, verticalSubdivisions: 2 }
    );
    body.rotation.z = -dir * (Math.PI / 2);
    body.material = m.crowMat;
    body.parent = root;

    const beak = createLoftedForm(
      'crowBeak',
      [
        { y: 0, rx: 0.06, rz: 0.05 },
        { y: 0.22, rx: 0.01, rz: 0.01 },
      ],
      this.scene,
      { radialSegments: 8, verticalSubdivisions: 1 }
    );
    beak.rotation.z = -dir * (Math.PI / 2);
    beak.position = new Vector3(dir * 0.4, 0.06, 0);
    beak.material = m.beakMat;
    beak.parent = root;

    const eye = CreateSphere('crowEye', { diameter: 0.09, segments: 8 }, this.scene);
    eye.position = new Vector3(dir * 0.3, 0.1, -0.12);
    eye.material = m.eyeWhiteMat;
    eye.parent = root;

    const leftWing = createCurvedPalmFrond('crowLW', 0.56, 0.24, -0.08, this.scene);
    leftWing.rotation.y = Math.PI / 2;
    leftWing.position = new Vector3(0, 0.08, 0.08);
    leftWing.material = m.crowMat;
    leftWing.parent = root;

    const rightWing = createCurvedPalmFrond('crowRW', 0.56, 0.24, -0.08, this.scene);
    rightWing.rotation.y = -Math.PI / 2;
    rightWing.position = new Vector3(0, 0.08, -0.08);
    rightWing.material = m.crowMat;
    rightWing.parent = root;

    return { leftWing, rightWing };
  }

  private buildChappalMesh(root: TransformNode): void {
    const m = this.ensureMaterials();
    // Contoured rounded rubber sandal sole + Y-strap
    const sole = createBeveledSlab('chappalSole', 0.82, 0.13, 0.38, this.scene, {
      bevel: 0.06,
      edgeNoise: 0.02,
    });
    sole.material = m.chappalSoleMat;
    sole.parent = root;

    const strap = CreateTube(
      'chappalStrap',
      {
        path: [
          new Vector3(-0.08, 0.05, -0.14),
          new Vector3(0.06, 0.17, 0),
          new Vector3(-0.08, 0.05, 0.14),
        ],
        radius: 0.035,
        tessellation: 8,
      },
      this.scene
    );
    strap.material = m.chappalStrapMat;
    strap.parent = root;
  }

  private buildCoconutMesh(root: TransformNode): void {
    const m = this.ensureMaterials();
    const nut = createLoftedForm(
      'coconutBody',
      [
        { y: -0.36, rx: 0.16, rz: 0.16 },
        { y: -0.1, rx: 0.32, rz: 0.32 },
        { y: 0.16, rx: 0.31, rz: 0.31 },
        { y: 0.36, rx: 0.14, rz: 0.14 },
      ],
      this.scene,
      { radialSegments: 14, verticalSubdivisions: 2 }
    );
    nut.material = m.coconutMat;
    nut.parent = root;

    const cap = createLoftedForm(
      'coconutCap',
      [
        { y: 0.28, rx: 0.18, rz: 0.18 },
        { y: 0.4, rx: 0.08, rz: 0.08 },
      ],
      this.scene,
      { radialSegments: 10, verticalSubdivisions: 1 }
    );
    cap.material = m.coconutHuskMat;
    cap.parent = root;
  }

  private buildBeachBallMesh(root: TransformNode): void {
    const m = this.ensureMaterials();
    const ball = CreateSphere('beachBall', { diameter: 0.94, segments: 18 }, this.scene);
    ball.material = m.beachBallMat;
    ball.parent = root;
  }

  public checkPlayerCollision(playerX: number, playerY: number): HazardCheckResult {
    const centerY = playerY + GAME_CONSTANTS.PLAYER_HIT_CENTER_Y;
    const playerRadius = GAME_CONSTANTS.PLAYER_HIT_RADIUS;

    let nearMissTriggered = false;
    let nearMissX = playerX;
    let nearMissY = centerY;

    for (const h of this.hazards) {
      if (!h.active) continue;

      const dx = playerX - h.x;
      const dy = centerY - h.y;
      const dist = Math.hypot(dx, dy);

      if (dist < h.minDistSeen) {
        h.minDistSeen = dist;
      }

      if (dist < playerRadius + h.radius) {
        return {
          hitType: h.type,
          nearMissTriggered: false,
          nearMissX: h.x,
          nearMissY: h.y,
        };
      }

      if (!h.nearMissed && h.minDistSeen < playerRadius + h.radius + 0.78 && dist > h.minDistSeen + 0.22) {
        h.nearMissed = true;
        nearMissTriggered = true;
        nearMissX = playerX;
        nearMissY = centerY + 0.45;
      }
    }

    return {
      hitType: null,
      nearMissTriggered,
      nearMissX,
      nearMissY,
    };
  }

  public getWarnings(cameraY: number, visibleHalfHeight: number = 6.5): HazardWarning[] {
    const warnings: HazardWarning[] = [];
    for (const h of this.hazards) {
      if (h.active) continue;
      if (h.type === 'coconut') {
        const xNorm = (h.x / this.visibleHalfWidth) * 0.5 + 0.5;
        warnings.push({
          id: h.id,
          type: h.type,
          side: 'top',
          screenXPercent: Math.max(10, Math.min(90, xNorm * 100)),
          screenYPercent: 12,
        });
      } else {
        const relY = h.y - (cameraY + 2.2);
        const yPct = 50 - (relY / Math.max(4, visibleHalfHeight)) * 45;
        warnings.push({
          id: h.id,
          type: h.type,
          side: h.x < 0 ? 'left' : 'right',
          screenXPercent: h.x < 0 ? 5 : 95,
          screenYPercent: Math.max(16, Math.min(84, yPct)),
        });
      }
    }
    return warnings;
  }
}
