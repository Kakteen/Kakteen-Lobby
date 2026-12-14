import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface VolumeShaderBenchmarkProps { onClose: () => void; }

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

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', precision: 'highp' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: {
        uResolution: { value: new THREE.Vector2(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio()) },
        uTime: { value: 0 },
        uSteps: { value: 192 },
      },
      depthTest: false, depthWrite: false,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(plane);
    const started = performance.now();
    let frameId = 0;
    let disposed = false;
    const render = (now: number) => {
      if (disposed) return;
      material.uniforms.uTime.value = (now - started) / 1000;
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(render);
    };
    const resize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      material.uniforms.uResolution.value.set(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio());
    };
    const keydown = (event: KeyboardEvent) => { if (event.code === 'Escape') closeRef.current(); };
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', keydown);
    frameId = requestAnimationFrame(render);
    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', keydown);
      plane.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[100] bg-black">
      <div ref={mountRef} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-5 top-5 rounded-xl border border-cyan-300/25 bg-slate-950/75 px-4 py-3 text-white shadow-2xl backdrop-blur-md">
        <div className="text-sm font-bold tracking-wide text-cyan-200">VOLUME SHADER BENCHMARK</div>
        <div className="mt-1 text-xs text-slate-300">Maximum quality · 192 ray steps · 4 density octaves · Full resolution</div>
        <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-slate-500">GPU stress test running</div>
      </div>
      <button type="button" onClick={onClose} className="absolute right-5 top-5 rounded-lg border border-white/20 bg-slate-950/80 px-4 py-2 text-sm font-semibold text-white shadow-xl transition hover:bg-slate-800">
        Exit benchmark · Esc
      </button>
    </div>
  );
}
