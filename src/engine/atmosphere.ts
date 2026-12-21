import * as THREE from 'three';
import { useSettingsStore, type GraphicsSettings } from '../config/settings';

// ============================================================================
// VOLUMETRIC FOG
// ============================================================================

export interface VolumetricFogOptions {
  density: number;
  heightFalloff: number;
  color: THREE.ColorRepresentation;
  maxHeight: number;
  noiseScale: number;
  noiseSpeed: number;
  enabled: boolean;
}

const defaultFogOptions: VolumetricFogOptions = {
  density: 0.1,
  heightFalloff: 0.5,
  color: 0xc4d0de,
  maxHeight: 50,
  noiseScale: 0.5,
  noiseSpeed: 0.02,
  enabled: true,
};

export class VolumetricFog {
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private renderer: THREE.WebGLRenderer;
  private mesh: THREE.Mesh | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private options: VolumetricFogOptions;
  private time: number = 0;
  private settings: GraphicsSettings;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    options: Partial<VolumetricFogOptions> = {}
  ) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.options = { ...defaultFogOptions, ...options };
    this.settings = useSettingsStore.getState().graphics;
    this.createFogMesh();
  }

  private createFogMesh() {
    // Create a large box that encompasses the camera frustum
    const geometry = new THREE.BoxGeometry(200, 100, 200);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uDensity: { value: this.options.density },
        uHeightFalloff: { value: this.options.heightFalloff },
        uColor: { value: new THREE.Color(this.options.color) },
        uMaxHeight: { value: this.options.maxHeight },
        uNoiseScale: { value: this.options.noiseScale },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uCameraDir: { value: new THREE.Vector3() },
        uProjectionMatrix: { value: new THREE.Matrix4() },
        uViewMatrix: { value: new THREE.Matrix4() },
        uInverseProjectionMatrix: { value: new THREE.Matrix4() },
        uInverseViewMatrix: { value: new THREE.Matrix4() },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec3 vViewPosition;
        
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPos.xyz;
          vViewPosition = (viewMatrix * worldPos).xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uDensity;
        uniform float uHeightFalloff;
        uniform vec3 uColor;
        uniform float uMaxHeight;
        uniform float uNoiseScale;
        uniform float uTime;
        uniform vec3 uCameraPos;
        uniform mat4 uProjectionMatrix;
        uniform mat4 uViewMatrix;
        uniform mat4 uInverseProjectionMatrix;
        uniform mat4 uInverseViewMatrix;
        
        varying vec3 vWorldPosition;
        varying vec3 vViewPosition;
        
        // Simple 3D noise
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        
        float noise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          
          return mix(
            mix(
              mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x),
              f.y
            ),
            mix(
              mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x),
              f.y
            ),
            f.z
          );
        }
        
        float fbm(vec3 p) {
          float value = 0.0;
          float amplitude = 0.5;
          for (int i = 0; i < 4; i++) {
            value += amplitude * noise(p);
            p *= 2.0;
            amplitude *= 0.5;
          }
          return value;
        }
        
        // Ray marching
        void main() {
          vec3 rayDir = normalize(vWorldPosition - uCameraPos);
          vec3 rayOrigin = uCameraPos;
          
          // Calculate intersection with fog volume
          float tMin = 0.0;
          float tMax = 100.0;
          
          // Simple box intersection
          vec3 boxMin = vec3(-100.0, 0.0, -100.0);
          vec3 boxMax = vec3(100.0, 100.0, 100.0);
          
          vec3 invDir = 1.0 / rayDir;
          vec3 t1 = (boxMin - rayOrigin) * invDir;
          vec3 t2 = (boxMax - rayOrigin) * invDir;
          vec3 tMinVec = min(t1, t2);
          vec3 tMaxVec = max(t1, t2);
          
          float tNear = max(max(tMinVec.x, tMinVec.y), tMinVec.z);
          float tFar = min(min(tMaxVec.x, tMaxVec.y), tMaxVec.z);
          
          if (tNear > tFar || tFar < 0.0) {
            discard;
          }
          
          tNear = max(tNear, 0.0);
          
          // Ray march
          const int MAX_STEPS = 32;
          float stepSize = (tFar - tNear) / float(MAX_STEPS);
          float density = 0.0;
          
          for (int i = 0; i < MAX_STEPS; i++) {
            float t = tNear + float(i) * stepSize;
            vec3 pos = rayOrigin + rayDir * t;
            
            // Height falloff
            float heightFactor = 1.0 - smoothstep(0.0, uMaxHeight, pos.y);
            heightFactor = pow(heightFactor, uHeightFalloff);
            
            // Noise for variation
            float noiseVal = fbm(pos * uNoiseScale + vec3(uTime * 0.01, 0.0, uTime * 0.005));
            noiseVal = noiseVal * 0.5 + 0.5;
            
            density += uDensity * heightFactor * noiseVal * stepSize;
            
            if (density > 1.0) break;
          }
          
          density = clamp(density, 0.0, 1.0);
          
          // Apply fog color
          vec3 fogColor = uColor * density;
          
          // Output
          gl_FragColor = vec4(fogColor, density);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  update(deltaTime: number, camera: THREE.Camera) {
    if (!this.options.enabled || !this.material || !this.mesh) return;

    this.time += deltaTime;

    // Update material uniforms
    this.material.uniforms.uTime.value = this.time * 1000;
    this.material.uniforms.uCameraPos.value.copy(camera.position);
    this.material.uniforms.uProjectionMatrix.value.copy(camera.projectionMatrix);
    this.material.uniforms.uViewMatrix.value.copy(camera.matrixWorldInverse);
    this.material.uniforms.uInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
    this.material.uniforms.uInverseViewMatrix.value.copy(camera.matrixWorld);

    // Keep fog mesh centered on camera
    this.mesh.position.copy(camera.position);
    this.mesh.position.y = this.options.maxHeight * 0.5;
  }

  setOptions(options: Partial<VolumetricFogOptions>) {
    this.options = { ...this.options, ...options };
    if (this.material) {
      if (options.density !== undefined) this.material.uniforms.uDensity.value = options.density;
      if (options.heightFalloff !== undefined) this.material.uniforms.uHeightFalloff.value = options.heightFalloff;
      if (options.color !== undefined) this.material.uniforms.uColor.value.set(options.color);
      if (options.maxHeight !== undefined) this.material.uniforms.uMaxHeight.value = options.maxHeight;
      if (options.noiseScale !== undefined) this.material.uniforms.uNoiseScale.value = options.noiseScale;
      if (options.enabled !== undefined) {
        this.options.enabled = options.enabled;
        if (this.mesh) this.mesh.visible = options.enabled;
      }
    }
  }

  setEnabled(enabled: boolean) {
    this.options.enabled = enabled;
    if (this.mesh) this.mesh.visible = enabled;
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      if (this.material) this.material.dispose();
      this.mesh = null;
      this.material = null;
    }
  }
}

