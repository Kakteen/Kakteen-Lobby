import * as THREE from 'three';
import { useSettingsStore, type GraphicsSettings } from '../config/settings';

// ============================================================================
// ADVANCED MATERIAL FACTORY
// ============================================================================

export interface MaterialOptions {
  color?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  normalMap?: THREE.Texture | null;
  normalScale?: THREE.Vector2;
  aoMap?: THREE.Texture | null;
  aoMapIntensity?: number;
  displacementMap?: THREE.Texture | null;
  displacementScale?: number;
  displacementBias?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  clearcoatNormalMap?: THREE.Texture | null;
  clearcoatNormalScale?: THREE.Vector2;
  iridescence?: number;
  iridescenceIOR?: number;
  iridescenceThicknessRange?: [number, number];
  iridescenceMap?: THREE.Texture | null;
  transmission?: number;
  thickness?: number;
  attenuationDistance?: number;
  attenuationColor?: THREE.ColorRepresentation;
  sheen?: number;
  sheenRoughness?: number;
  sheenColor?: THREE.ColorRepresentation;
  envMap?: THREE.Texture | null;
  envMapIntensity?: number;
  alphaMap?: THREE.Texture | null;
  alphaTest?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  depthWrite?: boolean;
  depthTest?: boolean;
}

export interface MaterialPreset {
  name: string;
  options: MaterialOptions;
  requiresQuality: 'balanced' | 'quality' | 'ultra';
}

const materialPresets: Record<string, MaterialPreset> = {
  // Organic materials
  cactus: {
    name: 'Cactus',
    requiresQuality: 'balanced',
    options: {
      color: 0x4ade80,
      roughness: 0.85,
      metalness: 0.0,
      clearcoat: 0.15,
      clearcoatRoughness: 0.3,
      sheen: 0.1,
      sheenRoughness: 0.5,
      sheenColor: 0x86efac,
    },
  },
  cactusBloom: {
    name: 'Cactus Bloom',
    requiresQuality: 'quality',
    options: {
      color: 0xf472b6,
      roughness: 0.6,
      metalness: 0.0,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
      iridescence: 0.3,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [100, 400],
      transmission: 0.1,
      thickness: 0.5,
    },
  },
  wood: {
    name: 'Wood',
    requiresQuality: 'balanced',
    options: {
      color: 0x8b6914,
      roughness: 0.9,
      metalness: 0.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.4,
    },
  },
  polishedWood: {
    name: 'Polished Wood',
    requiresQuality: 'quality',
    options: {
      color: 0x8b6914,
      roughness: 0.3,
      metalness: 0.0,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
    },
  },
  stone: {
    name: 'Stone',
    requiresQuality: 'balanced',
    options: {
      color: 0x78716c,
      roughness: 0.95,
      metalness: 0.0,
    },
  },
  polishedStone: {
    name: 'Polished Stone',
    requiresQuality: 'quality',
    options: {
      color: 0x78716c,
      roughness: 0.2,
      metalness: 0.0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
    },
  },

  // Metallic materials
  gold: {
    name: 'Gold',
    requiresQuality: 'quality',
    options: {
      color: 0xffd700,
      roughness: 0.1,
      metalness: 1.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.1,
    },
  },
  copper: {
    name: 'Copper',
    requiresQuality: 'balanced',
    options: {
      color: 0xb87333,
      roughness: 0.2,
      metalness: 1.0,
    },
  },
  iron: {
    name: 'Iron',
    requiresQuality: 'balanced',
    options: {
      color: 0x6e6e6e,
      roughness: 0.4,
      metalness: 1.0,
    },
  },
  chrome: {
    name: 'Chrome',
    requiresQuality: 'ultra',
    options: {
      color: 0xffffff,
      roughness: 0.0,
      metalness: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.0,
    },
  },

  // Glass/Transmission materials
  glass: {
    name: 'Glass',
    requiresQuality: 'quality',
    options: {
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.0,
      transmission: 0.95,
      thickness: 1.5,
      attenuationDistance: 10,
      attenuationColor: 0xffffff,
      clearcoat: 1.0,
      clearcoatRoughness: 0.0,
    },
  },
  coloredGlass: {
    name: 'Colored Glass',
    requiresQuality: 'quality',
    options: {
      color: 0x60a5fa,
      roughness: 0.05,
      metalness: 0.0,
      transmission: 0.9,
      thickness: 1.5,
      attenuationDistance: 5,
      attenuationColor: 0x60a5fa,
      clearcoat: 1.0,
      clearcoatRoughness: 0.0,
    },
  },
  water: {
    name: 'Water',
    requiresQuality: 'quality',
    options: {
      color: 0x0ea5e9,
      roughness: 0.02,
      metalness: 0.0,
      transmission: 0.98,
      thickness: 2.0,
      attenuationDistance: 5,
      attenuationColor: 0x0ea5e9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.0,
    },
  },

  // Special effects
  iridescent: {
    name: 'Iridescent',
    requiresQuality: 'ultra',
    options: {
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.0,
      iridescence: 1.0,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [100, 500],
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
    },
  },
  pearlescent: {
    name: 'Pearlescent',
    requiresQuality: 'ultra',
    options: {
      color: 0xfce7f3,
      roughness: 0.4,
      metalness: 0.0,
      iridescence: 0.6,
      iridescenceIOR: 1.4,
      iridescenceThicknessRange: [200, 600],
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
      sheen: 0.3,
      sheenColor: 0xfbcfe8,
    },
  },
  holographic: {
    name: 'Holographic',
    requiresQuality: 'ultra',
    options: {
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.5,
      iridescence: 1.0,
      iridescenceIOR: 1.5,
      iridescenceThicknessRange: [100, 1000],
      transmission: 0.3,
      thickness: 0.5,
    },
  },

  // Emissive materials (for blooming)
  neon: {
    name: 'Neon',
    requiresQuality: 'quality',
    options: {
      color: 0xf472b6,
      roughness: 0.0,
      metalness: 0.0,
      transparent: true,
      opacity: 1.0,
    },
  },
  led: {
    name: 'LED',
    requiresQuality: 'balanced',
    options: {
      color: 0x22d3ee,
      roughness: 0.1,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.0,
    },
  },
};

