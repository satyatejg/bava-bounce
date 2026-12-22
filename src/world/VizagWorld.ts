import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Meshes/buffer';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { QualityProfile } from '../game/DeviceQuality';
import {
  buildMeshFromData,
  createBeveledSlab,
  createCoastalHillRidge,
  createCurvedPalmFrond,
  createLoftedForm,
} from '../utils/meshSculptor';
import {
  createCoastalStoneMaps,
  createPalmBarkMaps,
  createStuccoNormalMap,
  createTeakWoodMaps,
  VIZAG_PALETTE,
} from '../utils/pbrTextures';

interface PalmNode {
  crown: TransformNode;
  phase: number;
}

interface BoatNode {
  root: TransformNode;
  baseY: number;
  speed: number;
  phase: number;
}

interface CloudNode {
  root: TransformNode;
  speed: number;
  localY: number;
}

interface BirdNode {
  root: TransformNode;
  leftWing: Mesh;
  rightWing: Mesh;
  speed: number;
  phase: number;
  localY: number;
}

interface AutoNode {
  root: TransformNode;
  speed: number;
  dir: number;
}

/**
 * Overhauled stylized Visakhapatnam 3D environment (v0.2):
 * Sophisticated coastal palette, organic hill ridges, deforming 3D ocean waves,
 * detailed multi-tiered coastal architecture, natural palm foliage, curved fishing boats,
 * ropeway cable cars, and smooth atmospheric depth.
 */
export class VizagWorld {
  private readonly scene: Scene;
  private readonly worldRoot: TransformNode;
  private readonly parallaxSkyRoot: TransformNode;

  private readonly sunMesh: Mesh;
  private readonly sunMat: StandardMaterial;

  private oceanMesh!: Mesh;
  private oceanBasePositions!: Float32Array;
  private readonly oceanSegX: number;
  private readonly oceanSegZ: number;
  private readonly texSize: number;
  private readonly useNormalMaps: boolean;
  private readonly useClearCoat: boolean;
  private foamRibbon!: Mesh;

  private palmTrunkMat: PBRMaterial | null = null;
  private palmFrondMat: StandardMaterial | null = null;
  private palmFrondInnerMat: StandardMaterial | null = null;
  private palmCocoMat: StandardMaterial | null = null;

  private readonly palms: PalmNode[] = [];
  private readonly boats: BoatNode[] = [];
  private readonly clouds: CloudNode[] = [];
  private readonly birds: BirdNode[] = [];
  private readonly autos: AutoNode[] = [];
  private readonly cableCars: { root: TransformNode; offset: number }[] = [];
  private readonly balloons: { root: TransformNode; baseX: number; localY: number; phase: number }[] = [];

  private time: number = 0;

  // Ropeway endpoints stretching up Kailasagiri hill
  private readonly ropeStart = new Vector3(-18, 5.2, 42);
  private readonly ropeEnd = new Vector3(17, 22.8, 52);

  constructor(scene: Scene, quality?: QualityProfile) {
    this.scene = scene;
    this.oceanSegX = quality?.oceanSegX ?? 24;
    this.oceanSegZ = quality?.oceanSegZ ?? 10;
    this.texSize = quality?.textureSize ?? 256;
    this.useNormalMaps = quality?.useNormalMaps ?? true;
    this.useClearCoat = quality?.useClearCoat ?? true;

    this.worldRoot = new TransformNode('vizagWorldRoot', scene);
    this.parallaxSkyRoot = new TransformNode('vizagParallaxSky', scene);

    // Warm golden sun disc (lightweight emissive StandardMaterial)
    this.sunMat = new StandardMaterial('vizagSunMat', scene);
    this.sunMat.disableLighting = true;
    this.sunMat.emissiveColor = Color3.FromHexString('#ffd584');
    this.sunMat.freeze();
    this.sunMesh = CreateSphere('vizagSun', { diameter: 8.5, segments: 16 }, scene);
    this.sunMesh.position = new Vector3(20, 29, 78);
    this.sunMesh.material = this.sunMat;
    this.sunMesh.parent = this.parallaxSkyRoot;

    this.buildBeachAndOcean();
    this.buildPromenadeAndArchitecture();
    this.buildKailasagiriAndRopeway();
    this.buildHarbourBoatsAndLighthouse();
    this.buildParallaxSkyElements();
  }

  private makePBR(name: string, hex: string, roughness: number, metallic = 0.0): PBRMaterial {
    const mat = new PBRMaterial(name, this.scene);
    mat.albedoColor = Color3.FromHexString(hex);
    mat.roughness = roughness;
    mat.metallic = metallic;
    return mat;
  }

