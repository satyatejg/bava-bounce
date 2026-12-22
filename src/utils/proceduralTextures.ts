import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Scene } from '@babylonjs/core/scene';

/**
 * Lightweight procedural canvas textures (only active textures kept, using modular imports).
 */
export function createBeachBallTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('beachBallTex', { width: 128, height: 64 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const colors = ['#ff4d6d', '#ffffff', '#ffd166', '#ffffff', '#06d6a0', '#ffffff', '#118ab2', '#ffffff'];
  const stripeW = 128 / colors.length;
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, 64);
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 10);
  ctx.fillRect(0, 54, 128, 10);
  tex.update();
  return tex;
}

export function createSoftParticleTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('softParticleTex', { width: 64, height: 64 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  tex.update();
  return tex;
}

export function createLandingRingTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('landingRingTex', { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  grad.addColorStop(0, 'rgba(15, 35, 65, 0.55)');
  grad.addColorStop(0.65, 'rgba(15, 35, 65, 0.3)');
  grad.addColorStop(1, 'rgba(15, 35, 65, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 224, 71, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();

  tex.update();
  tex.hasAlpha = true;
  return tex;
}