export class AdvancedMaterialFactory {
  private cache: Map<string, THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial> = new Map();
  private currentQuality: GraphicsSettings['qualityPreset'] = 'balanced';
  private settings: GraphicsSettings;

  constructor() {
    this.settings = useSettingsStore.getState().graphics;
    this.currentQuality = this.settings.qualityPreset;
  }

  setQuality(quality: GraphicsSettings['qualityPreset']) {
    this.currentQuality = quality;
    this.settings = { ...this.settings, qualityPreset: quality };
    this.clearCache();
  }

  setSettings(settings: GraphicsSettings) {
    this.settings = settings;
    this.currentQuality = settings.qualityPreset;
    this.clearCache();
  }

  private clearCache() {
    this.cache.forEach(material => material.dispose());
    this.cache.clear();
  }

  private canUseFeature(feature: 'parallax' | 'clearcoat' | 'iridescence' | 'transmission'): boolean {
    switch (feature) {
      case 'parallax':
        return this.settings.parallaxMapping;
      case 'clearcoat':
        return this.settings.clearcoatEnabled;
      case 'iridescence':
        return this.settings.iridescenceEnabled;
      case 'transmission':
        return this.settings.transmissionEnabled;
    }
  }

  private qualityMeetsRequirement(required: MaterialPreset['requiresQuality']): boolean {
    const qualityOrder: GraphicsSettings['qualityPreset'][] = ['performance', 'balanced', 'quality', 'ultra'];
    const currentIndex = qualityOrder.indexOf(this.currentQuality);
    const requiredIndex = qualityOrder.indexOf(required);
    return currentIndex >= requiredIndex;
  }

