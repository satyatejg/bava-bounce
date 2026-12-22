import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import '@babylonjs/core/Materials/Textures/Loaders/envTextureLoader';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { SoundManager } from '../audio/SoundManager';
import { BavaCharacter } from '../character/BavaCharacter';
import { HazardManager } from '../hazards/HazardManager';
import { PlatformManager } from '../platforms/PlatformManager';
import { createLandingRingTexture } from '../utils/proceduralTextures';
import { VizagWorld } from '../world/VizagWorld';
import { GAME_CONSTANTS, TELUGU_LINES } from './constants';
import { detectDeviceQuality, type QualityProfile } from './DeviceQuality';
import { InputController } from './InputController';
import { ParticleEffects } from './ParticleEffects';
import { CalloutEvent, GameState, GameStats, HazardWarning } from './types';

export type LoadProgressCallback = (percent: number, status: string) => void;

export interface GameCallbacks {
  onStateChange: (state: GameState, stats: GameStats, reason?: 'fall' | 'hazard') => void;
  onStatsUpdate: (stats: GameStats) => void;
  onCallout: (callout: CalloutEvent) => void;
  onWarningsUpdate: (warnings: HazardWarning[]) => void;
}

export interface ResponsiveBounds {
  aspect: number;
  visibleHalfWidth: number;
  visibleHalfHeight: number;
  arenaHalfWidth: number;
  platformWidthScale: number;
  camZOffset: number;
  perspectiveOffsetX: number;
  xFollowRatio: number;
  fallGameOverMargin: number;
}

/**
 * Core BAVA BOUNCE! game engine (v0.4) with responsive 3/4 camera framing,
 * frustum-derived horizontal playable boundaries, and ResizeObserver support.
 */