  private makeMatte(name: string, hex: string): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = Color3.FromHexString(hex);
    mat.specularColor = Color3.Black();
    mat.freeze();
    return mat;
  }

  private buildBeachAndOcean(): void {
    // Organic sculpted sandy beach slope
    const sandMat = this.makeMatte('rkSandMat', VIZAG_PALETTE.warmSandBeige);
    const beachSlope = createCoastalHillRidge('rkBeachTerrain', 130, 22, 1.35, 0.7, this.scene);
    beachSlope.position = new Vector3(0, -1.35, 9);
    beachSlope.material = sandMat;
    beachSlope.receiveShadows = true;
    beachSlope.parent = this.worldRoot;
    beachSlope.freezeWorldMatrix();

    // Flat sandy beach shelf under starting pier
    const sandBase = createBeveledSlab('rkSandShelf', 130, 3.0, 18, this.scene, { bevel: 0.25 });
    sandBase.position = new Vector3(0, -2.0, 7.5);
    sandBase.material = sandMat;
    sandBase.receiveShadows = true;
    sandBase.parent = this.worldRoot;
    sandBase.freezeWorldMatrix();

    // Beach Road (coastal asphalt) & Stone Promenade Sidewalk
    const roadMat = this.makeMatte('beachRoadMat', '#525e68');
    const road = createBeveledSlab('beachRoad', 130, 0.35, 4.6, this.scene, { bevel: 0.08 });
    road.position = new Vector3(0, -0.35, 7.2);
    road.material = roadMat;
    road.parent = this.worldRoot;
    road.freezeWorldMatrix();

    const stoneMaps = createCoastalStoneMaps(this.scene, this.texSize, this.useNormalMaps);
    const sidewalkMat = new PBRMaterial('promenadeStonePBR', this.scene);
    sidewalkMat.albedoTexture = stoneMaps.albedo;
    if (stoneMaps.bump) {
      sidewalkMat.bumpTexture = stoneMaps.bump;
      sidewalkMat.bumpTexture.level = 0.6;
    }
    sidewalkMat.roughness = 0.86;
    sidewalkMat.metallic = 0.0;

    const sidewalk = createBeveledSlab('promenadeWalk', 130, 0.48, 2.5, this.scene, { bevel: 0.08 });
    sidewalk.position = new Vector3(0, -0.28, 4.1);
    sidewalk.material = sidewalkMat;
    sidewalk.parent = this.worldRoot;
    sidewalk.freezeWorldMatrix();

    // Sculpted coastal stone promenade bollards & warm streetlamps
    const postStoneMat = this.makeMatte('postStoneMat', VIZAG_PALETTE.sunlitCream);
    const lampMetalMat = this.makePBR('lampMetalPBR', VIZAG_PALETTE.deepOceanTeal, 0.45, 0.6);
    const lampGlowMat = new StandardMaterial('lampGlowMat', this.scene);
    lampGlowMat.diffuseColor = Color3.FromHexString('#fff4d4');
    lampGlowMat.emissiveColor = Color3.FromHexString('#ffd584');
    lampGlowMat.specularColor = Color3.Black();
    lampGlowMat.freeze();

    for (let x = -22; x <= 22; x += 3.6) {
      const bollard = createLoftedForm(
        `bollard_${x}`,
        [
          { y: 0.0, rx: 0.14, rz: 0.14 },
          { y: 0.45, rx: 0.1, rz: 0.1 },
          { y: 0.56, rx: 0.12, rz: 0.12 },
          { y: 0.64, rx: 0.06, rz: 0.06 },
        ],
        this.scene,
        { radialSegments: 10, verticalSubdivisions: 1 }
      );
      bollard.position = new Vector3(x, -0.04, 3.15);
      bollard.material = postStoneMat;
      bollard.parent = this.worldRoot;
      bollard.freezeWorldMatrix();

      if (Math.abs(x) > 3.5 && Math.round(x) % 7 === 0) {
        const pole = createLoftedForm(
          `lampPole_${x}`,
          [
            { y: 0, rx: 0.1, rz: 0.1 },
            { y: 0.4, rx: 0.06, rz: 0.06 },
            { y: 2.7, rx: 0.045, rz: 0.045 },
          ],
          this.scene,
          { radialSegments: 8, verticalSubdivisions: 1 }
        );
        pole.position = new Vector3(x, -0.05, 5.05);
        pole.material = lampMetalMat;
        pole.parent = this.worldRoot;
        pole.freezeWorldMatrix();

        const lantern = CreateSphere(`lantern_${x}`, { diameter: 0.34, segments: 10 }, this.scene);
        lantern.position = new Vector3(x, 2.78, 5.05);
        lantern.material = lampGlowMat;
        lantern.parent = this.worldRoot;
        lantern.freezeWorldMatrix();
      }
    }

    // === DEFORMABLE 3D BAY OF BENGAL OCEAN ===
    const oceanMat = new PBRMaterial('bayOfBengalPBR', this.scene);
    oceanMat.albedoColor = Color3.FromHexString('#147b8c');
    oceanMat.roughness = 0.16;
    oceanMat.metallic = 0.05;
    if (this.useClearCoat) {
      oceanMat.clearCoat.isEnabled = true;
      oceanMat.clearCoat.intensity = 0.88;
      oceanMat.clearCoat.roughness = 0.08;
    }

    const width = 180;
    const depth = 64;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= this.oceanSegZ; iz++) {
      const vz = iz / this.oceanSegZ;
      const z = 14 + vz * depth;
      for (let ix = 0; ix <= this.oceanSegX; ix++) {
        const ux = ix / this.oceanSegX;
        const x = (ux - 0.5) * width;
        positions.push(x, -0.78, z);
        uvs.push(ux * 10, vz * 6);
      }
    }
    const stride = this.oceanSegX + 1;
    for (let iz = 0; iz < this.oceanSegZ; iz++) {
      for (let ix = 0; ix < this.oceanSegX; ix++) {
        const a = iz * stride + ix;
        const b = a + 1;
        const c = (iz + 1) * stride + ix;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }
    this.oceanMesh = buildMeshFromData('bayOfBengalOcean', positions, indices, uvs, this.scene);
    this.oceanMesh.material = oceanMat;
    this.oceanMesh.parent = this.worldRoot;
    this.oceanBasePositions = new Float32Array(positions);

    // Translucent sea-glass shoreline foam ribbon
    const foamMat = new PBRMaterial('seafoamPBR', this.scene);
    foamMat.albedoColor = Color3.FromHexString('#dff5f3');
    foamMat.roughness = 0.45;
    foamMat.alpha = 0.68;
    this.foamRibbon = createBeveledSlab('rkFoamRibbon', 135, 0.12, 1.5, this.scene, {
      bevel: 0.05,
      edgeNoise: 0.24,
      seed: 4.1,
      segmentsX: 30,
      segmentsZ: 3,
    });
    this.foamRibbon.position = new Vector3(0, -0.62, 14.8);
    this.foamRibbon.material = foamMat;
    this.foamRibbon.parent = this.worldRoot;

    // Sculpted domed RK Beach Umbrellas (cream, muted coral, sea-glass)
    const umbColors = [VIZAG_PALETTE.mutedCoral, VIZAG_PALETTE.seaGlassTurquoise, '#d89d4c', VIZAG_PALETTE.terracotta];
    const umbCanopyMats = umbColors.map((col, idx) => this.makeMatte(`umbCanopyMat_${idx}`, col));
    const teakMaps = createTeakWoodMaps(this.scene, Math.min(128, this.texSize), false);
    const woodMat = new PBRMaterial('umbWoodPBR', this.scene);
    woodMat.albedoTexture = teakMaps.albedo;
    woodMat.roughness = 0.72;

    [-11.2, -7.2, 6.9, 11.4].forEach((ux, idx) => {
      const uz = 11.6 + (idx % 2) * 1.4;
      const pole = createLoftedForm(
        `umbPole_${idx}`,
        [
          { y: 0, rx: 0.045, rz: 0.045 },
          { y: 1.75, rx: 0.035, rz: 0.035 },
        ],
        this.scene,
        { radialSegments: 10, verticalSubdivisions: 1 }
      );
      pole.position = new Vector3(ux, -0.5, uz);
      pole.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.06;
      pole.material = woodMat;
      pole.parent = this.worldRoot;
      pole.freezeWorldMatrix();

      const canopy = createLoftedForm(
        `umbCanopy_${idx}`,
        [
          { y: 0.0, rx: 1.15, rz: 1.15 },
          { y: 0.24, rx: 0.86, rz: 0.86 },
          { y: 0.42, rx: 0.42, rz: 0.42 },
          { y: 0.5, rx: 0.06, rz: 0.06 },
        ],
        this.scene,
        { radialSegments: 14, verticalSubdivisions: 2 }
      );
      canopy.position = new Vector3(ux - (idx % 2 === 0 ? 0.1 : -0.1), 1.05, uz);
      canopy.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.06;
      canopy.material = umbCanopyMats[idx % umbCanopyMats.length];
      canopy.parent = this.worldRoot;
      canopy.freezeWorldMatrix();
    });

    // Stylized sculptural RK Beach Submarine Memorial on curved stone plinth
    const subPlinth = createBeveledSlab('subPlinth', 5.8, 0.5, 2.0, this.scene, { bevel: 0.12 });
    subPlinth.position = new Vector3(-14.2, -0.18, 12.2);
    subPlinth.material = sidewalkMat;
    subPlinth.parent = this.worldRoot;

    const subSteel = this.makePBR('subHullPBR', '#273a47', 0.45, 0.65);
    const subTrim = this.makePBR('subTrimPBR', VIZAG_PALETTE.terracotta, 0.68, 0.1);
    const subHull = createLoftedForm(
      'vizagSubHull',
      [
        { y: -2.5, rx: 0.15, rz: 0.15 },
        { y: -1.7, rx: 0.54, rz: 0.54 },
        { y: 0.0, rx: 0.68, rz: 0.68 },
        { y: 1.8, rx: 0.64, rz: 0.64 },
        { y: 2.6, rx: 0.18, rz: 0.18 },
      ],
      this.scene,
      { radialSegments: 18, verticalSubdivisions: 2 }
    );
    subHull.rotation.z = Math.PI / 2;
    subHull.position = new Vector3(-14.2, 0.62, 12.2);
    subHull.material = subSteel;
    subHull.parent = this.worldRoot;

    const conning = createBeveledSlab('subTower', 1.15, 0.72, 0.46, this.scene, { bevel: 0.12 });
    conning.position = new Vector3(-13.8, 1.32, 12.2);
    conning.material = subTrim;
    conning.parent = this.worldRoot;
  }

  private buildPromenadeAndArchitecture(): void {
    // Natural curved palm trees with serrated drooping fronds
    const palmSpots = [
      { pos: new Vector3(-9.6, -0.45, 4.9), h: 4.5, lean: 0.22 },
      { pos: new Vector3(-6.1, -0.5, 10.6), h: 5.2, lean: -0.18 },
      { pos: new Vector3(5.9, -0.5, 10.3), h: 4.8, lean: 0.18 },
      { pos: new Vector3(9.8, -0.45, 4.9), h: 4.3, lean: -0.24 },
      { pos: new Vector3(-15.5, -0.45, 6.2), h: 5.6, lean: 0.16 },
      { pos: new Vector3(15.2, -0.45, 6.0), h: 5.1, lean: -0.16 },
    ];
    palmSpots.forEach((p, idx) => this.createNaturalPalmTree(p.pos, p.h, p.lean, idx));

    // Detailed Coastal Vizag Architecture (stepped silhouettes, recessed windows, balconies, pitched terracotta roofs)
    const stuccoNormal = this.useNormalMaps ? createStuccoNormalMap(this.scene, Math.min(128, this.texSize)) : null;
    const stuccoPalette = [
      VIZAG_PALETTE.sunlitCream,
      VIZAG_PALETTE.softOffWhite,
      '#e9d8be',
      '#dcebe8',
      '#ebd3c6',
    ];
    const wallMats = stuccoPalette.map((hex, cIdx) => {
      const mat = new PBRMaterial(`bldgWall_${cIdx}`, this.scene);
      mat.albedoColor = Color3.FromHexString(hex);
      if (stuccoNormal) {
        mat.bumpTexture = stuccoNormal;
        mat.bumpTexture.level = 0.45;
      }
      mat.roughness = 0.88;
      mat.metallic = 0.0;
      return mat;
    });
    const corniceMat = this.makeMatte('bldgCorniceMat', VIZAG_PALETTE.warmSandBeige);
    const roofTileMat = this.makeMatte('vizagTerracottaRoof', VIZAG_PALETTE.terracotta);
    const shutterTealMat = this.makeMatte('vizagShutterMat', VIZAG_PALETTE.deepOceanTeal);
    const windowGlassMat = this.makePBR('vizagGlassPBR', '#2d586e', 0.12, 0.15);
    const balconyRailMat = this.makePBR('vizagBalconyMat', '#5b6c78', 0.45, 0.6);

    const buildings = [
      { x: -17.0, w: 4.4, h: 6.4, d: 3.8, z: 15.2, style: 0, col: 0 },
      { x: -11.8, w: 3.6, h: 4.6, d: 3.4, z: 15.8, style: 1, col: 3 },
      { x: -7.5, w: 3.8, h: 7.4, d: 3.6, z: 18.2, style: 2, col: 2 },
      { x: 7.7, w: 4.0, h: 6.8, d: 3.6, z: 17.8, style: 0, col: 1 },
      { x: 12.4, w: 3.5, h: 4.9, d: 3.3, z: 15.5, style: 1, col: 4 },
      { x: 17.2, w: 4.5, h: 8.1, d: 4.0, z: 17.2, style: 2, col: 0 },
    ];

    buildings.forEach((b, idx) => {
      const bRoot = new TransformNode(`vizagBuilding_${idx}`, this.scene);
      bRoot.position = new Vector3(b.x, -0.5, b.z);
      bRoot.parent = this.worldRoot;

      const wallMat = wallMats[b.col % wallMats.length];

      // Main stepped stucco massing
      const mainBody = createBeveledSlab(`bldgBody_${idx}`, b.w, b.h, b.d, this.scene, { bevel: 0.14 });
      mainBody.position.y = b.h * 0.5;
      mainBody.material = wallMat;
      mainBody.parent = bRoot;

      // Projecting upper cornice / parapet
      const cornice = createBeveledSlab(`bldgCornice_${idx}`, b.w + 0.36, 0.28, b.d + 0.36, this.scene, { bevel: 0.08 });
      cornice.position.y = b.h + 0.08;
      cornice.material = corniceMat;
      cornice.parent = bRoot;

      // Architectural roof variation (hipped terracotta vs coastal terrace pavilion)
      if (b.style !== 2) {
        const roof = createLoftedForm(
          `bldgRoof_${idx}`,
          [
            { y: 0, rx: b.w * 0.56, rz: b.d * 0.56 },
            { y: 0.65, rx: b.w * 0.34, rz: b.d * 0.34 },
            { y: 1.1, rx: 0.12, rz: 0.12 },
          ],
          this.scene,
          { radialSegments: 4, verticalSubdivisions: 1 }
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.y = b.h + 0.18;
        roof.material = roofTileMat;
        roof.parent = bRoot;
      } else {
        const penthouse = createBeveledSlab(`bldgPent_${idx}`, b.w * 0.58, 1.15, b.d * 0.58, this.scene, { bevel: 0.1 });
        penthouse.position.y = b.h + 0.72;
        penthouse.material = wallMat;
        penthouse.parent = bRoot;

        const awning = createBeveledSlab(`bldgAwning_${idx}`, b.w * 0.76, 0.14, 0.9, this.scene, { bevel: 0.04 });
        awning.position = new Vector3(0, 2.3, -b.d * 0.5 - 0.35);
        awning.rotation.x = 0.28;
        awning.material = roofTileMat;
        awning.parent = bRoot;
      }

      // Framed windows & projecting balconies
      const floors = Math.max(1, Math.floor((b.h - 0.8) / 2.05));
      for (let f = 0; f < floors; f++) {
        const wy = 1.45 + f * 2.0;
        for (const side of [-1, 1]) {
          const wx = side * (b.w * 0.24);
          const frame = createBeveledSlab(`winFrame_${idx}_${f}_${side}`, 0.78, 1.05, 0.18, this.scene, { bevel: 0.04 });
          frame.position = new Vector3(wx, wy, -b.d * 0.5 - 0.04);
          frame.material = shutterTealMat;
          frame.parent = bRoot;

          const pane = createBeveledSlab(`winGlass_${idx}_${f}_${side}`, 0.58, 0.85, 0.08, this.scene, { bevel: 0.02 });
          pane.position = new Vector3(wx, wy, -b.d * 0.5 - 0.1);
          pane.material = windowGlassMat;
          pane.parent = bRoot;
        }

        if (f > 0 && (f + idx) % 2 === 0) {
          const balc = createBeveledSlab(`balcony_${idx}_${f}`, b.w * 0.62, 0.16, 0.65, this.scene, { bevel: 0.05 });
          balc.position = new Vector3(0, wy - 0.62, -b.d * 0.5 - 0.28);
          balc.material = wallMat;
          balc.parent = bRoot;

          const rail = createBeveledSlab(`balcRail_${idx}_${f}`, b.w * 0.6, 0.32, 0.08, this.scene, { bevel: 0.02 });
          rail.position = new Vector3(0, wy - 0.38, -b.d * 0.5 - 0.55);
          rail.material = balconyRailMat;
          rail.parent = bRoot;
        }
      }
    });

    // Distant Coastal Skyline Silhouette along the Bay
    const skylineMat = this.makeMatte('skylineMat', '#b7cfd6');
    for (let i = 0; i < 8; i++) {
      const sx = -28 + i * 7.8;
      if (Math.abs(sx) < 10) continue;
      const sh = 6 + (i % 3) * 3.5;
      const tower = createBeveledSlab(`skyline_${i}`, 3.4, sh, 3.0, this.scene, { bevel: 0.16 });
      tower.position = new Vector3(sx, sh * 0.5 - 0.5, 34 + (i % 2) * 3);
      tower.material = skylineMat;
      tower.parent = this.worldRoot;
      tower.freezeWorldMatrix();
    }

    // Smoothly contoured Indian Auto-Rickshaws cruising Beach Road
    const autoBodyMat = this.makePBR('autoBodyPBR', '#2d7a4f', 0.48, 0.15);
    const autoCanopyMat = this.makePBR('autoCanopyPBR', '#e8b938', 0.65);
    const wheelMat = this.makePBR('autoWheelPBR', '#252a2e', 0.78);

    for (let i = 0; i < 3; i++) {
      const autoRoot = new TransformNode(`auto_${i}`, this.scene);
      autoRoot.parent = this.worldRoot;
      const dir = i % 2 === 0 ? 1 : -1;
      autoRoot.position = new Vector3(-16 + i * 13, 0.16, dir > 0 ? 6.6 : 7.8);
      if (dir < 0) autoRoot.rotation.y = Math.PI;

      const hull = createBeveledSlab(`autoHull_${i}`, 1.38, 0.58, 0.78, this.scene, { bevel: 0.16 });
      hull.position.y = 0.28;
      hull.material = autoBodyMat;
      hull.parent = autoRoot;

      const roof = createLoftedForm(
        `autoRoof_${i}`,
        [
          { y: 0, rx: 0.62, rz: 0.38 },
          { y: 0.34, rx: 0.55, rz: 0.34 },
          { y: 0.52, rx: 0.36, rz: 0.24 },
        ],
        this.scene,
        { radialSegments: 14, verticalSubdivisions: 2 }
      );
      roof.position = new Vector3(-0.04, 0.52, 0);
      roof.material = autoCanopyMat;
      roof.parent = autoRoot;

      for (const wx of [-0.42, 0.44]) {
        const wheel = CreateTorus(`autoWheel_${i}_${wx}`, { diameter: 0.28, thickness: 0.08, tessellation: 12 }, this.scene);
        wheel.position = new Vector3(wx, -0.02, -0.34);
        wheel.material = wheelMat;
        wheel.parent = autoRoot;
      }

      this.autos.push({ root: autoRoot, speed: 3.1 + i * 0.6, dir });
    }
  }

  private createNaturalPalmTree(basePos: Vector3, height: number, lean: number, seed: number): void {
    if (!this.palmTrunkMat) {
      const barkMaps = createPalmBarkMaps(this.scene, Math.min(128, this.texSize), this.useNormalMaps);
      this.palmTrunkMat = new PBRMaterial('palmBarkPBR', this.scene);
      this.palmTrunkMat.albedoTexture = barkMaps.albedo;
      if (barkMaps.bump) {
        this.palmTrunkMat.bumpTexture = barkMaps.bump;
        this.palmTrunkMat.bumpTexture.level = 0.8;
      }
      this.palmTrunkMat.roughness = 0.88;
      this.palmFrondMat = this.makeMatte('palmFrondMat', VIZAG_PALETTE.naturalPalmGreen);
      this.palmFrondInnerMat = this.makeMatte('palmFrondInnerMat', VIZAG_PALETTE.foliageOliveGreen);
      this.palmCocoMat = this.makeMatte('palmCocoMat', '#6b472b');
    }

    const trunkMat = this.palmTrunkMat;
    const frondMat = this.palmFrondMat!;
    const frondInnerMat = this.palmFrondInnerMat!;
    const cocoMat = this.palmCocoMat!;

    const treeRoot = new TransformNode(`palmTree_${seed}`, this.scene);
    treeRoot.position = basePos;
    treeRoot.parent = this.worldRoot;

    // Continuous organic curved tapered trunk (no blocky cylinder stack!)
    const rings = [];
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const r = 0.19 - t * 0.085;
      rings.push({
        y: t * height,
        rx: r,
        rz: r,
        cx: Math.sin(t * Math.PI * 0.7) * lean * 1.4,
        cz: Math.cos(t * 1.4 + seed) * 0.06,
      });
    }
    const trunk = createLoftedForm(`palmTrunk_${seed}`, rings, this.scene, {
      radialSegments: 12,
      verticalSubdivisions: 2,
    });
    trunk.material = trunkMat;
    trunk.parent = treeRoot;

    const topRing = rings[rings.length - 1];
    const crown = new TransformNode(`palmCrown_${seed}`, this.scene);
    crown.position = new Vector3(topRing.cx ?? 0, topRing.y, topRing.cz ?? 0);
    crown.parent = treeRoot;

    // Coconut cluster nestled under fronds
    for (let c = 0; c < 3; c++) {
      const coco = CreateSphere(`palmCoco_${seed}_${c}`, { diameterX: 0.24, diameterY: 0.28, diameterZ: 0.24, segments: 10 }, this.scene);
      const ang = (c / 3) * Math.PI * 2 + seed;
      coco.position = new Vector3(Math.cos(ang) * 0.18, -0.14, Math.sin(ang) * 0.18);
      coco.material = cocoMat;
      coco.parent = crown;
    }

    // 9 Curved, drooping serrated palm fronds in two natural tiers
    const frondCount = 9;
    for (let f = 0; f < frondCount; f++) {
      const tier = f % 2;
      const angle = (f / frondCount) * Math.PI * 2 + seed * 0.45;
      const fPivot = new TransformNode(`frondPivot_${seed}_${f}`, this.scene);
      fPivot.parent = crown;
      fPivot.rotation.y = angle;
      fPivot.rotation.z = tier === 0 ? 0.18 : -0.12;

      const frond = createCurvedPalmFrond(
        `frondLeaf_${seed}_${f}`,
        1.75 + (f % 3) * 0.22,
        0.52,
        0.65 + tier * 0.25,
        this.scene
      );
      frond.material = tier === 0 ? frondMat : frondInnerMat;
      frond.parent = fPivot;
    }

    this.palms.push({ crown, phase: seed * 1.1 });
  }

  private buildKailasagiriAndRopeway(): void {
    // Sculpted continuous coastal Kailasagiri mountain ridges (replacing giant spheres!)
    const hillFrontMat = this.makeMatte('kailasaFrontMat', VIZAG_PALETTE.naturalPalmGreen);
    const hillMidMat = this.makeMatte('kailasaMidMat', '#447e56');
    const hillBackMat = this.makeMatte('kailasaBackMat', '#588c82');

    const ridge1 = createCoastalHillRidge('kailasaRidge1', 72, 26, 20, 1.2, this.scene);
    ridge1.position = new Vector3(-22, -1, 49);
    ridge1.material = hillFrontMat;
    ridge1.parent = this.worldRoot;
    ridge1.freezeWorldMatrix();

    const ridge2 = createCoastalHillRidge('kailasaRidge2', 84, 30, 30, 3.8, this.scene);
    ridge2.position = new Vector3(16, -1, 56);
    ridge2.material = hillMidMat;
    ridge2.parent = this.worldRoot;
    ridge2.freezeWorldMatrix();

    const ridge3 = createCoastalHillRidge('kailasaRidge3', 110, 32, 26, 6.4, this.scene);
    ridge3.position = new Vector3(-2, -1, 68);
    ridge3.material = hillBackMat;
    ridge3.parent = this.worldRoot;
    ridge3.freezeWorldMatrix();

    // Kailasagiri hilltop viewpoint pavilion & arch
    const pavMat = this.makeMatte('kailasaPavMat', VIZAG_PALETTE.sunlitCream);
    const pavBase = createBeveledSlab('kailasaPavBase', 5.2, 0.8, 3.2, this.scene, { bevel: 0.14 });
    pavBase.position = new Vector3(17, 23.2, 52);
    pavBase.material = pavMat;
    pavBase.parent = this.worldRoot;

    const arch = CreateTorus('kailasaArch', { diameter: 4.2, thickness: 0.36, tessellation: 22 }, this.scene);
    arch.position = new Vector3(17, 24.4, 52);
    arch.material = pavMat;
    arch.parent = this.worldRoot;

    // Steel Ropeway Pylons & Cable
    const steelMat = this.makePBR('ropeSteelPBR', '#485966', 0.35, 0.8);
    for (const [idx, pt] of [this.ropeStart, this.ropeEnd].entries()) {
      const pylon = createLoftedForm(
        `ropePylon_${idx}`,
        [
          { y: -8, rx: 0.36, rz: 0.36 },
          { y: 0, rx: 0.16, rz: 0.16 },
        ],
        this.scene,
        { radialSegments: 10, verticalSubdivisions: 1 }
      );
      pylon.position = pt;
      pylon.material = steelMat;
      pylon.parent = this.worldRoot;
    }

    const cable = CreateTube(
      'ropewayCable',
      { path: [this.ropeStart, this.ropeEnd], radius: 0.08, tessellation: 8 },
      this.scene
    );
    cable.material = steelMat;
    cable.parent = this.worldRoot;

    // Smoothly contoured coastal ropeway cable cars
    const carColors = [VIZAG_PALETTE.mutedCoral, VIZAG_PALETTE.seaGlassTurquoise, '#d89b44'];
    carColors.forEach((col, i) => {
      const carRoot = new TransformNode(`ropeCar_${i}`, this.scene);
      carRoot.parent = this.worldRoot;

      const hanger = CreateCylinder(`ropeHanger_${i}`, { height: 0.9, diameter: 0.08, tessellation: 8 }, this.scene);
      hanger.position.y = -0.45;
      hanger.material = steelMat;
      hanger.parent = carRoot;

      const cabin = createBeveledSlab(`ropeCabin_${i}`, 1.45, 1.15, 1.1, this.scene, { bevel: 0.22 });
      cabin.position.y = -1.25;
      cabin.material = this.makePBR(`ropeCarPBR_${i}`, col, 0.45, 0.15);
      cabin.parent = carRoot;

      this.cableCars.push({ root: carRoot, offset: i / carColors.length });
    });
  }

  private buildHarbourBoatsAndLighthouse(): void {
    // Sculpted rocky headland & tapered lighthouse
    const rockMat = this.makePBR('rockHeadlandPBR', '#636c73', 0.92);
    const headland = createCoastalHillRidge('lighthouseRock', 11, 9, 2.8, 2.5, this.scene);
    headland.position = new Vector3(24.5, -1.0, 29);
    headland.material = rockMat;
    headland.parent = this.worldRoot;

    const towerMat = this.makePBR('lhTowerPBR', VIZAG_PALETTE.sunlitCream, 0.8);
    const stripeMat = this.makePBR('lhStripePBR', VIZAG_PALETTE.terracotta, 0.78);
    const beaconMat = new PBRMaterial('lhBeaconPBR', this.scene);
    beaconMat.albedoColor = Color3.FromHexString('#fff6d1');
    beaconMat.emissiveColor = Color3.FromHexString('#ffdf8a');
    beaconMat.roughness = 0.15;

    const tower = createLoftedForm(
      'lighthouseTower',
      [
        { y: 0, rx: 1.05, rz: 1.05 },
        { y: 5.5, rx: 0.72, rz: 0.72 },
        { y: 7.4, rx: 0.62, rz: 0.62 },
        { y: 7.7, rx: 0.82, rz: 0.82 },
      ],
      this.scene,
      { radialSegments: 16, verticalSubdivisions: 2 }
    );
    tower.position = new Vector3(24.5, 0.4, 29);
    tower.material = towerMat;
    tower.parent = this.worldRoot;

    const stripe = createLoftedForm(
      'lighthouseStripe',
      [
        { y: 2.8, rx: 0.92, rz: 0.92 },
        { y: 4.4, rx: 0.82, rz: 0.82 },
      ],
      this.scene,
      { radialSegments: 16, verticalSubdivisions: 1 }
    );
    stripe.position = new Vector3(24.5, 0.4, 29);
    stripe.material = stripeMat;
    stripe.parent = this.worldRoot;

    const lantern = createLoftedForm(
      'lighthouseLantern',
      [
        { y: 0, rx: 0.54, rz: 0.54 },
        { y: 0.8, rx: 0.5, rz: 0.5 },
        { y: 1.25, rx: 0.08, rz: 0.08 },
      ],
      this.scene,
      { radialSegments: 14, verticalSubdivisions: 1 }
    );
    lantern.position = new Vector3(24.5, 8.1, 29);
    lantern.material = beaconMat;
    lantern.parent = this.worldRoot;

    // Curved lofted Vizag Fishing Trawlers
    const boatColors = [VIZAG_PALETTE.deepOceanTeal, VIZAG_PALETTE.mutedCoral, '#3c6e8f'];
    const deckMat = this.makePBR('boatDeckPBR', VIZAG_PALETTE.sunlitCream, 0.78);

    for (let i = 0; i < 3; i++) {
      const boatRoot = new TransformNode(`fishingBoat_${i}`, this.scene);
      boatRoot.parent = this.worldRoot;
      const bx = -14 + i * 13.5;
      const bz = 24 + i * 5.2;
      boatRoot.position = new Vector3(bx, -0.5, bz);
      if (i % 2 === 1) boatRoot.rotation.y = Math.PI;

      // Sculpted curved boat hull (stern to pointed bow)
      const hull = createLoftedForm(
        `boatHull_${i}`,
        [
          { y: -1.45, rx: 0.42, rz: 0.22 },
          { y: -0.6, rx: 0.62, rz: 0.36 },
          { y: 0.5, rx: 0.58, rz: 0.36 },
          { y: 1.25, rx: 0.3, rz: 0.38, cz: 0.06 },
          { y: 1.65, rx: 0.04, rz: 0.32, cz: 0.14 },
        ],
        this.scene,
        { radialSegments: 14, verticalSubdivisions: 2 }
      );
      hull.rotation.z = -Math.PI / 2;
      hull.rotation.x = Math.PI / 2;
      hull.material = this.makePBR(`boatHullMat_${i}`, boatColors[i], 0.62, 0.08);
      hull.parent = boatRoot;

      const cabin = createBeveledSlab(`boatCabin_${i}`, 1.05, 0.72, 0.76, this.scene, { bevel: 0.12 });
      cabin.position = new Vector3(-0.32, 0.52, 0);
      cabin.material = deckMat;
      cabin.parent = boatRoot;

      const mast = createLoftedForm(
        `boatMast_${i}`,
        [
          { y: 0, rx: 0.045, rz: 0.045 },
          { y: 2.1, rx: 0.025, rz: 0.025 },
        ],
        this.scene,
        { radialSegments: 8, verticalSubdivisions: 1 }
      );
      mast.position = new Vector3(0.45, 0.25, 0);
      mast.material = deckMat;
      mast.parent = boatRoot;

      this.boats.push({
        root: boatRoot,
        baseY: -0.5,
        speed: (i % 2 === 0 ? 1 : -1) * (0.85 + i * 0.22),
        phase: i * 1.9,
      });
    }
  }

  private buildParallaxSkyElements(): void {
    const cloudMat = this.makeMatte('cloudMat', '#f8f6f0');
    const birdMat = this.makeMatte('birdMat', '#f7f4ec');

    // Sculpted multi-puff clouds
    for (let i = 0; i < 12; i++) {
      const cRoot = new TransformNode(`cloud_${i}`, this.scene);
      cRoot.parent = this.parallaxSkyRoot;

      const puffs = [
        { x: 0, y: 0, rx: 1.5, ry: 0.85 },
        { x: -1.25, y: -0.18, rx: 1.05, ry: 0.65 },
        { x: 1.3, y: -0.15, rx: 1.15, ry: 0.7 },
        { x: 0.35, y: 0.42, rx: 0.95, ry: 0.62 },
      ];
      puffs.forEach((p, idx) => {
        const puff = createLoftedForm(
          `cloudPuff_${i}_${idx}`,
          [
            { y: -p.ry * 0.55, rx: p.rx * 0.78, rz: p.rx * 0.58 },
            { y: 0, rx: p.rx, rz: p.rx * 0.72 },
            { y: p.ry * 0.65, rx: p.rx * 0.65, rz: p.rx * 0.48 },
          ],
          this.scene,
          { radialSegments: 12, verticalSubdivisions: 2 }
        );
        puff.position = new Vector3(p.x, p.y, 0);
        puff.material = cloudMat;
        puff.parent = cRoot;
      });

      const layerZ = 22 + (i % 4) * 11;
      const localY = 6 + i * 4.5;
      cRoot.position = new Vector3(-18 + ((i * 7.3) % 36), localY, layerZ);
      cRoot.scaling.setAll(0.75 + (i % 3) * 0.32);

      this.clouds.push({
        root: cRoot,
        speed: (i % 2 === 0 ? 1 : -1) * (0.55 + (i % 4) * 0.22),
        localY,
      });
    }

    // Coastal Seagulls with curved swept wings
    for (let i = 0; i < 5; i++) {
      const bRoot = new TransformNode(`seagull_${i}`, this.scene);
      bRoot.parent = this.parallaxSkyRoot;

      const body = createLoftedForm(
        `gullBody_${i}`,
        [
          { y: -0.26, rx: 0.03, rz: 0.03 },
          { y: 0, rx: 0.09, rz: 0.09 },
          { y: 0.26, rx: 0.03, rz: 0.03 },
        ],
        this.scene,
        { radialSegments: 8, verticalSubdivisions: 1 }
      );
      body.rotation.z = Math.PI / 2;
      body.material = birdMat;
      body.parent = bRoot;

      const leftWing = createCurvedPalmFrond(`gullLW_${i}`, 0.68, 0.22, -0.1, this.scene);
      leftWing.rotation.y = Math.PI / 2;
      leftWing.material = birdMat;
      leftWing.parent = bRoot;

      const rightWing = createCurvedPalmFrond(`gullRW_${i}`, 0.68, 0.22, -0.1, this.scene);
      rightWing.rotation.y = -Math.PI / 2;
      rightWing.material = birdMat;
      rightWing.parent = bRoot;

      const localY = 10 + i * 6.5;
      bRoot.position = new Vector3(-16 + i * 8, localY, 17 + (i % 3) * 6);
      this.birds.push({
        root: bRoot,
        leftWing,
        rightWing,
        speed: 2.0 + i * 0.4,
        phase: i * 1.4,
        localY,
      });
    }

    // Sculpted Teardrop Hot Air Balloons
    const balColors = [VIZAG_PALETTE.mutedCoral, '#dfb054', VIZAG_PALETTE.seaGlassTurquoise];
    for (let i = 0; i < 3; i++) {
      const bRoot = new TransformNode(`balloon_${i}`, this.scene);
      bRoot.parent = this.parallaxSkyRoot;

      const env = createLoftedForm(
        `balEnv_${i}`,
        [
          { y: -1.3, rx: 0.35, rz: 0.35 },
          { y: -0.4, rx: 0.98, rz: 0.98 },
          { y: 0.45, rx: 1.25, rz: 1.25 },
          { y: 1.25, rx: 0.85, rz: 0.85 },
          { y: 1.6, rx: 0.18, rz: 0.18 },
        ],
        this.scene,
        { radialSegments: 16, verticalSubdivisions: 2 }
      );
      env.material = this.makeMatte(`balMat_${i}`, balColors[i]);
      env.parent = bRoot;

      const basket = createBeveledSlab(`balBasket_${i}`, 0.6, 0.48, 0.6, this.scene, { bevel: 0.08 });
      basket.position.y = -1.9;
      basket.material = this.makeMatte(`balBasMat_${i}`, '#7d5636');
      basket.parent = bRoot;

      const bx = -13 + i * 13.5;
      const localY = 20 + i * 11;
      bRoot.position = new Vector3(bx, localY, 36 + i * 7);
      this.balloons.push({ root: bRoot, baseX: bx, localY, phase: i * 2.1 });
    }
  }

  public update(dt: number, cameraY: number, heightMeters: number): void {
    this.time += dt;

    // 1. Evolve sky & fog smoothly with height (soft coastal daylight -> warm sunset -> twilight)
    const skyStages = [
      { h: 0, sky: Color3.FromHexString(VIZAG_PALETTE.softSkyBlue), fog: new Color3(0.75, 0.89, 0.95) },
      { h: 130, sky: new Color3(0.36, 0.67, 0.87), fog: new Color3(0.72, 0.85, 0.94) },
      { h: 270, sky: new Color3(0.87, 0.58, 0.47), fog: new Color3(0.92, 0.72, 0.62) },
      { h: 430, sky: new Color3(0.22, 0.32, 0.54), fog: new Color3(0.32, 0.42, 0.62) },
    ];

    let s0 = skyStages[0];
    let s1 = skyStages[1];
    let t = 0;
    for (let i = 0; i < skyStages.length - 1; i++) {
      if (heightMeters >= skyStages[i].h && heightMeters <= skyStages[i + 1].h) {
        s0 = skyStages[i];
        s1 = skyStages[i + 1];
        t = (heightMeters - s0.h) / (s1.h - s0.h);
        break;
      }
    }
    if (heightMeters > skyStages[skyStages.length - 1].h) {
      s0 = skyStages[skyStages.length - 1];
      s1 = s0;
      t = 1;
    }

    const blendedSky = Color3.Lerp(s0.sky, s1.sky, t);
    const blendedFog = Color3.Lerp(s0.fog, s1.fog, t);
    this.scene.clearColor = new Color4(blendedSky.r, blendedSky.g, blendedSky.b, 1);
    this.scene.fogColor = blendedFog;

    this.parallaxSkyRoot.position.y = cameraY * 0.86;
    this.sunMesh.position.y = 24 - Math.min(16, heightMeters * 0.04);

    // 2. Deform 3D Ocean Waves gently when Bay of Bengal is in view
    if (cameraY < 26) {
      const posData = this.oceanMesh.getVerticesData(VertexBuffer.PositionKind);
      if (posData) {
        for (let i = 0; i < posData.length; i += 3) {
          const bx = this.oceanBasePositions[i];
          const bz = this.oceanBasePositions[i + 2];
          const swell =
            Math.sin(bx * 0.14 + this.time * 1.65) * 0.14 +
            Math.cos(bz * 0.35 - this.time * 2.1) * 0.12;
          posData[i + 1] = -0.78 + swell;
        }
        this.oceanMesh.updateVerticesData(VertexBuffer.PositionKind, posData);
      }
      this.foamRibbon.position.z = 14.7 + Math.sin(this.time * 1.8) * 0.45;
    }

    // 3. Palm trees swaying organically
    for (const p of this.palms) {
      p.crown.rotation.z = Math.sin(this.time * 1.55 + p.phase) * 0.07;
      p.crown.rotation.x = Math.cos(this.time * 1.2 + p.phase) * 0.035;
    }

    // 4. Fishing trawlers bobbing & cruising
    for (const b of this.boats) {
      b.root.position.x += b.speed * dt;
      if (b.root.position.x > 26) b.root.position.x = -26;
      if (b.root.position.x < -26) b.root.position.x = 26;
      b.root.position.y = b.baseY + Math.sin(this.time * 2.0 + b.phase) * 0.12;
      b.root.rotation.z = Math.cos(this.time * 1.85 + b.phase) * 0.055;
    }

    // 5. Kailasagiri ropeway cable cars
    for (const car of this.cableCars) {
      const progress = (this.time * 0.05 + car.offset) % 1;
      const pingPong = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
      car.root.position = Vector3.Lerp(this.ropeStart, this.ropeEnd, pingPong);
    }

    // 6. Auto-rickshaws cruising Beach Road
    for (const auto of this.autos) {
      auto.root.position.x += auto.speed * auto.dir * dt;
      auto.root.position.y = 0.16 + Math.abs(Math.sin(this.time * 15 + auto.speed)) * 0.02;
      if (auto.root.position.x > 24) auto.root.position.x = -24;
      if (auto.root.position.x < -24) auto.root.position.x = 24;
    }

    // 7. Clouds drifting smoothly
    for (const c of this.clouds) {
      c.root.position.x += c.speed * dt;
      if (c.root.position.x > 28) c.root.position.x = -28;
      if (c.root.position.x < -28) c.root.position.x = 28;
      const relY = c.localY + ((cameraY * 0.14) % 45);
      c.root.position.y = ((relY % 45) + 45) % 45 - 6;
    }

    // 8. Seagulls gliding & flapping
    for (const bird of this.birds) {
      bird.root.position.x += bird.speed * dt;
      if (bird.root.position.x > 24) bird.root.position.x = -24;
      const flap = Math.sin(this.time * 9.0 + bird.phase) * 0.45;
      bird.leftWing.rotation.z = flap;
      bird.rightWing.rotation.z = flap;
      bird.root.position.y = bird.localY + Math.sin(this.time * 1.7 + bird.phase) * 0.55;
    }

    // 9. Hot air balloons
    for (const bal of this.balloons) {
      bal.root.position.x = bal.baseX + Math.sin(this.time * 0.55 + bal.phase) * 1.6;
      bal.root.position.y = bal.localY + Math.cos(this.time * 0.8 + bal.phase) * 0.8;
    }
  }
}