  createMaterial(name: string, options: MaterialOptions = {}): THREE.MeshPhysicalMaterial {
    const cacheKey = `${name}-${JSON.stringify(options)}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached instanceof THREE.MeshPhysicalMaterial) return cached;

    const material = new THREE.MeshPhysicalMaterial({
      color: options.color ?? 0xffffff,
      roughness: options.roughness ?? 0.5,
      metalness: options.metalness ?? 0.0,
      normalMap: options.normalMap ?? null,
      normalScale: options.normalScale ?? new THREE.Vector2(1, 1),
      aoMap: options.aoMap ?? null,
      aoMapIntensity: options.aoMapIntensity ?? 1.0,
      displacementMap: this.canUseFeature('parallax') && options.displacementMap ? options.displacementMap : null,
      displacementScale: options.displacementScale ?? 0.05,
      displacementBias: options.displacementBias ?? 0.0,
      clearcoat: this.canUseFeature('clearcoat') ? (options.clearcoat ?? 0.0) : 0.0,
      clearcoatRoughness: this.canUseFeature('clearcoat') ? (options.clearcoatRoughness ?? 0.0) : 0.0,
      clearcoatNormalMap: this.canUseFeature('clearcoat') && options.clearcoatNormalMap ? options.clearcoatNormalMap : null,
      clearcoatNormalScale: options.clearcoatNormalScale ?? new THREE.Vector2(1, 1),
      iridescence: this.canUseFeature('iridescence') ? (options.iridescence ?? 0.0) : 0.0,
      iridescenceIOR: options.iridescenceIOR ?? 1.3,
      iridescenceThicknessRange: options.iridescenceThicknessRange ?? [100, 400],
      iridescenceMap: this.canUseFeature('iridescence') && options.iridescenceMap ? options.iridescenceMap : null,
      transmission: this.canUseFeature('transmission') ? (options.transmission ?? 0.0) : 0.0,
      thickness: options.thickness ?? 0.5,
      attenuationDistance: options.attenuationDistance ?? 10,
      attenuationColor: options.attenuationColor ?? 0xffffff,
      sheen: options.sheen ?? 0.0,
      sheenRoughness: options.sheenRoughness ?? 0.5,
      sheenColor: options.sheenColor ?? 0xffffff,
      envMap: options.envMap ?? null,
      envMapIntensity: options.envMapIntensity ?? 1.0,
      alphaMap: options.alphaMap ?? null,
      alphaTest: options.alphaTest ?? 0.0,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1.0,
      side: options.side ?? THREE.FrontSide,
      depthWrite: options.depthWrite ?? true,
      depthTest: options.depthTest ?? true,
    });

    this.cache.set(cacheKey, material);
    return material;
  }

  createFromPreset(presetName: string, overrides: MaterialOptions = {}): THREE.MeshPhysicalMaterial | null {
    const preset = materialPresets[presetName];
    if (!preset) {
      console.warn(`Material preset "${presetName}" not found`);
      return null;
    }

    if (!this.qualityMeetsRequirement(preset.requiresQuality)) {
      console.warn(`Material preset "${presetName}" requires ${preset.requiresQuality} quality, current: ${this.currentQuality}`);
      // Fall back to basic material
      return this.createMaterial(presetName, { color: preset.options.color });
    }

    return this.createMaterial(presetName, { ...preset.options, ...overrides });
  }

  createBasicMaterial(color: THREE.ColorRepresentation, options: Partial<MaterialOptions> = {}): THREE.MeshStandardMaterial {
    const cacheKey = `basic-${color}-${JSON.stringify(options)}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: options.roughness ?? 0.5,
      metalness: options.metalness ?? 0.0,
      normalMap: options.normalMap ?? null,
      normalScale: options.normalScale ?? new THREE.Vector2(1, 1),
      aoMap: options.aoMap ?? null,
      alphaMap: options.alphaMap ?? null,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1.0,
      side: options.side ?? THREE.FrontSide,
    });

    this.cache.set(cacheKey, material);
    return material;
  }

  getPresetNames(): string[] {
    return Object.keys(materialPresets).filter(name => this.qualityMeetsRequirement(materialPresets[name].requiresQuality));
  }

  getAllPresetNames(): string[] {
    return Object.keys(materialPresets);
  }

  getPresetInfo(name: string): MaterialPreset | null {
    return materialPresets[name] || null;
  }

  dispose() {
    this.clearCache();
  }
}

// ============================================================================
// PARALLAX MAPPING SHADER (for custom shader materials)
// ============================================================================

