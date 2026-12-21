import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { TAARenderPass } from 'three/addons/postprocessing/TAARenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { useSettingsStore, type GraphicsSettings, type GraphicsQuality } from '../config/settings';

// ============================================================================
// SHADER DEFINITIONS
// ============================================================================

// Tone mapping shaders
const ACESFilmicToneMappingShader = {
  uniforms: {
    tDiffuse: { value: null },
    exposure: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float exposure;
    varying vec2 vUv;
    
    vec3 ACESFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }
    
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      color.rgb *= exposure;
      color.rgb = ACESFilm(color.rgb);
      gl_FragColor = color;
    }
  `,
};

const ReinhardToneMappingShader = {
  uniforms: {
    tDiffuse: { value: null },
    exposure: { value: 1.0 },
    whitePoint: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float exposure;
    uniform float whitePoint;
    varying vec2 vUv;
    
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      color.rgb *= exposure;
      float wp = whitePoint * whitePoint;
      color.rgb = color.rgb / (color.rgb + vec3(1.0));
      color.rgb *= wp / (wp + 1.0);
      gl_FragColor = color;
    }
  `,
};

const CineonToneMappingShader = {
  uniforms: {
    tDiffuse: { value: null },
    exposure: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float exposure;
    varying vec2 vUv;
    
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      color.rgb *= exposure;
      // Cineon approximation
      color.rgb = pow(color.rgb, vec3(1.0 / 2.2));
      gl_FragColor = color;
    }
  `,
};

// Chromatic aberration shader
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    distortion: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float distortion;
    varying vec2 vUv;
    
    void main() {
      vec2 center = vec2(0.5);
      vec2 dir = vUv - center;
      float dist = length(dir);
      
      float r = texture2D(tDiffuse, vUv + dir * distortion * 0.005).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * distortion * 0.005).b;
      
      gl_FragColor = vec4(r, g, b, 1.0);
    }
  `,
};