// ============================================================================
// GOD RAYS (VOLUMETRIC LIGHT SCATTERING)
// ============================================================================

export interface GodRaysOptions {
  intensity: number;
  decay: number;
  weight: number;
  density: number;
  exposure: number;
  samples: number;
  lightPosition: THREE.Vector3;
  color: THREE.ColorRepresentation;
  enabled: boolean;
}

const defaultGodRaysOptions: GodRaysOptions = {
  intensity: 0.5,
  decay: 0.95,
  weight: 0.4,
  density: 0.85,
  exposure: 0.6,
  samples: 50,
  lightPosition: new THREE.Vector3(-10, 32, 12),
  color: 0xfff1dc,
  enabled: true,
};

export class GodRays {
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private renderer: THREE.WebGLRenderer;
  private material: THREE.ShaderMaterial | null = null;
  private quad: THREE.Mesh | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private options: GodRaysOptions;
  private lightMesh: THREE.Mesh | null = null;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    options: Partial<GodRaysOptions> = {}
  ) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.options = { ...defaultGodRaysOptions, ...options };
    this.createGodRays();
  }

  private createGodRays() {
    // Create render target for the light mask
    this.renderTarget = new THREE.WebGLRenderTarget(
      window.innerWidth,
      window.innerHeight,
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
      }
    );

    // Light mask material (renders only the light source)
    const lightMaskMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uLightPosition: { value: this.options.lightPosition },
        uColor: { value: new THREE.Color(this.options.color) },
        uCameraNear: { value: 0.1 },
        uCameraFar: { value: 420 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPosition;
        
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uLightPosition;
        uniform vec3 uColor;
        uniform float uCameraNear;
        uniform float uCameraFar;
        
        varying vec2 vUv;
        varying vec3 vWorldPosition;
        
        void main() {
          float dist = distance(vWorldPosition, uLightPosition);
          float size = 1.0 / (dist * 0.1 + 0.1);
          gl_FragColor = vec4(uColor, size);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // God rays post-processing material
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        uIntensity: { value: this.options.intensity },
        uDecay: { value: this.options.decay },
        uWeight: { value: this.options.weight },
        uDensity: { value: this.options.density },
        uExposure: { value: this.options.exposure },
        uSamples: { value: this.options.samples },
        uLightPositionScreen: { value: new THREE.Vector2() },
        uCameraPos: { value: new THREE.Vector3() },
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
        uniform float uIntensity;
        uniform float uDecay;
        uniform float uWeight;
        uniform float uDensity;
        uniform float uExposure;
        uniform float uSamples;
        uniform vec2 uLightPositionScreen;
        
        varying vec2 vUv;
        
        void main() {
          vec2 delta = vUv - uLightPositionScreen;
          delta *= 1.0 / uSamples;
          
          vec3 color = vec3(0.0);
          float illuminationDecay = 1.0;
          
          for (int i = 0; i < 100; i++) {
            if (i >= int(uSamples)) break;
            
            vec2 sampleUv = vUv - delta * float(i);
            vec4 sampleColor = texture2D(tDiffuse, sampleUv);
            
            sampleColor.rgb *= illuminationDecay * uWeight;
            color += sampleColor.rgb;
            
            illuminationDecay *= uDecay;
          }
          
          color *= uIntensity;
          color = pow(color, vec3(1.0 / uExposure));
          
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    // Full-screen quad
    const geometry = new THREE.PlaneGeometry(2, 2);
    this.quad = new THREE.Mesh(geometry, this.material);
    this.quad.frustumCulled = false;

    // Light source visualization (billboard)
    const lightGeometry = new THREE.SphereGeometry(2, 16, 16);
    this.lightMesh = new THREE.Mesh(lightGeometry, lightMaskMaterial);
    this.lightMesh.position.copy(this.options.lightPosition);
    this.lightMesh.frustumCulled = false;
  }

  update(deltaTime: number, camera: THREE.Camera, mainScene: THREE.Scene) {
    if (!this.options.enabled || !this.material || !this.quad || !this.renderTarget) return;

    // Project light position to screen space
    const lightPos = this.options.lightPosition.clone();
    lightPos.project(camera);
    
    // Convert to UV coordinates (0-1)
    const screenPos = new THREE.Vector2(
      (lightPos.x + 1) * 0.5,
      (-lightPos.y + 1) * 0.5
    );

    this.material.uniforms.uLightPositionScreen.value.copy(screenPos);
    this.material.uniforms.uCameraPos.value.copy(camera.position);

    // Render light mask to render target
    if (this.lightMesh) {
      this.lightMesh.position.copy(this.options.lightPosition);
      
      // Temporarily add light mesh to scene for mask render
      const lightScene = new THREE.Scene();
      lightScene.add(this.lightMesh);
      
      this.renderer.setRenderTarget(this.renderTarget);
      this.renderer.clear();
      this.renderer.render(lightScene, camera);
      this.renderer.setRenderTarget(null);
    }
  }

  render(camera: THREE.Camera) {
    if (!this.options.enabled || !this.quad || !this.material) return;

    this.renderer.render(this.quad, camera);
  }

  setOptions(options: Partial<GodRaysOptions>) {
    this.options = { ...this.options, ...options };
    if (this.material) {
      if (options.intensity !== undefined) this.material.uniforms.uIntensity.value = options.intensity;
      if (options.decay !== undefined) this.material.uniforms.uDecay.value = options.decay;
      if (options.weight !== undefined) this.material.uniforms.uWeight.value = options.weight;
      if (options.density !== undefined) this.material.uniforms.uDensity.value = options.density;
      if (options.exposure !== undefined) this.material.uniforms.uExposure.value = options.exposure;
      if (options.samples !== undefined) this.material.uniforms.uSamples.value = options.samples;
      if (options.color !== undefined) {
        this.options.color = options.color;
        // Update light mesh material color if exists
      }
    }
    if (options.lightPosition !== undefined) {
      this.options.lightPosition = options.lightPosition;
    }
  }

  setEnabled(enabled: boolean) {
    this.options.enabled = enabled;
  }

  setSize(width: number, height: number) {
    if (this.renderTarget) {
      this.renderTarget.setSize(width, height);
    }
  }

  dispose() {
    if (this.quad) {
      this.quad.geometry.dispose();
      if (this.material) this.material.dispose();
      this.quad = null;
      this.material = null;
    }
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    if (this.lightMesh) {
      this.lightMesh.geometry.dispose();
      if (this.lightMesh.material) {
        if (Array.isArray(this.lightMesh.material)) {
          this.lightMesh.material.forEach(m => m.dispose());
        } else {
          this.lightMesh.material.dispose();
        }
      }
      this.lightMesh = null;
    }
  }
}

// ============================================================================
// PARTICLE SYSTEM
// ============================================================================

export interface ParticleSystemOptions {
  maxCount: number;
  quality: 'low' | 'medium' | 'high';
  enabled: boolean;
  particleTypes: ParticleType[];
}

export interface ParticleType {
  id: string;
  name: string;
  texture?: THREE.Texture;
  color: THREE.ColorRepresentation;
  size: number;
  sizeVariation: number;
  lifetime: number;
  lifetimeVariation: number;
  speed: number;
  speedVariation: number;
  gravity: number;
  turbulence: number;
  spawnRate: number; // particles per second
  spawnArea: THREE.Box3;
  blendMode: THREE.Blending;
  transparent: boolean;
}

const defaultParticleOptions: ParticleSystemOptions = {
  maxCount: 10000,
  quality: 'high',
  enabled: true,
  particleTypes: [
    {
      id: 'ambient',
      name: 'Ambient Dust',
      color: 0xffffff,
      size: 0.05,
      sizeVariation: 0.02,
      lifetime: 30,
      lifetimeVariation: 10,
      speed: 0.1,
      speedVariation: 0.05,
      gravity: -0.001,
      turbulence: 0.02,
      spawnRate: 50,
      spawnArea: new THREE.Box3(new THREE.Vector3(-50, 0, -50), new THREE.Vector3(50, 30, 50)),
      blendMode: THREE.NormalBlending,
      transparent: true,
    },
    {
      id: 'sparkle',
      name: 'Magic Sparkles',
      color: 0xfde047,
      size: 0.08,
      sizeVariation: 0.03,
      lifetime: 3,
      lifetimeVariation: 1,
      speed: 0.5,
      speedVariation: 0.3,
      gravity: 0.0,
      turbulence: 0.1,
      spawnRate: 20,
      spawnArea: new THREE.Box3(new THREE.Vector3(-20, 2, -20), new THREE.Vector3(20, 10, 20)),
      blendMode: THREE.AdditiveBlending,
      transparent: true,
    },
  ],
};

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  size: number;
  lifetime: number;
  maxLifetime: number;
  type: ParticleType;
  active: boolean;
}

