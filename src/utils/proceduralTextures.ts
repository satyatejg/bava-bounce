import { DynamicTexture, Scene, Texture } from '@babylonjs/core';

/**
 * Generates crisp procedural cartoon textures using HTML5 Canvas via Babylon DynamicTexture.
 * Ensures zero external asset failures and gives cohesive stylized animated-movie surfaces.
 */
export function createBavaShirtTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('bavaShirtTex', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  // Warm coral-orange base
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#ff6b4a');
  grad.addColorStop(1, '#ff4f38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Turquoise & warm yellow coastal chest stripes
  ctx.fillStyle = '#00d2c6';
  ctx.fillRect(0, 180, 512, 42);
  ctx.fillStyle = '#ffd147';
  ctx.fillRect(0, 232, 512, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 258, 512, 10);

  // Subtle stylized coastal wave pattern at bottom hem
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let x = -32; x < 544; x += 64) {
    ctx.beginPath();
    ctx.arc(x, 380, 28, 0, Math.PI, true);
    ctx.fill();
  }

  // Tiny playful palm silhouette motifs
  ctx.fillStyle = '#1d3557';
  for (let x = 64; x < 512; x += 128) {
    ctx.fillRect(x - 3, 105, 6, 36);
    for (let a = -2; a <= 2; a++) {
      ctx.beginPath();
      ctx.ellipse(x + a * 10, 102 + Math.abs(a) * 3, 14, 5, a * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  tex.update();
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

export function createWoodPlankTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('woodPlankTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = '#f4b860';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal planks
  const colors = ['#f4b860', '#eaa94d', '#f7c572', '#e59f43'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = colors[i];
    ctx.fillRect(0, i * 64, 256, 60);
    ctx.fillStyle = '#b97828';
    ctx.fillRect(0, i * 64 + 60, 256, 4);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(145, 86, 20, 0.28)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      const y = i * 64 + 14 + g * 16;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(80, y - 5, 160, y + 5, 256, y);
      ctx.stroke();
    }
  }

  tex.update();
  return tex;
}

export function createSpringPadTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('springPadTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = '#ff5733';
  ctx.fillRect(0, 0, 256, 256);

  // Concentric bright yellow & white life-buoy / trampoline rings
  ctx.strokeStyle = '#ffe047';
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Upward chevron emblem
  ctx.fillStyle = '#ffe047';
  ctx.beginPath();
  ctx.moveTo(128, 86);
  ctx.lineTo(162, 134);
  ctx.lineTo(142, 134);
  ctx.lineTo(142, 166);
  ctx.lineTo(114, 166);
  ctx.lineTo(114, 134);
  ctx.lineTo(94, 134);
  ctx.closePath();
  ctx.fill();

  tex.update();
  return tex;
}

export function createCrumbleTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('crumbleTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = '#f2845c';
  ctx.fillRect(0, 0, 256, 256);

  // Terracotta brick blocks & cracks
  ctx.strokeStyle = '#b5482a';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 118, 116);
  ctx.strokeRect(132, 6, 118, 116);
  ctx.strokeRect(6, 132, 150, 116);
  ctx.strokeRect(164, 132, 86, 116);

  // Jagged crack lines
  ctx.strokeStyle = '#5c1f10';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(68, 72);
  ctx.lineTo(52, 136);
  ctx.lineTo(95, 256);
  ctx.moveTo(185, 0);
  ctx.lineTo(155, 88);
  ctx.lineTo(192, 174);
  ctx.lineTo(168, 256);
  ctx.stroke();

  tex.update();
  return tex;
}

export function createSlipperyTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('slipperyTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#4be8d8');
  grad.addColorStop(0.5, '#29c7e6');
  grad.addColorStop(1, '#5ff5c8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Glossy soap/wave streaks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(30 + i * 42, 48 + (i % 2) * 85, 36, 12, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bubbles
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 3;
  const bubbles = [
    [52, 180, 14],
    [128, 96, 18],
    [200, 196, 12],
    [88, 60, 10],
  ];
  for (const [bx, by, br] of bubbles) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.stroke();
  }

  tex.update();
  return tex;
}

export function createBeachBallTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('beachBallTex', { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const colors = ['#ff4d6d', '#ffffff', '#ffd166', '#ffffff', '#06d6a0', '#ffffff', '#118ab2', '#ffffff'];
  const stripeW = 256 / colors.length;
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, 128);
  });
  // White polar caps
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 110, 256, 18);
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