export class BavaGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: FreeCamera;
  private readonly dirLight: DirectionalLight;
  private readonly shadowGenerator: ShadowGenerator | null;
  public readonly quality: QualityProfile;

  private bava!: BavaCharacter;
  private world!: VizagWorld;
  private platforms!: PlatformManager;
  private hazards!: HazardManager;
  private particles!: ParticleEffects;
  private readonly landingRing: Mesh;

  public readonly sound: SoundManager;
  private readonly input: InputController;
  private readonly callbacks: GameCallbacks;
  private disposed = false;
  private warmUpTimer: number | null = null;
  private readonly resizeObserver: ResizeObserver | null = null;

  private state: GameState = 'title';
  private gameOverReason: 'fall' | 'hazard' = 'fall';

  // Responsive Camera & Playable Bounds
  private bounds: ResponsiveBounds = {
    aspect: 1.6,
    visibleHalfWidth: 9.5,
    visibleHalfHeight: 6.0,
    arenaHalfWidth: 5.4,
    platformWidthScale: 1.0,
    camZOffset: GAME_CONSTANTS.CAMERA_Z_OFFSET,
    perspectiveOffsetX: 1.15,
    xFollowRatio: GAME_CONSTANTS.CAMERA_X_FOLLOW,
    fallGameOverMargin: GAME_CONSTANTS.FALL_GAMEOVER_MARGIN,
  };

  // Player Physics State
  private playerX: number = 0;
  private playerY: number = 0;
  private vx: number = 0;
  private vy: number = 0;
  private slipperyTimer: number = 0;

  // Camera tracking
  private camY: number = 0;
  private camShake: number = 0;
  private camPosCurrent = new Vector3(1.45, 1.55, -6.95);
  private camTargetCurrent = new Vector3(0.1, 0.98, 1.8);

  // Scoring, Streaks & Milestones
  private stats: GameStats;
  private nextMilestoneHeight: number = 50;
  private gameOverAnimTimer: number = 0;
  private highestLandedY: number = 0;
  private celebratedNewBest: boolean = false;

  public static async create(
    canvas: HTMLCanvasElement,
    callbacks: GameCallbacks,
    onProgress?: LoadProgressCallback
  ): Promise<BavaGame> {
    const game = new BavaGame(canvas, callbacks);
    await game.initialize(onProgress);
    return game;
  }

  private constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.sound = new SoundManager();

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.quality = detectDeviceQuality(this.engine._gl);
    const effectiveDpr = Math.min(this.quality.maxDpr, window.devicePixelRatio || 1);
    this.engine.setHardwareScalingLevel(1 / effectiveDpr);

    this.scene = new Scene(this.engine);

    // Subtle coastal atmospheric sea-mist depth (keeps foreground crisp & rich)
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.0022;
    this.scene.fogColor = new Color3(0.68, 0.85, 0.94);

    // 3D side-view camera with slight 3/4 perspective
    this.camera = new FreeCamera('bavaCamera', this.camPosCurrent.clone(), this.scene);
    this.camera.fov = 0.74;
    this.camera.minZ = 0.2;
    this.camera.maxZ = 220;
    this.camera.setTarget(this.camTargetCurrent.clone());

    // Warm coastal daylight lighting setup
    const hemi = new HemisphericLight('coastalHemi', new Vector3(0.15, 1, -0.3), this.scene);
    hemi.intensity = this.quality.useEnvironmentIBL ? 0.62 : 0.92;
    hemi.diffuse = new Color3(0.92, 0.97, 1.0);
    hemi.groundColor = new Color3(0.32, 0.56, 0.62);

    this.dirLight = new DirectionalLight('sunDirLight', new Vector3(-0.38, -0.82, 0.42).normalize(), this.scene);
    this.dirLight.position = new Vector3(8, 22, -10);
    this.dirLight.intensity = this.quality.useEnvironmentIBL ? 1.85 : 2.15;
    this.dirLight.diffuse = new Color3(1.0, 0.93, 0.8);

    // Soft shadows (scaled by hardware tier, skipped on weak mobile GPUs)
    if (this.quality.shadowMapSize > 0) {
      try {
        this.shadowGenerator = new ShadowGenerator(this.quality.shadowMapSize, this.dirLight);
        this.shadowGenerator.usePercentageCloserFiltering = this.quality.usePcfShadows;
        if (this.quality.usePcfShadows) {
          this.shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_LOW;
        }
        this.shadowGenerator.bias = 0.002;
      } catch {
        this.shadowGenerator = null;
      }
    } else {
      this.shadowGenerator = null;
    }

    // Crisp drop-shadow landing ring directly beneath Bava on the next platform
    this.landingRing = CreateGround('bavaLandingRing', { width: 1.2, height: 1.2 }, this.scene);
    const ringMat = new StandardMaterial('landingRingMat', this.scene);
    ringMat.diffuseTexture = createLandingRingTexture(this.scene);
    ringMat.diffuseTexture.hasAlpha = true;
    ringMat.useAlphaFromDiffuseTexture = true;
    ringMat.disableLighting = true;
    ringMat.emissiveColor = new Color3(1, 1, 1);
    ringMat.zOffset = -2;
    ringMat.freeze();
    this.landingRing.material = ringMat;
    this.landingRing.isVisible = false;

    this.stats = this.loadInitialStats();

    this.input = new InputController(
      canvas,
      () => {
        if (this.state === 'title' || this.state === 'gameover') {
          this.startGame();
        }
      },
      () => {
        if (this.state === 'playing') {
          this.pauseGame();
        } else if (this.state === 'paused') {
          this.resumeGame();
        }
      }
    );

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.addEventListener('pointerdown', this.handleFirstAudioUnlock, { once: true, passive: true });
    window.addEventListener('touchstart', this.handleFirstAudioUnlock, { once: true, passive: true });
    window.addEventListener('keydown', this.handleFirstAudioUnlock, { once: true, passive: true });
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(canvas.parentElement);
    }
  }

  private async initialize(onProgress?: LoadProgressCallback): Promise<void> {
    const t0 = performance.now();
    const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

    onProgress?.(40, 'Painting Vizag coastline...');
    await nextFrame();
    if (this.disposed) return;

    // Coastal Image-Based Lighting (skipped on low-tier phones to avoid 205KB download + shader cost)
    if (this.quality.useEnvironmentIBL) {
      try {
        const envTex = CubeTexture.CreateFromPrefilteredData('/textures/coastal.env', this.scene);
        this.scene.environmentTexture = envTex;
        this.scene.environmentIntensity = 0.78;
      } catch {
        // Fallback safely if environment file unavailable
      }
    }

    // Load ACES post-processing pipeline ONLY on high-tier devices
    if (this.quality.usePostProcessing) {
      try {
        const [{ DefaultRenderingPipeline }, { ImageProcessingConfiguration }] = await Promise.all([
          import('@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline'),
          import('@babylonjs/core/Materials/imageProcessingConfiguration'),
        ]);
        if (this.disposed) return;
        const pipeline = new DefaultRenderingPipeline('vizagPipeline', false, this.scene, [this.camera]);
        pipeline.fxaaEnabled = true;
        pipeline.samples = 1;
        pipeline.imageProcessingEnabled = true;
        pipeline.imageProcessing.toneMappingEnabled = true;
        pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
        pipeline.imageProcessing.exposure = 1.0;
        pipeline.imageProcessing.contrast = 1.14;
        pipeline.bloomEnabled = false;
      } catch {
        // Safe fallback on limited WebGL contexts
      }
    }

    this.world = new VizagWorld(this.scene, this.quality);
    onProgress?.(62, 'Calling Bava to RK Beach...');
    await nextFrame();
    if (this.disposed) return;

    this.bava = new BavaCharacter(this.scene, this.quality);
    if (this.shadowGenerator) {
      for (const m of this.bava.getShadowMeshes()) {
        this.shadowGenerator.addShadowCaster(m, false);
      }
    }

    onProgress?.(78, 'Setting up coastal bounce pads...');
    await nextFrame();
    if (this.disposed) return;

    this.platforms = new PlatformManager(this.scene, this.shadowGenerator, this.quality);
    this.hazards = new HazardManager(this.scene);
    this.particles = new ParticleEffects(this.scene, this.quality.maxParticles);

    this.recomputeResponsiveBounds();
    this.platforms.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.platformWidthScale);
    this.hazards.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.visibleHalfWidth);
    this.platforms.reset();
    this.platforms.setTitleMode(true);

    onProgress?.(92, 'Preparing first bounce...');
    await nextFrame();
    if (this.disposed) return;

    // Compile initial visible shaders & render first frame before revealing menu
    this.update(0);
    this.scene.render();

    const initMs = Math.round(performance.now() - t0);
    (window as Window & { __bavaDiagnostics?: Record<string, unknown> }).__bavaDiagnostics = {
      qualityTier: this.quality.tier,
      maxDpr: this.quality.maxDpr,
      textureSize: this.quality.textureSize,
      shadowMapSize: this.quality.shadowMapSize,
      useEnvironmentIBL: this.quality.useEnvironmentIBL,
      usePostProcessing: this.quality.usePostProcessing,
      sceneInitMs: initMs,
    };

    onProgress?.(100, 'Ready aa Bava?!');

    this.engine.runRenderLoop(() => {
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.update(dt);
      this.scene.render();
    });

    this.callbacks.onStateChange(this.state, { ...this.stats });

    // Pre-warm secondary hazard & late-tier platform materials quietly while on the menu
    this.warmUpTimer = window.setTimeout(() => {
      if (!this.disposed) {
        this.platforms.warmUpSecondaryMaterials();
        this.hazards.warmUpMaterials();
      }
    }, 650);
  }

  /**
   * Computes camera FOV/distance and exact visible world bounds at z = 0
   * for portrait mobile, tablet, landscape mobile, and desktop viewports.
   */
  private recomputeResponsiveBounds(): void {
    const rw = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const rh = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const aspect = rw / rh;

    // Smoothly adapt FOV & camera distance for narrow portrait screens without making Bava tiny
    const portraitBlend = Math.max(0, Math.min(1, (1.25 - aspect) / 0.8));
    const shortLandscapeBoost = aspect > 1.35 && rh < 500 ? 0.5 : 0.0;

    const fov = 0.74 + portraitBlend * 0.09 + (shortLandscapeBoost > 0 ? 0.03 : 0);
    const camZOffset = -15.6 - portraitBlend * 3.4 - shortLandscapeBoost;

    this.camera.fov = fov;

    // Actual frustum half-extents at the z = 0 gameplay plane
    const distToPlane = Math.abs(camZOffset);
    const visibleHalfHeight = distToPlane * Math.tan(fov * 0.5);
    const visibleHalfWidth = visibleHalfHeight * aspect;

    // Subtle 3/4 X offset scaled down cleanly on narrow portrait screens so left/right stay balanced
    const perspectiveOffsetX = 1.15 * Math.max(0.24, Math.min(1.0, (aspect - 0.35) / 0.85));
    const xFollowRatio = aspect < 0.78 ? 0.0 : GAME_CONSTANTS.CAMERA_X_FOLLOW * Math.min(1, (aspect - 0.78) / 0.5);

    // Constrain Bava inside the actual visible frustum minus full body + outstretched arms margin
    const playerVisualMargin = 0.76;
    const arenaHalfWidth = Math.min(5.4, Math.max(2.1, visibleHalfWidth - playerVisualMargin));

    // Scale platform width gently on narrower mobile arenas so left/center/right spacing stays fair
    const platformWidthScale = Math.max(0.72, Math.min(1.0, arenaHalfWidth / 4.75));
    const fallGameOverMargin = Math.max(7.2, Math.min(9.2, visibleHalfHeight + 0.95));

    this.bounds = {
      aspect,
      visibleHalfWidth,
      visibleHalfHeight,
      arenaHalfWidth,
      platformWidthScale,
      camZOffset,
      perspectiveOffsetX,
      xFollowRatio,
      fallGameOverMargin,
    };
  }

  /**
   * Computes exact horizontal visible bounds [minX, maxX] on the z = 0 plane
   * using the live camera view & projection matrices for strict screen-edge clamping.
   */
  private getExactVisibleXRangeAtZ0(): { minX: number; maxX: number } {
    const rw = this.engine.getRenderWidth();
    const rh = this.engine.getRenderHeight();
    if (rw <= 0 || rh <= 0) {
      return { minX: -this.bounds.visibleHalfWidth, maxX: this.bounds.visibleHalfWidth };
    }

    const view = this.camera.getViewMatrix(true);
    const proj = this.camera.getProjectionMatrix(true);
    const vp = view.multiply(proj);
    const invVp = Matrix.Identity();
    if (!vp.invertToRef(invVp)) {
      return { minX: -this.bounds.visibleHalfWidth, maxX: this.bounds.visibleHalfWidth };
    }

    const sampleEdge = (ndcX: number): number => {
      const nearPt = Vector3.TransformCoordinates(new Vector3(ndcX, 0, -1), invVp);
      const farPt = Vector3.TransformCoordinates(new Vector3(ndcX, 0, 1), invVp);
      const dz = farPt.z - nearPt.z;
      if (Math.abs(dz) < 1e-5) return ndcX * this.bounds.visibleHalfWidth;
      const t = (0 - nearPt.z) / dz;
      return nearPt.x + (farPt.x - nearPt.x) * t;
    };

    const leftX = sampleEdge(-1);
    const rightX = sampleEdge(1);
    return {
      minX: Math.min(leftX, rightX),
      maxX: Math.max(leftX, rightX),
    };
  }

  private loadInitialStats(): GameStats {
    let bestScore = 0;
    let bestHeight = 0;
    try {
      bestScore = parseInt(localStorage.getItem(GAME_CONSTANTS.STORAGE_BEST_SCORE) || '0', 10) || 0;
      bestHeight = parseInt(localStorage.getItem(GAME_CONSTANTS.STORAGE_BEST_HEIGHT) || '0', 10) || 0;
    } catch {
      // Ignore storage restrictions
    }
    return {
      score: 0,
      bonusScore: 0,
      heightMeters: 0,
      maxHeightMeters: 0,
      bestScore,
      bestHeight,
      previousBestScore: bestScore,
      isNewBest: false,
      bounces: 0,
      nearMisses: 0,
      streak: 0,
      bestStreak: 0,
    };
  }

  private savePersonalBest(): void {
    try {
      localStorage.setItem(GAME_CONSTANTS.STORAGE_BEST_SCORE, String(this.stats.bestScore));
      localStorage.setItem(GAME_CONSTANTS.STORAGE_BEST_HEIGHT, String(this.stats.bestHeight));
    } catch {
      // Ignore storage failures
    }
  }

  private handleFirstAudioUnlock = (): void => {
    this.sound.unlock();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const effectiveDpr = Math.min(this.quality.maxDpr, window.devicePixelRatio || 1);
    this.engine.setHardwareScalingLevel(1 / effectiveDpr);
    this.engine.resize();
    this.recomputeResponsiveBounds();

    if (!this.platforms || !this.hazards || !this.bava) return;

    this.platforms.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.platformWidthScale);
    this.platforms.clampUpcomingPlatformsToBounds(this.camY);
    this.hazards.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.visibleHalfWidth);

    // Keep Bava strictly inside new screen bounds if viewport narrowed during active play
    if (this.playerX > this.bounds.arenaHalfWidth) {
      this.playerX = this.bounds.arenaHalfWidth;
      this.vx = Math.min(0, this.vx);
      this.bava.root.position.x = this.playerX;
    } else if (this.playerX < -this.bounds.arenaHalfWidth) {
      this.playerX = -this.bounds.arenaHalfWidth;
      this.vx = Math.max(0, this.vx);
      this.bava.root.position.x = this.playerX;
    }
  };

  public startGame(): void {
    this.sound.unlock();
    this.sound.playTitleChime();
    this.sound.startBgm();

    this.recomputeResponsiveBounds();
    this.platforms.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.platformWidthScale);
    this.hazards.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.visibleHalfWidth);

    this.input.resetSteering();
    this.platforms.reset();
    this.platforms.setTitleMode(false);
    this.hazards.reset();
    this.bava.resetPose();

    this.playerX = 0;
    this.playerY = 0;
    this.vx = 0;
    this.vy = GAME_CONSTANTS.BOUNCE_VELOCITY * 1.04;
    this.slipperyTimer = 0;
    this.camY = 0;
    this.camShake = 0;
    this.nextMilestoneHeight = 50;
    this.gameOverAnimTimer = 0;
    this.highestLandedY = 0;
    this.celebratedNewBest = false;

    this.stats = {
      ...this.loadInitialStats(),
      bounces: 1,
    };

    this.bava.root.position.set(0, 0, 0);
    this.bava.triggerLaunchStretch(false);
    this.particles.emitLandingDust(0, 0.05);
    this.sound.playBounce();

    this.state = 'playing';
    this.callbacks.onStateChange(this.state, { ...this.stats });
    this.callbacks.onWarningsUpdate([]);
  }

  public pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.resetSteering();
    this.callbacks.onStateChange(this.state, { ...this.stats });
  }

  public resumeGame(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.callbacks.onStateChange(this.state, { ...this.stats });
  }

  public returnToTitle(): void {
    this.sound.stopBgm();
    this.input.resetSteering();
    this.recomputeResponsiveBounds();
    this.platforms.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.platformWidthScale);
    this.hazards.setPlayableBounds(this.bounds.arenaHalfWidth, this.bounds.visibleHalfWidth);
    this.platforms.reset();
    this.platforms.setTitleMode(true);
    this.hazards.reset();
    this.bava.resetPose();
    this.playerX = 0;
    this.playerY = 0;
    this.vx = 0;
    this.vy = 0;
    this.slipperyTimer = 0;
    this.camY = 0;
    this.camShake = 0;
    this.highestLandedY = 0;
    this.celebratedNewBest = false;
    this.stats = this.loadInitialStats();
    this.bava.root.position.set(0, 0, 0);
    this.landingRing.isVisible = false;
    this.state = 'title';
    this.callbacks.onStateChange(this.state, { ...this.stats });
    this.callbacks.onWarningsUpdate([]);
  }

  private triggerGameOver(reason: 'fall' | 'hazard'): void {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    this.gameOverReason = reason;
    this.gameOverAnimTimer = 0;
    this.input.resetSteering();
    this.landingRing.isVisible = false;
    this.callbacks.onWarningsUpdate([]);

    if (reason === 'hazard') {
      this.sound.playCollision();
      this.vy = 7.5;
      this.vx = (this.playerX >= 0 ? -1 : 1) * 4.2;
      this.camShake = 0.45;
    } else {
      this.sound.playGameOver();
    }

    if (this.stats.score > this.stats.bestScore) {
      this.stats.bestScore = this.stats.score;
      this.stats.isNewBest = true;
    }
    if (this.stats.maxHeightMeters > this.stats.bestHeight) {
      this.stats.bestHeight = this.stats.maxHeightMeters;
    }
    this.savePersonalBest();

    this.callbacks.onStateChange(this.state, { ...this.stats }, reason);
  }

  private update(dt: number): void {
    if (this.state === 'paused') {
      this.world.update(dt * 0.25, this.camY, this.stats.maxHeightMeters);
      return;
    }

    if (this.state === 'title') {
      this.bava.root.position.set(0, 0, 0);
      this.bava.updateIdle(dt);
      this.world.update(dt, 0, 0);
      this.updateTitleCamera(dt);
      this.landingRing.isVisible = true;
      this.landingRing.position.set(0, 0.03, 0);
      this.landingRing.scaling.setAll(0.95);
      return;
    }

    if (this.state === 'gameover') {
      this.gameOverAnimTimer += dt;
      if (this.gameOverAnimTimer < 1.35) {
        this.vy += GAME_CONSTANTS.GRAVITY * dt;
        this.playerX += this.vx * dt;
        this.playerY += this.vy * dt;
        this.bava.root.position.set(this.playerX, this.playerY, 0);
        this.bava.updateGameOver(dt);
      }
      this.world.update(dt * 0.6, this.camY, this.stats.maxHeightMeters);
      this.updatePlayCamera(dt);
      return;
    }

    // === PLAYING STATE ===
    this.updateGameplayPhysics(dt);
    this.platforms.update(dt, this.camY);
    this.hazards.update(dt, this.camY, this.stats.maxHeightMeters, () => {
      this.sound.playHazardWarning();
    });
    this.world.update(dt, this.camY, this.stats.maxHeightMeters);
    this.updatePlayCamera(dt);
    this.updateLandingRing();

    this.callbacks.onWarningsUpdate(this.hazards.getWarnings(this.camY, this.bounds.visibleHalfHeight));
  }

  private updateGameplayPhysics(dt: number): void {
    const steer = this.input.getSteer();

    if (this.slipperyTimer > 0) {
      this.slipperyTimer -= dt;
    }
    const accelMult = this.slipperyTimer > 0 ? GAME_CONSTANTS.SLIPPERY_ACCEL_MULTIPLIER : 1.0;

    if (Math.abs(steer) > 0.03) {
      const targetVx = steer * GAME_CONSTANTS.MAX_MOVE_SPEED;
      const accel = GAME_CONSTANTS.GROUND_AIR_ACCEL * accelMult;
      const diff = targetVx - this.vx;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), accel * dt);
      this.vx += step;
    } else {
      const drag = this.slipperyTimer > 0 ? GAME_CONSTANTS.AIR_DRAG * 0.25 : GAME_CONSTANTS.AIR_DRAG;
      this.vx -= this.vx * Math.min(1, drag * dt);
      if (Math.abs(this.vx) < 0.05) this.vx = 0;
    }

    const prevY = this.playerY;

    // Enforce live camera-visible horizontal boundaries (body + outstretched arms + fingertips stay inside screen)
    const exactVisible = this.getExactVisibleXRangeAtZ0();
    const safeMinX = Math.max(-this.bounds.arenaHalfWidth, exactVisible.minX + 0.76);
    const safeMaxX = Math.min(this.bounds.arenaHalfWidth, exactVisible.maxX - 0.76);

    this.playerX += this.vx * dt;
    if (this.playerX > safeMaxX) {
      this.playerX = safeMaxX;
      this.vx = Math.min(0, this.vx);
    } else if (this.playerX < safeMinX) {
      this.playerX = safeMinX;
      this.vx = Math.max(0, this.vx);
    }

    this.vy = Math.max(GAME_CONSTANTS.MAX_FALL_SPEED, this.vy + GAME_CONSTANTS.GRAVITY * dt);
    this.playerY += this.vy * dt;

    // Swept platform collision when descending
    if (this.vy <= 0) {
      const plats = this.platforms.getPlatforms();
      for (const p of plats) {
        if (p.broken || p.crumbling) continue;

        const landingSurfaceY = p.type === 'spring' ? p.y + 0.19 : p.y;
        const crossed = prevY >= landingSurfaceY - 0.16 && this.playerY <= landingSurfaceY + 0.08;
        const halfReach = p.width * 0.5 + GAME_CONSTANTS.PLAYER_HALF_WIDTH * 0.65;
        const dx = this.playerX - p.x;

        if (crossed && Math.abs(dx) <= halfReach) {
          this.handlePlatformLanding(p, landingSurfaceY, Math.abs(dx) / (p.width * 0.5));
          break;
        }
      }
    }

    // Hazard collision & near-miss check
    const hzCheck = this.hazards.checkPlayerCollision(this.playerX, this.playerY);
    if (hzCheck.hitType !== null) {
      this.particles.emitCrumbleDebris(this.playerX, this.playerY + 0.8);
      this.bava.root.position.set(this.playerX, this.playerY, 0);
      this.triggerGameOver('hazard');
      return;
    }
    if (hzCheck.nearMissTriggered) {
      this.stats.nearMisses += 1;
      this.stats.bonusScore += GAME_CONSTANTS.NEAR_MISS_BONUS;
      this.sound.playNearMiss();
      this.bava.setExpression('relieved', 1.0);
      this.particles.emitCelebration(hzCheck.nearMissX, hzCheck.nearMissY);
      this.callbacks.onCallout({
        text: TELUGU_LINES.NEAR_MISS[0],
        subtext: `${TELUGU_LINES.NEAR_MISS[1]} +${GAME_CONSTANTS.NEAR_MISS_BONUS}`,
        color: '#f4c668',
        worldX: this.playerX,
        worldY: this.playerY,
      });
    }

    // Height & Score progression
    const currentMeters = Math.max(0, Math.floor(this.playerY));
    this.stats.heightMeters = currentMeters;
    if (currentMeters > this.stats.maxHeightMeters) {
      this.stats.maxHeightMeters = currentMeters;
    }
    this.stats.score =
      this.stats.maxHeightMeters * GAME_CONSTANTS.POINTS_PER_METER + this.stats.bonusScore;

    if (this.stats.score > this.stats.bestScore) {
      this.stats.bestScore = this.stats.score;
      this.stats.isNewBest = true;

      if (!this.celebratedNewBest && this.stats.previousBestScore > 0) {
        this.celebratedNewBest = true;
        this.sound.playNewBest();
        this.bava.triggerCelebration(1.5);
        this.particles.emitCelebration(this.playerX, this.playerY + 0.9);
        this.callbacks.onCallout({
          text: TELUGU_LINES.NEW_BEST[0],
          subtext: TELUGU_LINES.NEW_BEST[1],
          color: '#ffe294',
          worldX: this.playerX,
          worldY: this.playerY,
        });
      }
    }

    if (this.stats.maxHeightMeters >= this.nextMilestoneHeight) {
      this.stats.bonusScore += GAME_CONSTANTS.MILESTONE_BONUS;
      this.stats.score += GAME_CONSTANTS.MILESTONE_BONUS;
      this.emitRandomCallout(
        TELUGU_LINES.MILESTONE,
        `${this.nextMilestoneHeight}m! +${GAME_CONSTANTS.MILESTONE_BONUS}`,
        '#7cdcd6'
      );
      this.bava.triggerCelebration(1.1);
      this.particles.emitCelebration(this.playerX, this.playerY + 0.8);
      this.sound.playReward();
      this.nextMilestoneHeight += 50;
    }

    if (this.stats.streak > 0 && this.playerY < this.highestLandedY - 2.2) {
      this.stats.streak = 0;
    }

    // Smooth camera climb tracking
    const targetCamY = Math.max(this.camY, this.playerY - 1.4);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 6.5);

    // Check fall below visible screen using responsive margin
    if (this.playerY < this.camY - this.bounds.fallGameOverMargin) {
      this.bava.root.position.set(this.playerX, this.playerY, 0);
      this.triggerGameOver('fall');
      return;
    }

    const nearestSurface = this.platforms.findSurfaceBelow(this.playerX, this.playerY);
    const heightAboveSurface = nearestSurface !== null ? this.playerY - nearestSurface : null;

    this.bava.root.position.set(this.playerX, this.playerY, 0);
    this.bava.updateGameplay(dt, this.vx, this.vy, heightAboveSurface);
    this.callbacks.onStatsUpdate({ ...this.stats });
  }

  private handlePlatformLanding(
    p: ReturnType<PlatformManager['getPlatforms']>[number],
    surfaceY: number,
    normalizedCenterDist: number
  ): void {
    this.playerY = surfaceY;
    this.stats.bounces += 1;

    const isFirstLanding = !p.scoredLanding && p.y > 0;
    const isAccurate = normalizedCenterDist < 0.28 && isFirstLanding;
    if (!p.scoredLanding) {
      p.scoredLanding = true;
    }

    if (p.type === 'slippery') {
      this.stats.streak = 0;
    } else if (isFirstLanding && p.y >= this.highestLandedY - 0.1) {
      this.highestLandedY = Math.max(this.highestLandedY, p.y);
      this.stats.streak += 1;
      if (this.stats.streak > this.stats.bestStreak) {
        this.stats.bestStreak = this.stats.streak;
      }
      this.rewardStreakIfMilestone();
    } else if (p.y < this.highestLandedY - 0.5) {
      this.stats.streak = 0;
    }

    if (p.type === 'spring') {
      this.vy = GAME_CONSTANTS.SPRING_VELOCITY;
      p.springBounceAnim = 1.0;
      this.camShake = 0.22;
      this.bava.triggerLandingSquash(1.25);
      this.bava.triggerLaunchStretch(true);
      this.particles.emitSpringBurst(this.playerX, surfaceY);
      this.sound.playSpring();
      this.stats.bonusScore += GAME_CONSTANTS.SPRING_BONUS;
      this.emitRandomCallout(TELUGU_LINES.SPRING, `+${GAME_CONSTANTS.SPRING_BONUS}`, '#f4c668');
    } else if (p.type === 'crumbling') {
      this.vy = GAME_CONSTANTS.BOUNCE_VELOCITY;
      p.crumbling = true;
      this.bava.triggerLandingSquash(0.95);
      this.bava.triggerLaunchStretch(false);
      this.particles.emitCrumbleDebris(p.x, surfaceY);
      this.sound.playCrumble();
      this.sound.playBounce();
    } else if (p.type === 'slippery') {
      this.vy = GAME_CONSTANTS.BOUNCE_VELOCITY * 0.96;
      p.landingDipAnim = 1.0;
      this.slipperyTimer = GAME_CONSTANTS.SLIPPERY_DURATION;
      this.vx += (Math.random() < 0.5 ? -1 : 1) * 4.4;
      this.bava.triggerLandingSquash(0.85);
      this.bava.triggerSlipWobble();
      this.particles.emitSlipSplash(this.playerX, surfaceY);
      this.sound.playSlip();
      this.emitRandomCallout(TELUGU_LINES.SLIPPERY, 'Slippery!', '#7cdcd6');
    } else {
      this.vy = GAME_CONSTANTS.BOUNCE_VELOCITY;
      p.landingDipAnim = 1.0;
      this.bava.triggerLandingSquash(1.0);
      this.bava.triggerLaunchStretch(false);
      this.particles.emitLandingDust(this.playerX, surfaceY);
      this.sound.playLanding(isAccurate);
      this.sound.playBounce();

      if (isAccurate) {
        this.stats.bonusScore += GAME_CONSTANTS.CENTER_LANDING_BONUS;
        this.emitRandomCallout(TELUGU_LINES.ACCURATE, `+${GAME_CONSTANTS.CENTER_LANDING_BONUS}`, '#7cdcd6');
      }
    }
  }

  private rewardStreakIfMilestone(): void {
    const s = this.stats.streak;
    let label: string | null = null;
    let bonus = 0;

    if (s === 3) {
      label = TELUGU_LINES.STREAKS.NICE;
      bonus = 15;
    } else if (s === 5) {
      label = TELUGU_LINES.STREAKS.GREAT;
      bonus = 25;
    } else if (s === 8) {
      label = TELUGU_LINES.STREAKS.SUPER;
      bonus = 40;
    } else if (s >= 10 && s % 5 === 0) {
      label = TELUGU_LINES.STREAKS.MASS;
      bonus = 60;
    }

    if (label !== null) {
      this.stats.bonusScore += bonus;
      this.sound.playStreak(s);
      this.bava.triggerCelebration(0.95);
      this.callbacks.onCallout({
        text: label,
        subtext: `${s}x Streak +${bonus}`,
        color: '#f4c668',
        worldX: this.playerX,
        worldY: this.playerY,
      });
    }
  }

  private emitRandomCallout(lines: readonly string[], subtext: string, color: string): void {
    const text = lines[Math.floor(Math.random() * lines.length)];
    this.callbacks.onCallout({
      text,
      subtext,
      color,
      worldX: this.playerX,
      worldY: this.playerY,
    });
  }

  private updateTitleCamera(dt: number): void {
    const aspect = this.bounds.aspect;
    const narrowShift = aspect < 0.7 ? -0.9 : 0;
    const shortLandscapeShift = aspect > 1.45 && (this.canvas.clientHeight || 800) < 500 ? -1.4 : 0;
    const desiredPos = new Vector3(
      aspect < 0.7 ? 0.72 : 1.45,
      1.55,
      -6.95 + narrowShift + shortLandscapeShift
    );
    const desiredTarget = new Vector3(aspect < 0.7 ? 0.04 : 0.1, 0.98, 1.8);
    const lerpRate = Math.min(1, dt * 4.5);
    this.camPosCurrent = Vector3.Lerp(this.camPosCurrent, desiredPos, lerpRate);
    this.camTargetCurrent = Vector3.Lerp(this.camTargetCurrent, desiredTarget, lerpRate);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  private updatePlayCamera(dt: number): void {
    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 1.4);
    }
    const shakeX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.45 : 0;
    const shakeY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.45 : 0;

    // Responsive 3/4 side perspective keeping full arena centered inside viewport
    const desiredPos = new Vector3(
      this.playerX * this.bounds.xFollowRatio + this.bounds.perspectiveOffsetX + shakeX,
      this.camY + GAME_CONSTANTS.CAMERA_Y_OFFSET + shakeY,
      this.bounds.camZOffset
    );
    const desiredTarget = new Vector3(
      this.playerX * (this.bounds.xFollowRatio * 0.55),
      this.camY + GAME_CONSTANTS.CAMERA_LOOK_Y_OFFSET,
      GAME_CONSTANTS.CAMERA_LOOK_Z
    );

    const smooth = Math.min(1, dt * 7.5);
    this.camPosCurrent = Vector3.Lerp(this.camPosCurrent, desiredPos, smooth);
    this.camTargetCurrent = Vector3.Lerp(this.camTargetCurrent, desiredTarget, smooth);

    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);

    this.dirLight.position.set(this.playerX + 6, this.camY + 18, -10);
  }

  private updateLandingRing(): void {
    const surfaceY = this.platforms.findSurfaceBelow(this.playerX, this.playerY);
    if (surfaceY === null || this.playerY - surfaceY > 5.5) {
      this.landingRing.isVisible = false;
      return;
    }
    this.landingRing.isVisible = true;
    this.landingRing.position.set(this.playerX, surfaceY + 0.03, 0);
    const dist = Math.max(0, this.playerY - surfaceY);
    const scale = Math.max(0.45, 1.05 - dist * 0.1);
    this.landingRing.scaling.setAll(scale);
  }

  public getGameOverReason(): 'fall' | 'hazard' {
    return this.gameOverReason;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.warmUpTimer !== null) {
      window.clearTimeout(this.warmUpTimer);
      this.warmUpTimer = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.removeEventListener('pointerdown', this.handleFirstAudioUnlock);
    window.removeEventListener('touchstart', this.handleFirstAudioUnlock);
    window.removeEventListener('keydown', this.handleFirstAudioUnlock);
    this.resizeObserver?.disconnect();
    this.sound.stopBgm();
    this.input.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