export class ParticleSystem {
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private renderer: THREE.WebGLRenderer;
  private particles: Particle[] = [];
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private points: THREE.Points | null = null;
  private options: ParticleSystemOptions;
  private spawnTimers: Map<string, number> = new Map();
  private settings: GraphicsSettings;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    options: Partial<ParticleSystemOptions> = {}
  ) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.options = { ...defaultParticleOptions, ...options };
    this.settings = useSettingsStore.getState().graphics;
    this.initialize();
  }

  private initialize() {
    // Create particle geometry
    this.geometry = new THREE.BufferGeometry();
    const maxCount = Math.min(this.options.maxCount, this.getMaxCountForQuality());
    
    const positions = new Float32Array(maxCount * 3);
    const colors = new Float32Array(maxCount * 3);
    const sizes = new Float32Array(maxCount);
    const lifetimes = new Float32Array(maxCount);
    const maxLifetimes = new Float32Array(maxCount);
    const active = new Float32Array(maxCount);

    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('lifetime', new THREE.BufferAttribute(lifetimes, 1));
    this.geometry.setAttribute('maxLifetime', new THREE.BufferAttribute(maxLifetimes, 1));
    this.geometry.setAttribute('active', new THREE.BufferAttribute(active, 1));

    // Create material
    this.material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    // Initialize particles array
    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        color: new THREE.Color(),
        size: 0,
        lifetime: 0,
        maxLifetime: 0,
        type: this.options.particleTypes[0],
        active: false,
      });
    }
  }

  private getMaxCountForQuality(): number {
    const maxCount = this.options.maxCount;
    switch (this.options.quality) {
      case 'low': return Math.min(maxCount, 1000);
      case 'medium': return Math.min(maxCount, 5000);
      case 'high': return maxCount;
    }
  }

  update(deltaTime: number) {
    if (!this.options.enabled || !this.geometry || !this.points) return;

    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = this.geometry.getAttribute('color') as THREE.BufferAttribute;
    const sizes = this.geometry.getAttribute('size') as THREE.BufferAttribute;
    const lifetimes = this.geometry.getAttribute('lifetime') as THREE.BufferAttribute;
    const maxLifetimes = this.geometry.getAttribute('maxLifetime') as THREE.BufferAttribute;
    const active = this.geometry.getAttribute('active') as THREE.BufferAttribute;

    // Spawn new particles
    this.spawnParticles(deltaTime);

    // Update existing particles
    for (let i = 0; i < this.particles.length; i++) {
      const particle = this.particles[i];
      
      if (!particle.active) continue;

      particle.lifetime -= deltaTime;
      
      if (particle.lifetime <= 0) {
        particle.active = false;
        active.setX(i, 0);
        continue;
      }

      // Update position
      particle.position.addScaledVector(particle.velocity, deltaTime);
      
      // Apply gravity
      particle.velocity.y += particle.type.gravity * deltaTime;
      
      // Apply turbulence
      const turbulence = particle.type.turbulence;
      if (turbulence > 0) {
        particle.velocity.x += (Math.random() - 0.5) * turbulence * deltaTime;
        particle.velocity.z += (Math.random() - 0.5) * turbulence * deltaTime;
      }

      // Fade out based on lifetime
      const lifeRatio = particle.lifetime / particle.maxLifetime;
      const currentSize = particle.size * lifeRatio;

      // Update buffer attributes
      positions.setXYZ(i, particle.position.x, particle.position.y, particle.position.z);
      colors.setXYZ(i, particle.color.r, particle.color.g, particle.color.b);
      sizes.setX(i, currentSize);
      lifetimes.setX(i, particle.lifetime);
      active.setX(i, 1);
    }

    // Mark attributes as needing update
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    sizes.needsUpdate = true;
    lifetimes.needsUpdate = true;
    active.needsUpdate = true;
  }

  private spawnParticles(deltaTime: number) {
    for (const type of this.options.particleTypes) {
      let timer = this.spawnTimers.get(type.id) || 0;
      timer += deltaTime;
      
      const spawnInterval = 1 / type.spawnRate;
      
      while (timer >= spawnInterval) {
        this.spawnParticle(type);
        timer -= spawnInterval;
      }
      
      this.spawnTimers.set(type.id, timer);
    }
  }

  private spawnParticle(type: ParticleType) {
    // Find inactive particle
    const index = this.particles.findIndex(p => !p.active);
    if (index === -1) return; // Pool full

    const particle = this.particles[index];
    
    // Random position within spawn area
    const area = type.spawnArea;
    particle.position.set(
      THREE.MathUtils.lerp(area.min.x, area.max.x, Math.random()),
      THREE.MathUtils.lerp(area.min.y, area.max.y, Math.random()),
      THREE.MathUtils.lerp(area.min.z, area.max.z, Math.random())
    );

    // Random velocity
    const angle = Math.random() * Math.PI * 2;
    const speed = type.speed + (Math.random() - 0.5) * type.speedVariation * 2;
    particle.velocity.set(
      Math.cos(angle) * speed,
      (Math.random() - 0.5) * speed,
      Math.sin(angle) * speed
    );

    // Color
    particle.color.set(type.color);
    
    // Size
    particle.size = type.size + (Math.random() - 0.5) * type.sizeVariation * 2;
    
    // Lifetime
    particle.maxLifetime = type.lifetime + (Math.random() - 0.5) * type.lifetimeVariation * 2;
    particle.lifetime = particle.maxLifetime;
    
    particle.type = type;
    particle.active = true;
  }

  setOptions(options: Partial<ParticleSystemOptions>) {
    this.options = { ...this.options, ...options };
  }

  setEnabled(enabled: boolean) {
    this.options.enabled = enabled;
    if (this.points) this.points.visible = enabled;
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.options.quality = quality;
    // Would need to rebuild geometry for count change
  }

  addParticleType(type: ParticleType) {
    this.options.particleTypes.push(type);
  }

  removeParticleType(id: string) {
    this.options.particleTypes = this.options.particleTypes.filter(t => t.id !== id);
  }

  dispose() {
    if (this.points) {
      this.scene.remove(this.points);
      if (this.geometry) this.geometry.dispose();
      if (this.material) this.material.dispose();
      this.points = null;
      this.geometry = null;
      this.material = null;
    }
    this.particles = [];
    this.spawnTimers.clear();
  }
}