export const ParallaxMappingShader = {
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    tHeight: { value: null },
    uHeightScale: { value: 0.05 },
    uMaxSteps: { value: 16 },
    uMinSteps: { value: 8 },
    uCameraPosition: { value: new THREE.Vector3() },
    uViewDirection: { value: new THREE.Vector3() },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    
    void main() {
      vUv = uv;
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      vNormal = normalize(normalMatrix * normal);
      vViewDir = normalize(cameraPosition - worldPos.xyz);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform sampler2D tHeight;
    uniform float uHeightScale;
    uniform int uMaxSteps;
    uniform int uMinSteps;
    uniform vec3 uCameraPosition;
    uniform vec3 uViewDirection;
    
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    
    // Parallax occlusion mapping
    vec2 parallaxOcclusionMapping(vec2 texCoords, vec3 viewDir) {
      float height = texture2D(tHeight, texCoords).r;
      vec3 rayDir = normalize(viewDir);
      float maxSteps = float(uMaxSteps);
      float minSteps = float(uMinSteps);
      float stepSize = uHeightScale / maxSteps;
      float currentLayerHeight = 0.0;
      vec2 deltaTexCoords = rayDir.xy * stepSize;
      vec2 currentTexCoords = texCoords;
      
      // Initial step
      for (int i = 0; i < 32; i++) {
        if (i >= int(maxSteps)) break;
        currentLayerHeight += stepSize;
        currentTexCoords -= deltaTexCoords;
        float layerHeight = texture2D(tHeight, currentTexCoords).r;
        if (layerHeight >= currentLayerHeight) break;
      }
      
      // Binary search for intersection
      float startHeight = currentLayerHeight - stepSize;
      float endHeight = currentLayerHeight;
      vec2 startTexCoords = currentTexCoords + deltaTexCoords;
      vec2 endTexCoords = currentTexCoords;
      
      for (int i = 0; i < 16; i++) {
        float midHeight = (startHeight + endHeight) / 2.0;
        vec2 midTexCoords = mix(startTexCoords, endTexCoords, 0.5);
        float layerHeight = texture2D(tHeight, midTexCoords).r;
        
        if (layerHeight < midHeight) {
          startHeight = midHeight;
          startTexCoords = midTexCoords;
        } else {
          endHeight = midHeight;
          endTexCoords = midTexCoords;
        }
      }
      
      return endTexCoords;
    }
    
    void main() {
      // Calculate view direction in tangent space
      vec3 viewDir = normalize(vViewDir);
      
      // Parallax offset
      vec2 parallaxUv = vUv;
      #ifdef USE_HEIGHTMAP
        parallaxUv = parallaxOcclusionMapping(vUv, viewDir);
      #endif
      
      // Sample textures
      vec4 diffuse = texture2D(tDiffuse, parallaxUv);
      vec3 normal = texture2D(tNormal, parallaxUv).rgb * 2.0 - 1.0;
      
      // Simple lighting
      float NdotL = max(dot(normalize(vNormal), normalize(vec3(1.0, 1.0, 1.0))), 0.0);
      vec3 color = diffuse.rgb * NdotL;
      
      gl_FragColor = vec4(color, diffuse.a);
    }
  `,
};

// ============================================================================
// MATERIAL UTILITIES
// ============================================================================

export function createTextureFromCanvas(
  width: number,
  height: number,
  drawFn: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  drawFn(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createProceduralNormalMap(
  width: number = 512,
  height: number = 512,
  intensity: number = 1.0
): THREE.CanvasTexture {
  return createTextureFromCanvas(width, height, (ctx) => {
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        
        // Generate noise-based normal map
        const nx = Math.sin(x * 0.1) * Math.cos(y * 0.1);
        const ny = Math.sin(y * 0.1) * Math.cos(x * 0.1);
        const nz = 1.0;
        
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        
        data[i] = Math.round(128 + (nx / len) * 127 * intensity);
        data[i + 1] = Math.round(128 + (ny / len) * 127 * intensity);
        data[i + 2] = Math.round(128 + (nz / len) * 127 * intensity);
        data[i + 3] = 255;
      }
    }
    
    ctx.putImageData(imageData, 0, 0);
  });
}

export function createProceduralHeightMap(
  width: number = 512,
  height: number = 512,
  octaves: number = 4,
  persistence: number = 0.5
): THREE.CanvasTexture {
  return createTextureFromCanvas(width, height, (ctx) => {
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;
    
    // Simple noise function
    const noise = (x: number, y: number) => {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      return n - Math.floor(n);
    };
    
    const fbm = (x: number, y: number) => {
      let value = 0;
      let amplitude = 1;
      let frequency = 1;
      let maxValue = 0;
      
      for (let i = 0; i < octaves; i++) {
        value += amplitude * noise(x * frequency, y * frequency);
        maxValue += amplitude;
        amplitude *= persistence;
        frequency *= 2;
      }
      
      return value / maxValue;
    };
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const value = fbm(x / width, y / height);
        const gray = Math.round(value * 255);
        data[i] = gray;
        data[i + 1] = gray;
        data[i + 2] = gray;
        data[i + 3] = 255;
      }
    }
    
    ctx.putImageData(imageData, 0, 0);
  });
}

export function createProceduralRoughnessMap(
  width: number = 512,
  height: number = 512,
  baseRoughness: number = 0.5,
  variation: number = 0.3
): THREE.CanvasTexture {
  return createTextureFromCanvas(width, height, (ctx) => {
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;
    
    const noise = (x: number, y: number) => {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      return n - Math.floor(n);
    };
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const value = baseRoughness + (noise(x / 10, y / 10) - 0.5) * variation * 2;
        const clamped = Math.max(0, Math.min(1, value));
        const gray = Math.round(clamped * 255);
        data[i] = gray;
        data[i + 1] = gray;
        data[i + 2] = gray;
        data[i + 3] = 255;
      }
    }
    
    ctx.putImageData(imageData, 0, 0);
  });
}

// ============================================================================
// FACTORY INSTANCE
// ============================================================================

let factoryInstance: AdvancedMaterialFactory | null = null;

export function getMaterialFactory(): AdvancedMaterialFactory {
  if (!factoryInstance) {
    factoryInstance = new AdvancedMaterialFactory();
  }
  return factoryInstance;
}

export function disposeMaterialFactory() {
  if (factoryInstance) {
    factoryInstance.dispose();
    factoryInstance = null;
  }
}