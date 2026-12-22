import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import { createSoftParticleTexture } from '../utils/proceduralTextures';

/**
 * Pooled lightweight Babylon ParticleSystem bursts for landings, spring boosts,
 * crumbling platforms, slippery splashes, and near-miss sparkles.
 */
export class ParticleEffects {
  private readonly burstSystem: ParticleSystem;

  constructor(scene: Scene, capacity = 180) {
    const tex = createSoftParticleTexture(scene);

    this.burstSystem = new ParticleSystem('bavaBurstParticles', capacity, scene);
    this.burstSystem.particleTexture = tex;
    this.burstSystem.emitter = Vector3.Zero();
    this.burstSystem.minEmitBox = new Vector3(-0.25, -0.05, -0.15);
    this.burstSystem.maxEmitBox = new Vector3(0.25, 0.05, 0.15);

    this.burstSystem.minSize = 0.14;
    this.burstSystem.maxSize = 0.34;
    this.burstSystem.minLifeTime = 0.25;
    this.burstSystem.maxLifeTime = 0.55;
    this.burstSystem.emitRate = 0;
    this.burstSystem.gravity = new Vector3(0, -12, 0);
    this.burstSystem.direction1 = new Vector3(-2.4, 2.2, -1.0);
    this.burstSystem.direction2 = new Vector3(2.4, 4.6, 1.0);
    this.burstSystem.minEmitPower = 1.2;
    this.burstSystem.maxEmitPower = 3.2;
    this.burstSystem.start();
  }

  public emitLandingDust(x: number, y: number): void {
    this.emit(
      x,
      y,
      18,
      new Color4(0.95, 0.9, 0.78, 0.85),
      new Color4(0.9, 0.82, 0.66, 0.0),
      0.13,
      0.28,
      2.3
    );
  }

  public emitSpringBurst(x: number, y: number): void {
    this.emit(
      x,
      y + 0.2,
      36,
      new Color4(1.0, 0.84, 0.52, 0.95),
      new Color4(0.24, 0.76, 0.78, 0.0),
      0.18,
      0.38,
      4.0
    );
  }

  public emitCrumbleDebris(x: number, y: number): void {
    this.emit(
      x,
      y,
      26,
      new Color4(0.82, 0.45, 0.32, 0.95),
      new Color4(0.58, 0.3, 0.2, 0.0),
      0.15,
      0.32,
      2.8
    );
  }

  public emitSlipSplash(x: number, y: number): void {
    this.emit(
      x,
      y,
      30,
      new Color4(0.68, 0.94, 0.94, 0.92),
      new Color4(0.98, 1.0, 1.0, 0.0),
      0.12,
      0.26,
      3.4
    );
  }

  public emitCelebration(x: number, y: number): void {
    this.emit(
      x,
      y,
      30,
      new Color4(1.0, 0.86, 0.48, 0.95),
      new Color4(0.85, 0.44, 0.35, 0.0),
      0.16,
      0.36,
      3.6
    );
  }

  private emit(
    x: number,
    y: number,
    count: number,
    color1: Color4,
    color2: Color4,
    minSize: number,
    maxSize: number,
    power: number
  ): void {
    this.burstSystem.emitter = new Vector3(x, y, 0);
    this.burstSystem.color1 = color1;
    this.burstSystem.color2 = color2;
    this.burstSystem.colorDead = new Color4(color2.r, color2.g, color2.b, 0);
    this.burstSystem.minSize = minSize;
    this.burstSystem.maxSize = maxSize;
    this.burstSystem.maxEmitPower = power;
    this.burstSystem.manualEmitCount = count;
  }
}