// ============================================================================
// ATMOSPHERE MANAGER (Combines all effects)
// ============================================================================

export class AtmosphereManager {
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private renderer: THREE.WebGLRenderer;
  private volumetricFog: VolumetricFog | null = null;
  private godRays: GodRays | null = null;
  private particleSystem: ParticleSystem | null = null;
  private settings: GraphicsSettings;
  private enabled: boolean = true;

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    options: {
      fog?: Partial<VolumetricFogOptions>;
      godRays?: Partial<GodRaysOptions>;
      particles?: Partial<ParticleSystemOptions>;
    } = {}
  ) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.settings = useSettingsStore.getState().graphics;
    this.initialize(options);
  }

  private initialize(options: {
    fog?: Partial<VolumetricFogOptions>;
    godRays?: Partial<GodRaysOptions>;
    particles?: Partial<ParticleSystemOptions>;
  }) {
    // Initialize based on quality settings
    if (this.settings.volumetricFog.enabled) {
      this.volumetricFog = new VolumetricFog(this.scene, this.camera, this.renderer, options.fog);
    }

    if (this.settings.godRays.enabled) {
      this.godRays = new GodRays(this.scene, this.camera, this.renderer, options.godRays);
    }

    if (this.settings.particles.enabled) {
      this.particleSystem = new ParticleSystem(this.scene, this.camera, this.renderer, options.particles);
    }
  }

  update(deltaTime: number, camera: THREE.Camera) {
    if (!this.enabled) return;

    this.volumetricFog?.update(deltaTime, camera);
    this.godRays?.update(deltaTime, camera, this.scene);
    this.particleSystem?.update(deltaTime);
  }

  renderGodRays(camera: THREE.Camera) {
    if (!this.enabled) return;
    // NOTE: Direct rendering disabled - GodRays should be integrated into EffectComposer chain
    // The previous implementation rendered directly to canvas after composer.render(),
    // which would overwrite the composited result with an opaque fullscreen quad.
    // 
    // To properly integrate GodRays:
    // 1. Create a shader pass that renders the light mask to a texture
    // 2. Sample that texture with ray marching in the fragment shader
    // 3. Add this pass BEFORE the OutputPass in the EffectComposer chain
    // 4. The OutputPass will then composite everything including GodRays
    // 
    // For now, this is a no-op. TODO: Implement proper integration
    // this.godRays?.render(camera);
    }

  setSettings(settings: GraphicsSettings) {
    this.settings = settings;
    
    // Reinitialize based on new settings
    if (settings.volumetricFog.enabled && !this.volumetricFog) {
      this.volumetricFog = new VolumetricFog(this.scene, this.camera, this.renderer);
    } else if (!settings.volumetricFog.enabled && this.volumetricFog) {
      this.volumetricFog.dispose();
      this.volumetricFog = null;
    }

    if (settings.godRays.enabled && !this.godRays) {
      this.godRays = new GodRays(this.scene, this.camera, this.renderer);
    } else if (!settings.godRays.enabled && this.godRays) {
      this.godRays.dispose();
      this.godRays = null;
    }

    if (settings.particles.enabled && !this.particleSystem) {
      this.particleSystem = new ParticleSystem(this.scene, this.camera, this.renderer);
    } else if (!settings.particles.enabled && this.particleSystem) {
      this.particleSystem.dispose();
      this.particleSystem = null;
    }

    // Update existing effects
    if (this.volumetricFog) {
      this.volumetricFog.setOptions(settings.volumetricFog);
    }
    if (this.godRays) {
      this.godRays.setOptions(settings.godRays);
    }
    if (this.particleSystem) {
      this.particleSystem.setOptions(settings.particles);
      this.particleSystem.setQuality(settings.particles.quality);
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.volumetricFog?.setEnabled(enabled);
    this.godRays?.setEnabled(enabled);
    this.particleSystem?.setEnabled(enabled);
  }

  setSize(width: number, height: number) {
    this.godRays?.setSize(width, height);
  }

  dispose() {
    this.volumetricFog?.dispose();
    this.godRays?.dispose();
    this.particleSystem?.dispose();
    this.volumetricFog = null;
    this.godRays = null;
    this.particleSystem = null;
  }

  getVolumetricFog(): VolumetricFog | null {
    return this.volumetricFog;
  }

  getGodRays(): GodRays | null {
    return this.godRays;
  }

  getParticleSystem(): ParticleSystem | null {
    return this.particleSystem;
  }
}