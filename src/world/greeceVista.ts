import * as THREE from 'three';

export interface GreeceVistaContext {
  update: (elapsed: number) => void;
}

interface SailboatSpec {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  speedX: number;
  rangeX: number;
  phase: number;
}

/** Builds a miniature classical Doric Parthenon temple (stepped stylobate, columns, entablature, pediment, roof). */
function buildParthenonTemple(
  scale: number,
  marbleMat: THREE.Material,
  terracottaMat: THREE.Material,
  goldMat: THREE.Material,
  darkCellaMat: THREE.Material
): THREE.Group {
  const temple = new THREE.Group();
  const colsX = 6;
  const colsZ = 10;
  const spanW = 14;
  const spanD = 24;

  // Three-stepped Crepidoma / Stylobate
  for (let s = 0; s < 3; s++) {
    const pad = (2 - s) * 0.7;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(spanW + pad * 2, 0.48, spanD + pad * 2),
      marbleMat
    );
    step.position.y = s * 0.48 + 0.24;
    temple.add(step);
  }

  const deckY = 1.44;
  const colH = 5.4;

  // Inner Cella sanctuary walls
  const cella = new THREE.Mesh(
    new THREE.BoxGeometry(spanW - 4.2, colH - 0.3, spanD - 5.2),
    darkCellaMat
  );
  cella.position.y = deckY + (colH - 0.3) / 2;
  temple.add(cella);

  // Peristyle Doric columns around perimeter (instanced)
  const colPositions: Array<[number, number]> = [];
  for (let ix = 0; ix < colsX; ix++) {
    const x = -spanW / 2 + 0.8 + (ix / (colsX - 1)) * (spanW - 1.6);
    for (let iz = 0; iz < colsZ; iz++) {
      if (ix > 0 && ix < colsX - 1 && iz > 0 && iz < colsZ - 1) continue;
      const z = -spanD / 2 + 0.8 + (iz / (colsZ - 1)) * (spanD - 1.6);
      colPositions.push([x, z]);
    }
  }

  const colGeo = new THREE.CylinderGeometry(0.38, 0.48, colH, 10);
  const colsMesh = new THREE.InstancedMesh(colGeo, marbleMat, colPositions.length);
  const capGeo = new THREE.BoxGeometry(1.02, 0.28, 1.02);
  const capsMesh = new THREE.InstancedMesh(capGeo, marbleMat, colPositions.length);
  const dummy = new THREE.Object3D();

  colPositions.forEach(([cx, cz], idx) => {
    dummy.position.set(cx, deckY + colH / 2, cz);
    dummy.updateMatrix();
    colsMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(cx, deckY + colH - 0.14, cz);
    dummy.updateMatrix();
    capsMesh.setMatrixAt(idx, dummy.matrix);
  });
  colsMesh.computeBoundingSphere();
  capsMesh.computeBoundingSphere();
  temple.add(colsMesh, capsMesh);

  // Architrave & Frieze Entablature
  const entabY = deckY + colH + 0.52;
  const entablature = new THREE.Mesh(
    new THREE.BoxGeometry(spanW + 0.35, 1.04, spanD + 0.35),
    marbleMat
  );
  entablature.position.y = entabY;
  temple.add(entablature);

  // Sloped Terracotta Roof Wings + Triangular Pediments
  const roofBaseY = entabY + 0.52;
  const roofHalfW = (spanW + 1.0) / 2;
  const roofPeakH = 2.4;
  const slopeLen = Math.hypot(roofHalfW, roofPeakH);
  const slopeAngle = Math.atan2(roofPeakH, roofHalfW);

  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen, 0.28, spanD + 1.1),
      terracottaMat
    );
    slope.position.set(side * (roofHalfW / 2), roofBaseY + roofPeakH / 2, 0);
    slope.rotation.z = -side * slopeAngle;
    temple.add(slope);
  }

  const pedShape = new THREE.Shape();
  pedShape.moveTo(-spanW / 2 - 0.1, 0);
  pedShape.lineTo(spanW / 2 + 0.1, 0);
  pedShape.lineTo(0, roofPeakH - 0.08);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.45, bevelEnabled: false });
  pedGeo.translate(0, 0, -0.225);

  for (const endZ of [-spanD / 2 + 0.1, spanD / 2 - 0.1]) {
    const ped = new THREE.Mesh(pedGeo, marbleMat);
    ped.position.set(0, roofBaseY, endZ);
    temple.add(ped);

    const acroterion = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), goldMat);
    acroterion.position.set(0, roofBaseY + roofPeakH + 0.35, endZ);
    temple.add(acroterion);
  }

  temple.scale.setScalar(scale);
  return temple;
}