// Vignette shader (enhanced)
const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    intensity: { value: 0.4 },
    smoothness: { value: 0.5 },
    color: { value: new THREE.Color(0x000000) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float intensity;
    uniform float smoothness;
    uniform vec3 color;
    varying vec2 vUv;
    
    void main() {
      vec4 texColor = texture2D(tDiffuse, vUv);
      vec2 center = vUv - 0.5;
      float dist = length(center * 2.0);
      float vignette = smoothstep(1.0, smoothness, dist);
      vignette = 1.0 - vignette * intensity;
      gl_FragColor = vec4(mix(color, texColor.rgb, vignette), texColor.a);
    }
  `,
};

// ============================================================================
// RENDER PIPELINE CLASS
// ============================================================================

export class RenderPipeline {
  private composer: EffectComposer;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private passes: Map<string, any> = new Map();
  private currentQuality: GraphicsQuality = 'balanced';
  private enabledPasses: Set<string> = new Set();
  private size: { width: number; height: number };
  private pixelRatio: number;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    size: { width: number; height: number }
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.size = size;
    this.pixelRatio = Math.min(window.devicePixelRatio, 2);

    // Create composer
    this.composer = new EffectComposer(renderer);
    // Use HalfFloatType for HDR rendering
    this.composer.renderTarget1.texture.type = THREE.HalfFloatType;
    this.composer.renderTarget2.texture.type = THREE.HalfFloatType;
    // Set initial size
    this.composer.setSize(size.width * this.pixelRatio, size.height * this.pixelRatio);

    // Initialize all passes
    this.initializePasses();
    
    // Apply initial quality preset
    const settings = useSettingsStore.getState();
    this.setQualityPreset(settings.graphics.qualityPreset);
    this.applySettings(settings.graphics);
  }

  private initializePasses() {
    const { width, height } = this.size;
    const pixelRatio = this.pixelRatio;

    // 1. Render Pass (always first)
    const renderPass = new RenderPass(this.scene, this.camera);
    this.addPass('render', renderPass, true);

    // 2. TAA Render Pass (replaces render pass when enabled)
    const taaPass = new TAARenderPass(this.scene, this.camera);
    taaPass.sampleLevel = 0;
    taaPass.unbiased = true;
    this.addPass('taa', taaPass, false);

    // 3. SSAO Pass
    const ssaoPass = new SSAOPass(this.scene, this.camera, width, height);
    ssaoPass.kernelRadius = 8;
    ssaoPass.minDistance = 0.005;
    ssaoPass.maxDistance = 0.1;
    ssaoPass.output = SSAOPass.OUTPUT.Default;
    this.addPass('ssao', ssaoPass, false);

    // 4. Unreal Bloom Pass
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width * pixelRatio, height * pixelRatio),
      0.6, // strength
      0.4, // radius
      0.85 // threshold
    );
    this.addPass('bloom', bloomPass, false);

    // 5. Film Pass (grain + scanlines)
    const filmPass = new FilmPass(
      0.35, // noise intensity
      false // grayscale
    );
    this.addPass('film', filmPass, false);

    // 6. Tone Mapping Pass (custom)
    const toneMappingPass = new ShaderPass(ACESFilmicToneMappingShader);
    this.addPass('toneMapping', toneMappingPass, false);

    // 7. Vignette Pass
    const vignettePass = new ShaderPass(VignetteShader);
    this.addPass('vignette', vignettePass, false);

    // 8. Chromatic Aberration Pass
    const chromaticAberrationPass = new ShaderPass(ChromaticAberrationShader);
    this.addPass('chromaticAberration', chromaticAberrationPass, false);

    // 9. Output Pass (always last) - must render to screen (default framebuffer)
    const outputPass = new OutputPass();
    outputPass.renderToScreen = true;
    this.addPass('output', outputPass, true);
  }

  private addPass(name: string, pass: any, enabled: boolean) {
    this.passes.set(name, pass);
    if (enabled) {
      this.enabledPasses.add(name);
      this.composer.addPass(pass);
    }
  }

  private removePass(name: string) {
    const pass = this.passes.get(name);
    if (pass) {
      this.composer.removePass(pass);
      this.enabledPasses.delete(name);
    }
  }

  private reorderPasses() {
    // Rebuild composer with correct pass order
    const passOrder = [
      'render', 'taa', 'ssao', 'bloom', 'film',
      'toneMapping', 'vignette', 'chromaticAberration',
      'fxaa', 'output'
    ];

    // Clear all passes
    while (this.composer.passes.length > 0) {
      this.composer.removePass(this.composer.passes[0]);
    }

    // Add in order
    for (const name of passOrder) {
      if (this.enabledPasses.has(name)) {
        this.composer.addPass(this.passes.get(name));
      }
    }
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  setSize(width: number, height: number) {
    this.size = { width, height };
    this.pixelRatio = Math.min(window.devicePixelRatio, 2);

    const pixelWidth = width * this.pixelRatio;
    const pixelHeight = height * this.pixelRatio;

    this.composer.setSize(pixelWidth, pixelHeight);
    this.composer.setPixelRatio(this.pixelRatio);

    // Update passes that need size
    const ssaoPass = this.passes.get('ssao');
    if (ssaoPass) {
      ssaoPass.setSize(pixelWidth, pixelHeight);
    }

    const bloomPass = this.passes.get('bloom');
    if (bloomPass) {
      bloomPass.setSize(pixelWidth, pixelHeight);
    }
  }

  setPixelRatio(ratio: number) {
    this.pixelRatio = Math.min(ratio, 2);
    this.setSize(this.size.width, this.size.height);
  }

  render(deltaTime: number) {
    // Update time-based passes
    const filmPass = this.passes.get('film');
    if (filmPass && this.enabledPasses.has('film')) {
      filmPass.time = deltaTime;
    }

    try {
      this.composer.render(deltaTime);
    } catch (e) {
      console.error('[RenderPipeline] composer.render() ERROR:', e);
      throw e;
    }
  }

  // Quality preset management
  setQualityPreset(preset: GraphicsQuality) {
    this.currentQuality = preset;
    const presetSettings = qualityPresets[preset];
    this.applySettings({ ...useSettingsStore.getState().graphics, ...presetSettings });
  }

  applySettings(settings: GraphicsSettings) {
    // Post-processing toggles
    this.setPassEnabled('bloom', settings.bloom.enabled);
    this.setPassEnabled('ssao', settings.ssao.enabled);
    this.setPassEnabled('film', settings.filmGrain.enabled);
    this.setPassEnabled('vignette', settings.vignette.enabled);
    this.setPassEnabled('toneMapping', settings.toneMapping.enabled);
    this.setPassEnabled('fxaa', settings.fxaa.enabled);
    this.setPassEnabled('taa', settings.taa.enabled);
    this.setPassEnabled('chromaticAberration', settings.chromaticAberration.enabled);

    // Swap render pass for TAA
    if (settings.taa.enabled) {
      this.enabledPasses.delete('render');
      this.enabledPasses.add('taa');
    } else {
      this.enabledPasses.delete('taa');
      this.enabledPasses.add('render');
    }

    // Bloom settings
    const bloomPass = this.passes.get('bloom');
    if (bloomPass) {
      if ('strength' in bloomPass) bloomPass.strength = settings.bloom.intensity;
      if ('radius' in bloomPass) bloomPass.radius = settings.bloom.radius;
      if ('threshold' in bloomPass) bloomPass.threshold = settings.bloom.threshold;
    }

    // SSAO settings
    const ssaoPass = this.passes.get('ssao');
    if (ssaoPass) {
      if ('kernelRadius' in ssaoPass) ssaoPass.kernelRadius = settings.ssao.radius * 16;
      if ('minDistance' in ssaoPass) ssaoPass.minDistance = settings.ssao.bias;
      if ('maxDistance' in ssaoPass) ssaoPass.maxDistance = 0.1;
      if ('output' in ssaoPass) ssaoPass.output = SSAOPass.OUTPUT.Default;
    }

    // Film settings
    const filmPass = this.passes.get('film');
    if (filmPass && filmPass.uniforms) {
      if (filmPass.uniforms.nIntensity) filmPass.uniforms.nIntensity.value = settings.filmGrain.intensity;
      if (filmPass.uniforms.sIntensity) filmPass.uniforms.sIntensity.value = 0.025;
      if (filmPass.uniforms.sCount) filmPass.uniforms.sCount.value = 648;
      // Also try alternative uniform names used in different Three.js versions
      if (filmPass.uniforms.noiseIntensity) filmPass.uniforms.noiseIntensity.value = settings.filmGrain.intensity;
      if (filmPass.uniforms.scanlinesIntensity) filmPass.uniforms.scanlinesIntensity.value = 0.025;
      if (filmPass.uniforms.scanlinesCount) filmPass.uniforms.scanlinesCount.value = 648;
    }

    // Vignette settings
    const vignettePass = this.passes.get('vignette');
    if (vignettePass && vignettePass.uniforms) {
      if (vignettePass.uniforms.intensity) vignettePass.uniforms.intensity.value = settings.vignette.intensity;
      if (vignettePass.uniforms.smoothness) vignettePass.uniforms.smoothness.value = settings.vignette.smoothness;
    }

    // Tone mapping settings
    const tonePass = this.passes.get('toneMapping');
    if (tonePass) {
      if (tonePass.uniforms && tonePass.uniforms.exposure) tonePass.uniforms.exposure.value = settings.toneMapping.exposure;

      // Swap shader based on mode
      let shader = ACESFilmicToneMappingShader;
      if (settings.toneMapping.mode === 'reinhard') shader = ReinhardToneMappingShader;
      else if (settings.toneMapping.mode === 'cineon') shader = CineonToneMappingShader;

      tonePass.uniforms = { ...shader.uniforms };
      tonePass.fragmentShader = shader.fragmentShader;
      tonePass.vertexShader = shader.vertexShader;
      tonePass.needsSwap = true;
    }

    // Chromatic aberration
    const chromaPass = this.passes.get('chromaticAberration');
    if (chromaPass && chromaPass.uniforms && chromaPass.uniforms.distortion) {
      chromaPass.uniforms.distortion.value = settings.chromaticAberration.intensity;
    }

    // FXAA
    const fxaaPass = this.passes.get('fxaa');
    if (fxaaPass && fxaaPass.material && fxaaPass.material.uniforms && fxaaPass.material.uniforms.resolution) {
      fxaaPass.material.uniforms.resolution.value.set(
        1 / (this.size.width * this.pixelRatio),
        1 / (this.size.height * this.pixelRatio)
      );
    }

    this.reorderPasses();
  }

  setPassEnabled(name: string, enabled: boolean) {
    if (enabled && !this.enabledPasses.has(name)) {
      this.enabledPasses.add(name);
      // Add to composer if not already there
      const pass = this.passes.get(name);
      if (pass && !this.composer.passes.includes(pass)) {
        this.composer.addPass(pass);
      }
    } else if (!enabled && this.enabledPasses.has(name)) {
      this.enabledPasses.delete(name);
      // Remove from composer
      const pass = this.passes.get(name);
      if (pass && this.composer.passes.includes(pass)) {
        this.composer.removePass(pass);
      }
    }
    this.reorderPasses();
  }

  isPassEnabled(name: string): boolean {
    return this.enabledPasses.has(name);
  }

  getComposer(): EffectComposer {
    return this.composer;
  }

  getPass(name: string): any {
    return this.passes.get(name);
  }

  dispose() {
    this.composer.passes.forEach(pass => {
      if (pass.dispose) pass.dispose();
    });
    this.passes.clear();
    this.enabledPasses.clear();
  }
}

// ============================================================================
// CSM HELPER (Cascaded Shadow Maps)
// ============================================================================

export class CSMHelper {
  private csm: any = null;
  private camera: THREE.Camera;
  private light: THREE.DirectionalLight;
  private cascades: number;
  private maxFar: number;
  private fade: boolean;
  private initialized: boolean = false;

  constructor(
    light: THREE.DirectionalLight,
    camera: THREE.Camera,
    options: {
      cascades?: number;
      maxFar?: number;
      fade?: boolean;
      lightDirection?: THREE.Vector3;
    } = {}
  ) {
    this.light = light;
    this.camera = camera;
    this.cascades = options.cascades || 4;
    this.maxFar = options.maxFar || 120;
    this.fade = options.fade !== false;

    // Configure light shadow properties for CSM
    this.configureLightShadow();

    // Initialize CSM asynchronously
    this.initializeCSM();
  }

  private configureLightShadow() {
    // Set up light shadow properties for cascaded shadows
    this.light.shadow.mapSize.set(2048, 2048);
    this.light.shadow.camera.near = 1;
    this.light.shadow.camera.far = this.maxFar;
    this.light.shadow.bias = -0.0001;
    this.light.shadow.normalBias = 0.02;
    this.light.shadow.radius = 2;
  }

  private async initializeCSM() {
    try {
      // Dynamic import for CSM
      const { CSM } = await import('three/addons/csm/CSM.js');

      this.csm = new CSM({
        maxFar: this.maxFar,
        cascades: this.cascades,
        mode: 'practical',
        parent: this.light,
        camera: this.camera,
        lightDirection: new THREE.Vector3(-1, -1, -0.5).normalize(),
      });

      // Set fade after construction (not in constructor params)
      this.csm.fade = this.fade;

      // Configure cascade boundaries for better distribution
      if (this.csm && this.csm.cascadeFar) {
        // Custom cascade splits for better quality
        const lambda = 0.92; // Practical mode default
        const near = this.light.shadow.camera.near;
        const far = this.maxFar;
        this.csm.cascadeFar[0] = near + (far - near) * 0.03;
        this.csm.cascadeFar[1] = near + (far - near) * 0.1;
        this.csm.cascadeFar[2] = near + (far - near) * 0.3;
        this.csm.cascadeFar[3] = far;
      }

      this.initialized = true;
      console.log('[CSMHelper] CSM initialized successfully');
    } catch (error) {
      console.error('[CSMHelper] Failed to initialize CSM:', error);
    }
  }

  update() {
    if (this.csm && this.initialized) {
      this.csm.update();
    }
  }

  setCascades(count: number) {
    this.cascades = count;
    if (this.csm && this.initialized) {
      this.csm.cascades = count;
    }
  }

  setMaxFar(far: number) {
    this.maxFar = far;
    if (this.csm && this.initialized) {
      this.csm.maxFar = far;
    }
    // Also update light shadow far
    this.light.shadow.camera.far = far;
  }

  setFade(enabled: boolean) {
    this.fade = enabled;
    if (this.csm && this.initialized) {
      this.csm.fade = enabled;
    }
  }

  dispose() {
    if (this.csm) {
      this.csm.dispose();
      this.csm = null;
    }
    this.initialized = false;
  }
}

// ============================================================================
// ENVIRONMENT MAP GENERATOR (IBL)
// ============================================================================

export class EnvironmentMapGenerator {
  private pmremGenerator: THREE.PMREMGenerator;
  private renderTarget: THREE.WebGLCubeRenderTarget;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.renderTarget = new THREE.WebGLCubeRenderTarget(256, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
  }

  generateFromScene(scene: THREE.Scene, camera: THREE.Camera): THREE.Texture {
    // Render scene to cubemap
    const cubeCamera = new THREE.CubeCamera(0.1, 1000, this.renderTarget);
    cubeCamera.update(this.renderer, scene);

    // Generate PMREM
    const pmrem = this.pmremGenerator.fromCubemap(this.renderTarget.texture);

    return pmrem.texture;
  }

  generateFromEquirectangular(texture: THREE.Texture): {
    envMap: THREE.Texture;
    irradianceMap: THREE.Texture;
    brdfLUT: THREE.Texture;
  } {
    const pmrem = this.pmremGenerator.fromEquirectangular(texture);

    return {
      envMap: pmrem.texture,
      irradianceMap: pmrem.texture,
      brdfLUT: pmrem.texture, // Use texture as placeholder
    };
  }

  dispose() {
    this.pmremGenerator.dispose();
    this.renderTarget.dispose();
  }
}

// ============================================================================
// REFLECTION PROBE
// ============================================================================

export class ReflectionProbe {
  private probe: THREE.Group;
  private cubeCamera: THREE.CubeCamera;
  private renderTarget: THREE.WebGLCubeRenderTarget;
  private needsUpdate: boolean = true;
  private position: THREE.Vector3;

  constructor(
    position: THREE.Vector3,
    resolution: number = 128,
    near: number = 0.1,
    far: number = 1000
  ) {
    this.position = position.clone();

    this.renderTarget = new THREE.WebGLCubeRenderTarget(resolution, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });

    this.cubeCamera = new THREE.CubeCamera(near, far, this.renderTarget);
    this.probe = new THREE.Group();
    this.probe.position.copy(position);
    this.probe.add(this.cubeCamera);
  }

  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (!this.needsUpdate) return;

    // Hide probe objects during render
    this.probe.visible = false;
    this.cubeCamera.update(renderer, scene);
    this.probe.visible = true;

    this.needsUpdate = false;
  }

  getTexture(): THREE.Texture {
    return this.renderTarget.texture;
  }

  setNeedsUpdate() {
    this.needsUpdate = true;
  }

  getPosition(): THREE.Vector3 {
    return this.position.clone();
  }

  dispose() {
    this.renderTarget.dispose();
  }
}

// ============================================================================
// QUALITY PRESETS (imported from settings)
// ============================================================================

import { qualityPresets } from '../config/settings';

// ============================================================================
// FACTORY FUNCTION
// ============================================================================

export function createRenderPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  size: { width: number; height: number }
): RenderPipeline {
  console.log('[createRenderPipeline] Creating pipeline with size:', size);
  return new RenderPipeline(renderer, scene, camera, size);
}