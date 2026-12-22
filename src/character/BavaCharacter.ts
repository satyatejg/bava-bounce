import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { QualityProfile } from '../game/DeviceQuality';
import { BavaExpression } from '../game/types';
import { createLoftedForm } from '../utils/meshSculptor';
import { createBavaShirtMaps, createDenimMaps, VIZAG_PALETTE } from '../utils/pbrTextures';

/**
 * Stylized 3D protagonist: The Bava (v0.3).
 * Features a redesigned animated-film facial structure with sculpted almond eyes,
 * curved spline eyebrows, natural nose & nostril curves, spline-sculpted lip expressions,
 * neat curved Telugu moustache, layered wavy hair, and sunglasses hooked on his collar.
 */
export class BavaCharacter {
  public readonly root: TransformNode;
  private readonly squashNode: TransformNode;
  private readonly bodyPivot: TransformNode;
  private readonly headPivot: TransformNode;

  private readonly leftArmPivot: TransformNode;
  private readonly rightArmPivot: TransformNode;
  private readonly leftLegPivot: TransformNode;
  private readonly rightLegPivot: TransformNode;

  // Expressive facial controls
  private readonly leftBrow: Mesh;
  private readonly rightBrow: Mesh;
  private readonly leftEyeGroup: TransformNode;
  private readonly rightEyeGroup: TransformNode;
  private readonly leftUpperLid: Mesh;
  private readonly rightUpperLid: Mesh;
  private readonly leftLowerLid: Mesh;
  private readonly rightLowerLid: Mesh;
  private readonly leftCheekTint: Mesh;
  private readonly rightCheekTint: Mesh;

  private readonly mouthConfident: TransformNode;
  private readonly mouthSurprised: TransformNode;
  private readonly mouthFocused: TransformNode;
  private readonly mouthRelieved: TransformNode;
  private readonly mouthCelebratory: TransformNode;
  private readonly mouthEmbarrassed: TransformNode;

  private readonly moustacheLeft: Mesh;
  private readonly moustacheRight: Mesh;
  private readonly collarGlasses: TransformNode;

  private readonly meshes: Mesh[] = [];

  private expression: BavaExpression = 'confident';
  private expressionTimer: number = 0;
  private blinkTimer: number = 2.6;
  private animTime: number = 0;
  private celebrateTimer: number = 0;

  // Spring-damped squash & stretch state
  private scaleY: number = 1;
  private scaleVelY: number = 0;
  private targetYaw: number = 0.14;
  private currentYaw: number = 0.14;
  private currentTiltZ: number = 0;
  private slipSpin: number = 0;
  private slipTimer: number = 0;

