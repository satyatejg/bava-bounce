export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityProfile {
  tier: QualityTier;
  maxDpr: number;
  textureSize: 128 | 256;
  shadowMapSize: 0 | 512 | 1024;
  usePcfShadows: boolean;
  useEnvironmentIBL: boolean;
  usePostProcessing: boolean;
  useNormalMaps: boolean;
  useClearCoat: boolean;
  oceanSegX: number;
  oceanSegZ: number;
  maxParticles: number;
}

/**
 * Detects hardware & WebGL capabilities (CPU cores, device RAM, GPU renderer, pointer type)
 * to automatically select a fast, battery-friendly graphics profile on lower-end Android phones
 * without altering gameplay physics, collision, or controls.
 */
export function detectDeviceQuality(gl?: WebGLRenderingContext | WebGL2RenderingContext | null): QualityProfile {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const cores = nav?.hardwareConcurrency ?? 4;
  const memoryGb = (nav as (Navigator & { deviceMemory?: number }) | null)?.deviceMemory;
  const isTouchDevice =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  let rendererStr = '';
  if (gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      }
      if (!rendererStr) {
        rendererStr = String(gl.getParameter(gl.RENDERER) || '');
      }
    } catch {
      rendererStr = '';
    }
  }

  const lowerRenderer = rendererStr.toLowerCase();
  const isWeakGpu =
    /mali-4|mali-t|mali-g3|mali-g5[012]|adreno\s*\(tm\)\s*[345]|adreno\s*[345]|adreno\s*\(tm\)\s*610|powervr|vivante|swiftshader|llvmpipe/.test(
      lowerRenderer
    );
  const isDesktopGpu = /rtx|gtx|radeon|rx\s*\d|apple\s*m\d|intel\(r\)\s*(iris|uhd|arc)/.test(lowerRenderer);

  let tier: QualityTier = 'high';
  if (
    (memoryGb !== undefined && memoryGb <= 3) ||
    isWeakGpu ||
    (isTouchDevice && cores <= 4)
  ) {
    tier = 'low';
  } else if (
    isTouchDevice ||
    (memoryGb !== undefined && memoryGb <= 4) ||
    (cores <= 4 && !isDesktopGpu)
  ) {
    tier = 'medium';
  }

  if (tier === 'low') {
    return {
      tier: 'low',
      maxDpr: 1.0,
      textureSize: 128,
      shadowMapSize: 0,
      usePcfShadows: false,
      useEnvironmentIBL: false,
      usePostProcessing: false,
      useNormalMaps: false,
      useClearCoat: false,
      oceanSegX: 14,
      oceanSegZ: 6,
      maxParticles: 75,
    };
  }

  if (tier === 'medium') {
    return {
      tier: 'medium',
      maxDpr: 1.5,
      textureSize: 128,
      shadowMapSize: 512,
      usePcfShadows: false,
      useEnvironmentIBL: true,
      usePostProcessing: false,
      useNormalMaps: true,
      useClearCoat: true,
      oceanSegX: 20,
      oceanSegZ: 8,
      maxParticles: 120,
    };
  }

  return {
    tier: 'high',
    maxDpr: 2.0,
    textureSize: 256,
    shadowMapSize: 1024,
    usePcfShadows: true,
    useEnvironmentIBL: true,
    usePostProcessing: true,
    useNormalMaps: true,
    useClearCoat: true,
    oceanSegX: 24,
    oceanSegZ: 10,
    maxParticles: 180,
  };
}
