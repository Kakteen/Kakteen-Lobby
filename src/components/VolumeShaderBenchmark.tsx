import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface VolumeShaderBenchmarkProps {
  onClose: () => void;
}

type QualityPresetId = 'mobile' | 'balanced' | 'max';

interface QualityPreset {
  id: QualityPresetId;
  label: string;
  steps: number;
  dprCap: number;
}

const QUALITY_PRESETS: Record<QualityPresetId, QualityPreset> = {
  mobile: { id: 'mobile', label: 'Mobil (48)', steps: 48, dprCap: 1.0 },
  balanced: { id: 'balanced', label: 'Ausgewogen (96)', steps: 96, dprCap: 1.25 },
  max: { id: 'max', label: 'Max (192)', steps: 192, dprCap: 1.75 },
};

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fragmentShader = `
precision highp float;
varying vec2 vUv;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSteps;
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1.0,0.0,0.0)), f.x),
        mix(hash31(i + vec3(0.0,1.0,0.0)), hash31(i + vec3(1.0,1.0,0.0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0.0,0.0,1.0)), hash31(i + vec3(1.0,0.0,1.0)), f.x),
        mix(hash31(i + vec3(0.0,1.0,1.0)), hash31(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 4; octave++) {
    value += amplitude * noise3(p);
    p = p * 2.03 + vec3(7.1, 3.7, 5.9);
    amplitude *= 0.5;
  }
  return value;
}
vec3 palette(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (vec3(0.02, 0.32, 0.62) + t * vec3(1.0, 0.82, 0.68)));
}
void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  uv.x *= uResolution.x / uResolution.y;
  float time = uTime * 0.12;
  vec3 ro = vec3(0.0, 0.0, 4.2);
  vec3 rd = normalize(vec3(uv, -1.65));
  float angle = time * 0.55;
  ro.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * ro.xz;
  rd.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * rd.xz;
  vec3 accumulated = vec3(0.0);
  float transmittance = 1.0;
  float stepLength = 5.6 / uSteps;
  for (int i = 0; i < 192; i++) {
    if (float(i) >= uSteps || transmittance < 0.012) break;
    float t = (float(i) + 0.5) * stepLength;
    vec3 p = ro + rd * t;
    float shell = length(p) - 1.45;
    float swirl = sin(p.y * 3.2 + time * 2.0 + atan(p.z, p.x) * 2.4) * 0.12;
    float density = 0.62 - abs(shell + swirl) + (fbm(p * 2.7 + vec3(0.0, time, 0.0)) - 0.48) * 0.9;
    density = clamp(density * 2.1, 0.0, 1.0);
    float light = 0.55 + 0.45 * fbm(p * 4.0 + vec3(time * 0.4));
    vec3 tint = palette(length(p) * 0.42 + time * 0.35 + light * 0.12);
    float alpha = 1.0 - exp(-density * 0.085 * stepLength * 42.0);
    accumulated += transmittance * alpha * tint * (0.7 + light * 1.8);
    transmittance *= 1.0 - alpha;
  }
  vec2 starCell = floor(vUv * uResolution * 0.22);
  float stars = step(0.997, hash31(vec3(starCell, 4.0))) * 0.8;
  vec3 background = vec3(0.006, 0.009, 0.024) + stars;
  vec3 color = accumulated + transmittance * background;
  color = color / (color + vec3(0.75));
  color = pow(color, vec3(0.86));
  gl_FragColor = vec4(color, 1.0);
}
`;