/** Builds a circular Greek Tholos sanctuary (Delphic/Epidaurus style). */
function buildTholosSanctuary(
  scale: number,
  marbleMat: THREE.Material,
  terracottaMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const tholos = new THREE.Group();
  const radius = 5.2;
  const colCount = 12;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.9, radius + 1.3, 1.1, 20), marbleMat);
  base.position.y = 0.55;
  tholos.add(base);

  const colGeo = new THREE.CylinderGeometry(0.28, 0.35, 4.2, 10);
  const cols = new THREE.InstancedMesh(colGeo, marbleMat, colCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < colCount; i++) {
    const a = (i / colCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius, 1.1 + 2.1, Math.sin(a) * radius);
    dummy.updateMatrix();
    cols.setMatrixAt(i, dummy.matrix);
  }
  cols.computeBoundingSphere();
  tholos.add(cols);

  const entab = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.55, radius + 0.55, 0.72, 20), marbleMat);
  entab.position.y = 5.66;
  tholos.add(entab);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(radius + 1.0, 2.35, 20), terracottaMat);
  roof.position.y = 7.18;
  tholos.add(roof);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), goldMat);
  finial.position.y = 8.45;
  tholos.add(finial);

  tholos.scale.setScalar(scale);
  return tholos;
}

/** Builds a semi-circular stepped Greek hillside amphitheater. */
function buildAmphitheater(marbleMat: THREE.Material, stoneMat: THREE.Material): THREE.Group {
  const theater = new THREE.Group();
  const orchestra = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.35, 18), marbleMat);
  orchestra.position.y = 0.18;
  theater.add(orchestra);

  for (let ring = 0; ring < 6; ring++) {
    const r = 4.2 + ring * 1.15;
    const h = 0.52 + ring * 0.56;
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(r + 0.9, r + 1.1, h, 20, 1, false, -Math.PI * 0.12, Math.PI * 1.24),
      ring % 2 === 0 ? marbleMat : stoneMat
    );
    tier.position.y = h / 2;
    theater.add(tier);
  }
  return theater;
}

/**
 * Builds the endless Ancient Greece world around the Skyline Gauntlet parkour course:
 * sunlit Aegean Sea extending to the horizon, layered Cycladic islands & mountain ridges,
 * marble Parthenon acropolis, circular Tholos sanctuary, coastal amphitheater, viaduct arches,
 * sunken ruins beneath the jumps, cypress/olive groves, whitewashed villages, and gliding sailboats.
 */
