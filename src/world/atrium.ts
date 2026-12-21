import * as THREE from 'three';
import { buildAtriumExterior } from './exterior';
import type { WorldLayout } from './layout';
import type { TextureLibrary } from './textures';

export interface AtriumUpdateContext {
  update: (elapsed: number) => void;
  updateLeaderboard: (highscore: number, bestTimeMs: number | null, clears: number) => void;
}

function addContactShadow(
  parent: THREE.Object3D,
  textures: TextureLibrary,
  radius: number,
  opacity = 0.42,
  y = 0.018
) {
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = y;
  parent.add(plane);
}

/** Creates an extruded classical arch spandrel block spanning width `spanW`, height `totalH`, arch opening `archW` and crown `archH`. */
function createArchWallGeometry(
  spanW: number,
  totalH: number,
  depth: number,
  archW: number,
  archSpringY: number
): THREE.ExtrudeGeometry {
  const halfSpan = spanW / 2;
  const halfArch = archW / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpan, 0);
  shape.lineTo(-halfArch, 0);
  shape.lineTo(-halfArch, archSpringY);
  shape.absarc(0, archSpringY, halfArch, Math.PI, 0, true);
  shape.lineTo(halfArch, 0);
  shape.lineTo(halfSpan, 0);
  shape.lineTo(halfSpan, totalH);
  shape.lineTo(-halfSpan, totalH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Builds a glowing classical pedestal globe lamp (newel post light) with carved collar & brass finial. */
function buildGlobePedestalLamp(
  marbleMat: THREE.Material,
  brassMat: THREE.Material,
  globeMat: THREE.Material
): THREE.Group {
  const lamp = new THREE.Group();

  const subPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.78), marbleMat);
  subPlinth.position.y = 0.07;
  lamp.add(subPlinth);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.64), marbleMat);
  plinth.position.y = 0.23;
  lamp.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.31, 0.68, 14), marbleMat);
  shaft.position.y = 0.66;
  lamp.add(shaft);

  const torusRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 16), marbleMat);
  torusRing.rotation.x = Math.PI / 2;
  torusRing.position.y = 0.96;
  lamp.add(torusRing);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), marbleMat);
  cap.position.y = 1.06;
  lamp.add(cap);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 12), brassMat);
  collar.position.y = 1.18;
  lamp.add(collar);

  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), globeMat);
  globe.position.y = 1.5;
  lamp.add(globe);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), brassMat);
  finial.position.y = 1.86;
  lamp.add(finial);

  return lamp;
}

/** Builds a classical Corinthian marble column with plinth and capital. */
function buildCorinthianColumn(
  height: number,
  radius: number,
  shaftMat: THREE.Material,
  trimMat: THREE.Material
): THREE.Group {
  const col = new THREE.Group();

  const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.8, 0.32, radius * 2.8), trimMat);
  base.position.y = 0.16;
  col.add(base);

  const torus = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.3, 0.16, 14), trimMat);
  torus.position.y = 0.4;
  col.add(torus);

  const shaftH = height - 0.92;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, shaftH, 16), shaftMat);
  shaft.position.y = 0.48 + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  col.add(shaft);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.45, radius * 0.92, 0.32, 12), trimMat);
  cap.position.y = height - 0.28;
  col.add(cap);

  const abacus = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.9, 0.12, radius * 2.9), trimMat);
  abacus.position.y = height - 0.06;
  col.add(abacus);

  return col;
}

/** Builds a marble balustrade segment (`length` along X) with top rail, base rail, and turned balusters. */
function buildBalustradeSegment(
  length: number,
  marbleMat: THREE.Material,
  height = 0.98
): THREE.Group {
  const group = new THREE.Group();

  const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.32), marbleMat);
  bottomRail.position.y = 0.08;
  group.add(bottomRail);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.36), marbleMat);
  topRail.position.y = height - 0.08;
  group.add(topRail);

  const count = Math.max(2, Math.floor(length / 0.48));
  const spacing = length / count;
  const balusterGeo = new THREE.CylinderGeometry(0.065, 0.085, height - 0.32, 8);
  const instanced = new THREE.InstancedMesh(balusterGeo, marbleMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    dummy.position.set(-length / 2 + spacing * (i + 0.5), height / 2, 0);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);
  }
  instanced.computeBoundingSphere();
  group.add(instanced);

  return group;
}

/** Builds the monumental seated marble Justice statue inside the North focal niche. */
function buildJusticeStatueMonument(
  textures: TextureLibrary,
  marbleMat: THREE.Material,
  stoneMat: THREE.Material,
  roseMarbleMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const monument = new THREE.Group();

  // 1. Stepped Marble Pedestal
  const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.4, 2.5), stoneMat);
  basePlinth.position.y = 0.2;
  monument.add(basePlinth);

  const dado = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.05, 1.95), marbleMat);
  dado.position.y = 0.92;
  monument.add(dado);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.2, 2.2), stoneMat);
  cornice.position.y = 1.54;
  monument.add(cornice);

  // 2. Seated Marble Statue (composite 11-part sculpture facing +Z)
  const statue = new THREE.Group();
  statue.position.set(0, 1.64, 0.08);

  const whiteStatueMat = new THREE.MeshStandardMaterial({
    color: 0xddd6ca,
    roughness: 0.44,
    metalness: 0.04,
  });

  // Carved marble throne & backrest
  const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.72, 1.15), whiteStatueMat);
  throneSeat.position.set(0, 0.36, -0.05);
  statue.add(throneSeat);

  const throneBack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.85, 0.26), whiteStatueMat);
  throneBack.position.set(0, 1.15, -0.52);
  statue.add(throneBack);

  // Flowing lower robe & seated knees
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.68, 0.85, 12), whiteStatueMat);
  skirt.position.set(0, 0.44, 0.26);
  statue.add(skirt);

  const lap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.76), whiteStatueMat);
  lap.position.set(0, 0.82, 0.22);
  statue.add(lap);

  // Torso & classical mantle drape
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.92, 12), whiteStatueMat);
  torso.position.set(0, 1.38, 0.02);
  statue.add(torso);

  const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.46), whiteStatueMat);
  mantle.position.set(0, 1.72, -0.02);
  statue.add(mantle);

  // Serene head & crown/laurel circlet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), whiteStatueMat);
  head.position.set(0, 2.08, 0.04);
  statue.add(head);

  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 16), goldMat);
  crown.rotation.x = Math.PI / 2 - 0.15;
  crown.position.set(0, 2.24, 0.03);
  statue.add(crown);

  // Right arm holding vertical gilded Sword of Justice
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.68, 8), whiteStatueMat);
  armR.position.set(-0.46, 1.56, 0.22);
  armR.rotation.z = 0.42;
  armR.rotation.x = -0.35;
  statue.add(armR);

  const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.75, 0.025), goldMat);
  swordBlade.position.set(-0.62, 2.08, 0.42);
  statue.add(swordBlade);

  const swordGuard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), goldMat);
  swordGuard.position.set(-0.62, 1.48, 0.42);
  statue.add(swordGuard);

  // Left arm holding scroll / scales
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.65, 8), whiteStatueMat);
  armL.position.set(0.46, 1.38, 0.22);
  armL.rotation.z = -0.35;
  armL.rotation.x = -0.35;
  statue.add(armL);

  const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.48, 8), goldMat);
  scroll.rotation.z = Math.PI / 2;
  scroll.position.set(0.56, 1.12, 0.38);
  statue.add(scroll);

  monument.add(statue);

  // 3. Recessed Semi-Circular Apse & Coupled Corinthian Column Tabernacle
  const apseShell = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.05, 5.6, 18, 1, true, Math.PI, Math.PI),
    new THREE.MeshStandardMaterial({
      color: 0xc29e68,
      emissive: 0x6b4b1e,
      emissiveIntensity: 0.25,
      roughness: 0.55,
      side: THREE.BackSide,
    })
  );
  apseShell.position.set(0, 2.8, -0.35);
  monument.add(apseShell);

  const colPositions: Array<[number, number]> = [
    [-2.55, 0.65],
    [-1.78, 0.65],
    [1.78, 0.65],
    [2.55, 0.65],
  ];
  for (const [cx, cz] of colPositions) {
    const col = buildCorinthianColumn(5.65, 0.26, roseMarbleMat, stoneMat);
    col.position.set(cx, 0, cz);
    monument.add(col);
  }

  // Entablature & Classical Triangular Pediment with Heraldic Medallion
  const entablature = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.58, 1.85), stoneMat);
  entablature.position.set(0, 5.95, 0.15);
  monument.add(entablature);

  const pedShape = new THREE.Shape();
  pedShape.moveTo(-3.2, 0);
  pedShape.lineTo(3.2, 0);
  pedShape.lineTo(0, 1.45);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 1.5, bevelEnabled: false });
  pedGeo.translate(0, 0, -0.75);
  const pediment = new THREE.Mesh(pedGeo, stoneMat);
  pediment.position.set(0, 6.24, 0.18);
  monument.add(pediment);

  const crestDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20),
    new THREE.MeshStandardMaterial({
      map: textures.atriumCrest,
      roughness: 0.45,
      metalness: 0.2,
    })
  );
  crestDisc.rotation.x = Math.PI / 2;
  crestDisc.position.set(0, 6.95, 0.96);
  monument.add(crestDisc);

  return monument;
}