export function VolumeShaderBenchmark({ onClose }: VolumeShaderBenchmarkProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const [preset, setPreset] = useState<QualityPresetId>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mobile =
        window.matchMedia('(pointer: coarse)').matches &&
        !window.matchMedia('(pointer: fine)').matches;
      if (mobile) return 'balanced';
    }
    return 'max';
  });
  const [paused, setPaused] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [metrics, setMetrics] = useState<{
    fps: number;
    frameMs: number;
    width: number;
    height: number;
  }>({ fps: 0, frameMs: 0, width: 0, height: 0 });

  const presetRef = useRef<QualityPresetId>(preset);
  presetRef.current = preset;
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;
  const applyQualityRef = useRef<((id: QualityPresetId) => void) | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      precision: 'highp',
    });

    const glCtx = renderer.getContext();
    const dbg = glCtx.getExtension('WEBGL_debug_renderer_info');
    const gpuName = dbg ? String(glCtx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|softpipe/i.test(gpuName);
    if (isSoftwareGl && presetRef.current === 'max') {
      presetRef.current = 'mobile';
      setPreset('mobile');
    }

    const activePreset = QUALITY_PRESETS[presetRef.current];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activePreset.dprCap));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uResolution: {
          value: new THREE.Vector2(
            Math.round(window.innerWidth * renderer.getPixelRatio()),
            Math.round(window.innerHeight * renderer.getPixelRatio())
          ),
        },
        uTime: { value: 0 },
        uSteps: { value: activePreset.steps },
      },
      depthTest: false,
      depthWrite: false,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(plane);

    const syncResolution = (id: QualityPresetId) => {
      const cfg = QUALITY_PRESETS[id];
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.dprCap);
      renderer.setPixelRatio(dpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      const pw = Math.round(window.innerWidth * dpr);
      const ph = Math.round(window.innerHeight * dpr);
      material.uniforms.uResolution.value.set(pw, ph);
      material.uniforms.uSteps.value = cfg.steps;
      setMetrics((prev) => ({ ...prev, width: pw, height: ph }));
    };

    applyQualityRef.current = syncResolution;
    syncResolution(presetRef.current);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let simTimeSec = 0;
    let lastNow = performance.now();
    let avgFrameMs = 16.6;
    let framesSinceSample = 0;
    let sampleWindowStart = lastNow;
    let frameId = 0;
    let disposed = false;

    const render = (now: number) => {
      if (disposed) return;
      const dtMs = Math.max(0.1, Math.min(250, now - lastNow));
      lastNow = now;

      if (!pausedRef.current && !glCtx.isContextLost()) {
        simTimeSec += dtMs / 1000;
        material.uniforms.uTime.value = simTimeSec;
        renderer.render(scene, camera);

        avgFrameMs = avgFrameMs * 0.85 + dtMs * 0.15;
        framesSinceSample += 1;

        if (now - sampleWindowStart >= 250) {
          const spanSec = (now - sampleWindowStart) / 1000;
          const fps = Math.round(framesSinceSample / Math.max(0.05, spanSec));
          const dpr = renderer.getPixelRatio();
          setMetrics({
            fps,
            frameMs: Number(avgFrameMs.toFixed(1)),
            width: Math.round(window.innerWidth * dpr),
            height: Math.round(window.innerHeight * dpr),
          });
          framesSinceSample = 0;
          sampleWindowStart = now;
        }
      }

      frameId = requestAnimationFrame(render);
    };

    const resize = () => {
      syncResolution(presetRef.current);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        closeRef.current();
      } else if (event.code === 'Space') {
        event.preventDefault();
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', keydown);
    frameId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      applyQualityRef.current = null;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', keydown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      plane.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const handleSelectPreset = (id: QualityPresetId) => {
    setPreset(id);
    applyQualityRef.current?.(id);
  };

  const activeCfg = QUALITY_PRESETS[preset];

  return (
    <div className="fixed inset-0 z-[100] bg-black">
      <div ref={mountRef} className="absolute inset-0" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/95 p-6 text-center text-white">
          <div className="max-w-sm rounded-xl border border-rose-400/40 bg-slate-900 p-5 shadow-2xl">
            <h2 className="text-base font-bold text-rose-300">WebGL-Kontext unterbrochen</h2>
            <p className="mt-2 text-xs text-slate-300">
              Der Grafiktreiber hat das Rendering kurz pausiert. Wähle „Mobil (48)“ oder kehre zurück ins Atrium.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400"
            >
              Zurück ins Atrium
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-auto absolute left-4 top-4 max-w-[min(360px,calc(100vw-2rem))] rounded-xl border border-cyan-300/25 bg-[#090F1D]/92 px-4 py-3 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-bold tracking-wider text-cyan-200 uppercase">
            GPU-Volumetrie-Benchmark
          </span>
          <span className="font-mono text-sm font-bold tabular-nums text-emerald-300">
            {paused ? 'PAUSIERT' : `${metrics.fps} FPS`}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-300">
          <span>{metrics.frameMs.toFixed(1)} ms/Frame</span>
          <span aria-hidden="true">·</span>
          <span>
            {metrics.width}×{metrics.height}
          </span>
          <span aria-hidden="true">·</span>
          <span>{activeCfg.steps} Ray-Steps</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(Object.keys(QUALITY_PRESETS) as QualityPresetId[]).map((id) => {
            const cfg = QUALITY_PRESETS[id];
            const selected = preset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectPreset(id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-cyan-300/70 bg-cyan-500/25 text-cyan-100'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {cfg.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            className="rounded-md border border-amber-300/35 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
          >
            {paused ? 'Weiter' : 'Pause'}
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 rounded-lg border border-white/20 bg-[#090F1D]/92 px-4 py-2 text-sm font-semibold text-white shadow-xl transition hover:bg-slate-800"
      >
        Beenden · Esc
      </button>
    </div>
  );
}