export function buildAncientGreeceVista(
  parentGroup: THREE.Group,
  fogColorHex = 0xc4d0de
): GreeceVistaContext {
  const vista = new THREE.Group();
  vista.name = 'AncientGreeceVista';

  const fogColor = new THREE.Color(fogColorHex);

  // 1. Infinite-Looking Shimmering Aegean Sea (sits at y = -12.5, strictly below Atrium y = 0)
  const seaMat = new THREE.ShaderMaterial({
    toneMapped: true,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: fogColor },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vLocalXZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vLocalXZ = position.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      varying vec2 vLocalXZ;
      uniform float uTime;
      uniform vec3 uFogColor;

      void main() {
        float dist = length(vWorldPos.xz - vec2(0.0, 28.0));

        // Sunlit Aegean turquoise shallows -> deep cobalt offshore
        vec3 shallow = vec3(0.08, 0.38, 0.48);
        vec3 deepSea = vec3(0.03, 0.16, 0.30);

        float coastBand = exp(-pow(abs(vLocalXZ.x) / 48.0, 2.0)) * smoothstep(-260.0, 10.0, vLocalXZ.y);
        vec3 water = mix(deepSea, shallow, clamp(coastBand * 0.72 + 0.18, 0.0, 1.0));

        // Subtle dual-wave shimmer & sunlit specular sparkle
        float w1 = sin(vWorldPos.x * 0.28 + uTime * 1.15 + vWorldPos.z * 0.14);
        float w2 = cos(vWorldPos.z * 0.34 - uTime * 0.9 + vWorldPos.x * 0.11);
        float glint = smoothstep(0.62, 0.98, (w1 * w2 + 1.0) * 0.5);
        water += vec3(0.12, 0.20, 0.24) * glint * (1.0 - smoothstep(45.0, 250.0, dist));
        water += vec3(0.025, 0.05, 0.07) * w1 * 0.35;

        // Smooth atmospheric haze blending seamlessly into horizon sky dome
        float haze = smoothstep(130.0, 345.0, dist);
        vec3 col = mix(water, uFogColor, haze);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const seaGeo = new THREE.PlaneGeometry(840, 560, 1, 1);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(0, -12.5, -210);
  vista.add(seaMesh);

  // Shared Greek Architectural & Landscape Materials
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xc8b89b,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: true,
  });
  const warmCliffMat = new THREE.MeshStandardMaterial({
    color: 0xa68d6f,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const scrubGrassMat = new THREE.MeshStandardMaterial({
    color: 0x6b7f4f,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const greekMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xd9cfc0,
    roughness: 0.46,
    metalness: 0.06,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb45c3e,
    roughness: 0.72,
    metalness: 0.04,
  });
  const whitewashMat = new THREE.MeshStandardMaterial({
    color: 0xdad4ca,
    roughness: 0.78,
    metalness: 0.02,
  });
  const goldBronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc9963b,
    roughness: 0.32,
    metalness: 0.78,
  });
  const darkCellaMat = new THREE.MeshStandardMaterial({
    color: 0x3b3026,
    roughness: 0.85,
  });
  const distantMountainMat = new THREE.MeshStandardMaterial({
    color: 0x7b8ea3,
    roughness: 0.95,
    flatShading: true,
  });
  const farMountainMat = new THREE.MeshStandardMaterial({
    color: 0x99abc0,
    roughness: 0.96,
    flatShading: true,
  });

  // 2. Sunken Marble Gorge & Classical Ruins Directly Beneath the Parkour (y = -12.4 .. -5.2)
  // Always safely well below the fall-reset threshold (-1.1m) so players look into a sun-drenched ruin gulf
  const ruinGorgeSpecs: Array<{
    x: number;
    z: number;
    rTop: number;
    rBot: number;
    h: number;
    grass: boolean;
  }> = [
    { x: -12.5, z: -16, rTop: 5.2, rBot: 7.4, h: 6.4, grass: true },
    { x: 13.0, z: -20, rTop: 5.5, rBot: 7.8, h: 6.8, grass: true },
    { x: -14.0, z: -42, rTop: 6.2, rBot: 8.8, h: 7.2, grass: true },
    { x: 15.0, z: -46, rTop: 6.4, rBot: 9.0, h: 7.4, grass: true },
    { x: -3.2, z: -24, rTop: 3.6, rBot: 5.4, h: 2.2, grass: false }, // shallow turquoise shoal
    { x: 4.1, z: -49, rTop: 4.2, rBot: 6.2, h: 2.0, grass: false },
  ];
  for (const r of ruinGorgeSpecs) {
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(r.rTop, r.rBot, r.h, 8),
      warmCliffMat
    );
    mound.position.set(r.x, -12.5 + r.h / 2, r.z);
    vista.add(mound);
    if (r.grass) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(r.rTop * 0.92, r.rTop * 1.02, 0.55, 8),
        scrubGrassMat
      );
      cap.position.set(r.x, -12.5 + r.h + 0.15, r.z);
      vista.add(cap);
    }
  }

  // Ruined Viaduct / Aqueduct Arches flanking the gorge on left & right (|lx| = 16..34)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const az = -14 - i * 11.5;
      const ax = side * (16.5 + i * 2.1);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.2, 2.2), limestoneMat);
      pier.position.set(ax, -8.4, az);
      vista.add(pier);

      if (i < 3) {
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 11.5), limestoneMat);
        lintel.position.set(ax + side * 1.05, -3.7, az - 5.75);
        lintel.rotation.y = side * -0.18;
        vista.add(lintel);
      }
    }
  }

  // 3. Flanking Coastal Headlands, Terraced Hills & Monumental Greek Landmarks
  const addTerracedHill = (
    x: number,
    z: number,
    topY: number,
    radiusX: number,
    radiusZ: number,
    hasGrassCap = true
  ) => {
    const h = topY - -12.5;
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(radiusX * 0.78, radiusX, h, 9), warmCliffMat);
    hill.scale.set(1, 1, radiusZ / radiusX);
    hill.position.set(x, -12.5 + h / 2, z);
    vista.add(hill);

    if (hasGrassCap) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusX * 0.74, radiusX * 0.8, 0.9, 9),
        scrubGrassMat
      );
      cap.scale.set(1, 1, radiusZ / radiusX);
      cap.position.set(x, topY - 0.1, z);
      vista.add(cap);
    }
  };

  // Left (East from viewer looking South) Promontory with Grand Acropolis Parthenon
  addTerracedHill(-44, -76, 4.5, 22, 20, true);
  addTerracedHill(-52, -46, 0.5, 19, 17, true);
  const mainParthenon = buildParthenonTemple(
    0.88,
    greekMarbleMat,
    terracottaMat,
    goldBronzeMat,
    darkCellaMat
  );
  mainParthenon.position.set(-44, 4.85, -76);
  mainParthenon.rotation.y = 0.52;
  vista.add(mainParthenon);

  // Right (West from viewer) Coastal Sanctuary with Circular Tholos & Amphitheater
  addTerracedHill(40, -64, 2.2, 20, 18, true);
  addTerracedHill(34, -34, -2.5, 15, 13, true);
  const tholos = buildTholosSanctuary(0.95, greekMarbleMat, terracottaMat, goldBronzeMat);
  tholos.position.set(40, 2.55, -64);
  vista.add(tholos);

  const theater = buildAmphitheater(greekMarbleMat, limestoneMat);
  theater.position.set(34, -2.2, -34);
  theater.rotation.y = -0.85;
  theater.scale.setScalar(0.85);
  vista.add(theater);

  // Towering Central Acropolis Citadel straight ahead past Stage 15 Summit!
  addTerracedHill(8, -118, 9.5, 32, 26, true);
  addTerracedHill(-14, -124, 5.5, 22, 20, true);
  const horizonParthenon = buildParthenonTemple(
    1.22,
    greekMarbleMat,
    terracottaMat,
    goldBronzeMat,
    darkCellaMat
  );
  horizonParthenon.position.set(8, 9.9, -118);
  horizonParthenon.rotation.y = -0.24;
  vista.add(horizonParthenon);

  // Additional Side Coastal Headlands framing East/West horizon (kept clear of Atrium & side rooms)
  addTerracedHill(-84, -26, 3.0, 28, 24, true);
  addTerracedHill(86, -24, 2.5, 28, 24, true);
  addTerracedHill(-88, -92, 6.5, 30, 26, true);
  addTerracedHill(92, -98, 7.0, 32, 26, true);

  // 4. Endless Cycladic Archipelago & Layered Peloponnesian Mountain Ranges (115m .. 340m)
  const midIslands: Array<[number, number, number, number, number]> = [
    [-125, -155, 16, 46, 34],
    [-48, -172, 18, 52, 36],
    [52, -168, 20, 56, 38],
    [136, -150, 17, 48, 34],
    [-190, -110, 14, 42, 32],
    [195, -108, 15, 44, 34],
  ];
  for (const [ix, iz, topY, rx, rz] of midIslands) {
    const h = topY - -12.5;
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(rx, h * 1.15, 7),
      distantMountainMat
    );
    peak.scale.set(1, 1, rz / rx);
    peak.position.set(ix, -12.5 + (h * 1.15) / 2, iz);
    vista.add(peak);
  }

  // Far Horizon Mountain Wall Rings fading gracefully into haze (z = -220 .. -330)
  const farPeaks: Array<[number, number, number, number]> = [
    [-260, -240, 74, 52],
    [-185, -265, 82, 64],
    [-95, -280, 92, 70],
    [0, -295, 96, 76],
    [102, -280, 88, 68],
    [192, -260, 80, 62],
    [270, -235, 72, 50],
    [-290, -150, 65, 42],
    [295, -145, 68, 44],
  ];
  for (const [fx, fz, rad, height] of farPeaks) {
    const ridge = new THREE.Mesh(
      new THREE.ConeGeometry(rad, height, 6),
      farMountainMat
    );
    ridge.position.set(fx, -12.5 + height / 2, fz);
    ridge.rotation.y = (fx + fz) * 0.01;
    vista.add(ridge);
  }

  // 5. Instanced Mediterranean Flora, Whitewashed Greek Villages & Classical Column Ruins
  const cypressSpecs: Array<[number, number, number, number]> = [];
  const addCypressCluster = (cx: number, cy: number, cz: number, count: number, spread: number) => {
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + cx;
      const d = ((i + 0.5) / count) * spread;
      const s = 0.85 + ((i * 37) % 10) * 0.06;
      cypressSpecs.push([cx + Math.cos(a) * d, cy, cz + Math.sin(a) * d, s]);
    }
  };
  addCypressCluster(-44, 4.8, -76, 18, 17);
  addCypressCluster(-52, 0.8, -46, 14, 14);
  addCypressCluster(40, 2.5, -64, 16, 16);
  addCypressCluster(34, -2.1, -34, 10, 11);
  addCypressCluster(8, 9.8, -118, 22, 24);
  addCypressCluster(-14, 5.8, -124, 14, 16);
  addCypressCluster(-84, 3.3, -26, 16, 20);
  addCypressCluster(86, 2.8, -24, 16, 20);
  addCypressCluster(-12.5, -5.8, -16, 5, 3.8);
  addCypressCluster(13.0, -5.4, -20, 5, 3.8);
  addCypressCluster(-14.0, -5.0, -42, 6, 4.4);
  addCypressCluster(15.0, -4.8, -46, 6, 4.4);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
  const cypressLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2d4a31,
    roughness: 0.88,
    flatShading: true,
  });
  const oliveLeafMat = new THREE.MeshStandardMaterial({
    color: 0x6f875e,
    roughness: 0.86,
    flatShading: true,
  });

  const cTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6),
    trunkMat,
    cypressSpecs.length
  );
  const cCrowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.85, 5.2, 7),
    cypressLeafMat,
    cypressSpecs.length
  );
  const dummy = new THREE.Object3D();
  cypressSpecs.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y + 0.65 * s, z);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    cTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 3.4 * s, z);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    cCrowns.setMatrixAt(i, dummy.matrix);
  });
  cTrunks.computeBoundingSphere();
  cCrowns.computeBoundingSphere();
  vista.add(cTrunks, cCrowns);

  // Olive Trees
  const oliveSpecs = cypressSpecs
    .filter((_, idx) => idx % 2 === 0)
    .map(([x, y, z, s], i) => [x + (i % 3 - 1) * 1.4, y, z + ((i % 2) * 2 - 1) * 1.2, s * 0.95]);
  const oCrowns = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.35, 0),
    oliveLeafMat,
    oliveSpecs.length
  );
  oliveSpecs.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y + 1.8 * s, z);
    dummy.scale.set(s * 1.2, s * 0.85, s * 1.1);
    dummy.updateMatrix();
    oCrowns.setMatrixAt(i, dummy.matrix);
  });
  oCrowns.computeBoundingSphere();
  vista.add(oCrowns);

  // Scattered Whitewashed Greek Villages & Terracotta Roofs on Coastal Slopes
  const villageSpecs: Array<[number, number, number, number, number]> = [];
  const addVillage = (cx: number, cy: number, cz: number, count: number, spread: number) => {
    for (let i = 0; i < count; i++) {
      const a = i * 1.9 + cz * 0.1;
      const d = 3 + ((i * 2.1) % spread);
      const sx = 2.0 + ((i * 7) % 3) * 0.7;
      const sy = 1.6 + ((i * 5) % 3) * 0.65;
      villageSpecs.push([cx + Math.cos(a) * d, cy, cz + Math.sin(a) * d, sx, sy]);
    }
  };
  addVillage(-52, 0.9, -46, 14, 11);
  addVillage(-84, 3.4, -26, 18, 15);
  addVillage(86, 2.9, -24, 18, 15);
  addVillage(-14, 5.9, -124, 16, 13);
  addVillage(-88, 6.9, -92, 16, 15);
  addVillage(92, 7.4, -98, 16, 15);

  const houses = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    whitewashMat,
    villageSpecs.length
  );
  const roofs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.12, 0.28, 1.12),
    terracottaMat,
    villageSpecs.length
  );
  villageSpecs.forEach(([x, y, z, sx, sy], i) => {
    dummy.position.set(x, y + sy / 2, z);
    dummy.scale.set(sx, sy, sx * 0.88);
    dummy.rotation.y = (i * 0.73) % Math.PI;
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + sy + 0.14, z);
    dummy.scale.set(sx, 1, sx * 0.88);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
  });
  houses.computeBoundingSphere();
  roofs.computeBoundingSphere();
  vista.add(houses, roofs);

  // Sunken & Ruined Doric Columns rising from the turquoise shallows below the course
  const ruinColumnCoords: Array<[number, number, number, number]> = [
    [-3.2, -10.3, -24, 3.6],
    [-4.8, -12.3, -26, 2.8],
    [4.1, -10.5, -49, 4.1],
    [5.6, -12.2, -51, 3.1],
    [-9.5, -12.2, -33, 4.8],
    [9.2, -12.2, -31, 4.4],
    [-12.2, -6.1, -15, 3.2],
    [12.8, -5.6, -19, 3.5],
  ];
  const ruinCols = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.42, 0.5, 1, 10),
    greekMarbleMat,
    ruinColumnCoords.length
  );
  ruinColumnCoords.forEach(([rx, ry, rz, h], i) => {
    dummy.position.set(rx, ry + h / 2, rz);
    dummy.scale.set(1, h, 1);
    dummy.rotation.set(0, 0, (i % 3 === 0 ? 0.08 : 0) * (i % 2 === 0 ? 1 : -1));
    dummy.updateMatrix();
    ruinCols.setMatrixAt(i, dummy.matrix);
  });
  ruinCols.computeBoundingSphere();
  vista.add(ruinCols);

  // 6. Gliding Ancient Greek Sailboats across the Aegean Sea
  const boats: SailboatSpec[] = [];
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 });
  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  const boatPlacements: Array<[number, number, number, number]> = [
    [-24, -82, 1.35, 18],
    [22, -96, -1.15, 22],
    [-64, -120, 1.5, 26],
    [68, -116, -1.4, 24],
    [0, -148, 1.2, 30],
    [-108, -68, 1.1, 18],
    [110, -72, -1.2, 20],
  ];

  boatPlacements.forEach(([bx, bz, speedX, rangeX], idx) => {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 1.45), hullMat);
    hull.position.y = 0.25;
    boat.add(hull);

    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 4), hullMat);
    prow.rotation.z = -Math.PI / 2;
    prow.position.set(2.8, 0.35, 0);
    boat.add(prow);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 6), hullMat);
    mast.position.set(0.1, 2.5, 0);
    boat.add(mast);

    const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.9), sailMat);
    sail.position.set(0.35, 2.75, 0);
    sail.rotation.y = Math.PI / 2;
    boat.add(sail);

    boat.position.set(bx, -12.45, bz);
    if (speedX < 0) boat.rotation.y = Math.PI;
    vista.add(boat);

    boats.push({
      group: boat,
      baseX: bx,
      baseZ: bz,
      speedX,
      rangeX,
      phase: idx * 1.35,
    });
  });

  parentGroup.add(vista);

  return {
    update: (elapsed: number) => {
      seaMat.uniforms.uTime.value = elapsed;
      for (const b of boats) {
        const offset = Math.sin(elapsed * 0.08 * Math.abs(b.speedX) + b.phase) * b.rangeX;
        const dir = Math.cos(elapsed * 0.08 * Math.abs(b.speedX) + b.phase) * b.speedX;
        b.group.position.x = b.baseX + offset;
        b.group.position.y = -12.45 + Math.sin(elapsed * 1.4 + b.phase) * 0.08;
        b.group.rotation.z = Math.sin(elapsed * 1.1 + b.phase) * 0.04;
        b.group.rotation.y = dir >= 0 ? 0 : Math.PI;
      }
    },
  };
}