  constructor(scene: Scene, quality?: QualityProfile) {
    const texSize = quality?.textureSize ?? 256;
    const useNormal = quality?.useNormalMaps ?? true;
    this.root = new TransformNode('bavaRoot', scene);
    this.squashNode = new TransformNode('bavaSquash', scene);
    this.squashNode.parent = this.root;

    this.bodyPivot = new TransformNode('bavaBodyPivot', scene);
    this.bodyPivot.parent = this.squashNode;
    this.bodyPivot.position = new Vector3(0, 0.62, 0);

    // === PBR MATERIALS ===
    const skinMat = this.makePBR('bavaSkinMat', Color3.FromHexString('#c9875e'), 0.56, 0.0, scene);
    const warmSkinMat = this.makePBR('bavaWarmSkinMat', Color3.FromHexString('#b8744e'), 0.6, 0.0, scene);
    const cheekMat = this.makePBR('bavaCheekMat', Color3.FromHexString('#cf6b5b'), 0.68, 0.0, scene);
    const hairMat = this.makePBR('bavaHairMat', Color3.FromHexString('#1d1a22'), 0.44, 0.04, scene);
    const lashMat = this.makePBR('bavaLashMat', Color3.FromHexString('#1b171f'), 0.48, 0.02, scene);

    const shirtMaps = createBavaShirtMaps(scene, texSize, useNormal);
    const shirtMat = new PBRMaterial('bavaShirtPBR', scene);
    shirtMat.albedoTexture = shirtMaps.albedo;
    if (shirtMaps.bump) {
      shirtMat.bumpTexture = shirtMaps.bump;
      shirtMat.bumpTexture.level = 0.55;
    }
    shirtMat.roughness = 0.88;
    shirtMat.metallic = 0.0;

    const collarMat = this.makePBR('bavaCollarMat', Color3.FromHexString(VIZAG_PALETTE.deepOceanTeal), 0.85, 0.0, scene);

    const denimMaps = createDenimMaps(scene, texSize, useNormal);
    const jeansMat = new PBRMaterial('bavaDenimPBR', scene);
    jeansMat.albedoTexture = denimMaps.albedo;
    if (denimMaps.bump) {
      jeansMat.bumpTexture = denimMaps.bump;
      jeansMat.bumpTexture.level = 0.65;
    }
    jeansMat.roughness = 0.84;
    jeansMat.metallic = 0.0;

    const cuffMat = this.makePBR('bavaCuffMat', Color3.FromHexString('#3d618a'), 0.82, 0.0, scene);
    const sneakerUpperMat = this.makePBR('bavaSneakerUpper', Color3.FromHexString(VIZAG_PALETTE.seaGlassTurquoise), 0.66, 0.0, scene);
    const sneakerSoleMat = this.makePBR('bavaSneakerSole', Color3.FromHexString(VIZAG_PALETTE.sunlitCream), 0.72, 0.0, scene);
    const sneakerAccentMat = this.makePBR('bavaSneakerAccent', Color3.FromHexString(VIZAG_PALETTE.warmSunlight), 0.6, 0.0, scene);

    const watchGoldMat = this.makePBR('bavaWatchGold', Color3.FromHexString('#d9a94e'), 0.25, 0.9, scene);
    const watchStrapMat = this.makePBR('bavaWatchStrap', Color3.FromHexString('#3a2921'), 0.62, 0.0, scene);

    const scleraMat = this.makePBR('bavaScleraMat', Color3.FromHexString('#f8f4ec'), 0.24, 0.0, scene);
    const irisMat = this.makePBR('bavaIrisMat', Color3.FromHexString('#2b1912'), 0.14, 0.0, scene);
    const pupilMat = this.makePBR('bavaPupilMat', Color3.FromHexString('#100a08'), 0.08, 0.0, scene);
    const catchlightMat = new PBRMaterial('bavaCatchMat', scene);
    catchlightMat.albedoColor = Color3.White();
    catchlightMat.emissiveColor = new Color3(0.88, 0.88, 0.88);
    catchlightMat.roughness = 0.1;

    const lipMat = this.makePBR('bavaLipMat', Color3.FromHexString('#9e5446'), 0.54, 0.0, scene);
    const mouthInteriorMat = this.makePBR('bavaMouthIntMat', Color3.FromHexString('#4d1c20'), 0.65, 0.0, scene);
    const teethMat = this.makePBR('bavaTeethMat', Color3.FromHexString('#faf6ee'), 0.32, 0.0, scene);

    const glassesFrameMat = this.makePBR('bavaGlassesFrame', Color3.FromHexString('#c99944'), 0.22, 0.85, scene);
    const glassesLensMat = this.makePBR('bavaGlassesLens', Color3.FromHexString('#143b47'), 0.08, 0.1, scene);
    glassesLensMat.alpha = 0.85;

    // === 1. SCULPTED CASUAL TORSO ===
    const torso = this.track(
      createLoftedForm(
        'bavaTorso',
        [
          { y: -0.02, rx: 0.175, rz: 0.125 },
          { y: 0.08, rx: 0.185, rz: 0.132, cz: -0.008 },
          { y: 0.26, rx: 0.215, rz: 0.142, cz: -0.005 },
          { y: 0.41, rx: 0.225, rz: 0.132 },
          { y: 0.48, rx: 0.125, rz: 0.095 },
        ],
        scene,
        { radialSegments: 22, verticalSubdivisions: 3 }
      )
    );
    torso.parent = this.bodyPivot;
    torso.material = shirtMat;

    const collar = this.track(
      CreateTorus('bavaCollar', { diameter: 0.21, thickness: 0.036, tessellation: 20 }, scene)
    );
    collar.parent = this.bodyPivot;
    collar.position = new Vector3(0, 0.47, -0.01);
    collar.rotation.x = 0.16;
    collar.material = collarMat;

    // Sleek sunglasses tucked stylishly onto the front of his T-shirt collar!
    this.collarGlasses = new TransformNode('bavaCollarGlasses', scene);
    this.collarGlasses.parent = this.bodyPivot;
    this.collarGlasses.position = new Vector3(0, 0.41, -0.142);
    this.collarGlasses.rotation.x = 0.25;

    for (const side of [-1, 1]) {
      const lens = this.track(
        CreateCylinder(`bavaCollarLens_${side}`, { height: 0.01, diameter: 0.068, tessellation: 14 }, scene)
      );
      lens.parent = this.collarGlasses;
      lens.rotation.x = Math.PI / 2;
      lens.scaling = new Vector3(1.15, 1, 0.85);
      lens.position = new Vector3(side * 0.044, -0.025, 0);
      lens.material = glassesLensMat;

      const rim = this.track(
        CreateTorus(`bavaCollarRim_${side}`, { diameter: 0.07, thickness: 0.008, tessellation: 14 }, scene)
      );
      rim.parent = this.collarGlasses;
      rim.scaling = new Vector3(1.15, 0.85, 1);
      rim.position = new Vector3(side * 0.044, -0.025, 0);
      rim.material = glassesFrameMat;
    }
    const gBridge = this.track(
      CreateTube(
        'bavaCollarBridge',
        { path: [new Vector3(-0.02, -0.015, 0), new Vector3(0, -0.01, -0.003), new Vector3(0.02, -0.015, 0)], radius: 0.004 },
        scene
      )
    );
    gBridge.parent = this.collarGlasses;
    gBridge.material = glassesFrameMat;

    // Sculpted neck
    const neck = this.track(
      createLoftedForm(
        'bavaNeck',
        [
          { y: 0.46, rx: 0.068, rz: 0.064 },
          { y: 0.56, rx: 0.06, rz: 0.058 },
        ],
        scene,
        { radialSegments: 14, verticalSubdivisions: 2 }
      )
    );
    neck.parent = this.bodyPivot;
    neck.material = skinMat;

    // === 2. REDESIGNED ANIMATED-FILM HEAD & FACE ===
    this.headPivot = new TransformNode('bavaHeadPivot', scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position = new Vector3(0, 0.54, 0);

    // Sculpted head with smooth chin taper, cheek definition, temple contour & cranium
    const head = this.track(
      createLoftedForm(
        'bavaHead',
        [
          { y: 0.0, rx: 0.074, rz: 0.078, cz: -0.016 },  // sculpted chin
          { y: 0.05, rx: 0.122, rz: 0.126, cz: -0.012 }, // jawline
          { y: 0.13, rx: 0.156, rz: 0.152, cz: -0.004 }, // cheekbones
          { y: 0.21, rx: 0.154, rz: 0.152 },             // brow/temples
          { y: 0.295, rx: 0.132, rz: 0.136, cz: 0.008 }, // forehead crown
          { y: 0.345, rx: 0.065, rz: 0.072, cz: 0.012 }, // top of skull
        ],
        scene,
        { radialSegments: 28, verticalSubdivisions: 3 }
      )
    );
    head.parent = this.headPivot;
    head.material = skinMat;

    // Sculpted ears
    for (const side of [-1, 1]) {
      const ear = this.track(
        createLoftedForm(
          `bavaEar_${side}`,
          [
            { y: -0.04, rx: 0.02, rz: 0.015 },
            { y: 0.0, rx: 0.028, rz: 0.02 },
            { y: 0.044, rx: 0.022, rz: 0.015 },
          ],
          scene,
          { radialSegments: 10, verticalSubdivisions: 2 }
        )
      );
      ear.parent = this.headPivot;
      ear.position = new Vector3(side * 0.156, 0.155, 0.008);
      ear.material = warmSkinMat;
    }

    // Subtle soft cheek warmth (blended smoothly, only brightened when blushing/embarrassed)
    const makeCheek = (side: number) => {
      const c = this.track(
        createLoftedForm(
          `bavaCheek_${side}`,
          [
            { y: -0.018, rx: 0.024, rz: 0.012 },
            { y: 0.0, rx: 0.032, rz: 0.014 },
            { y: 0.018, rx: 0.02, rz: 0.01 },
          ],
          scene,
          { radialSegments: 10, verticalSubdivisions: 1 }
        )
      );
      c.parent = this.headPivot;
      c.position = new Vector3(side * 0.088, 0.12, -0.132);
      c.rotation.y = side * 0.36;
      c.material = cheekMat;
      c.scaling.setAll(0.78);
      return c;
    };
    this.leftCheekTint = makeCheek(-1);
    this.rightCheekTint = makeCheek(1);

    // Properly modelled nose: tapered bridge, rounded tip, and subtle nostril wings
    const noseBridge = this.track(
      createLoftedForm(
        'bavaNoseBridge',
        [
          { y: -0.024, rx: 0.021, rz: 0.027, cz: -0.011 },
          { y: -0.004, rx: 0.017, rz: 0.022, cz: -0.007 },
          { y: 0.024, rx: 0.012, rz: 0.014, cz: 0.002 },
          { y: 0.048, rx: 0.009, rz: 0.01, cz: 0.008 },
        ],
        scene,
        { radialSegments: 14, verticalSubdivisions: 2 }
      )
    );
    noseBridge.parent = this.headPivot;
    noseBridge.position = new Vector3(0, 0.155, -0.148);
    noseBridge.material = skinMat;

    for (const side of [-1, 1]) {
      const wing = this.track(
        createLoftedForm(
          `bavaNoseWing_${side}`,
          [
            { y: -0.009, rx: 0.011, rz: 0.011 },
            { y: 0.007, rx: 0.008, rz: 0.008 },
          ],
          scene,
          { radialSegments: 8, verticalSubdivisions: 1 }
        )
      );
      wing.parent = this.headPivot;
      wing.position = new Vector3(side * 0.017, 0.133, -0.153);
      wing.material = warmSkinMat;
    }

    // Well-shaped almond eyes (natural size, curved lashline, animated upper & lower lids)
    const createEye = (side: number) => {
      const eyeGroup = new TransformNode(`bavaEyeGroup_${side}`, scene);
      eyeGroup.parent = this.headPivot;
      eyeGroup.position = new Vector3(side * 0.056, 0.186, -0.128);
      eyeGroup.rotation.y = side * 0.18;

      const sclera = this.track(
        CreateSphere(`bavaSclera_${side}`, { diameterX: 0.05, diameterY: 0.042, diameterZ: 0.028, segments: 14 }, scene)
      );
      sclera.parent = eyeGroup;
      sclera.material = scleraMat;

      const iris = this.track(
        CreateSphere(`bavaIris_${side}`, { diameterX: 0.029, diameterY: 0.031, diameterZ: 0.016, segments: 12 }, scene)
      );
      iris.parent = eyeGroup;
      iris.position = new Vector3(-side * 0.002, 0.0, -0.011);
      iris.material = irisMat;

      const pupil = this.track(
        CreateSphere(`bavaPupil_${side}`, { diameterX: 0.015, diameterY: 0.016, diameterZ: 0.008, segments: 10 }, scene)
      );
      pupil.parent = eyeGroup;
      pupil.position = new Vector3(-side * 0.002, 0.0, -0.017);
      pupil.material = pupilMat;

      const catchlight = this.track(
        CreateSphere(`bavaCatch_${side}`, { diameter: 0.008, segments: 8 }, scene)
      );
      catchlight.parent = eyeGroup;
      catchlight.position = new Vector3(0.007, 0.008, -0.02);
      catchlight.material = catchlightMat;

      // Curved upper lash rim
      const lashCurve = this.track(
        CreateTube(
          `bavaLash_${side}`,
          {
            path: [
              new Vector3(-0.025, -0.002, -0.008),
              new Vector3(0, 0.019, -0.015),
              new Vector3(0.025, 0.001, -0.008),
            ],
            radius: 0.0042,
            tessellation: 8,
          },
          scene
        )
      );
      lashCurve.parent = eyeGroup;
      lashCurve.material = lashMat;

      const upperLid = this.track(
        CreateSphere(`bavaUpperLid_${side}`, { diameterX: 0.054, diameterY: 0.034, diameterZ: 0.034, segments: 12 }, scene)
      );
      upperLid.parent = eyeGroup;
      upperLid.position = new Vector3(0, 0.016, -0.002);
      upperLid.scaling.y = 0.25;
      upperLid.material = skinMat;

      const lowerLid = this.track(
        CreateSphere(`bavaLowerLid_${side}`, { diameterX: 0.052, diameterY: 0.026, diameterZ: 0.032, segments: 10 }, scene)
      );
      lowerLid.parent = eyeGroup;
      lowerLid.position = new Vector3(0, -0.017, -0.002);
      lowerLid.scaling.y = 0.16;
      lowerLid.material = skinMat;

      return { eyeGroup, upperLid, lowerLid };
    };

    const leftEye = createEye(-1);
    const rightEye = createEye(1);
    this.leftEyeGroup = leftEye.eyeGroup;
    this.rightEyeGroup = rightEye.eyeGroup;
    this.leftUpperLid = leftEye.upperLid;
    this.rightUpperLid = rightEye.upperLid;
    this.leftLowerLid = leftEye.lowerLid;
    this.rightLowerLid = rightEye.lowerLid;

    // Expressive tapered spline eyebrows
    const buildSplineBrow = (side: number) => {
      const brow = this.track(
        CreateTube(
          `bavaBrow_${side}`,
          {
            path: [
              new Vector3(-side * 0.026, -0.002, -0.004),
              new Vector3(0, 0.007, -0.009),
              new Vector3(side * 0.026, -0.004, 0.002),
            ],
            radiusFunction: (i) => (i === 1 ? 0.0085 : 0.0048),
            tessellation: 8,
            cap: Mesh.CAP_ALL,
          },
          scene
        )
      );
      brow.parent = this.headPivot;
      brow.position = new Vector3(side * 0.056, 0.222, -0.136);
      brow.rotation.y = side * 0.16;
      brow.material = hairMat;
      return brow;
    };
    this.leftBrow = buildSplineBrow(-1);
    this.rightBrow = buildSplineBrow(1);

    // Classic neat curved Telugu Handlebar Moustache hugging upper lip
    const buildSplineStache = (side: number) => {
      const stache = this.track(
        CreateTube(
          `bavaStache_${side}`,
          {
            path: [
              new Vector3(-side * 0.002, 0.004, -0.01),
              new Vector3(side * 0.02, 0.001, -0.008),
              new Vector3(side * 0.038, -0.006, 0.002),
              new Vector3(side * 0.048, -0.001, 0.008),
            ],
            radiusFunction: (i) => {
              const widths = [0.009, 0.0105, 0.0075, 0.0032];
              return widths[i] ?? 0.005;
            },
            tessellation: 10,
            cap: Mesh.CAP_ALL,
          },
          scene
        )
      );
      stache.parent = this.headPivot;
      stache.position = new Vector3(side * 0.006, 0.104, -0.146);
      stache.material = hairMat;
      return stache;
    };
    this.moustacheLeft = buildSplineStache(-1);
    this.moustacheRight = buildSplineStache(1);

    // === SCULPTED NATURAL MOUTH EXPRESSIONS (NO torus or giant sphere teeth!) ===
    // 1. Confident slightly mischievous Telugu smirk-smile
    this.mouthConfident = new TransformNode('mouthConfident', scene);
    this.mouthConfident.parent = this.headPivot;
    this.mouthConfident.position = new Vector3(0, 0.075, -0.138);
    const confLine = this.track(
      CreateTube(
        'mouthConfLine',
        {
          path: [
            new Vector3(-0.032, 0.003, 0.007),
            new Vector3(-0.01, -0.004, -0.003),
            new Vector3(0.014, -0.002, -0.003),
            new Vector3(0.036, 0.011, 0.008), // slightly mischievous raised corner!
          ],
          radiusFunction: (i) => (i === 0 || i === 3 ? 0.0032 : 0.0055),
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    confLine.material = lipMat;
    confLine.parent = this.mouthConfident;

    // 2. Funny surprised "o" mouth
    this.mouthSurprised = new TransformNode('mouthSurprised', scene);
    this.mouthSurprised.parent = this.headPivot;
    this.mouthSurprised.position = new Vector3(0, 0.072, -0.138);
    const surpRim = this.track(
      CreateTorus('mouthSurpRim', { diameter: 0.028, thickness: 0.009, tessellation: 14 }, scene)
    );
    surpRim.rotation.x = Math.PI / 2;
    surpRim.scaling = new Vector3(0.95, 1, 1.2);
    surpRim.material = lipMat;
    surpRim.parent = this.mouthSurprised;
    const surpHole = this.track(
      CreateSphere('mouthSurpHole', { diameterX: 0.024, diameterY: 0.028, diameterZ: 0.012, segments: 10 }, scene)
    );
    surpHole.position.z = 0.002;
    surpHole.material = mouthInteriorMat;
    surpHole.parent = this.mouthSurprised;

    // 3. Focused determined slight grin
    this.mouthFocused = new TransformNode('mouthFocused', scene);
    this.mouthFocused.parent = this.headPivot;
    this.mouthFocused.position = new Vector3(0, 0.074, -0.138);
    const focLine = this.track(
      CreateTube(
        'mouthFocLine',
        {
          path: [
            new Vector3(-0.026, -0.001, 0.005),
            new Vector3(0, 0.001, -0.003),
            new Vector3(0.028, 0.003, 0.005),
          ],
          radius: 0.0046,
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    focLine.material = lipMat;
    focLine.parent = this.mouthFocused;

    // 4. Relieved "phew!" broad smile
    this.mouthRelieved = new TransformNode('mouthRelieved', scene);
    this.mouthRelieved.parent = this.headPivot;
    this.mouthRelieved.position = new Vector3(0, 0.074, -0.138);
    const relLine = this.track(
      CreateTube(
        'mouthRelLine',
        {
          path: [
            new Vector3(-0.036, 0.009, 0.008),
            new Vector3(-0.012, -0.004, -0.003),
            new Vector3(0.012, -0.004, -0.003),
            new Vector3(0.036, 0.009, 0.008),
          ],
          radiusFunction: (i) => (i === 0 || i === 3 ? 0.0035 : 0.0058),
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    relLine.material = lipMat;
    relLine.parent = this.mouthRelieved;

    // 5. Celebratory cheerful open smile (with modest natural teeth crescent, NOT giant teeth!)
    this.mouthCelebratory = new TransformNode('mouthCelebratory', scene);
    this.mouthCelebratory.parent = this.headPivot;
    this.mouthCelebratory.position = new Vector3(0, 0.074, -0.138);
    const celTop = this.track(
      CreateTube(
        'mouthCelTop',
        {
          path: [
            new Vector3(-0.036, 0.007, 0.008),
            new Vector3(0, 0.003, -0.004),
            new Vector3(0.036, 0.007, 0.008),
          ],
          radius: 0.0045,
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    celTop.material = lipMat;
    celTop.parent = this.mouthCelebratory;
    const celBot = this.track(
      CreateTube(
        'mouthCelBot',
        {
          path: [
            new Vector3(-0.035, 0.006, 0.008),
            new Vector3(0, -0.014, -0.003),
            new Vector3(0.035, 0.006, 0.008),
          ],
          radius: 0.005,
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    celBot.material = lipMat;
    celBot.parent = this.mouthCelebratory;
    const celTeeth = this.track(
      CreateTube(
        'mouthCelTeeth',
        {
          path: [
            new Vector3(-0.025, 0.002, 0.004),
            new Vector3(0, -0.002, -0.002),
            new Vector3(0.025, 0.002, 0.004),
          ],
          radius: 0.0052,
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    celTeeth.material = teethMat;
    celTeeth.parent = this.mouthCelebratory;

    // 6. Embarrassed / frustrated wavy "ayyo!" grimace
    this.mouthEmbarrassed = new TransformNode('mouthEmbarrassed', scene);
    this.mouthEmbarrassed.parent = this.headPivot;
    this.mouthEmbarrassed.position = new Vector3(0, 0.071, -0.138);
    const embLine = this.track(
      CreateTube(
        'mouthEmbLine',
        {
          path: [
            new Vector3(-0.03, -0.005, 0.007),
            new Vector3(-0.01, 0.004, -0.003),
            new Vector3(0.01, -0.003, -0.003),
            new Vector3(0.03, 0.003, 0.007),
          ],
          radius: 0.0046,
          tessellation: 8,
          cap: Mesh.CAP_ALL,
        },
        scene
      )
    );
    embLine.material = lipMat;
    embLine.parent = this.mouthEmbarrassed;

    // === 3. DISTINCTIVE LAYERED TELUGU YOUNG ADULT HAIRSTYLE ===
    // Outward-facing solid hair cap wrapping completely around crown, back, and both temples
    const hairCrown = this.track(
      createLoftedForm(
        'bavaHairCrown',
        [
          { y: 0.236, rx: 0.168, rz: 0.166, cz: 0.008, tiltX: -0.18 },
          { y: 0.292, rx: 0.164, rz: 0.164, cz: 0.008 },
          { y: 0.342, rx: 0.128, rz: 0.134, cz: 0.008 },
          { y: 0.376, rx: 0.064, rz: 0.07, cz: 0.008 },
        ],
        scene,
        { radialSegments: 26, verticalSubdivisions: 2 }
      )
    );
    hairCrown.parent = this.headPivot;
    hairCrown.material = hairMat;

    // Layered swept front wave spanning across forehead & right temple (+X -> -X)
    const hairWave = this.track(
      createLoftedForm(
        'bavaHairWave',
        [
          { y: 0.0, rx: 0.036, rz: 0.034 },
          { y: 0.07, rx: 0.07, rz: 0.064, cz: -0.006 },
          { y: 0.16, rx: 0.078, rz: 0.068, cz: -0.006 },
          { y: 0.23, rx: 0.038, rz: 0.036 },
        ],
        scene,
        { radialSegments: 14, verticalSubdivisions: 2 }
      )
    );
    hairWave.parent = this.headPivot;
    hairWave.rotation.z = Math.PI / 2 - 0.14;
    hairWave.rotation.y = 0.14;
    hairWave.position = new Vector3(0.135, 0.275, -0.088);
    hairWave.material = hairMat;

    // Secondary texture curl tuft
    const hairTuft = this.track(
      createLoftedForm(
        'bavaHairTuft',
        [
          { y: 0.0, rx: 0.028, rz: 0.026 },
          { y: 0.065, rx: 0.052, rz: 0.046 },
          { y: 0.12, rx: 0.026, rz: 0.024 },
        ],
        scene,
        { radialSegments: 12, verticalSubdivisions: 2 }
      )
    );
    hairTuft.parent = this.headPivot;
    hairTuft.rotation.z = Math.PI / 2 + 0.18;
    hairTuft.position = new Vector3(-0.035, 0.288, -0.095);
    hairTuft.material = hairMat;

    for (const side of [-1, 1]) {
      const sb = this.track(
        createLoftedForm(
          `bavaSideburn_${side}`,
          [
            { y: -0.05, rx: 0.012, rz: 0.022 },
            { y: 0.0, rx: 0.024, rz: 0.044 },
            { y: 0.055, rx: 0.032, rz: 0.062 },
            { y: 0.1, rx: 0.028, rz: 0.068 },
          ],
          scene,
          { radialSegments: 12, verticalSubdivisions: 2 }
        )
      );
      sb.parent = this.headPivot;
      sb.position = new Vector3(side * 0.144, 0.19, -0.032);
      sb.material = hairMat;
    }

    // === 4. PROPORTIONATE SCULPTED ARMS, HANDS & WRISTWATCH ===
    const createArm = (side: number) => {
      const pivot = new TransformNode(`bavaArmPivot_${side}`, scene);
      pivot.parent = this.bodyPivot;
      pivot.position = new Vector3(side * 0.215, 0.39, 0);

      const sleeve = this.track(
        createLoftedForm(
          `bavaSleeve_${side}`,
          [
            { y: -0.15, rx: 0.068, rz: 0.066 },
            { y: -0.06, rx: 0.072, rz: 0.07 },
            { y: 0.03, rx: 0.062, rz: 0.06 },
          ],
          scene,
          { radialSegments: 14, verticalSubdivisions: 2 }
        )
      );
      sleeve.parent = pivot;
      sleeve.position = new Vector3(side * 0.02, -0.02, 0);
      sleeve.rotation.z = side * 0.24;
      sleeve.material = shirtMat;

      const armSkin = this.track(
        createLoftedForm(
          `bavaForearm_${side}`,
          [
            { y: -0.4, rx: 0.038, rz: 0.036 },
            { y: -0.28, rx: 0.048, rz: 0.046 },
            { y: -0.15, rx: 0.046, rz: 0.045 },
            { y: -0.08, rx: 0.052, rz: 0.05 },
          ],
          scene,
          { radialSegments: 14, verticalSubdivisions: 2 }
        )
      );
      armSkin.parent = pivot;
      armSkin.position = new Vector3(side * 0.048, 0, -0.01);
      armSkin.rotation.z = side * 0.12;
      armSkin.material = skinMat;

      const hand = this.track(
        createLoftedForm(
          `bavaHand_${side}`,
          [
            { y: -0.055, rx: 0.032, rz: 0.022 },
            { y: -0.01, rx: 0.044, rz: 0.028 },
            { y: 0.028, rx: 0.034, rz: 0.028 },
          ],
          scene,
          { radialSegments: 12, verticalSubdivisions: 2 }
        )
      );
      hand.parent = pivot;
      hand.position = new Vector3(side * 0.092, -0.425, -0.015);
      hand.rotation.z = side * 0.12;
      hand.material = skinMat;

      const thumb = this.track(
        CreateCapsule(`bavaThumb_${side}`, { height: 0.055, radius: 0.013, tessellation: 8 }, scene)
      );
      thumb.parent = pivot;
      thumb.position = new Vector3(side * 0.068, -0.415, -0.04);
      thumb.rotation.z = -side * 0.45;
      thumb.material = skinMat;

      if (side === -1) {
        const strap = this.track(
          CreateTorus('bavaWatchStrap', { diameter: 0.082, thickness: 0.014, tessellation: 14 }, scene)
        );
        strap.parent = pivot;
        strap.position = new Vector3(side * 0.088, -0.375, -0.012);
        strap.rotation.x = Math.PI / 2;
        strap.material = watchStrapMat;

        const dial = this.track(
          CreateCylinder('bavaWatchDial', { height: 0.016, diameter: 0.055, tessellation: 14 }, scene)
        );
        dial.parent = pivot;
        dial.position = new Vector3(side * 0.116, -0.375, -0.032);
        dial.rotation.z = Math.PI / 2;
        dial.material = watchGoldMat;
      }

      return pivot;
    };

    this.leftArmPivot = createArm(-1);
    this.rightArmPivot = createArm(1);

    // === 5. TAPERED DENIM JEANS & SCULPTED SNEAKERS ===
    const hipPelvis = this.track(
      createLoftedForm(
        'bavaHips',
        [
          { y: 0.49, rx: 0.16, rz: 0.115 },
          { y: 0.62, rx: 0.175, rz: 0.125 },
        ],
        scene,
        { radialSegments: 18, verticalSubdivisions: 2 }
      )
    );
    hipPelvis.parent = this.squashNode;
    hipPelvis.material = jeansMat;

    const createLeg = (side: number) => {
      const pivot = new TransformNode(`bavaLegPivot_${side}`, scene);
      pivot.parent = this.squashNode;
      pivot.position = new Vector3(side * 0.095, 0.54, 0);

      const pant = this.track(
        createLoftedForm(
          `bavaPant_${side}`,
          [
            { y: -0.41, rx: 0.064, rz: 0.064 },
            { y: -0.25, rx: 0.076, rz: 0.076 },
            { y: -0.08, rx: 0.088, rz: 0.086 },
            { y: 0.03, rx: 0.092, rz: 0.088 },
          ],
          scene,
          { radialSegments: 16, verticalSubdivisions: 2 }
        )
      );
      pant.parent = pivot;
      pant.material = jeansMat;

      const cuff = this.track(
        CreateTorus(`bavaCuff_${side}`, { diameter: 0.13, thickness: 0.018, tessellation: 14 }, scene)
      );
      cuff.parent = pivot;
      cuff.position = new Vector3(0, -0.405, 0);
      cuff.rotation.x = Math.PI / 2;
      cuff.material = cuffMat;

      const shoeUpper = this.track(
        createLoftedForm(
          `bavaShoeUpper_${side}`,
          [
            { y: 0.0, rx: 0.052, rz: 0.048, cz: 0.02 },
            { y: 0.09, rx: 0.058, rz: 0.055 },
            { y: 0.19, rx: 0.062, rz: 0.048 },
            { y: 0.25, rx: 0.042, rz: 0.026, cz: 0.01 },
          ],
          scene,
          { radialSegments: 14, verticalSubdivisions: 2 }
        )
      );
      shoeUpper.parent = pivot;
      shoeUpper.rotation.x = -Math.PI / 2;
      shoeUpper.position = new Vector3(0, -0.47, 0.06);
      shoeUpper.material = sneakerUpperMat;

      const shoeSole = this.track(
        createLoftedForm(
          `bavaShoeSole_${side}`,
          [
            { y: -0.01, rx: 0.056, rz: 0.022 },
            { y: 0.12, rx: 0.064, rz: 0.024 },
            { y: 0.26, rx: 0.048, rz: 0.018 },
          ],
          scene,
          { radialSegments: 14, verticalSubdivisions: 2 }
        )
      );
      shoeSole.parent = pivot;
      shoeSole.rotation.x = -Math.PI / 2;
      shoeSole.position = new Vector3(0, -0.522, 0.065);
      shoeSole.material = sneakerSoleMat;

      const accent = this.track(
        CreateCapsule(`bavaShoeAccent_${side}`, { height: 0.08, radius: 0.025, tessellation: 8 }, scene)
      );
      accent.parent = pivot;
      accent.position = new Vector3(0, -0.44, -0.055);
      accent.rotation.x = 0.65;
      accent.material = sneakerAccentMat;

      return pivot;
    };

    this.leftLegPivot = createLeg(-1);
    this.rightLegPivot = createLeg(1);

    this.applyFacialState();
  }

  private makePBR(name: string, color: Color3, roughness: number, metallic: number, scene: Scene): PBRMaterial {
    const mat = new PBRMaterial(name, scene);
    mat.albedoColor = color;
    mat.roughness = roughness;
    mat.metallic = metallic;
    return mat;
  }

  private track(mesh: Mesh): Mesh {
    this.meshes.push(mesh);
    return mesh;
  }

  public getShadowMeshes(): Mesh[] {
    return this.meshes;
  }

  public setExpression(expr: BavaExpression, duration: number = 0.9): void {
    this.expression = expr;
    this.expressionTimer = duration;
    this.applyFacialState();
  }

  public triggerCelebration(duration: number = 1.35): void {
    this.celebrateTimer = duration;
    this.setExpression('celebratory', duration);
  }

  public triggerLandingSquash(intensity: number = 1.0): void {
    this.scaleY = Math.max(0.74, 1 - 0.22 * intensity);
    this.scaleVelY = 4.6 * intensity;
  }

  public triggerLaunchStretch(isSpring: boolean = false): void {
    this.scaleY = isSpring ? 1.24 : 1.15;
    this.scaleVelY = isSpring ? -2.0 : -1.3;
    if (isSpring) {
      this.setExpression('surprised', 0.75);
    } else if (this.celebrateTimer <= 0) {
      this.setExpression('confident', 0.55);
    }
  }

  public triggerSlipWobble(): void {
    this.slipTimer = 0.85;
    this.setExpression('surprised', 1.0);
  }

  public resetPose(): void {
    this.scaleY = 1;
    this.scaleVelY = 0;
    this.squashNode.scaling.setAll(1);
    this.root.rotation.setAll(0);
    this.headPivot.rotation.setAll(0);
    this.currentYaw = 0.14;
    this.currentTiltZ = 0;
    this.slipTimer = 0;
    this.slipSpin = 0;
    this.celebrateTimer = 0;
    this.setExpression('confident', 99);
  }

  private applyFacialState(): void {
    this.mouthConfident.setEnabled(this.expression === 'confident');
    this.mouthSurprised.setEnabled(this.expression === 'surprised');
    this.mouthFocused.setEnabled(this.expression === 'focused');
    this.mouthRelieved.setEnabled(this.expression === 'relieved');
    this.mouthCelebratory.setEnabled(this.expression === 'celebratory');
    this.mouthEmbarrassed.setEnabled(this.expression === 'embarrassed');

    // Cheek blush intensity
    const blushScale = this.expression === 'embarrassed' ? 1.08 : this.expression === 'celebratory' ? 0.92 : 0.76;
    this.leftCheekTint.scaling.setAll(blushScale);
    this.rightCheekTint.scaling.setAll(blushScale);

    // Reset eye & lid baselines
    this.leftUpperLid.scaling.y = 0.25;
    this.rightUpperLid.scaling.y = 0.25;
    this.leftLowerLid.scaling.y = 0.16;
    this.rightLowerLid.scaling.y = 0.16;

    if (this.expression === 'confident') {
      // Friendly arched brows, slightly raised left brow for mischievous Telugu bava charm
      this.leftBrow.position.y = 0.223;
      this.rightBrow.position.y = 0.227;
      this.leftBrow.rotation.z = -0.04;
      this.rightBrow.rotation.z = 0.1;
      this.leftEyeGroup.scaling.setAll(1);
      this.rightEyeGroup.scaling.setAll(1);
    } else if (this.expression === 'surprised') {
      this.leftBrow.position.y = 0.24;
      this.rightBrow.position.y = 0.24;
      this.leftBrow.rotation.z = -0.14;
      this.rightBrow.rotation.z = 0.14;
      this.leftEyeGroup.scaling.set(1.12, 1.16, 1);
      this.rightEyeGroup.scaling.set(1.12, 1.16, 1);
      this.leftUpperLid.scaling.y = 0.12;
      this.rightUpperLid.scaling.y = 0.12;
    } else if (this.expression === 'focused') {
      this.leftBrow.position.y = 0.214;
      this.rightBrow.position.y = 0.214;
      this.leftBrow.rotation.z = 0.16;
      this.rightBrow.rotation.z = -0.16;
      this.leftEyeGroup.scaling.set(1.02, 0.88, 1);
      this.rightEyeGroup.scaling.set(1.02, 0.88, 1);
      this.leftUpperLid.scaling.y = 0.42;
      this.rightUpperLid.scaling.y = 0.42;
    } else if (this.expression === 'relieved') {
      this.leftBrow.position.y = 0.229;
      this.rightBrow.position.y = 0.229;
      this.leftBrow.rotation.z = -0.1;
      this.rightBrow.rotation.z = 0.1;
      this.leftEyeGroup.scaling.set(1.04, 0.86, 1);
      this.rightEyeGroup.scaling.set(1.04, 0.86, 1);
      this.leftLowerLid.scaling.y = 0.52;
      this.rightLowerLid.scaling.y = 0.52;
    } else if (this.expression === 'celebratory') {
      this.leftBrow.position.y = 0.236;
      this.rightBrow.position.y = 0.236;
      this.leftBrow.rotation.z = -0.12;
      this.rightBrow.rotation.z = 0.12;
      this.leftEyeGroup.scaling.set(1.06, 0.9, 1);
      this.rightEyeGroup.scaling.set(1.06, 0.9, 1);
      this.leftLowerLid.scaling.y = 0.6;
      this.rightLowerLid.scaling.y = 0.6;
    } else if (this.expression === 'embarrassed') {
      this.leftBrow.position.y = 0.226;
      this.rightBrow.position.y = 0.214;
      this.leftBrow.rotation.z = -0.22;
      this.rightBrow.rotation.z = -0.18;
      this.leftEyeGroup.scaling.set(1.05, 0.72, 1);
      this.rightEyeGroup.scaling.set(0.95, 0.95, 1);
      this.leftUpperLid.scaling.y = 0.65;
      this.rightUpperLid.scaling.y = 0.35;
    }
  }

  /**
   * Charming Main Menu idle animation: gentle bounce, looking around,
   * subtle collar-adjusting gesture, and friendly confident expression.
   */
  public updateIdle(dt: number): void {
    this.animTime += dt;
    this.updateBlink(dt);
    this.updateSquashSpring(dt);

    // Subtle relaxed breathing & tiny playful bounce
    const bounceCycle = Math.sin(this.animTime * 2.6);
    const bob = Math.max(0, bounceCycle) * 0.032;
    this.bodyPivot.position.y = 0.62 + bob * 0.45;
    this.squashNode.scaling.y = 1 - Math.sin(this.animTime * 5.2) * 0.018;
    const xz = 1 / Math.sqrt(Math.max(0.75, this.squashNode.scaling.y));
    this.squashNode.scaling.x = xz;
    this.squashNode.scaling.z = xz;

    // Gentle confident stance & subtle look-around
    this.root.rotation.y = 0.2 + Math.sin(this.animTime * 0.75) * 0.14;
    this.root.rotation.z = Math.sin(this.animTime * 2.6) * 0.018;
    this.headPivot.rotation.y = Math.sin(this.animTime * 1.1) * 0.16;
    this.headPivot.rotation.z = Math.sin(this.animTime * 1.4) * 0.04;

    // Periodic funny shirt/sunglasses-adjusting gesture every ~5.5s
    const cycle = this.animTime % 5.5;
    if (cycle > 1.8 && cycle < 3.1) {
      const p = Math.sin(((cycle - 1.8) / 1.3) * Math.PI);
      this.leftArmPivot.rotation.z = -0.18 + p * 0.52;
      this.leftArmPivot.rotation.x = -0.2 - p * 0.75;
    } else {
      this.leftArmPivot.rotation.z = -0.18 + Math.sin(this.animTime * 2.6) * 0.09;
      this.leftArmPivot.rotation.x = -0.18;
    }

    // Casual friendly wave/poise on right arm
    this.rightArmPivot.rotation.z = 0.22 + Math.cos(this.animTime * 2.6) * 0.1;
    this.rightArmPivot.rotation.x = -0.28 + Math.sin(this.animTime * 1.3) * 0.12;

    this.leftLegPivot.rotation.x = 0;
    this.rightLegPivot.rotation.x = 0;

    if (this.expression !== 'confident') {
      this.setExpression('confident', 99);
    }
  }

  public updateGameplay(dt: number, vx: number, vy: number, heightAboveNearestSurface: number | null): void {
    this.animTime += dt;
    this.updateBlink(dt);
    this.updateSquashSpring(dt);

    if (this.celebrateTimer > 0) {
      this.celebrateTimer -= dt;
    }

    if (this.expressionTimer > 0) {
      this.expressionTimer -= dt;
      if (this.expressionTimer <= 0) {
        this.expression = 'confident';
        this.applyFacialState();
      }
    }

    // Contextual automatic facial expressions when no short reaction is active
    if (this.expressionTimer <= 0 || this.expression === 'confident' || this.expression === 'focused' || this.expression === 'surprised') {
      if (vy < -11.5) {
        // Embarrassed/worried if falling super fast with no surface close
        const nextExpr: BavaExpression =
          heightAboveNearestSurface !== null && heightAboveNearestSurface < 2.2 ? 'focused' : 'surprised';
        if (this.expression !== nextExpr) {
          this.expression = nextExpr;
          this.applyFacialState();
        }
      } else if (vy < -3.5 && heightAboveNearestSurface !== null && heightAboveNearestSurface < 1.8) {
        if (this.expression !== 'focused') {
          this.expression = 'focused';
          this.applyFacialState();
        }
      } else if (vy > 2 && this.expression !== 'confident' && this.celebrateTimer <= 0 && this.expressionTimer <= 0) {
        this.expression = 'confident';
        this.applyFacialState();
      }
    }

    if (Math.abs(vx) > 0.45) {
      this.targetYaw = vx > 0 ? -0.32 : 0.32;
    } else {
      this.targetYaw = 0.14;
    }
    this.currentYaw += (this.targetYaw - this.currentYaw) * Math.min(1, dt * 10);

    const targetTilt = -vx * 0.03;
    this.currentTiltZ += (targetTilt - this.currentTiltZ) * Math.min(1, dt * 12);

    if (this.slipTimer > 0) {
      this.slipTimer -= dt;
      this.slipSpin += dt * 15;
      this.root.rotation.y = this.currentYaw + Math.sin(this.slipSpin) * 0.65;
      this.root.rotation.z = this.currentTiltZ + Math.cos(this.slipSpin) * 0.2;
    } else {
      this.root.rotation.y = this.currentYaw;
      this.root.rotation.z = this.currentTiltZ;
    }

    if (this.celebrateTimer > 0 || vy > 13.5) {
      // Celebratory fist-pump / upbeat bounce pose
      this.leftArmPivot.rotation.z = -2.25 + Math.sin(this.animTime * 14) * 0.16;
      this.rightArmPivot.rotation.z = 2.25 - Math.sin(this.animTime * 14) * 0.16;
      this.leftArmPivot.rotation.x = -0.18;
      this.rightArmPivot.rotation.x = -0.18;
      this.leftLegPivot.rotation.x = -0.36;
      this.rightLegPivot.rotation.x = 0.28;
    } else if (vy >= 0) {
      const t = Math.min(1, vy / 14);
      this.leftArmPivot.rotation.z = -0.62 - t * 0.8;
      this.rightArmPivot.rotation.z = 0.62 + t * 0.8;
      this.leftArmPivot.rotation.x = -0.26;
      this.rightArmPivot.rotation.x = -0.26;
      this.leftLegPivot.rotation.x = -0.26 * t;
      this.rightLegPivot.rotation.x = 0.15 * t;
    } else {
      const fallFactor = Math.min(1, Math.abs(vy) / 14);
      this.leftArmPivot.rotation.z = -1.45 + Math.sin(this.animTime * 16) * 0.52 * fallFactor;
      this.rightArmPivot.rotation.z = 1.45 - Math.cos(this.animTime * 16) * 0.52 * fallFactor;
      this.leftArmPivot.rotation.x = -0.22;
      this.rightArmPivot.rotation.x = -0.22;
      this.leftLegPivot.rotation.x = Math.sin(this.animTime * 14) * 0.38 * fallFactor;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime * 14) * 0.38 * fallFactor;
    }

    this.headPivot.rotation.y = Math.max(-0.22, Math.min(0.22, -vx * 0.025));
    this.headPivot.rotation.x = Math.max(-0.14, Math.min(0.18, -vy * 0.01));
    const stacheBounce = Math.max(-0.08, Math.min(0.08, -vy * 0.004));
    this.moustacheLeft.rotation.z = -stacheBounce;
    this.moustacheRight.rotation.z = stacheBounce;
  }

  public updateGameOver(dt: number): void {
    this.animTime += dt;
    this.updateSquashSpring(dt);
    this.setExpression('embarrassed', 2);

    this.root.rotation.z += dt * 4.4;
    this.root.rotation.y += dt * 2.2;
    this.leftArmPivot.rotation.z = -1.9 + Math.sin(this.animTime * 16) * 0.34;
    this.rightArmPivot.rotation.z = 1.9 - Math.sin(this.animTime * 16) * 0.34;
    this.leftLegPivot.rotation.x = 0.42;
    this.rightLegPivot.rotation.x = -0.42;
  }

  private updateSquashSpring(dt: number): void {
    const k = 155;
    const damp = 13;
    const force = (1 - this.scaleY) * k - this.scaleVelY * damp;
    this.scaleVelY += force * dt;
    this.scaleY += this.scaleVelY * dt;
    this.scaleY = Math.max(0.68, Math.min(1.32, this.scaleY));

    const invXZ = 1 / Math.sqrt(this.scaleY);
    this.squashNode.scaling.set(invXZ, this.scaleY, invXZ);
  }

  private updateBlink(dt: number): void {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      if (this.blinkTimer > -0.11) {
        const closed = Math.sin(((0 - this.blinkTimer) / 0.11) * Math.PI);
        this.leftUpperLid.scaling.y = 0.25 + closed * 1.35;
        this.rightUpperLid.scaling.y = 0.25 + closed * 1.35;
      } else {
        this.applyFacialState();
        this.blinkTimer = 2.2 + Math.random() * 2.6;
      }
    }
  }
}