export function buildLobbyAtrium(
  scene: THREE.Scene,
  layout: WorldLayout,
  textures: TextureLibrary,
  isLowEnd = false
): AtriumUpdateContext {
  const atriumGroup = new THREE.Group();
  atriumGroup.name = 'LobbyAtrium';

  // 1. Realistic Sunlit Atmospheric Sky Dome with Drifting Layered Clouds
  const skyGeo = new THREE.SphereGeometry(380, 28, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      uTime: { value: 0 },
      uHorizonColor: { value: new THREE.Color(0xb8cbe0) },
      uSunDir: { value: new THREE.Vector3(-22, 34, 20).normalize() },
      uLowEnd: { value: isLowEnd ? 1 : 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uLowEnd;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          if (uLowEnd > 0.5 && i >= 1) break;
          v += a * noise2(p);
          p = p * 2.04 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.15, 1.0);

        vec3 horizon = uHorizonColor;
        vec3 midSky = vec3(0.24, 0.46, 0.73);
        vec3 zenith = vec3(0.32, 0.54, 0.80);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.32, h));
        col = mix(col, zenith, smoothstep(0.32, 0.92, h));

        // Warm Rayleigh/Mie solar glow matching keyLight direction
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += vec3(0.95, 0.84, 0.65) * pow(sunAmt, 8.0) * 0.18;
        col += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 160.0) * 0.45;

        // Soft drifting Mediterranean cumulus & high cirrus wisps (one octave on low-end)
        if (h > 0.02 && uLowEnd < 0.5) {
          vec2 uv = dir.xz / (h + 0.24);
          float c1 = cloudFbm(uv * 1.15 + vec2(uTime * 0.008, -uTime * 0.005));
          float c2 = cloudFbm(uv * 2.4 - vec2(uTime * 0.012, uTime * 0.007));
          float density = smoothstep(0.49, 0.82, c1 * 0.7 + c2 * 0.3);
          float horizonFade = smoothstep(0.02, 0.22, h);
          vec3 cloudCol = mix(vec3(0.88, 0.91, 0.96), vec3(1.0, 0.97, 0.90), pow(sunAmt, 3.0) * 0.6);
          col = mix(col, cloudCol, density * 0.58 * horizonFade);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  atriumGroup.add(new THREE.Mesh(skyGeo, skyMat));

  // Shared Neo-Renaissance Materials with Tactile Bump & Roughness Relief
  const mosaicFloorMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMosaic,
    bumpMap: textures.marbleBump,
    bumpScale: 0.012,
    roughnessMap: textures.marbleRoughness,
    roughness: 0.85,
    metalness: 0.08,
  });
  const rusticatedMat = new THREE.MeshStandardMaterial({
    map: textures.atriumRusticated,
    bumpMap: textures.stoneBump,
    bumpScale: 0.026,
    roughness: 0.74,
    metalness: 0.04,
  });
  const upperStoneMat = new THREE.MeshStandardMaterial({
    map: textures.atriumUpperStone,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.68,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    bumpMap: textures.marbleBump,
    bumpScale: 0.01,
    roughness: 0.34,
    metalness: 0.06,
  });
  const roseMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xa28f7f,
    bumpMap: textures.marbleBump,
    bumpScale: 0.008,
    roughness: 0.36,
    metalness: 0.1,
  });
  const goldenPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xb59460,
    roughness: 0.72,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb98936,
    roughness: 0.32,
    metalness: 0.82,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x242932,
    roughness: 0.5,
    metalness: 0.74,
  });
  const globeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffecc2,
    emissive: 0xffbc5c,
    emissiveIntensity: 1.45,
    roughness: 0.22,
  });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b3,
    emissive: 0xffb347,
    emissiveIntensity: 1.35,
    roughness: 0.24,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    map: textures.atriumCrest,
    roughness: 0.45,
    metalness: 0.22,
  });

  // 2. Grand Patterned Mosaic Atrium Floor (28.6m wide x 43.6m deep)
  const floorW = layout.aisleOuterHalfWidth * 2 + 0.2;
  const floorL = layout.hallLength + 0.2;
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(floorW, 0.24, floorL), mosaicFloorMat);
  mainFloor.position.set(0, -0.12, layout.hallCenterZ);
  mainFloor.receiveShadow = true;
  atriumGroup.add(mainFloor);

  // 2B. Courtyard Conservatory Garden Parterres & Tiered Marble Water Fountain (z = +4.4 .. +9.6)
  const gardenGroup = new THREE.Group();
  const fcx = layout.fountainCenter.x;
  const fcz = layout.fountainCenter.y;

  // Outer brass promenade ring around fountain (polygonOffset clean)
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(2.65, 2.86, 40),
    new THREE.MeshStandardMaterial({
      color: 0xc79846,
      roughness: 0.34,
      metalness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(fcx, 0.014, fcz);
  gardenGroup.add(floorRing);

  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(fcx, 0, fcz);
  addContactShadow(fountainGroup, textures, 2.6, 0.36, 0.016);

  // Fountain basin outer wall & coping rim (octagonal marble)
  const basinFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(2.02, 2.15, 0.16, 16),
    marbleMat
  );
  basinFloor.position.y = 0.08;
  basinFloor.receiveShadow = true;
  fountainGroup.add(basinFloor);

  const basinRim = new THREE.Mesh(
    new THREE.TorusGeometry(2.08, 0.22, 10, 24),
    marbleMat
  );
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.38;
  basinRim.castShadow = true;
  fountainGroup.add(basinRim);

  const basinBand = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.26, 0.38, 16, 1, true),
    upperStoneMat
  );
  basinBand.position.y = 0.19;
  fountainGroup.add(basinBand);

  // Crystalline sunlit water surface shader with concentric ripples & caustics
  const fountainWaterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ripple = sin(r * 28.0 - uTime * 4.4) * 0.5 + 0.5;
        float waveA = sin(p.x * 18.0 + uTime * 2.6) * cos(p.y * 16.0 - uTime * 2.1);
        float waveB = cos((p.x - p.y) * 14.0 + uTime * 3.0);
        float caustic = smoothstep(0.32, 0.96, ripple * 0.48 + (waveA * 0.5 + 0.5) * 0.32 + (waveB * 0.5 + 0.5) * 0.25);
        vec3 deep = vec3(0.06, 0.34, 0.54);
        vec3 shallow = vec3(0.24, 0.74, 0.92);
        vec3 sparkle = vec3(0.86, 0.96, 1.0);
        vec3 col = mix(deep, shallow, caustic * 0.62 + (1.0 - smoothstep(0.0, 1.0, r)) * 0.28);
        col += sparkle * pow(caustic, 3.0) * 0.38;
        gl_FragColor = vec4(col, 0.87);
      }
    `,
  });
  const basinWater = new THREE.Mesh(new THREE.CircleGeometry(1.94, 28), fountainWaterMat);
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.y = 0.34;
  fountainGroup.add(basinWater);

  // Carved 3-Tier Central Fountain Pedestal & Bowls
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.58, 12), marbleMat);
  fBase.position.y = 0.42;
  fountainGroup.add(fBase);

  const fStem1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.65, 12), marbleMat);
  fStem1.position.y = 0.98;
  fountainGroup.add(fStem1);

  const fBowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 0.32, 0.24, 16), marbleMat);
  fBowl1.position.y = 1.32;
  fBowl1.castShadow = true;
  fountainGroup.add(fBowl1);

  const bowl1Water = new THREE.Mesh(new THREE.CircleGeometry(0.95, 20), fountainWaterMat);
  bowl1Water.rotation.x = -Math.PI / 2;
  bowl1Water.position.y = 1.45;
  fountainGroup.add(bowl1Water);

  const fStem2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.68, 12), marbleMat);
  fStem2.position.y = 1.76;
  fountainGroup.add(fStem2);

  const fBowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.18, 0.18, 14), marbleMat);
  fBowl2.position.y = 2.12;
  fountainGroup.add(fBowl2);

  const fFinial = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.32, 10), brassMat);
  fFinial.position.y = 2.38;
  fountainGroup.add(fFinial);

  // Underwater fountain basin amber glow light
  const fountainGlow = new THREE.PointLight(0x7dd3fc, 0.85, 8.5, 1.5);
  fountainGlow.position.set(0, 1.05, 0);
  fountainGroup.add(fountainGlow);

  // Animated 96 arcing water spray droplets (InstancedMesh)
  const dropCount = 96;
  const dropGeo = new THREE.SphereGeometry(0.036, 6, 6);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    roughness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  const waterDrops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  waterDrops.frustumCulled = false;
  fountainGroup.add(waterDrops);
  const dropSpecs = Array.from({ length: dropCount }, (_, i) => ({
    tier: i < 40 ? 0 : i < 72 ? 1 : 2, // 0: top plume, 1: upper bowl overflow, 2: lower bowl cascade
    angle: (i / dropCount) * Math.PI * 2 * 7,
    phase: ((i * 19) % 100) / 100,
    speed: 0.75 + ((i * 11) % 7) * 0.08,
  }));

  gardenGroup.add(fountainGroup);

  // 4 Symmetrical Conservatory Parterre Garden Beds (trimmed hedges, cypress/laurel topiaries, ferns, flowers, river stones)
  const turfMat = new THREE.MeshStandardMaterial({
    map: textures.gardenTurf,
    bumpMap: textures.stoneBump,
    bumpScale: 0.015,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0x2a663b,
    roughness: 0.82,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x20522f,
    roughness: 0.78,
  });
  const oliveLeafIndoorMat = new THREE.MeshStandardMaterial({
    color: 0x627c4d,
    roughness: 0.82,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    bumpMap: textures.barkBump,
    bumpScale: 0.028,
    roughness: 0.9,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xa65336,
    bumpMap: textures.stoneBump,
    bumpScale: 0.012,
    roughness: 0.78,
  });
  const flowerColors = [0xf472b6, 0xfbbf24, 0xfef3c7, 0xc084fc];

  const bedCenters = layout.gardenBedCenters;
  const fernPositions: Array<[number, number, number, number, number]> = [];
  const riverStonePositions: Array<[number, number, number, number]> = [];

  bedCenters.forEach(([bx, bz], bedIdx) => {
    const bed = new THREE.Group();
    bed.position.set(bx, 0, bz);

    // Molded travertine curb & elevated turf mound
    const curb = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.34, 2.35), upperStoneMat);
    curb.position.y = 0.17;
    curb.receiveShadow = true;
    bed.add(curb);

    const soil = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.14, 2.02), turfMat);
    soil.position.y = 0.41; // sits cleanly on curb top (y = 0.34), no z-fighting
    soil.receiveShadow = true;
    bed.add(soil);

    // Trimmed low corner boxwood hedge spheres
    for (const sx of [-1.15, 0, 1.15]) {
      for (const sz of [-0.72, 0.72]) {
        const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), shrubMat);
        bush.scale.set(1.15, 0.85, 1.0);
        bush.position.set(sx, 0.5, sz);
        bed.add(bush);
      }
    }

    // Center Terracotta Urn with Slender Mediterranean Cypress / Sculpted Topiary
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.42, 10), terracottaMat);
    urn.position.y = 0.56;
    bed.add(urn);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.65, 7), trunkMat);
    trunk.position.y = 0.98;
    bed.add(trunk);

    if (bedIdx % 2 === 0) {
      // Sculpted twin-tier laurel topiary spheres
      const crownLow = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 1), canopyMat);
      crownLow.position.y = 1.48;
      crownLow.castShadow = true;
      const crownTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), shrubMat);
      crownTop.position.y = 2.04;
      bed.add(crownLow, crownTop);
    } else {
      // Slender classical Mediterranean cypress cone
      const cypress = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.75, 9), canopyMat);
      cypress.position.y = 1.78;
      cypress.castShadow = true;
      bed.add(cypress);
    }

    // Arching broad-leaf fern fronds & smooth decorative river stones around each bed
    for (let f = 0; f < 10; f++) {
      const ang = (f / 10) * Math.PI * 2 + bedIdx * 0.4;
      const fx = bx + Math.cos(ang) * 0.62;
      const fz = bz + Math.sin(ang) * 0.44;
      fernPositions.push([fx, 0.43, fz, ang, 0.82 + (f % 3) * 0.14]);
    }
    for (let s = 0; s < 6; s++) {
      const rx = bx + ((s % 3) - 1) * 0.88 + (s % 2 === 0 ? 0.18 : -0.18);
      const rz = bz + (s < 3 ? -0.52 : 0.52);
      riverStonePositions.push([rx, 0.42, rz, 0.85 + (s % 3) * 0.2]);
    }

    // Colorful flowering shrub blossoms dotted inside each garden bed
    for (let f = 0; f < 8; f++) {
      const fx = ((f % 4) - 1.5) * 0.66 + (f % 2 === 0 ? 0.1 : -0.1);
      const fz = f < 4 ? -0.32 : 0.32;
      const flowerMat = new THREE.MeshStandardMaterial({
        color: flowerColors[(f + bedIdx) % flowerColors.length],
        emissive: flowerColors[(f + bedIdx) % flowerColors.length],
        emissiveIntensity: 0.16,
        roughness: 0.55,
      });
      const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), flowerMat);
      bloom.position.set(fx, 0.54, fz);
      bed.add(bloom);
    }

    // Warm stone garden bollard lantern on the inner corner facing the fountain
    const lanternSideX = bx < 0 ? 1.45 : -1.45;
    const lanternSideZ = bz < fcz ? 0.92 : -0.92;
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.68, 8), marbleMat);
    lPost.position.set(lanternSideX, 0.68, lanternSideZ);
    const lOrb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), sconceGlowMat);
    lOrb.position.set(lanternSideX, 1.08, lanternSideZ);
    bed.add(lPost, lOrb);

    gardenGroup.add(bed);
  });

  // Instanced broad-leaf ferns & river stones across all 4 garden beds (2 draw calls)
  const fernFrondGeo = new THREE.ConeGeometry(0.14, 0.55, 5);
  fernFrondGeo.translate(0, 0.275, 0);
  const fernsMesh = new THREE.InstancedMesh(fernFrondGeo, shrubMat, fernPositions.length);
  const stonePebbleMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    bumpMap: textures.stoneBump,
    bumpScale: 0.015,
    roughness: 0.72,
  });
  const pebbleMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.13, 1),
    stonePebbleMat,
    riverStonePositions.length
  );
  const gDummy = new THREE.Object3D();
  fernPositions.forEach(([fx, fy, fz, ang, sc], idx) => {
    gDummy.position.set(fx, fy, fz);
    gDummy.rotation.set(0.65, ang, 0);
    gDummy.scale.set(sc * 1.1, sc, sc * 0.45);
    gDummy.updateMatrix();
    fernsMesh.setMatrixAt(idx, gDummy.matrix);
  });
  riverStonePositions.forEach(([rx, ry, rz, sc], idx) => {
    gDummy.position.set(rx, ry, rz);
    gDummy.rotation.set(0.15 * idx, idx * 0.7, 0);
    gDummy.scale.set(sc * 1.35, sc * 0.62, sc);
    gDummy.updateMatrix();
    pebbleMesh.setMatrixAt(idx, gDummy.matrix);
  });
  fernsMesh.computeBoundingSphere();
  pebbleMesh.computeBoundingSphere();
  gardenGroup.add(fernsMesh, pebbleMesh);

  // Sculpted Colonnade Olive & Bay-Laurel Urn Planters (tucked cleanly flush with inner piers & terrace corners)
  const planterLocations: Array<[number, number, number, boolean]> = [
    // Ground floor arcade piers (inside edge at |x| = 10.44 -> clear at |x| = 10.0, zero walkway obstruction)
    [-10.0, 0, -3.1, true],
    [10.0, 0, -3.1, true],
    [-10.0, 0, 3.1, false],
    [10.0, 0, 3.1, false],
    [-10.0, 0, 9.3, true],
    [10.0, 0, 9.3, true],
    [-10.0, 0, 15.5, false],
    [10.0, 0, 15.5, false],
    [-10.0, 0, 21.7, true],
    [10.0, 0, 21.7, true],
    [-10.0, 0, 27.9, false],
    [10.0, 0, 27.9, false],
    [-10.0, 0, 34.1, true],
    [10.0, 0, 34.1, true],
    [-10.0, 0, 40.3, false],
    [10.0, 0, 40.3, false],
    [-10.0, 0, 46.5, true],
    [10.0, 0, 46.5, true],
    // South Portico Framing Planters (clear of Gauntlet arch ±1.8 and Highscore Monument -3.85)
    [-7.4, 0, layout.hallMaxZ - 1.1, true],
    [7.4, 0, layout.hallMaxZ - 1.1, true],
    // Upper Gallery Corner Terrace Planters (y = 5.0)
    [-10.3, layout.upperGalleryY, -14.8, true],
    [10.3, layout.upperGalleryY, -14.8, true],
    [-10.3, layout.upperGalleryY, layout.hallMaxZ - 3.6, false],
    [10.3, layout.upperGalleryY, layout.hallMaxZ - 3.6, false],
  ];

  const planterPotMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.42, 0.28, 0.56, 10),
    terracottaMat,
    planterLocations.length
  );
  const planterRimMesh = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.42, 0.055, 6, 12),
    terracottaMat,
    planterLocations.length
  );
  const planterTrunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.065, 0.1, 1.15, 7),
    trunkMat,
    planterLocations.length
  );
  const planterCanopyMain = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.64, 1),
    oliveLeafIndoorMat,
    planterLocations.length
  );
  const planterCanopySub = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.44, 1),
    shrubMat,
    planterLocations.length
  );

  const leafTintColor = new THREE.Color();
  planterLocations.forEach(([px, py, pz, isOlive], idx) => {
    gDummy.rotation.set(0, idx * 1.1, 0);
    gDummy.scale.setScalar(1);
    gDummy.position.set(px, py + 0.28, pz);
    gDummy.updateMatrix();
    planterPotMesh.setMatrixAt(idx, gDummy.matrix);

    gDummy.position.set(px, py + 0.56, pz);
    gDummy.rotation.set(Math.PI / 2, 0, 0);
    gDummy.updateMatrix();
    planterRimMesh.setMatrixAt(idx, gDummy.matrix);

    gDummy.rotation.set(0, idx * 0.9, 0.04 * (idx % 2 === 0 ? 1 : -1));
    gDummy.position.set(px, py + 1.08, pz);
    gDummy.updateMatrix();
    planterTrunkMesh.setMatrixAt(idx, gDummy.matrix);

    gDummy.position.set(px, py + 1.85, pz);
    gDummy.scale.set(isOlive ? 1.18 : 0.92, isOlive ? 0.88 : 1.25, isOlive ? 1.12 : 0.92);
    gDummy.updateMatrix();
    planterCanopyMain.setMatrixAt(idx, gDummy.matrix);

    gDummy.position.set(px + (idx % 2 === 0 ? 0.24 : -0.24), py + 2.24, pz + 0.14);
    gDummy.scale.setScalar(isOlive ? 0.92 : 0.78);
    gDummy.updateMatrix();
    planterCanopySub.setMatrixAt(idx, gDummy.matrix);

    leafTintColor.setHex(isOlive ? 0x8ea874 : 0x3f7a4b).offsetHSL(0, 0, (idx % 3) * 0.03 - 0.03);
    planterCanopyMain.setColorAt(idx, leafTintColor);
  });
  planterPotMesh.computeBoundingSphere();
  planterRimMesh.computeBoundingSphere();
  planterTrunkMesh.computeBoundingSphere();
  planterCanopyMain.computeBoundingSphere();
  planterCanopySub.computeBoundingSphere();
  if (planterCanopyMain.instanceColor) planterCanopyMain.instanceColor.needsUpdate = true;
  gardenGroup.add(
    planterPotMesh,
    planterRimMesh,
    planterTrunkMesh,
    planterCanopyMain,
    planterCanopySub
  );

  // Cascading Atrium Ivy Garlands & Hanging Blossoms along Upper Gallery Balconies & Piers
  const ivySpots: Array<[number, number, number]> = [];
  for (const side of [-1, 1]) {
    for (let iz = -6.2; iz <= layout.hallMaxZ - 6.1; iz += 3.1) {
      ivySpots.push([side * 10.72, 4.92, iz]);
    }
  }
  for (const ix of [-8.0, -4.5, 4.5, 8.0]) {
    ivySpots.push([ix, 4.92, -9.65]);
    ivySpots.push([ix, 4.92, layout.hallMaxZ - 3.05]);
  }

  const ivyLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
  });
  const ivyClusters = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.24, 0),
    ivyLeafMat,
    ivySpots.length * 4
  );
  const ivyColor = new THREE.Color();
  ivySpots.forEach(([ix, iy, iz], sIdx) => {
    for (let k = 0; k < 4; k++) {
      const mIdx = sIdx * 4 + k;
      const drop = k * 0.34;
      gDummy.position.set(
        ix + Math.sin(mIdx * 1.7) * 0.14,
        iy - drop,
        iz + Math.cos(mIdx * 2.1) * 0.18
      );
      gDummy.rotation.set(mIdx * 0.4, mIdx * 0.9, 0);
      const sc = 1.15 - k * 0.18;
      gDummy.scale.set(sc, sc * 1.25, sc * 0.9);
      gDummy.updateMatrix();
      ivyClusters.setMatrixAt(mIdx, gDummy.matrix);
      ivyColor.setHex(k === 3 && sIdx % 3 === 0 ? 0xf472b6 : k % 2 === 0 ? 0x2d6a3e : 0x3f844e);
      ivyClusters.setColorAt(mIdx, ivyColor);
    }
  });
  ivyClusters.computeBoundingSphere();
  if (ivyClusters.instanceColor) ivyClusters.instanceColor.needsUpdate = true;
  gardenGroup.add(ivyClusters);

  // 16 Animated Fluttering Conservatory Butterflies hovering over Garden Beds & Fountain
  const butterflyCount = 16;
  const butterflyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x332211,
    emissiveIntensity: 0.25,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  const butterflyWings = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.14, 0.09),
    butterflyMat,
    butterflyCount * 2
  );
  butterflyWings.frustumCulled = false;
  const bColors = [0xfbbf24, 0x38bdf8, 0xf472b6, 0xfef08a];
  const bColor = new THREE.Color();
  const butterflySpecs = Array.from({ length: butterflyCount }, (_, i) => {
    const bed = bedCenters[i % bedCenters.length];
    bColor.setHex(bColors[i % bColors.length]);
    butterflyWings.setColorAt(i * 2, bColor);
    butterflyWings.setColorAt(i * 2 + 1, bColor);
    return {
      cx: bed[0],
      cz: bed[1],
      rx: 0.75 + (i % 3) * 0.35,
      rz: 0.55 + (i % 2) * 0.3,
      baseY: 1.05 + (i % 4) * 0.24,
      speed: 0.55 + (i % 5) * 0.12,
      phase: i * 1.45,
    };
  });
  if (butterflyWings.instanceColor) butterflyWings.instanceColor.needsUpdate = true;
  gardenGroup.add(butterflyWings);

  // 2 Sittable Carved Marble Garden Benches positioned along the wide Fountain Promenade (x = ±4.72, z = 7.0)
  for (const benchSpec of layout.benches) {
    const side = benchSpec.x < 0 ? -1 : 1;
    const bench = new THREE.Group();
    bench.position.set(benchSpec.x, 0, benchSpec.z);
    addContactShadow(bench, textures, 0.95, 0.34, 0.016);

    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.18), marbleMat);
    legF.position.set(0, 0.22, -0.52);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.18), marbleMat);
    legB.position.set(0, 0.22, 0.52);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 1.42), marbleMat);
    seat.position.set(0, benchSpec.seatY, 0);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 1.36), marbleMat);
    back.position.set(side * 0.22, benchSpec.seatY + 0.24, 0);
    bench.add(legF, legB, seat, back);
    gardenGroup.add(bench);
  }

  atriumGroup.add(gardenGroup);

  // 3. Remade Watertight Monumental Imperial Marble Staircase + Vaulted Under-Wing Archways
  const stairsGroup = new THREE.Group();
  const sSpec = layout.stairSpec;

  // 3A. Five Watertight Stacked Semi-Circular Foot Tiers (tucked cleanly into carved flank buttresses)
  for (const fs of sSpec.footSteps) {
    const r = fs.outerRadius;
    const h = fs.topY - fs.bottomY;
    const stepShape = new THREE.Shape();
    stepShape.moveTo(r, 0.25);
    stepShape.lineTo(-r, 0.25);
    stepShape.lineTo(-r, 0);
    stepShape.absarc(0, 0, r, Math.PI, Math.PI * 2, false);
    stepShape.lineTo(r, 0.25);
    stepShape.closePath();

    const stepGeo = new THREE.ExtrudeGeometry(stepShape, {
      depth: h,
      bevelEnabled: false,
      curveSegments: 36,
    });
    stepGeo.rotateX(-Math.PI / 2);

    const stepMesh = new THREE.Mesh(stepGeo, marbleMat);
    stepMesh.position.set(0, fs.bottomY, 0);
    stepMesh.receiveShadow = true;
    stepMesh.castShadow = true;
    stairsGroup.add(stepMesh);

    const nosingGeo = new THREE.TorusGeometry(r - 0.008, 0.032, 8, 36, Math.PI);
    const nosing = new THREE.Mesh(nosingGeo, marbleMat);
    nosing.rotation.x = Math.PI / 2;
    nosing.position.set(0, fs.topY - 0.024, 0);
    stairsGroup.add(nosing);
  }

  // Carved Marble Flank Cheek Buttresses & Decorative Urns receiving the outer ends of all curved steps
  for (const side of [-1, 1]) {
    const buttressW = sSpec.cheekOuterX - sSpec.centralHalfWidth;
    const buttressX = side * (sSpec.centralHalfWidth + buttressW / 2);
    const buttress = new THREE.Mesh(
      new THREE.BoxGeometry(buttressW, 1.12, 0.62),
      marbleMat
    );
    buttress.position.set(buttressX, 0.56, -0.03);
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    stairsGroup.add(buttress);

    const buttressCap = new THREE.Mesh(
      new THREE.BoxGeometry(buttressW + 0.08, 0.1, 0.7),
      marbleMat
    );
    buttressCap.position.set(buttressX, 1.16, -0.03);
    stairsGroup.add(buttressCap);

    // Sculpted brass finial urn on outer buttress shoulder
    const urnBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.14, 12), marbleMat);
    urnBase.position.set(side * 3.16, 1.28, -0.03);
    const urnBowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), brassMat);
    urnBowl.scale.set(1, 1.2, 1);
    urnBowl.position.set(side * 3.16, 1.48, -0.03);
    stairsGroup.add(urnBase, urnBowl);
  }

  // 3B. Central Flight — Watertight Solid Stepped Core (ExtrudeGeometry from y=0 up to 14 treads)
  const centralRise = sSpec.centralYEnd - sSpec.centralYStart;
  const centralStepD = sSpec.centralRun / sSpec.centralStepCount;
  const centralStepH = centralRise / sSpec.centralStepCount;
  const centralProfile = new THREE.Shape();
  centralProfile.moveTo(0, 0);
  centralProfile.lineTo(sSpec.centralRun, 0);
  centralProfile.lineTo(sSpec.centralRun, sSpec.centralYEnd);
  for (let i = sSpec.centralStepCount - 1; i >= 0; i--) {
    const uStart = i * centralStepD;
    const vTop = sSpec.centralYStart + (i + 1) * centralStepH;
    const vBot = sSpec.centralYStart + i * centralStepH;
    centralProfile.lineTo(uStart, vTop);
    centralProfile.lineTo(uStart, vBot);
  }
  centralProfile.closePath();

  const centralCoreGeo = new THREE.ExtrudeGeometry(centralProfile, {
    depth: sSpec.centralHalfWidth * 2,
    bevelEnabled: false,
  });
  centralCoreGeo.translate(0, 0, -sSpec.centralHalfWidth);
  centralCoreGeo.rotateY(Math.PI / 2);
  const centralCoreMesh = new THREE.Mesh(centralCoreGeo, marbleMat);
  centralCoreMesh.castShadow = true;
  centralCoreMesh.receiveShadow = true;
  stairsGroup.add(centralCoreMesh);

  // Subtle bullnose step nosing trims along the 14 central treads
  const centralNosingGeo = new THREE.BoxGeometry(sSpec.centralHalfWidth * 2 - 0.04, 0.045, 0.06);
  const centralNosings = new THREE.InstancedMesh(centralNosingGeo, marbleMat, sSpec.centralStepCount);
  const cnDummy = new THREE.Object3D();
  for (let i = 0; i < sSpec.centralStepCount; i++) {
    cnDummy.position.set(0, sSpec.centralYStart + (i + 1) * centralStepH - 0.02, -i * centralStepD);
    cnDummy.updateMatrix();
    centralNosings.setMatrixAt(i, cnDummy.matrix);
  }
  centralNosings.computeBoundingSphere();
  stairsGroup.add(centralNosings);

  // 3C. Closed Sloped Marble Cheek Walls & Turned Balustrades flanking the central flight
  const railSlopeAngle = Math.atan2(centralRise, sSpec.centralRun);
  const railLen = Math.hypot(sSpec.centralRun, centralRise);
  const centralBalusterGeo = new THREE.CylinderGeometry(0.062, 0.082, 0.72, 10);
  const centralBalusterCount = 14;

  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(-0.28, 0);
  cheekShape.lineTo(sSpec.centralRun + 0.15, 0);
  cheekShape.lineTo(sSpec.centralRun + 0.15, sSpec.centralYEnd + 0.16);
  cheekShape.lineTo(0, sSpec.centralYStart + 0.16);
  cheekShape.lineTo(-0.28, sSpec.centralYStart + 0.16);
  cheekShape.closePath();
  const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
    depth: sSpec.cheekHalfWidth * 2,
    bevelEnabled: false,
  });
  cheekGeo.translate(0, 0, -sSpec.cheekHalfWidth);
  cheekGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const cheekMesh = new THREE.Mesh(cheekGeo, marbleMat);
    cheekMesh.position.set(side * sSpec.cheekCenterX, 0, 0);
    cheekMesh.castShadow = true;
    cheekMesh.receiveShadow = true;
    stairsGroup.add(cheekMesh);

    const topHandrail = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.16, railLen),
      marbleMat
    );
    topHandrail.position.set(
      side * sSpec.cheekCenterX,
      sSpec.centralYStart + centralRise / 2 + 0.9,
      -sSpec.centralRun / 2
    );
    topHandrail.rotation.x = railSlopeAngle;
    topHandrail.castShadow = true;
    stairsGroup.add(topHandrail);

    const balusters = new THREE.InstancedMesh(centralBalusterGeo, marbleMat, centralBalusterCount);
    const bDummy = new THREE.Object3D();
    for (let i = 0; i < centralBalusterCount; i++) {
      const t = (i + 0.5) / centralBalusterCount;
      bDummy.position.set(
        side * sSpec.cheekCenterX,
        sSpec.centralYStart + t * centralRise + 0.5,
        -t * sSpec.centralRun
      );
      bDummy.updateMatrix();
      balusters.setMatrixAt(i, bDummy.matrix);
    }
    balusters.computeBoundingSphere();
    stairsGroup.add(balusters);

    const bottomLamp = buildGlobePedestalLamp(marbleMat, brassMat, globeGlowMat);
    bottomLamp.position.set(side * sSpec.cheekCenterX, sSpec.centralYStart + 0.08, 0.08);
    stairsGroup.add(bottomLamp);

    const midLamp = buildGlobePedestalLamp(marbleMat, brassMat, globeGlowMat);
    midLamp.position.set(side * sSpec.cheekCenterX, sSpec.midY, -7.22);
    stairsGroup.add(midLamp);
  }

  // 3D. Solid Mid-Landing Core & Full-Height Rear Limestone Wall (seals cleanly to y = 5.0!)
  const midDepth = sSpec.midZFront - sSpec.midZBack;
  const midZCenter = (sSpec.midZFront + sSpec.midZBack) / 2;
  const midLandingDeck = new THREE.Mesh(
    new THREE.BoxGeometry(sSpec.midHalfWidth * 2, sSpec.midY, midDepth),
    marbleMat
  );
  midLandingDeck.position.set(0, sSpec.midY / 2, midZCenter);
  midLandingDeck.receiveShadow = true;
  midLandingDeck.castShadow = true;
  stairsGroup.add(midLandingDeck);

  // Full-height stone rear wall behind central mid-landing (y = 0 .. 5.00, z = -9.82)
  const backMidWall = new THREE.Mesh(
    new THREE.BoxGeometry(sSpec.midHalfWidth * 2, layout.upperGalleryY, 0.42),
    upperStoneMat
  );
  backMidWall.position.set(0, layout.upperGalleryY / 2, -9.82);
  backMidWall.receiveShadow = true;
  backMidWall.castShadow = true;
  stairsGroup.add(backMidWall);

  // Framed marble frieze molding on mid-landing rear wall (facing +Z) & ground corridor face (facing -Z)
  const midBackCornice = new THREE.Mesh(
    new THREE.BoxGeometry(sSpec.midHalfWidth * 2 - 0.1, 0.22, 0.52),
    marbleMat
  );
  midBackCornice.position.set(0, layout.upperGalleryY - 0.14, -9.82);
  stairsGroup.add(midBackCornice);

  // Helper to build a square carved marble newel post capping rail junctions cleanly
  const buildNewelPost = (x: number, yBase: number, z: number, height = 1.04) => {
    const post = new THREE.Group();
    post.position.set(x, yBase, z);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.46, height, 0.46), marbleMat);
    shaft.position.y = height / 2;
    shaft.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.54), marbleMat);
    cap.position.y = height + 0.05;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), brassMat);
    finial.position.y = height + 0.2;
    post.add(shaft, cap, finial);
    stairsGroup.add(post);
  };

  // 3E. Split Wing Flights (Watertight Extruded Carriage + Flush Sloped Soffit) & Vaulted Stone Archways
  const wingRun = sSpec.wingXEnd - sSpec.wingXStart;
  const wingRise = sSpec.wingYEnd - sSpec.wingYStart;
  const wingAngle = Math.atan2(wingRise, wingRun);
  const wingLen = Math.hypot(wingRun, wingRise);
  const wingBalusterGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.72, 10);
  const wingBalusterCount = 10;
  const wingStepW = wingRun / sSpec.wingStepCount;
  const wingStepH = wingRise / sSpec.wingStepCount;
  const wingWalkDepth = sSpec.wingWalkZFront - sSpec.wingWalkZBack; // 2.16m clear walk lane
  const wingWalkZMid = (sSpec.wingWalkZFront + sSpec.wingWalkZBack) / 2; // -8.50

  // Exact quadratic Bezier control Y so arch midpoint at |x|=6.20 hits sSpec.archCrownY = 3.36m
  const archCtrlY =
    2 * (sSpec.archCrownY - 0.25 * (sSpec.archSpringInnerY + sSpec.archSpringOuterY));

  for (const side of [-1, 1]) {
    // 1. Watertight Extruded Wing Stair Carriage (10 treads on top, straight flush soffit on bottom!)
    const wingShape = new THREE.Shape();
    if (side === 1) {
      wingShape.moveTo(sSpec.wingXStart, sSpec.wingYStart - sSpec.soffitOffset);
      wingShape.lineTo(sSpec.wingXEnd, sSpec.wingYEnd - sSpec.soffitOffset);
      wingShape.lineTo(sSpec.wingXEnd, sSpec.wingYEnd);
      for (let i = sSpec.wingStepCount - 1; i >= 0; i--) {
        const xLeft = sSpec.wingXStart + i * wingStepW;
        const yTop = sSpec.wingYStart + (i + 1) * wingStepH;
        const yBot = sSpec.wingYStart + i * wingStepH;
        wingShape.lineTo(xLeft, yTop);
        wingShape.lineTo(xLeft, yBot);
      }
      wingShape.closePath();
    } else {
      wingShape.moveTo(-sSpec.wingXEnd, sSpec.wingYEnd - sSpec.soffitOffset);
      wingShape.lineTo(-sSpec.wingXStart, sSpec.wingYStart - sSpec.soffitOffset);
      wingShape.lineTo(-sSpec.wingXStart, sSpec.wingYStart);
      for (let i = 0; i < sSpec.wingStepCount; i++) {
        const xRight = -(sSpec.wingXStart + (i + 1) * wingStepW);
        const yBot = sSpec.wingYStart + i * wingStepH;
        const yTop = sSpec.wingYStart + (i + 1) * wingStepH;
        wingShape.lineTo(xRight, yBot);
        wingShape.lineTo(xRight, yTop);
      }
      wingShape.lineTo(-sSpec.wingXEnd, sSpec.wingYEnd);
      wingShape.closePath();
    }

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: wingWalkDepth + 0.04,
      bevelEnabled: false,
    });
    wingGeo.translate(0, 0, -(wingWalkDepth + 0.04) / 2);
    const wingMesh = new THREE.Mesh(wingGeo, marbleMat);
    wingMesh.position.set(0, 0, wingWalkZMid);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    stairsGroup.add(wingMesh);

    // 2. Front Closed Sloped Stringer Carriage (z = -7.22) + Balusters + Handrail
    const frontStringerShape = new THREE.Shape();
    if (side === 1) {
      frontStringerShape.moveTo(sSpec.wingXStart, sSpec.wingYStart - sSpec.soffitOffset);
      frontStringerShape.lineTo(sSpec.wingXEnd, sSpec.wingYEnd - sSpec.soffitOffset);
      frontStringerShape.lineTo(sSpec.wingXEnd, sSpec.wingYEnd + 0.14);
      frontStringerShape.lineTo(sSpec.wingXStart, sSpec.wingYStart + 0.14);
      frontStringerShape.closePath();
    } else {
      frontStringerShape.moveTo(-sSpec.wingXEnd, sSpec.wingYEnd - sSpec.soffitOffset);
      frontStringerShape.lineTo(-sSpec.wingXStart, sSpec.wingYStart - sSpec.soffitOffset);
      frontStringerShape.lineTo(-sSpec.wingXStart, sSpec.wingYStart + 0.14);
      frontStringerShape.lineTo(-sSpec.wingXEnd, sSpec.wingYEnd + 0.14);
      frontStringerShape.closePath();
    }
    const frontStringerGeo = new THREE.ExtrudeGeometry(frontStringerShape, {
      depth: 0.36,
      bevelEnabled: false,
    });
    frontStringerGeo.translate(0, 0, -0.18);
    const frontStringerMesh = new THREE.Mesh(frontStringerGeo, marbleMat);
    frontStringerMesh.position.set(0, 0, -7.22);
    frontStringerMesh.castShadow = true;
    stairsGroup.add(frontStringerMesh);

    const wingTopRail = new THREE.Mesh(
      new THREE.BoxGeometry(wingLen, 0.16, 0.38),
      marbleMat
    );
    wingTopRail.position.set(side * 6.2, sSpec.wingYStart + wingRise / 2 + 0.9, -7.22);
    wingTopRail.rotation.z = side * wingAngle;
    wingTopRail.castShadow = true;
    stairsGroup.add(wingTopRail);

    const wingBalusters = new THREE.InstancedMesh(wingBalusterGeo, marbleMat, wingBalusterCount);
    const wDummy = new THREE.Object3D();
    for (let i = 0; i < wingBalusterCount; i++) {
      const t = (i + 0.5) / wingBalusterCount;
      wDummy.position.set(
        side * (sSpec.wingXStart + t * wingRun),
        sSpec.wingYStart + t * wingRise + 0.5,
        -7.22
      );
      wDummy.updateMatrix();
      wingBalusters.setMatrixAt(i, wDummy.matrix);
    }
    wingBalusters.computeBoundingSphere();
    stairsGroup.add(wingBalusters);

    // 3. Mid-landing Front Connector Balustrade & Newel Posts
    const midConnector = buildBalustradeSegment(1.36, marbleMat, 0.98);
    midConnector.position.set(side * 3.12, sSpec.midY, -7.22);
    stairsGroup.add(midConnector);

    buildNewelPost(side * sSpec.wingXStart, sSpec.midY, -7.22, 1.0);
    buildNewelPost(side * sSpec.wingXEnd, sSpec.wingYEnd, -7.22, 1.0);
    buildNewelPost(side * 11.0, sSpec.wingYEnd, -7.22, 1.0);
    buildNewelPost(side * sSpec.wingXEnd, sSpec.wingYEnd, -9.8, 1.0);

    // 4. Grounded Archway Piers + Capitals + Full-Depth Vaulted Stone Archways Underneath Wings!
    // Inner pier wall flush with mid-landing (|x|=3.80..4.24, full depth z=-9.98..-7.04)
    const innerPier = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, sSpec.midY, 2.94),
      upperStoneMat
    );
    innerPier.position.set(side * sSpec.archInnerPierAbsX, sSpec.midY / 2, -8.51);
    innerPier.castShadow = true;
    innerPier.receiveShadow = true;
    stairsGroup.add(innerPier);

    const innerPierBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 3.06), marbleMat);
    innerPierBase.position.set(side * sSpec.archInnerPierAbsX, 0.17, -8.51);
    const innerImpost = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 3.08), marbleMat);
    innerImpost.position.set(side * sSpec.archInnerPierAbsX, sSpec.archSpringInnerY - 0.06, -8.51);
    stairsGroup.add(innerPierBase, innerImpost);

    // Twin Outer Piers at |x| = 8.40 (front z=-7.22, back z=-9.80) rising cleanly from y=0 to y=5.00
    for (const pz of [-7.22, -9.8]) {
      const oPier = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, layout.upperGalleryY, 0.46),
        upperStoneMat
      );
      oPier.position.set(side * sSpec.archOuterPierAbsX, layout.upperGalleryY / 2, pz);
      oPier.castShadow = true;
      oPier.receiveShadow = true;
      const oBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.58), marbleMat);
      oBase.position.set(side * sSpec.archOuterPierAbsX, 0.17, pz);
      const oImpost = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), marbleMat);
      oImpost.position.set(side * sSpec.archOuterPierAbsX, sSpec.archSpringOuterY - 0.06, pz);
      stairsGroup.add(oPier, oBase, oImpost);
    }

    // Front Arch Spandrel (joins front arch curve seamlessly up into sloped stair carriage)
    const frontArchShape = new THREE.Shape();
    if (side === 1) {
      frontArchShape.moveTo(sSpec.archClearMinAbsX - 0.04, sSpec.archSpringInnerY);
      frontArchShape.quadraticCurveTo(
        sSpec.archCrownAbsX,
        archCtrlY,
        sSpec.archClearMaxAbsX + 0.04,
        sSpec.archSpringOuterY
      );
      frontArchShape.lineTo(sSpec.archClearMaxAbsX + 0.04, sSpec.wingYEnd - 0.12);
      frontArchShape.lineTo(sSpec.archClearMinAbsX - 0.04, sSpec.wingYStart + 0.16);
      frontArchShape.closePath();
    } else {
      frontArchShape.moveTo(-sSpec.archClearMaxAbsX - 0.04, sSpec.archSpringOuterY);
      frontArchShape.quadraticCurveTo(
        -sSpec.archCrownAbsX,
        archCtrlY,
        -sSpec.archClearMinAbsX + 0.04,
        sSpec.archSpringInnerY
      );
      frontArchShape.lineTo(-sSpec.archClearMinAbsX + 0.04, sSpec.wingYStart + 0.16);
      frontArchShape.lineTo(-sSpec.archClearMaxAbsX - 0.04, sSpec.wingYEnd - 0.12);
      frontArchShape.closePath();
    }
    const frontArchGeo = new THREE.ExtrudeGeometry(frontArchShape, {
      depth: 0.34,
      bevelEnabled: false,
      curveSegments: 24,
    });
    frontArchGeo.translate(0, 0, -0.17);
    const frontArchMesh = new THREE.Mesh(frontArchGeo, upperStoneMat);
    frontArchMesh.position.set(0, 0, -7.22);
    frontArchMesh.castShadow = true;
    frontArchMesh.receiveShadow = true;
    stairsGroup.add(frontArchMesh);

    // Back Arch Spandrel Curtain (z = -9.80, fills cleanly up to y=5.00 so northBal never floats!)
    const backArchShape = new THREE.Shape();
    if (side === 1) {
      backArchShape.moveTo(sSpec.archClearMinAbsX - 0.04, sSpec.archSpringInnerY);
      backArchShape.quadraticCurveTo(
        sSpec.archCrownAbsX,
        archCtrlY,
        sSpec.archClearMaxAbsX + 0.04,
        sSpec.archSpringOuterY
      );
      backArchShape.lineTo(sSpec.archClearMaxAbsX + 0.04, layout.upperGalleryY);
      backArchShape.lineTo(sSpec.archClearMinAbsX - 0.04, layout.upperGalleryY);
      backArchShape.closePath();
    } else {
      backArchShape.moveTo(-sSpec.archClearMaxAbsX - 0.04, sSpec.archSpringOuterY);
      backArchShape.quadraticCurveTo(
        -sSpec.archCrownAbsX,
        archCtrlY,
        -sSpec.archClearMinAbsX + 0.04,
        sSpec.archSpringInnerY
      );
      backArchShape.lineTo(-sSpec.archClearMinAbsX + 0.04, layout.upperGalleryY);
      backArchShape.lineTo(-sSpec.archClearMaxAbsX - 0.04, layout.upperGalleryY);
      backArchShape.closePath();
    }
    const backArchGeo = new THREE.ExtrudeGeometry(backArchShape, {
      depth: 0.38,
      bevelEnabled: false,
      curveSegments: 24,
    });
    backArchGeo.translate(0, 0, -0.19);
    const backArchMesh = new THREE.Mesh(backArchGeo, upperStoneMat);
    backArchMesh.position.set(0, 0, -9.8);
    backArchMesh.castShadow = true;
    backArchMesh.receiveShadow = true;
    stairsGroup.add(backArchMesh);

    // Back small corner triangle at inner pier top (|x|=3.80..4.24, y=3.25..5.00, z=-9.80)
    const innerBackCorner = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, layout.upperGalleryY - sSpec.midY, 0.38),
      upperStoneMat
    );
    innerBackCorner.position.set(
      side * sSpec.archInnerPierAbsX,
      sSpec.midY + (layout.upperGalleryY - sSpec.midY) / 2,
      -9.8
    );
    stairsGroup.add(innerBackCorner);

    // Smooth Barrel Vault Ceiling connecting Front Arch (-7.38) to Back Arch (-9.62) underneath wing!
    const vaultThickness = 0.14;
    const vaultShape = new THREE.Shape();
    if (side === 1) {
      vaultShape.moveTo(sSpec.archClearMinAbsX - 0.02, sSpec.archSpringInnerY);
      vaultShape.quadraticCurveTo(
        sSpec.archCrownAbsX,
        archCtrlY,
        sSpec.archClearMaxAbsX + 0.02,
        sSpec.archSpringOuterY
      );
      vaultShape.lineTo(sSpec.archClearMaxAbsX + 0.02, sSpec.archSpringOuterY + vaultThickness);
      vaultShape.quadraticCurveTo(
        sSpec.archCrownAbsX,
        archCtrlY + vaultThickness,
        sSpec.archClearMinAbsX - 0.02,
        sSpec.archSpringInnerY + vaultThickness
      );
      vaultShape.closePath();
    } else {
      vaultShape.moveTo(-sSpec.archClearMaxAbsX - 0.02, sSpec.archSpringOuterY);
      vaultShape.quadraticCurveTo(
        -sSpec.archCrownAbsX,
        archCtrlY,
        -sSpec.archClearMinAbsX + 0.02,
        sSpec.archSpringInnerY
      );
      vaultShape.lineTo(-sSpec.archClearMinAbsX + 0.02, sSpec.archSpringInnerY + vaultThickness);
      vaultShape.quadraticCurveTo(
        -sSpec.archCrownAbsX,
        archCtrlY + vaultThickness,
        -sSpec.archClearMaxAbsX - 0.02,
        sSpec.archSpringOuterY + vaultThickness
      );
      vaultShape.closePath();
    }
    const vaultGeo = new THREE.ExtrudeGeometry(vaultShape, {
      depth: wingWalkDepth + 0.04,
      bevelEnabled: false,
      curveSegments: 24,
    });
    vaultGeo.translate(0, 0, -(wingWalkDepth + 0.04) / 2);
    const vaultMesh = new THREE.Mesh(vaultGeo, marbleMat);
    vaultMesh.position.set(0, 0, wingWalkZMid);
    vaultMesh.receiveShadow = true;
    stairsGroup.add(vaultMesh);
  }

  // 3F. Corner Upper Landing Pads (|x| = 8.6..11.0, z = -9.8..-7.2)
  for (const side of [-1, 1]) {
    const cornerSupport = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.36, 2.6),
      marbleMat
    );
    cornerSupport.position.set(side * 9.8, layout.upperGalleryY - 0.18, -8.5);
    cornerSupport.receiveShadow = true;
    stairsGroup.add(cornerSupport);

    const wingFrontBal = buildBalustradeSegment(2.4, marbleMat, 0.98);
    wingFrontBal.position.set(side * 9.8, layout.upperGalleryY, -7.22);
    stairsGroup.add(wingFrontBal);
  }

  atriumGroup.add(stairsGroup);

  // 4. North Under-Terrace Wall & Twin Classical Golden Arched Vestibules (shifted to z = -12.4 for a broad 2.55m hallway!)
  // East side (+4.4 .. +13.9) is a closed decorative wall; West side (-8.0 .. +4.4) opens behind stairs into the Secret Study!
  const underWallH = layout.upperGalleryY - 0.34; // 4.66m flush to terrace deck underside
  const northUnderWallEast = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, underWallH, 0.45),
    rusticatedMat
  );
  northUnderWallEast.position.set(9.2, underWallH / 2, -14.45);
  atriumGroup.add(northUnderWallEast);

  // Solid front mask walls between the twin vestibule openings & central stairs (at z = -12.4)
  const underMaskCenter = new THREE.Mesh(new THREE.BoxGeometry(8.8, underWallH, 0.44), rusticatedMat);
  underMaskCenter.position.set(0, underWallH / 2, -12.4);
  atriumGroup.add(underMaskCenter);
  for (const side of [-1, 1]) {
    const underMaskOuter = new THREE.Mesh(
      new THREE.BoxGeometry(layout.aisleOuterHalfWidth - 8.2, underWallH, 0.44),
      rusticatedMat
    );
    underMaskOuter.position.set(
      side * (8.0 + (layout.aisleOuterHalfWidth - 8.2) / 2),
      underWallH / 2,
      -12.4
    );
    atriumGroup.add(underMaskOuter);

    // Vestibule side return masonry walls enclosing the alcove neatly to z = -14.22 (strictly behind mask, before rear wall)
    if (side === 1) {
      const vestReturnOuter = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, underWallH, 1.59),
        rusticatedMat
      );
      vestReturnOuter.position.set(side * 8.0, underWallH / 2, -13.425);
      atriumGroup.add(vestReturnOuter);
    }

    // Glowing Classical Golden Vestibule Niche Archway at x = ±6.2, z = -12.4
    const vestArch = new THREE.Mesh(
      createArchWallGeometry(3.6, underWallH, 0.44, 3.04, 2.65),
      rusticatedMat
    );
    vestArch.position.set(side * 6.2, 0, -12.4);
    atriumGroup.add(vestArch);

    const vestArchivolt = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.1, 8, 22, Math.PI),
      marbleMat
    );
    vestArchivolt.position.set(side * 6.2, 2.65, -12.14);
    atriumGroup.add(vestArchivolt);

    const vestKeystone = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.24), marbleMat);
    vestKeystone.position.set(side * 6.2, 4.22, -12.14);
    atriumGroup.add(vestKeystone);

    // Keep solid ornamental backdrop ONLY on East vestibule (side === 1); West vestibule (side === -1) hosts the sliding secret door!
    if (side === 1) {
      const vestGlowBack = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 4.4),
        new THREE.MeshStandardMaterial({
          color: 0xe6c373,
          emissive: 0xd99b38,
          emissiveIntensity: 0.45,
          roughness: 0.5,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      vestGlowBack.position.set(side * 6.2, 2.2, -14.21);
      atriumGroup.add(vestGlowBack);

      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 3.25, 0.14), ironMat);
      doorFrame.position.set(side * 6.2, 1.625, -14.16);
      atriumGroup.add(doorFrame);

      const doorPedimentCap = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.22, 0.26), marbleMat);
      doorPedimentCap.position.set(side * 6.2, 3.35, -14.12);
      atriumGroup.add(doorPedimentCap);

      const doorGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, 2.8),
        new THREE.MeshStandardMaterial({
          color: 0xffe4a3,
          emissive: 0xffb84d,
          emissiveIntensity: 0.65,
          roughness: 0.25,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      doorGlass.position.set(side * 6.2, 1.6, -14.07);
      atriumGroup.add(doorGlass);

      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.08), ironMat);
      mullion.position.set(side * 6.2, 1.6, -14.02);
      atriumGroup.add(mullion);
    }
  }

  // 5. Ground-Floor Rusticated Arcade Colonnades & Outer Game Portal Bays (West & East)
  const groundArchGeo = createArchWallGeometry(layout.baySpacing, 2.54, 0.86, 4.5, 0.25);
  const groundArchivoltGeo = new THREE.TorusGeometry(2.28, 0.11, 8, 24, Math.PI);
  const corniceBandGeo = new THREE.BoxGeometry(0.95, 0.36, layout.hallHalfLength * 2 - 0.62);
  const corbelGeo = new THREE.BoxGeometry(0.28, 0.24, 0.18);
  const displayBoardMat = new THREE.MeshStandardMaterial({
    color: 0x242a34,
    roughness: 0.72,
    metalness: 0.12,
  });
  const fanlightGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf7d688,
    emissive: 0xd99b38,
    emissiveIntensity: 0.35,
    roughness: 0.38,
  });

  for (const side of [-1, 1]) {
    const pierX = side * layout.hallHalfWidth;
    const outerX = side * layout.aisleOuterHalfWidth;

    // Ground-frustum piers — instanced to keep draw calls low on iPad/mobile.
    // Piers sit on bay boundaries (z = hallMinZ + i * baySpacing), matching the
    // arcade pier colliders in layout.ts and the arches spanning each bay.
    const pierCount = Math.round((layout.hallMaxZ - layout.hallMinZ) / layout.baySpacing) + 1;
    const pierGeo = new THREE.BoxGeometry(1.18, 4.75, 1.18);
    const pierBaseGeo = new THREE.BoxGeometry(1.42, 0.38, 1.42);
    const pierSubBaseGeo = new THREE.BoxGeometry(1.52, 0.14, 1.52);
    const pierCapGeo = new THREE.BoxGeometry(1.38, 0.26, 1.38);
    const pDummy = new THREE.Object3D();

    const instPier = new THREE.InstancedMesh(pierGeo, rusticatedMat, pierCount);
    instPier.castShadow = true;
    instPier.receiveShadow = true;
    const instPierBase = new THREE.InstancedMesh(pierBaseGeo, marbleMat, pierCount);
    instPierBase.receiveShadow = true;
    const instPierSubBase = new THREE.InstancedMesh(pierSubBaseGeo, marbleMat, pierCount);
    instPierSubBase.receiveShadow = true;
    const instPierCap = new THREE.InstancedMesh(pierCapGeo, goldenPlasterMat, pierCount);
    instPierCap.receiveShadow = true;

    let pIdx = 0;
    for (let i = 0; i < pierCount; i++) {
      const pz = layout.hallMinZ + i * layout.baySpacing;
      const pzSideX = pierX;

      // Pier column
      pDummy.position.set(pzSideX, 2.375, pz);
      pDummy.updateMatrix();
      instPier.setMatrixAt(pIdx, pDummy.matrix);

      // Base
      pDummy.position.set(pzSideX, 0.19, pz);
      pDummy.updateMatrix();
      instPierBase.setMatrixAt(pIdx, pDummy.matrix);

      // Sub-base
      pDummy.position.set(pzSideX, 0.07, pz);
      pDummy.updateMatrix();
      instPierSubBase.setMatrixAt(pIdx, pDummy.matrix);

      // Cap
      pDummy.position.set(pzSideX, 4.82, pz);
      pDummy.updateMatrix();
      instPierCap.setMatrixAt(pIdx, pDummy.matrix);

      pIdx++;

      // Curved brass wall sconce bracket + globe facing the central atrium
      const sconceBackplate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.2), brassMat);
      sconceBackplate.position.set(pzSideX - side * 0.61, 3.35, pz);
      atriumGroup.add(sconceBackplate);

      const sconceArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.1), brassMat);
      sconceArm.position.set(pzSideX - side * 0.72, 3.35, pz);
      atriumGroup.add(sconceArm);

      const sconceOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), sconceGlowMat);
      sconceOrb.position.set(pzSideX - side * 0.82, 3.55, pz);
      atriumGroup.add(sconceOrb);
    }
    instPier.computeBoundingSphere();
    instPierBase.computeBoundingSphere();
    instPierSubBase.computeBoundingSphere();
    instPierCap.computeBoundingSphere();
    atriumGroup.add(instPier, instPierBase, instPierSubBase, instPierCap);

    // Continuous Ground-Floor Cornice Frieze (y = 4.98) + Carved Dentil Corbels
    const groundCornice = new THREE.Mesh(corniceBandGeo, goldenPlasterMat);
    groundCornice.position.set(pierX, 4.96, layout.hallCenterZ);
    atriumGroup.add(groundCornice);

    const corbelCount = 44;
    const corbels = new THREE.InstancedMesh(corbelGeo, marbleMat, corbelCount);
    const cDummy = new THREE.Object3D();
    for (let c = 0; c < corbelCount; c++) {
      const cz = layout.hallMinZ + 0.6 + c * ((layout.hallLength - 1.2) / (corbelCount - 1));
      cDummy.position.set(pierX - side * 0.48, 4.86, cz);
      cDummy.updateMatrix();
      corbels.setMatrixAt(c, cDummy.matrix);
    }
    corbels.computeBoundingSphere();
    atriumGroup.add(corbels);

    // Ground-floor arches spanning each 6.2m bay with semicircular archivolt & keystone
    for (const bz of layout.bayZCenters) {
      const archMesh = new THREE.Mesh(groundArchGeo, rusticatedMat);
      archMesh.position.set(pierX, 2.55, bz);
      archMesh.rotation.y = Math.PI / 2;
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      atriumGroup.add(archMesh);

      const archivolt = new THREE.Mesh(groundArchivoltGeo, marbleMat);
      archivolt.position.set(pierX - side * 0.45, 2.8, bz);
      archivolt.rotation.y = Math.PI / 2;
      atriumGroup.add(archivolt);

      const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.28), marbleMat);
      keystone.position.set(pierX - side * 0.48, 4.92, bz);
      atriumGroup.add(keystone);
    }

    // Outer Ground-Floor Arcade Walls & Game Portal Doorways (X = ±14.2)
    for (const bay of layout.arcadeBays) {
      if ((bay.side === 'west' && side !== -1) || (bay.side === 'east' && side !== 1)) {
        continue;
      }

      const bayGroup = new THREE.Group();
      bayGroup.position.set(outerX, 0, bay.zCenter);
      // Local +Z faces back into the Atrium Hall toward X=0
      bayGroup.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      atriumGroup.add(bayGroup);

      if (bay.room) {
        const game = bay.room.game;
        const accent = new THREE.Color(game.accentColor);
        const doorW = bay.room.doorOpeningWidth;
        const halfDoor = doorW / 2;
        // West bayGroup has local +X pointing -Z (north); East has local +X pointing +Z (south)
        const dCenterLocal = side * (bay.room.doorZ - bay.zCenter);
        const leftSpan = dCenterLocal - halfDoor + layout.baySpacing / 2;
        const rightSpan = layout.baySpacing / 2 - (dCenterLocal + halfDoor);

        if (leftSpan > 0.05) {
          const wallL = new THREE.Mesh(new THREE.BoxGeometry(leftSpan, 4.66, 0.45), rusticatedMat);
          wallL.position.set(-layout.baySpacing / 2 + leftSpan / 2, 2.33, 0);
          bayGroup.add(wallL);
        }

        if (rightSpan > 0.05) {
          const wallR = new THREE.Mesh(new THREE.BoxGeometry(rightSpan, 4.66, 0.45), rusticatedMat);
          wallR.position.set(layout.baySpacing / 2 - rightSpan / 2, 2.33, 0);
          bayGroup.add(wallR);
        }

        const header = new THREE.Mesh(
          new THREE.BoxGeometry(doorW - 0.02, 1.32, 0.45),
          rusticatedMat
        );
        header.position.set(dCenterLocal, 4.0, 0);
        bayGroup.add(header);

        // Glowing Neon-Trimmed Classical Portal Jambs (flush inside doorway, zero overlap with wallL/R/header)
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: accent,
          emissiveIntensity: 1.45,
          roughness: 0.28,
          metalness: 0.65,
        });
        const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.52), frameMat);
        jambL.position.set(dCenterLocal - halfDoor + 0.08, 1.58, 0);
        bayGroup.add(jambL);

        const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.52), frameMat);
        jambR.position.set(dCenterLocal + halfDoor - 0.08, 1.58, 0);
        bayGroup.add(jambR);

        const topBar = new THREE.Mesh(
          new THREE.BoxGeometry(doorW - 0.01, 0.18, 0.52),
          frameMat
        );
        topBar.position.set(dCenterLocal, 3.25, 0);
        bayGroup.add(topBar);

        // Glowing Portal Marquee Plaque framed in brass & dark slate
        const marqueeW = Math.min(4.0, Math.max(3.1, doorW + 0.6));
        const marqueeTex = textures.createMarqueeTexture(game);
        const marqueeFaceMat = new THREE.MeshStandardMaterial({
          map: marqueeTex,
          emissiveMap: marqueeTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.92,
          roughness: 0.28,
        });
        const marquee = new THREE.Mesh(new THREE.BoxGeometry(marqueeW, 1.08, 0.18), [
          brassMat,
          brassMat,
          brassMat,
          brassMat,
          marqueeFaceMat,
          brassMat,
        ]);
        marquee.position.set(dCenterLocal, 3.92, 0.38);
        bayGroup.add(marquee);

        // Threshold carpet runner extending out under the stone arcade arch (stops strictly clear of room floors at localZ = 0.24)
        const runnerW = Math.min(2.5, Math.max(1.5, doorW - 0.35));
        const runner = new THREE.Mesh(
          new THREE.BoxGeometry(runnerW, 0.025, 2.96),
          new THREE.MeshStandardMaterial({
            color: accent,
            emissive: accent,
            emissiveIntensity: 0.32,
            roughness: 0.55,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
        );
        runner.position.set(dCenterLocal, 0.016, 1.72);
        bayGroup.add(runner);
      } else if (bay.isWardrobe) {
        // Atelier Wardrobe Dressing Room Archway on East South bay (doorZ = 13.4 -> localX = +1.0)
        const wCenterLocal = layout.wardrobe.doorZ - bay.zCenter;
        const wHalfDoor = layout.wardrobe.doorWidth / 2;
        const leftSpan = wCenterLocal - wHalfDoor + layout.baySpacing / 2;
        const rightSpan = layout.baySpacing / 2 - (wCenterLocal + wHalfDoor);

        if (leftSpan > 0.05) {
          const wallL = new THREE.Mesh(new THREE.BoxGeometry(leftSpan, 4.66, 0.45), rusticatedMat);
          wallL.position.set(-layout.baySpacing / 2 + leftSpan / 2, 2.33, 0);
          bayGroup.add(wallL);
        }
        if (rightSpan > 0.05) {
          const wallR = new THREE.Mesh(new THREE.BoxGeometry(rightSpan, 4.66, 0.45), rusticatedMat);
          wallR.position.set(layout.baySpacing / 2 - rightSpan / 2, 2.33, 0);
          bayGroup.add(wallR);
        }

        const headerW = new THREE.Mesh(
          new THREE.BoxGeometry(layout.wardrobe.doorWidth - 0.02, 1.32, 0.45),
          rusticatedMat
        );
        headerW.position.set(wCenterLocal, 4.0, 0);
        bayGroup.add(headerW);

        const goldTrimMat = new THREE.MeshStandardMaterial({
          color: 0xd99b26,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.55,
          roughness: 0.28,
          metalness: 0.78,
        });
        const wJambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.52), goldTrimMat);
        wJambL.position.set(wCenterLocal - wHalfDoor + 0.08, 1.58, 0);
        const wJambR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.52), goldTrimMat);
        wJambR.position.set(wCenterLocal + wHalfDoor - 0.08, 1.58, 0);
        const wHeadBar = new THREE.Mesh(
          new THREE.BoxGeometry(layout.wardrobe.doorWidth - 0.01, 0.18, 0.52),
          goldTrimMat
        );
        wHeadBar.position.set(wCenterLocal, 3.25, 0);
        bayGroup.add(wJambL, wJambR, wHeadBar);

        const wMarqueeTex = textures.createWardrobeMarqueeTexture();
        const wMarqueeFaceMat = new THREE.MeshStandardMaterial({
          map: wMarqueeTex,
          emissiveMap: wMarqueeTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.9,
          roughness: 0.28,
        });
        const wMarquee = new THREE.Mesh(new THREE.BoxGeometry(3.95, 1.08, 0.18), [
          brassMat,
          brassMat,
          brassMat,
          brassMat,
          wMarqueeFaceMat,
          brassMat,
        ]);
        wMarquee.position.set(wCenterLocal, 3.92, 0.38);
        bayGroup.add(wMarquee);

        const wRunner = new THREE.Mesh(
          new THREE.BoxGeometry(2.45, 0.025, 2.96),
          new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xb45309,
            emissiveIntensity: 0.28,
            roughness: 0.55,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
        );
        wRunner.position.set(wCenterLocal, 0.016, 1.72);
        bayGroup.add(wRunner);
      } else {
        // Scenic Arcade Wall Bay with golden sunburst fanlight lunette & framed directory plaque
        const solidWall = new THREE.Mesh(
          new THREE.BoxGeometry(layout.baySpacing - 0.04, 4.66, 0.45),
          rusticatedMat
        );
        solidWall.position.set(0, 2.33, 0);
        bayGroup.add(solidWall);

        // Classical molded arch frame + sunburst lunette fanlight (clean non-coplanar offsets)
        const fanlightArch = new THREE.Mesh(
          new THREE.TorusGeometry(1.52, 0.1, 8, 20, Math.PI),
          marbleMat
        );
        fanlightArch.position.set(0, 2.95, 0.27);
        bayGroup.add(fanlightArch);

        const fanlightGlow = new THREE.Mesh(
          new THREE.CircleGeometry(1.48, 20, 0, Math.PI),
          new THREE.MeshStandardMaterial({
            color: 0xf7d688,
            emissive: 0xd99b38,
            emissiveIntensity: 0.35,
            roughness: 0.38,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
        );
        fanlightGlow.position.set(0, 2.95, 0.255);
        bayGroup.add(fanlightGlow);

        for (let r = 1; r <= 4; r++) {
          const rayAngle = (r / 5) * Math.PI;
          const ray = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.44, 0.06), ironMat);
          ray.position.set(Math.cos(rayAngle) * 0.72, 2.95 + Math.sin(rayAngle) * 0.72, 0.295);
          ray.rotation.z = rayAngle - Math.PI / 2;
          bayGroup.add(ray);
        }

        const sill = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.22), marbleMat);
        sill.position.set(0, 2.9, 0.28);
        bayGroup.add(sill);

        const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.65, 0.12), brassMat);
        boardFrame.position.set(0, 1.75, 0.26);
        bayGroup.add(boardFrame);

        const boardFace = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.44, 0.12), displayBoardMat);
        boardFace.position.set(0, 1.75, 0.29);
        bayGroup.add(boardFace);

        const sconceOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), sconceGlowMat);
        sconceOrb.position.set(0, 4.25, 0.38);
        bayGroup.add(sconceOrb);
      }
    }
  }

  // 6. Upper Gallery Floor Decks, Balustrades, Carved Room Doorways & Marble Colonnades (y = 5.0..10.8)
  const upperDeckMat = marbleMat;
  const trimmedWallLength = layout.hallHalfLength * 2 - 0.56;
  const triforiumWinMat = new THREE.MeshStandardMaterial({
    color: 0xeef5ff,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.42,
    roughness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // West & East Upper Promenade Decks (strictly trimmed z = -9.8 .. southDeckBackZ so zero corner slab Z-fighting!)
  const southDeckBackZ = layout.hallMaxZ - 2.9; // 37.4
  for (const side of [-1, 1]) {
    const sideDeckLen = southDeckBackZ - -9.8; // 47.2
    const sideDeck = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.36, sideDeckLen),
      upperDeckMat
    );
    sideDeck.position.set(side * 12.7, layout.upperGalleryY - 0.18, (-9.8 + southDeckBackZ) / 2);
    sideDeck.receiveShadow = true;
    atriumGroup.add(sideDeck);

    // Balcony balustrade between North corner landing (z = -7.2) and South gallery (z = southDeckBackZ)
    const balLen = southDeckBackZ - -7.2; // 44.6
    const balSeg = buildBalustradeSegment(balLen, marbleMat, 0.98);
    balSeg.rotation.y = Math.PI / 2;
    balSeg.position.set(side * 11.0, layout.upperGalleryY, (-7.2 + southDeckBackZ) / 2);
    atriumGroup.add(balSeg);

    // Upper Outer Wall (y = 5.0 .. 14.0) carved open at z = -6.2, +6.2 (chambers) & +18.6, +31.0 (game portals)
    const outerX = side * layout.aisleOuterHalfWidth;
    const solidOuterSpans: Array<[number, number]> = [
      [layout.hallMinZ + 0.28, -8.0],
      [-4.4, 4.4],
      [8.0, 16.8],
      [20.4, 29.2],
      [32.8, layout.hallMaxZ - 0.28],
    ];
    for (const [zStart, zEnd] of solidOuterSpans) {
      const spanLen = zEnd - zStart;
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 9.0, spanLen),
        upperStoneMat
      );
      seg.position.set(outerX, 9.5, (zStart + zEnd) / 2);
      seg.receiveShadow = true;
      atriumGroup.add(seg);
    }

    // Carved Marble Doorways & Engraved Brass Plaques for the 2 Upper Rooms on this wing
    const sideRooms = layout.upperRooms.filter(
      (r) => (side === -1 && r.side === 'west') || (side === 1 && r.side === 'east')
    );
    for (const uRoom of sideRooms) {
      const doorGroup = new THREE.Group();
      doorGroup.position.set(outerX, layout.upperGalleryY, uRoom.zCenter);
      doorGroup.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      atriumGroup.add(doorGroup);

      // Stone wall header above the 3.45m tall chamber archway (y = 3.45 .. 9.0 -> height 5.55m)
      const doorHeader = new THREE.Mesh(
        createArchWallGeometry(3.6, 5.8, 0.45, 2.8, 0.15),
        upperStoneMat
      );
      doorHeader.position.set(0, 3.2, 0);
      doorGroup.add(doorHeader);

      // Classical molded marble door jambs + archivolt arch + keystone
      const pilasterGeo = new THREE.BoxGeometry(0.42, 3.4, 0.56);
      const pilL = new THREE.Mesh(pilasterGeo, marbleMat);
      pilL.position.set(-1.6, 1.7, 0);
      const pilR = new THREE.Mesh(pilasterGeo, marbleMat);
      pilR.position.set(1.6, 1.7, 0);
      doorGroup.add(pilL, pilR);

      const uArchivolt = new THREE.Mesh(
        new THREE.TorusGeometry(1.44, 0.1, 8, 22, Math.PI),
        marbleMat
      );
      uArchivolt.position.set(0, 3.35, 0.24);
      doorGroup.add(uArchivolt);

      const uKeystone = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.22), brassMat);
      uKeystone.position.set(0, 4.78, 0.25);
      doorGroup.add(uKeystone);

      // Engraved room plaque above archway
      const uSignTex = textures.createUpperRoomSignTexture(
        uRoom.title,
        uRoom.subtitle,
        uRoom.accentColor
      );
      const uSignMat = new THREE.MeshStandardMaterial({
        map: uSignTex,
        emissiveMap: uSignTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.65,
        roughness: 0.35,
      });
      const uPlaque = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.92, 0.14), [
        brassMat,
        brassMat,
        brassMat,
        brassMat,
        uSignMat,
        brassMat,
      ]);
      uPlaque.position.set(0, 5.45, 0.32);
      doorGroup.add(uPlaque);

      // Subtle brass entrance sconce lanterns
      for (const lx of [-1.85, 1.85]) {
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), sconceGlowMat);
        lantern.position.set(lx, 2.75, 0.36);
        doorGroup.add(lantern);
      }
    }

    // 1st-Floor Game Portal Doorways on this wing (Stickman Fighter East / Sunline Drift West at z = +18.6)
    const upperGameRooms = layout.rooms.filter(
      (r) =>
        r.floorY > 0 &&
        ((side === -1 && r.forwardX < -0.5) || (side === 1 && r.forwardX > 0.5))
    );
    for (const uGame of upperGameRooms) {
      const game = uGame.game;
      const accent = new THREE.Color(game.accentColor);
      const doorW = uGame.doorOpeningWidth;
      const halfDoorU = doorW / 2;

      const uPortalGroup = new THREE.Group();
      uPortalGroup.position.set(outerX, layout.upperGalleryY, uGame.doorZ);
      uPortalGroup.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      atriumGroup.add(uPortalGroup);

      // Seal upper masonry wall cleanly above the 3.25m portal opening (y = 3.25 .. 9.0)
      const uHeader = new THREE.Mesh(new THREE.BoxGeometry(doorW, 5.75, 0.45), upperStoneMat);
      uHeader.position.set(0, 3.25 + 5.75 / 2, 0);
      uPortalGroup.add(uHeader);

      const uFrameMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: accent,
        emissiveIntensity: 1.45,
        roughness: 0.28,
        metalness: 0.65,
      });
      const ujL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.52), uFrameMat);
      ujL.position.set(-halfDoorU + 0.08, 1.58, 0);
      const ujR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.52), uFrameMat);
      ujR.position.set(halfDoorU - 0.08, 1.58, 0);
      const uTopBar = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.01, 0.18, 0.52), uFrameMat);
      uTopBar.position.set(0, 3.25, 0);
      uPortalGroup.add(ujL, ujR, uTopBar);

      const marqueeW = Math.min(4.0, Math.max(3.1, doorW + 0.6));
      const marqueeTex = textures.createMarqueeTexture(game);
      const marqueeFaceMat = new THREE.MeshStandardMaterial({
        map: marqueeTex,
        emissiveMap: marqueeTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.92,
        roughness: 0.28,
      });
      const marquee = new THREE.Mesh(new THREE.BoxGeometry(marqueeW, 1.08, 0.18), [
        brassMat,
        brassMat,
        brassMat,
        brassMat,
        marqueeFaceMat,
        brassMat,
      ]);
      marquee.position.set(0, 3.92, 0.38);
      uPortalGroup.add(marquee);

      const runnerW = Math.min(2.5, Math.max(1.5, doorW - 0.35));
      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(runnerW, 0.025, 2.75),
        new THREE.MeshStandardMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 0.32,
          roughness: 0.55,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      runner.position.set(0, 0.016, 1.62);
      uPortalGroup.add(runner);
    }

    // Second-Story Corinthian Marble Columns, Archivolts & Arches along x = ±11.2
    const upperArchGeo = createArchWallGeometry(layout.baySpacing, 2.5, 0.72, 4.7, 0.1);
    const upperArchivoltGeo = new THREE.TorusGeometry(2.38, 0.09, 8, 22, Math.PI);
    const triforiumColGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.75, 8);

    for (let pz = -9.3; pz <= layout.hallMaxZ - 5.9; pz += layout.baySpacing) {
      const col = buildCorinthianColumn(4.0, 0.34, roseMarbleMat, marbleMat);
      col.position.set(side * layout.hallHalfWidth, layout.upperGalleryY, pz);
      atriumGroup.add(col);
    }

    const archCount = layout.bayZCenters.length * 2;
    const uDummy = new THREE.Object3D();
    let uIdx = 0;
    const instUArch = new THREE.InstancedMesh(upperArchGeo, upperStoneMat, archCount);
    instUArch.castShadow = true;
    instUArch.receiveShadow = true;
    const instUArchivolt = new THREE.InstancedMesh(upperArchivoltGeo, marbleMat, archCount);
    for (const bz of layout.bayZCenters) {
      for (const sd of [-1, 1]) {
        uDummy.position.set(sd * layout.hallHalfWidth, 8.85, bz);
        uDummy.rotation.y = Math.PI / 2;
        uDummy.updateMatrix();
        instUArch.setMatrixAt(uIdx, uDummy.matrix);

        uDummy.position.set(sd * (layout.hallHalfWidth - 0.365), 8.95, bz);
        uDummy.rotation.y = Math.PI / 2;
        uDummy.updateMatrix();
        instUArchivolt.setMatrixAt(uIdx, uDummy.matrix);
        uIdx++;
      }
    }
    instUArch.computeBoundingSphere();
    instUArchivolt.computeBoundingSphere();
    atriumGroup.add(instUArch, instUArchivolt);

    // Heraldic Coat-of-Arms Medallions mounted on the spandrels between upper arches
    for (let pz = -9.3; pz <= layout.hallMaxZ - 6.0; pz += layout.baySpacing) {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), crestMat);
      shield.rotation.z = Math.PI / 2;
      shield.position.set(side * (layout.hallHalfWidth - 0.44), 9.65, pz);
      atriumGroup.add(shield);
    }

    // Continuous Upper Cornice & Triforium Clerestory Loggia Band (trimmed length prevents corner Z-fighting)
    const upperCornice = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.42, trimmedWallLength),
      marbleMat
    );
    upperCornice.position.set(side * layout.hallHalfWidth, 11.15, layout.hallCenterZ);
    atriumGroup.add(upperCornice);

    const roofCornice = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.36, trimmedWallLength),
      ironMat
    );
    roofCornice.position.set(side * layout.hallHalfWidth, 13.95, layout.hallCenterZ);
    atriumGroup.add(roofCornice);

    const triforiumWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 2.75, trimmedWallLength),
      upperStoneMat
    );
    triforiumWall.position.set(side * layout.hallHalfWidth, 12.6, layout.hallCenterZ);
    atriumGroup.add(triforiumWall);

    // Three-arched glowing clerestory loggia openings separated by small marble colonnettes
    // (instanced across both sides to keep draw calls low on iPad)
    const triforiumWinCount = layout.bayZCenters.length * 3 * 2;
    const triforiumColCount = layout.bayZCenters.length * 2 * 2;
    const tDummy = new THREE.Object3D();
    let tIdx = 0;
    let tColIdx = 0;
    const instTriforiumWins = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.08, 1.62),
      triforiumWinMat,
      triforiumWinCount
    );
    const instTriforiumArches = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.54, 0.055, 6, 14, Math.PI),
      marbleMat,
      triforiumWinCount
    );
    const instTriforiumCols = new THREE.InstancedMesh(triforiumColGeo, marbleMat, triforiumColCount);
    for (const bz of layout.bayZCenters) {
      for (const offset of [-1.45, 0, 1.45]) {
        for (const sd of [-1, 1]) {
          tDummy.position.set(sd * (layout.hallHalfWidth - 0.36), 12.55, bz + offset);
          tDummy.rotation.y = sd === -1 ? Math.PI / 2 : -Math.PI / 2;
          tDummy.updateMatrix();
          instTriforiumWins.setMatrixAt(tIdx, tDummy.matrix);

          tDummy.position.set(sd * (layout.hallHalfWidth - 0.39), 13.05, bz + offset);
          tDummy.rotation.y = Math.PI / 2;
          tDummy.updateMatrix();
          instTriforiumArches.setMatrixAt(tIdx, tDummy.matrix);
          tIdx++;
        }
      }
      for (const colOffset of [-0.725, 0.725]) {
        for (const sd of [-1, 1]) {
          tDummy.position.set(sd * (layout.hallHalfWidth - 0.43), 12.4, bz + colOffset);
          tDummy.updateMatrix();
          instTriforiumCols.setMatrixAt(tColIdx, tDummy.matrix);
          tColIdx++; // Note: intentional separate counter; triforiumColCount sized accordingly
        }
      }
    }
    instTriforiumWins.computeBoundingSphere();
    instTriforiumArches.computeBoundingSphere();
    instTriforiumCols.computeBoundingSphere();
    atriumGroup.add(instTriforiumWins, instTriforiumArches, instTriforiumCols);

    // Carved Truss Corbel Brackets beneath every transverse roof beam
    for (let pz = layout.hallMinZ + 0.3; pz <= layout.hallMaxZ - 0.2; pz += layout.baySpacing) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.32), marbleMat);
      bracket.position.set(side * (layout.hallHalfWidth - 0.56), 13.55, pz);
      atriumGroup.add(bracket);
    }
  }

  // North Upper Gallery Terrace (z = -15.5 .. -9.82, y = 5.0) + Justice Statue Monument
  const northTerraceDeck = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.2, 0.36, 5.68),
    upperDeckMat
  );
  northTerraceDeck.position.set(0, layout.upperGalleryY - 0.18, -12.66);
  northTerraceDeck.receiveShadow = true;
  atriumGroup.add(northTerraceDeck);

  const northBal = buildBalustradeSegment(17.2, marbleMat, 0.98);
  northBal.position.set(0, layout.upperGalleryY, -9.8);
  atriumGroup.add(northBal);

  const northBackWall = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.3, 9.2, 0.5),
    upperStoneMat
  );
  northBackWall.position.set(0, 9.6, layout.hallMinZ);
  atriumGroup.add(northBackWall);

  // Twin gilded upper niche portals with arched lunettes, pilasters & crest medallions flanking Statue Niche
  for (const side of [-1, 1]) {
    const sideNiche = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 0.24), goldenPlasterMat);
    sideNiche.position.set(side * 6.4, layout.upperGalleryY + 2.1, -15.22);
    atriumGroup.add(sideNiche);

    const sideFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.35, 0.32), marbleMat);
    sideFrameL.position.set(side * 6.4 - 1.65, layout.upperGalleryY + 2.18, -15.18);
    const sideFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.35, 0.32), marbleMat);
    sideFrameR.position.set(side * 6.4 + 1.65, layout.upperGalleryY + 2.18, -15.18);
    const sideCap = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.28, 0.38), marbleMat);
    sideCap.position.set(side * 6.4, layout.upperGalleryY + 4.35, -15.16);
    atriumGroup.add(sideFrameL, sideFrameR, sideCap);

    const upperLunette = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.1, 8, 20, Math.PI),
      marbleMat
    );
    upperLunette.position.set(side * 6.4, layout.upperGalleryY + 4.48, -15.18);
    atriumGroup.add(upperLunette);

    const upperCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16), crestMat);
    upperCrest.rotation.x = Math.PI / 2;
    upperCrest.position.set(side * 6.4, layout.upperGalleryY + 5.2, -15.15);
    atriumGroup.add(upperCrest);
  }

  const justiceMonument = buildJusticeStatueMonument(
    textures,
    marbleMat,
    upperStoneMat,
    roseMarbleMat,
    brassMat
  );
  justiceMonument.position.set(0, layout.upperGalleryY, -14.2);
  atriumGroup.add(justiceMonument);

  // South Upper Gallery Bridge + Skyline Gauntlet Ground-Floor Archway (z = layout.hallMaxZ)
  const southDeck = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.2, 0.36, 2.9),
    upperDeckMat
  );
  southDeck.position.set(0, layout.upperGalleryY - 0.18, layout.hallMaxZ - 1.45);
  southDeck.receiveShadow = true;
  atriumGroup.add(southDeck);

  const southBal = buildBalustradeSegment(22.0, marbleMat, 0.98);
  southBal.position.set(0, layout.upperGalleryY, southDeckBackZ);
  atriumGroup.add(southBal);

  // South outer wall with 3.6m central opening for Skyline Gauntlet + Sealed Masonry Portal Lintel
  const halfDoor = layout.doorOpeningWidth / 2;
  const southSegW = layout.aisleOuterHalfWidth - halfDoor;
  for (const side of [-1, 1]) {
    const sWall = new THREE.Mesh(
      new THREE.BoxGeometry(southSegW, 4.64, 0.55),
      rusticatedMat
    );
    sWall.position.set(side * (halfDoor + southSegW / 2), 2.32, layout.hallMaxZ);
    atriumGroup.add(sWall);

    // Upper colonnade columns on South gallery (interior)
    const sCol = buildCorinthianColumn(4.0, 0.34, roseMarbleMat, marbleMat);
    sCol.position.set(side * 5.2, layout.upperGalleryY, southDeckBackZ + 0.2);
    atriumGroup.add(sCol);
  }

  // Seal masonry wall above the South Gauntlet doorway (y = 3.34 .. 4.74) cleanly between sWall segments
  const southPortalLintel = new THREE.Mesh(
    new THREE.BoxGeometry(layout.doorOpeningWidth - 0.02, 1.4, 0.55),
    rusticatedMat
  );
  southPortalLintel.position.set(0, 4.04, layout.hallMaxZ);
  atriumGroup.add(southPortalLintel);

  const southUpperHeader = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.3, 8.88, 0.55),
    upperStoneMat
  );
  southUpperHeader.position.set(0, 9.6, layout.hallMaxZ);
  atriumGroup.add(southUpperHeader);

  // Monumental Neo-Renaissance / Classical Parthenon Temple Portico Exterior (South Facade z = +28.18..+28.7)
  const southExtZ = layout.hallMaxZ + 0.28;
  const extWindowMat = new THREE.MeshStandardMaterial({
    color: 0xf7e7c4,
    emissive: 0xffc66e,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  // Ground-floor exterior marble belt cornice, flanking doorway pilasters & portico pediment over Gauntlet arch
  const extBeltCornice = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.5, 0.42, 0.65),
    marbleMat
  );
  extBeltCornice.position.set(0, 4.96, southExtZ + 0.1);
  atriumGroup.add(extBeltCornice);

  const extDoorArchitrave = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.32, 0.42), marbleMat);
  extDoorArchitrave.position.set(0, 3.45, southExtZ + 0.14);
  atriumGroup.add(extDoorArchitrave);

  // Exterior marble flanking pilasters around the Gauntlet arch (cleanly covers outer doorway edges!)
  for (const dx of [-2.02, 2.02]) {
    const extJamb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.29, 0.34), marbleMat);
    extJamb.position.set(dx, 1.645, southExtZ + 0.12);
    atriumGroup.add(extJamb);
  }

  const extPortalPedimentShape = new THREE.Shape();
  extPortalPedimentShape.moveTo(-2.45, 0);
  extPortalPedimentShape.lineTo(2.45, 0);
  extPortalPedimentShape.lineTo(0, 0.95);
  extPortalPedimentShape.closePath();
  const extPortalPed = new THREE.Mesh(
    new THREE.ExtrudeGeometry(extPortalPedimentShape, { depth: 0.42, bevelEnabled: false }),
    marbleMat
  );
  extPortalPed.position.set(0, 3.61, southExtZ - 0.05);
  atriumGroup.add(extPortalPed);

  // Ground & Upper South Temple Facade Columns, Arched Clerestory Windows, Entablature & Grand Triangular Pediment
  for (const cx of [-13.5, -10.8, -7.2, -3.6, 3.6, 7.2, 10.8, 13.5]) {
    const groundPilaster = new THREE.Mesh(new THREE.BoxGeometry(0.68, 4.74, 0.36), marbleMat);
    groundPilaster.position.set(cx, 2.37, southExtZ + 0.08);
    atriumGroup.add(groundPilaster);
  }
  for (const sx of [-9.0, -5.4, 5.4, 9.0]) {
    const extSconce = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), sconceGlowMat);
    extSconce.position.set(sx, 2.85, southExtZ + 0.25);
    const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, 0.14), marbleMat);
    panelFrame.position.set(sx, 2.1, southExtZ + 0.04);
    atriumGroup.add(extSconce, panelFrame);
  }

  for (const ux of [-11.2, -7.6, -3.8, 3.8, 7.6, 11.2]) {
    const uCol = buildCorinthianColumn(5.78, 0.36, roseMarbleMat, marbleMat);
    uCol.position.set(ux, 5.17, southExtZ + 0.26);
    atriumGroup.add(uCol);
  }

  // Grand Palladian central window + 4 arched clerestory windows across upper South facade
  for (const [wx, wWidth, wHeight] of [
    [-9.4, 1.85, 3.2],
    [-5.7, 1.85, 3.2],
    [0, 3.1, 3.9],
    [5.7, 1.85, 3.2],
    [9.4, 1.85, 3.2],
  ] as Array<[number, number, number]>) {
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(wWidth + 0.36, wHeight + 0.32, 0.24), marbleMat);
    wFrame.position.set(wx, 7.85, southExtZ + 0.08);
    const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(wWidth, wHeight), extWindowMat);
    wGlass.position.set(wx, 7.85, southExtZ + 0.21);
    const wArch = new THREE.Mesh(
      new THREE.TorusGeometry(wWidth / 2, 0.11, 8, 18, Math.PI),
      marbleMat
    );
    wArch.position.set(wx, 7.85 + wHeight / 2, southExtZ + 0.2);
    atriumGroup.add(wFrame, wGlass, wArch);
  }

  // Upper Temple Entablature Cornice (y = 11.18) & Roof Cornice (y = 13.95)
  const extUpperFrieze = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.7, 0.52, 0.78),
    marbleMat
  );
  extUpperFrieze.position.set(0, 11.22, southExtZ + 0.14);
  const extRoofCornice = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2 + 0.9, 0.44, 0.86),
    marbleMat
  );
  extRoofCornice.position.set(0, 13.98, southExtZ + 0.18);
  atriumGroup.add(extUpperFrieze, extRoofCornice);

  // Monumental Triangular Classical Temple Pediment crowning the South Skyline Roofline (y = 14.2 .. 17.55)
  const southPedShape = new THREE.Shape();
  southPedShape.moveTo(-11.8, 0);
  southPedShape.lineTo(11.8, 0);
  southPedShape.lineTo(0, 3.35);
  southPedShape.closePath();
  const southPedMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(southPedShape, { depth: 0.72, bevelEnabled: false }),
    marbleMat
  );
  southPedMesh.position.set(0, 14.2, southExtZ - 0.18);
  atriumGroup.add(southPedMesh);

  const southPedCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 22), crestMat);
  southPedCrest.rotation.x = Math.PI / 2;
  southPedCrest.position.set(0, 15.56, southExtZ + 0.56);
  atriumGroup.add(southPedCrest);

  // Skyline Gauntlet Archway Frame & Highscore Monument at South Entrance (facing -Z into hall, strictly inside facade!)
  const parkourGroup = new THREE.Group();
  parkourGroup.position.set(0, 0, layout.hallMaxZ);
  parkourGroup.rotation.y = Math.PI; // local +Z points back into Atrium Hall (-Z world)
  atriumGroup.add(parkourGroup);

  const gauntletAccent = new THREE.Color('#FB7185');
  const gauntletFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: gauntletAccent,
    emissiveIntensity: 1.35,
    roughness: 0.3,
    metalness: 0.65,
  });
  const gJambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.3), gauntletFrameMat);
  gJambL.position.set(-halfDoor + 0.08, 1.58, 0.15);
  const gJambR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.16, 0.3), gauntletFrameMat);
  gJambR.position.set(halfDoor - 0.08, 1.58, 0.15);
  const gHead = new THREE.Mesh(
    new THREE.BoxGeometry(layout.doorOpeningWidth - 0.01, 0.18, 0.3),
    gauntletFrameMat
  );
  gHead.position.set(0, 3.25, 0.15);
  parkourGroup.add(gJambL, gJambR, gHead);

  const pMarqueeTex = textures.createParkourMarqueeTexture();
  const pMarqueeFaceMat = new THREE.MeshStandardMaterial({
    map: pMarqueeTex,
    emissiveMap: pMarqueeTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.92,
    roughness: 0.28,
  });
  const pMarquee = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.24, 0.18), [
    brassMat,
    brassMat,
    brassMat,
    brassMat,
    pMarqueeFaceMat,
    brassMat,
  ]);
  pMarquee.position.set(0, 3.98, 0.42);
  parkourGroup.add(pMarquee);

  const pRunner = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.025, 2.4),
    new THREE.MeshStandardMaterial({
      color: gauntletAccent,
      emissive: gauntletAccent,
      emissiveIntensity: 0.3,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  pRunner.position.set(0, 0.018, 1.2);
  parkourGroup.add(pRunner);

  // Live 3D Highscore Monument right beside the South Gauntlet entrance
  const leaderboardSign = textures.createParkourLeaderboardTexture();
  const monGroup = new THREE.Group();
  monGroup.position.set(3.85, 0, 1.35);
  monGroup.rotation.y = -0.32;
  addContactShadow(monGroup, textures, 1.2, 0.42);

  const monPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 0.58), marbleMat);
  monPlinth.position.y = 0.39;
  monGroup.add(monPlinth);

  const monBoardMat = new THREE.MeshStandardMaterial({
    map: leaderboardSign.texture,
    emissiveMap: leaderboardSign.texture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.86,
    roughness: 0.28,
  });
  const monBoard = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.48, 0.18), [
    brassMat,
    brassMat,
    brassMat,
    brassMat,
    monBoardMat,
    brassMat,
  ]);
  monBoard.position.y = 1.52;
  monGroup.add(monBoard);
  parkourGroup.add(monGroup);

  // 7. Vaulted Wrought-Iron & Luminous Glass Skylight Roof (non-intersecting panes!)
  const skylightGroup = new THREE.Group();
  const skylightGlassMat = new THREE.MeshStandardMaterial({
    map: textures.atriumSkylightGlass,
    emissiveMap: textures.atriumSkylightGlass,
    emissive: new THREE.Color(0xcbdaf0),
    emissiveIntensity: 0.36,
    roughness: 0.28,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  const slopeSpan = 5.8;
  const slopeRise = 3.2;
  const slopeLen = Math.hypot(slopeSpan, slopeRise);
  const slopeAngle = Math.atan2(slopeRise, slopeSpan);
  const roofLength = layout.hallLength - 0.6;

  for (const side of [-1, 1]) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * (layout.hallHalfWidth - slopeSpan / 2), 15.65, layout.hallCenterZ);
    wingPivot.rotation.z = -side * slopeAngle;
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(slopeLen - 0.22, roofLength - 0.3),
      skylightGlassMat
    );
    panel.rotation.x = Math.PI / 2;
    wingPivot.add(panel);
    skylightGroup.add(wingPivot);
  }

  // Central Raised Coffered Skylight Canopy (strictly between ±5.35 so zero wing glass overlap)
  const centerSkylight = new THREE.Mesh(
    new THREE.PlaneGeometry(10.6, roofLength - 0.3),
    skylightGlassMat
  );
  centerSkylight.rotation.x = Math.PI / 2;
  centerSkylight.position.set(0, 17.28, layout.hallCenterZ);
  skylightGroup.add(centerSkylight);

  // Exact trapezoidal North & South Gable Glazing (zero overlap with center or wing glass)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-11.0, 14.02);
  gableShape.lineTo(11.0, 14.02);
  gableShape.lineTo(5.32, 17.22);
  gableShape.lineTo(-5.32, 17.22);
  gableShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gableShape);
  for (const gableZ of [layout.hallMinZ + 0.32, layout.hallMaxZ - 0.32]) {
    const endSkylight = new THREE.Mesh(gableGeo, skylightGlassMat);
    endSkylight.position.set(0, 0, gableZ);
    skylightGroup.add(endSkylight);
  }

  // Transverse Dark Wrought-Iron Roof Trusses (inset cleanly inside North & South gables so zero tips poke outside roof)
  for (let pz = layout.hallMinZ + 0.3; pz <= layout.hallMaxZ - 0.2; pz += layout.baySpacing) {
    const clampedPz = Math.max(layout.hallMinZ + 0.85, Math.min(layout.hallMaxZ - 0.85, pz));
    const centerBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.32, 0.28), ironMat);
    centerBeam.position.set(0, 17.12, clampedPz);
    skylightGroup.add(centerBeam);

    for (const side of [-1, 1]) {
      const slopeBeam = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.2, 0.32, 0.28), ironMat);
      slopeBeam.position.set(side * (layout.hallHalfWidth - slopeSpan / 2), 15.5, clampedPz);
      slopeBeam.rotation.z = -side * slopeAngle;
      skylightGroup.add(slopeBeam);
    }
  }

  // Diagonal Corner Hip Trusses + Open Iron Filigree Coffer Frieze (strictly inset inside North/South gable glass)
  const beamSpanLen = roofLength - 0.85;
  for (const sx of [-1, 1]) {
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, beamSpanLen), ironMat);
    purlin.position.set(sx * 11.1, 14.05, layout.hallCenterZ);
    skylightGroup.add(purlin);

    const upperPurlin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, beamSpanLen), ironMat);
    upperPurlin.position.set(sx * 5.4, 17.12, layout.hallCenterZ);
    skylightGroup.add(upperPurlin);

    const lowerChord = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, beamSpanLen), ironMat);
    lowerChord.position.set(sx * 5.4, 16.25, layout.hallCenterZ);
    skylightGroup.add(lowerChord);

    const strutCount = Math.round(layout.hallLength * 0.86);
    const strutGeo = new THREE.BoxGeometry(0.12, 0.9, 0.1);
    const struts = new THREE.InstancedMesh(strutGeo, ironMat, strutCount);
    const sDummy = new THREE.Object3D();
    for (let i = 0; i < strutCount; i++) {
      const sz = layout.hallCenterZ - roofLength / 2 + 0.5 + (i / (strutCount - 1)) * (roofLength - 1.0);
      sDummy.position.set(sx * 5.4, 16.7, sz);
      sDummy.rotation.set(i % 2 === 0 ? 0.52 : -0.52, 0, 0);
      sDummy.updateMatrix();
      struts.setMatrixAt(i, sDummy.matrix);
    }
    struts.computeBoundingSphere();
    skylightGroup.add(struts);

    for (const sz of [-1, 1]) {
      const p1 = new THREE.Vector3(
        sx * 11.0,
        14.05,
        sz < 0 ? layout.hallMinZ + 0.85 : layout.hallMaxZ - 0.85
      );
      const p2 = new THREE.Vector3(
        sx * 5.4,
        17.12,
        sz < 0 ? layout.hallMinZ + 6.2 : layout.hallMaxZ - 6.2
      );
      const diagLen = p1.distanceTo(p2);
      const hipBeam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, diagLen), ironMat);
      hipBeam.position.copy(p1).add(p2).multiplyScalar(0.5);
      hipBeam.lookAt(p2);
      skylightGroup.add(hipBeam);
    }
  }

  atriumGroup.add(skylightGroup);

  buildAtriumExterior(atriumGroup, layout, textures);

  scene.add(atriumGroup);

  const dropDummy = new THREE.Object3D();

  return {
    updateLeaderboard: leaderboardSign.update,
    update: (elapsed: number) => {
      skyMat.uniforms.uTime.value = elapsed;
      fountainWaterMat.uniforms.uTime.value = elapsed;

      // Animate sunlit water fountain jets and cascading bowl droplets
      for (let i = 0; i < dropCount; i++) {
        const spec = dropSpecs[i];
        const t = (elapsed * spec.speed + spec.phase) % 1;
        let radius: number;
        let y: number;
        if (spec.tier === 0) {
          // Central rising jet plume arcing from finial y=2.55 down to upper bowl y=1.48
          radius = 0.04 + t * 0.42;
          y = 2.52 + 1.15 * Math.sin(t * Math.PI) - t * 1.05;
        } else if (spec.tier === 1) {
          // Upper bowl overflow curtain falling into middle bowl (y=1.45 -> y=0.36)
          radius = 0.52 + t * 0.45;
          y = 2.1 - t * 0.72 * t;
        } else {
          // Middle bowl cascade spilling into main octagonal pool (y=1.32 -> y=0.35)
          radius = 1.02 + t * 0.62;
          y = 1.32 - t * 0.96 * t;
        }
        const a = spec.angle + elapsed * 0.25;
        dropDummy.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
        const s = 0.65 + Math.sin(t * Math.PI) * 0.55;
        dropDummy.scale.setScalar(s);
        dropDummy.updateMatrix();
        waterDrops.setMatrixAt(i, dropDummy.matrix);
      }
      waterDrops.instanceMatrix.needsUpdate = true;

      // Animate fluttering Conservatory butterflies above garden beds
      for (let i = 0; i < butterflyCount; i++) {
        const b = butterflySpecs[i];
        const t = elapsed * b.speed + b.phase;
        const bx = b.cx + Math.cos(t) * b.rx;
        const bz = b.cz + Math.sin(t * 1.3) * b.rz;
        const by = b.baseY + Math.sin(t * 2.7) * 0.22;
        const heading = Math.atan2(Math.cos(t * 1.3) * b.rz * 1.3, -Math.sin(t) * b.rx);
        const flap = Math.sin(elapsed * 14.0 + b.phase * 3.0) * 0.72;

        for (let w = 0; w < 2; w++) {
          const side = w === 0 ? -1 : 1;
          dropDummy.position.set(bx, by, bz);
          dropDummy.rotation.set(Math.PI / 2, heading, side * flap);
          dropDummy.scale.set(1, 1, 1);
          dropDummy.translateX(side * 0.065);
          dropDummy.updateMatrix();
          butterflyWings.setMatrixAt(i * 2 + w, dropDummy.matrix);
        }
      }
      butterflyWings.instanceMatrix.needsUpdate = true;
    },
  };
}
