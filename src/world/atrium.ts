import * as THREE from 'three';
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
  y = 0.015
) {
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity,
    depthWrite: false,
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

/** Builds a glowing classical pedestal globe lamp (newel post light). */
function buildGlobePedestalLamp(
  marbleMat: THREE.Material,
  brassMat: THREE.Material,
  globeMat: THREE.Material
): THREE.Group {
  const lamp = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.66), marbleMat);
  plinth.position.y = 0.12;
  lamp.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.72, 12), marbleMat);
  shaft.position.y = 0.6;
  lamp.add(shaft);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), marbleMat);
  cap.position.y = 1.03;
  lamp.add(cap);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 12), brassMat);
  collar.position.y = 1.16;
  lamp.add(collar);

  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), globeMat);
  globe.position.y = 1.48;
  lamp.add(globe);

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
  topRail.castShadow = true;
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
  textures: TextureLibrary
): AtriumUpdateContext {
  const atriumGroup = new THREE.Group();
  atriumGroup.name = 'LobbyAtrium';

  // 1. Bright Diffused Daylight Sky Dome (visible through glass skylight & South Ancient Greece horizon)
  const skyGeo = new THREE.SphereGeometry(380, 28, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      uTime: { value: 0 },
      uHorizonColor: { value: new THREE.Color(0xc4d0de) },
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
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.15, 1.0);

        vec3 horizon = uHorizonColor;
        vec3 midSky = vec3(0.28, 0.48, 0.72);
        vec3 zenith = vec3(0.42, 0.60, 0.82);

        vec3 col = mix(horizon, midSky, smoothstep(0.01, 0.34, h));
        col = mix(col, zenith, smoothstep(0.34, 0.9, h));

        // Soft diffused sunlit cloud sheen overhead
        float cloud = sin(dir.x * 4.5 + uTime * 0.03) * cos(dir.z * 3.8 - uTime * 0.025);
        col += vec3(0.03, 0.03, 0.03) * smoothstep(0.0, 0.9, cloud) * smoothstep(0.15, 0.7, h);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  atriumGroup.add(new THREE.Mesh(skyGeo, skyMat));

  // Shared Neo-Renaissance Materials
  const mosaicFloorMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMosaic,
    roughness: 0.42,
    metalness: 0.08,
  });
  const rusticatedMat = new THREE.MeshStandardMaterial({
    map: textures.atriumRusticated,
    roughness: 0.72,
    metalness: 0.04,
  });
  const upperStoneMat = new THREE.MeshStandardMaterial({
    map: textures.atriumUpperStone,
    roughness: 0.68,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    roughness: 0.34,
    metalness: 0.06,
  });
  const roseMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xa28f7f,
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

  // 2. Grand Patterned Mosaic Atrium Floor (28.6m wide x 31.2m deep)
  const floorW = layout.aisleOuterHalfWidth * 2 + 0.2;
  const floorL = layout.hallHalfLength * 2 + 0.2;
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(floorW, 0.24, floorL), mosaicFloorMat);
  mainFloor.position.set(0, -0.12, 0);
  mainFloor.receiveShadow = true;
  atriumGroup.add(mainFloor);

  // Subtle brass central floor rosette in front of staircase
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(4.35, 4.55, 36),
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
  floorRing.position.set(0, 0.014, 6.2);
  atriumGroup.add(floorRing);

  // 3. Monumental Grand Central Marble Staircase + Curved Bottom Steps + Split Upper Wings
  const stairsGroup = new THREE.Group();

  // 5 Curved Semi-Circular Bottom Steps projecting toward South (+Z)
  for (let s = 0; s < 5; s++) {
    const r = 3.45 - s * 0.3;
    const h = (s + 1) * 0.17;
    const stepGeo = new THREE.CylinderGeometry(r, r, h, 28, 1, false, -Math.PI / 2, Math.PI);
    const stepMesh = new THREE.Mesh(stepGeo, marbleMat);
    stepMesh.position.set(0, h / 2, 0);
    stepMesh.receiveShadow = true;
    stepMesh.castShadow = true;
    stairsGroup.add(stepMesh);
  }

  // Central Flight (14 crisp marble steps from y=0.85..3.25 across z=0..-7.2)
  const centralSteps = 14;
  const flightRun = 7.2;
  const flightRise = layout.midLandingY - 0.85;
  for (let i = 0; i < centralSteps; i++) {
    const stepD = flightRun / centralSteps;
    const stepH = ((i + 1) / centralSteps) * flightRise + 0.85;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, stepH, stepD + 0.04),
      marbleMat
    );
    step.position.set(0, stepH / 2, -(i + 0.5) * stepD);
    step.receiveShadow = true;
    step.castShadow = true;
    stairsGroup.add(step);
  }

  // Sloped Carved Stone Stair Balustrades flanking the central flight
  const railSlopeAngle = Math.atan2(flightRise, flightRun);
  const railLen = Math.hypot(flightRun, flightRise);
  for (const side of [-1, 1]) {
    const railBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.92, railLen + 0.3),
      marbleMat
    );
    railBase.position.set(side * 2.42, 0.85 + flightRise / 2 + 0.32, -flightRun / 2);
    railBase.rotation.x = railSlopeAngle;
    railBase.castShadow = true;
    stairsGroup.add(railBase);

    // Bottom newel globe lamp (z = 0.05) & Top-of-main-flight globe lamp (z = -7.2)
    const bottomLamp = buildGlobePedestalLamp(marbleMat, brassMat, globeGlowMat);
    bottomLamp.position.set(side * 2.42, 0.82, 0.08);
    stairsGroup.add(bottomLamp);

    const midLamp = buildGlobePedestalLamp(marbleMat, brassMat, globeGlowMat);
    midLamp.position.set(side * 2.42, layout.midLandingY, -7.22);
    stairsGroup.add(midLamp);
  }

  // Mid-Landing Solid Deck + Underlying Arched Masonry Core (x=-3.8..3.8, z=-9.8..-7.2)
  const midLandingDeck = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, layout.midLandingY, 2.6),
    marbleMat
  );
  midLandingDeck.position.set(0, layout.midLandingY / 2, -8.5);
  midLandingDeck.receiveShadow = true;
  midLandingDeck.castShadow = true;
  stairsGroup.add(midLandingDeck);

  // Split West & East Upper Stair Flights (x = ±3.8 -> ±8.6, y = 3.25 -> 5.0)
  const wingSteps = 10;
  const wingRun = 4.8;
  const wingRise = layout.upperGalleryY - layout.midLandingY;
  const wingAngle = Math.atan2(wingRise, wingRun);
  const wingLen = Math.hypot(wingRun, wingRise);

  for (const side of [-1, 1]) {
    for (let i = 0; i < wingSteps; i++) {
      const stepW = wingRun / wingSteps;
      const stepH = layout.midLandingY + ((i + 1) / wingSteps) * wingRise;
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stepW + 0.04, stepH, 2.6),
        marbleMat
      );
      step.position.set(side * (3.8 + (i + 0.5) * stepW), stepH / 2, -8.5);
      step.receiveShadow = true;
      step.castShadow = true;
      stairsGroup.add(step);
    }

    // Front balustrade along wing stair (z = -7.22)
    const wingRail = new THREE.Mesh(
      new THREE.BoxGeometry(wingLen + 0.3, 0.92, 0.34),
      marbleMat
    );
    wingRail.position.set(side * 6.2, layout.midLandingY + wingRise / 2 + 0.42, -7.22);
    wingRail.rotation.z = side * wingAngle;
    wingRail.castShadow = true;
    stairsGroup.add(wingRail);
  }

  // Corner Upper Landing Pads (x = ±8.6..11.2, z = -9.8..-7.2, supporting top of split wings)
  for (const side of [-1, 1]) {
    const cornerSupport = new THREE.Mesh(
      new THREE.BoxGeometry(2.65, 0.48, 2.65),
      marbleMat
    );
    cornerSupport.position.set(side * 9.9, layout.upperGalleryY - 0.24, -8.5);
    cornerSupport.receiveShadow = true;
    stairsGroup.add(cornerSupport);

    const wingFrontBal = buildBalustradeSegment(2.6, marbleMat, 0.96);
    wingFrontBal.position.set(side * 9.9, layout.upperGalleryY, -7.24);
    stairsGroup.add(wingFrontBal);
  }

  atriumGroup.add(stairsGroup);

  // 4. North Under-Terrace Wall & Twin Classical Golden Arched Vestibules (x = ±6.2)
  const northUnderWall = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2, layout.upperGalleryY, 0.5),
    rusticatedMat
  );
  northUnderWall.position.set(0, layout.upperGalleryY / 2, -13.6);
  atriumGroup.add(northUnderWall);

  // Solid front mask walls between the twin vestibule openings & central stairs
  const underMaskCenter = new THREE.Mesh(new THREE.BoxGeometry(8.8, layout.upperGalleryY, 0.45), rusticatedMat);
  underMaskCenter.position.set(0, layout.upperGalleryY / 2, -11.4);
  atriumGroup.add(underMaskCenter);
  for (const side of [-1, 1]) {
    const underMaskOuter = new THREE.Mesh(
      new THREE.BoxGeometry(layout.aisleOuterHalfWidth - 8.0, layout.upperGalleryY, 0.45),
      rusticatedMat
    );
    underMaskOuter.position.set(side * (8.0 + (layout.aisleOuterHalfWidth - 8.0) / 2), layout.upperGalleryY / 2, -11.4);
    atriumGroup.add(underMaskOuter);

    // Glowing Classical Golden Vestibule Niche at x = ±6.2
    const vestArch = new THREE.Mesh(
      createArchWallGeometry(3.6, layout.upperGalleryY, 0.45, 3.1, 3.1),
      rusticatedMat
    );
    vestArch.position.set(side * 6.2, 0, -11.4);
    atriumGroup.add(vestArch);

    const vestGlowBack = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 4.4),
      new THREE.MeshStandardMaterial({
        color: 0xe6c373,
        emissive: 0xd99b38,
        emissiveIntensity: 0.48,
        roughness: 0.5,
      })
    );
    vestGlowBack.position.set(side * 6.2, 2.2, -13.32);
    atriumGroup.add(vestGlowBack);

    // Tall oak-and-glass vestibule portal doors
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.14), ironMat);
    doorFrame.position.set(side * 6.2, 1.6, -13.26);
    atriumGroup.add(doorFrame);

    const doorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 2.8),
      new THREE.MeshStandardMaterial({
        color: 0xffe4a3,
        emissive: 0xffb84d,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    doorGlass.position.set(side * 6.2, 1.6, -13.18);
    atriumGroup.add(doorGlass);
  }

  // 5. Ground-Floor Rusticated Arcade Colonnades & Outer Game Portal Bays (West & East)
  const groundArchGeo = createArchWallGeometry(layout.baySpacing, 2.4, 0.9, 4.5, 0.25);
  const corniceBandGeo = new THREE.BoxGeometry(0.95, 0.42, layout.hallHalfLength * 2);

  for (const side of [-1, 1]) {
    const pierX = side * layout.hallHalfWidth;
    const outerX = side * layout.aisleOuterHalfWidth;

    // 6 Ground-floor rusticated piers along X = ±11.2
    for (let pz = -15.5; pz <= 15.6; pz += layout.baySpacing) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.18, 4.75, 1.18), rusticatedMat);
      pier.position.set(pierX, 2.375, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      atriumGroup.add(pier);

      const pierBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.38, 1.36), marbleMat);
      pierBase.position.set(pierX, 0.19, pz);
      atriumGroup.add(pierBase);

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.26, 1.36), goldenPlasterMat);
      pierCap.position.set(pierX, 4.82, pz);
      atriumGroup.add(pierCap);

      // Glowing warm classical globe wall sconce facing the central atrium
      const sconceArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.12), brassMat);
      sconceArm.position.set(pierX - side * 0.68, 3.35, pz);
      atriumGroup.add(sconceArm);

      const sconceOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), sconceGlowMat);
      sconceOrb.position.set(pierX - side * 0.8, 3.55, pz);
      atriumGroup.add(sconceOrb);
    }

    // Continuous Ground-Floor Cornice Frieze (y = 5.0)
    const groundCornice = new THREE.Mesh(corniceBandGeo, goldenPlasterMat);
    groundCornice.position.set(pierX, 5.02, 0);
    atriumGroup.add(groundCornice);

    // Ground-floor arches spanning each 6.2m bay
    for (const bz of layout.bayZCenters) {
      const archMesh = new THREE.Mesh(groundArchGeo, rusticatedMat);
      archMesh.position.set(pierX, 2.55, bz);
      archMesh.rotation.y = Math.PI / 2;
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      atriumGroup.add(archMesh);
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
        const halfDoor = layout.doorOpeningWidth / 2;
        const sideSegW = layout.baySpacing / 2 - halfDoor;

        const wallL = new THREE.Mesh(new THREE.BoxGeometry(sideSegW, 5.0, 0.45), rusticatedMat);
        wallL.position.set(-halfDoor - sideSegW / 2, 2.5, 0);
        bayGroup.add(wallL);

        const wallR = new THREE.Mesh(new THREE.BoxGeometry(sideSegW, 5.0, 0.45), rusticatedMat);
        wallR.position.set(halfDoor + sideSegW / 2, 2.5, 0);
        bayGroup.add(wallR);

        const header = new THREE.Mesh(
          new THREE.BoxGeometry(layout.doorOpeningWidth + 0.3, 1.75, 0.48),
          rusticatedMat
        );
        header.position.set(0, 4.125, 0);
        bayGroup.add(header);

        // Glowing Neon-Trimmed Classical Portal Jambs
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: accent,
          emissiveIntensity: 1.45,
          roughness: 0.28,
          metalness: 0.65,
        });
        const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.25, 0.56), frameMat);
        jambL.position.set(-halfDoor + 0.05, 1.625, 0);
        bayGroup.add(jambL);

        const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.25, 0.56), frameMat);
        jambR.position.set(halfDoor - 0.05, 1.625, 0);
        bayGroup.add(jambR);

        const topBar = new THREE.Mesh(
          new THREE.BoxGeometry(layout.doorOpeningWidth, 0.18, 0.56),
          frameMat
        );
        topBar.position.set(0, 3.25, 0);
        bayGroup.add(topBar);

        // Glowing Portal Marquee Plaque framed in brass & dark slate
        const marqueeTex = textures.createMarqueeTexture(game);
        const marqueeFaceMat = new THREE.MeshStandardMaterial({
          map: marqueeTex,
          emissiveMap: marqueeTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.92,
          roughness: 0.28,
        });
        const marquee = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.18, 0.18), [
          brassMat,
          brassMat,
          brassMat,
          brassMat,
          marqueeFaceMat,
          brassMat,
        ]);
        marquee.position.set(0, 3.92, 0.38);
        bayGroup.add(marquee);

        // Threshold carpet runner extending out under the stone arcade arch
        const runner = new THREE.Mesh(
          new THREE.BoxGeometry(2.5, 0.025, 3.2),
          new THREE.MeshStandardMaterial({
            color: accent,
            emissive: accent,
            emissiveIntensity: 0.32,
            roughness: 0.55,
          })
        );
        runner.position.set(0, 0.015, 1.65);
        bayGroup.add(runner);
      } else {
        // Scenic Arcade Wall Bay with warm framed classical arch relief & sconce
        const solidWall = new THREE.Mesh(
          new THREE.BoxGeometry(layout.baySpacing, 5.0, 0.45),
          rusticatedMat
        );
        solidWall.position.set(0, 2.5, 0);
        bayGroup.add(solidWall);

        const wainscot = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 2.6, 0.18),
          goldenPlasterMat
        );
        wainscot.position.set(0, 2.1, 0.24);
        bayGroup.add(wainscot);

        const sconceOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), sconceGlowMat);
        sconceOrb.position.set(0, 3.7, 0.38);
        bayGroup.add(sconceOrb);
      }
    }
  }

  // 6. Upper Gallery Floor Decks, Balustrades, Marble Colonnades & Heraldic Medallions (y = 5.0..10.8)
  const upperDeckMat = marbleMat;
  // West & East Upper Promenade Decks (covering arcade aisle x = ±11.0 .. ±14.2)
  for (const side of [-1, 1]) {
    const sideDeck = new THREE.Mesh(
      new THREE.BoxGeometry(3.35, 0.36, layout.hallHalfLength * 2),
      upperDeckMat
    );
    sideDeck.position.set(side * 12.6, layout.upperGalleryY - 0.18, 0);
    sideDeck.receiveShadow = true;
    atriumGroup.add(sideDeck);

    // Balcony balustrade between North corner landing (z = -7.2) and South gallery (z = +12.6)
    const balLen = 19.8;
    const balSeg = buildBalustradeSegment(balLen, marbleMat, 0.98);
    balSeg.rotation.y = Math.PI / 2;
    balSeg.position.set(side * 11.0, layout.upperGalleryY, 2.7);
    atriumGroup.add(balSeg);

    // Upper Outer Wall (y = 5.0 .. 14.0)
    const upperOuterWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 9.0, layout.hallHalfLength * 2),
      upperStoneMat
    );
    upperOuterWall.position.set(side * layout.aisleOuterHalfWidth, 9.5, 0);
    upperOuterWall.receiveShadow = true;
    atriumGroup.add(upperOuterWall);

    // Second-Story Corinthian Marble Columns & Arches along x = ±11.2
    const upperArchGeo = createArchWallGeometry(layout.baySpacing, 2.25, 0.72, 4.7, 0.1);
    for (let pz = -9.3; pz <= 9.4; pz += layout.baySpacing) {
      const col = buildCorinthianColumn(4.0, 0.34, roseMarbleMat, marbleMat);
      col.position.set(side * layout.hallHalfWidth, layout.upperGalleryY, pz);
      atriumGroup.add(col);
    }

    for (const bz of layout.bayZCenters) {
      const uArch = new THREE.Mesh(upperArchGeo, upperStoneMat);
      uArch.position.set(side * layout.hallHalfWidth, 8.85, bz);
      uArch.rotation.y = Math.PI / 2;
      atriumGroup.add(uArch);
    }

    // Heraldic Coat-of-Arms Medallions mounted on the spandrels between upper arches
    for (const pz of [-9.3, -3.1, 3.1, 9.3]) {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), crestMat);
      shield.rotation.z = Math.PI / 2;
      shield.position.set(side * (layout.hallHalfWidth - 0.42), 9.65, pz);
      atriumGroup.add(shield);
    }

    // Continuous Upper Cornice & Triforium Clerestory Band (y = 11.1 .. 14.0)
    const upperCornice = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.42, layout.hallHalfLength * 2),
      marbleMat
    );
    upperCornice.position.set(side * layout.hallHalfWidth, 11.15, 0);
    atriumGroup.add(upperCornice);

    const triforiumWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 2.75, layout.hallHalfLength * 2),
      upperStoneMat
    );
    triforiumWall.position.set(side * layout.hallHalfWidth, 12.6, 0);
    atriumGroup.add(triforiumWall);

    // Paired glowing clerestory arched window panels in triforium
    for (const bz of layout.bayZCenters) {
      for (const offset of [-1.2, 1.2]) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(1.45, 1.65),
          new THREE.MeshStandardMaterial({
            color: 0xeef5ff,
            emissive: 0xdbeafe,
            emissiveIntensity: 0.42,
            roughness: 0.25,
          })
        );
        win.position.set(side * (layout.hallHalfWidth - 0.36), 12.55, bz + offset);
        win.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        atriumGroup.add(win);
      }
    }
  }

  // North Upper Gallery Terrace (z = -15.5 .. -9.8, y = 5.0) + Justice Statue Monument
  const northTerraceDeck = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2, 0.36, 5.75),
    upperDeckMat
  );
  northTerraceDeck.position.set(0, layout.upperGalleryY - 0.18, -12.65);
  northTerraceDeck.receiveShadow = true;
  atriumGroup.add(northTerraceDeck);

  // Balcony balustrade along mid-landing edge (z = -9.8, x = -8.6 .. +8.6)
  const northBal = buildBalustradeSegment(17.2, marbleMat, 0.98);
  northBal.position.set(0, layout.upperGalleryY, -9.8);
  atriumGroup.add(northBal);

  const northBackWall = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2, 9.2, 0.5),
    upperStoneMat
  );
  northBackWall.position.set(0, 9.6, -HALL_HALF_LENGTH_VAL(layout));
  atriumGroup.add(northBackWall);

  // Twin gilded upper niche doorways flanking the Statue Niche on the North Terrace
  for (const side of [-1, 1]) {
    const sideNiche = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 0.24), goldenPlasterMat);
    sideNiche.position.set(side * 6.4, layout.upperGalleryY + 2.2, -15.22);
    atriumGroup.add(sideNiche);

    const upperCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16), crestMat);
    upperCrest.rotation.x = Math.PI / 2;
    upperCrest.position.set(side * 6.4, layout.upperGalleryY + 5.2, -15.2);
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

  // South Upper Gallery Bridge + Skyline Gauntlet Ground-Floor Archway (z = +15.5)
  const southDeck = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2, 0.36, 3.0),
    upperDeckMat
  );
  southDeck.position.set(0, layout.upperGalleryY - 0.18, 14.0);
  southDeck.receiveShadow = true;
  atriumGroup.add(southDeck);

  const southBal = buildBalustradeSegment(22.0, marbleMat, 0.98);
  southBal.position.set(0, layout.upperGalleryY, 12.6);
  atriumGroup.add(southBal);

  // South outer wall with 3.6m central opening for Skyline Gauntlet
  const halfDoor = layout.doorOpeningWidth / 2;
  const southSegW = layout.aisleOuterHalfWidth - halfDoor;
  for (const side of [-1, 1]) {
    const sWall = new THREE.Mesh(
      new THREE.BoxGeometry(southSegW, 5.0, 0.55),
      rusticatedMat
    );
    sWall.position.set(side * (halfDoor + southSegW / 2), 2.5, layout.hallHalfLength);
    atriumGroup.add(sWall);

    // Upper colonnade columns on South gallery
    const sCol = buildCorinthianColumn(4.0, 0.34, roseMarbleMat, marbleMat);
    sCol.position.set(side * 5.2, layout.upperGalleryY, 12.8);
    atriumGroup.add(sCol);
  }
  const southUpperHeader = new THREE.Mesh(
    new THREE.BoxGeometry(layout.aisleOuterHalfWidth * 2, 9.0, 0.55),
    upperStoneMat
  );
  southUpperHeader.position.set(0, 9.5, layout.hallHalfLength);
  atriumGroup.add(southUpperHeader);

  // Skyline Gauntlet Archway Frame & Highscore Monument at South Entrance (facing -Z into hall)
  const parkourGroup = new THREE.Group();
  parkourGroup.position.set(0, 0, layout.hallHalfLength);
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
  const gJambL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.25, 0.66), gauntletFrameMat);
  gJambL.position.set(-halfDoor + 0.05, 1.625, 0);
  const gJambR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.25, 0.66), gauntletFrameMat);
  gJambR.position.set(halfDoor - 0.05, 1.625, 0);
  const gHead = new THREE.Mesh(
    new THREE.BoxGeometry(layout.doorOpeningWidth, 0.18, 0.66),
    gauntletFrameMat
  );
  gHead.position.set(0, 3.25, 0);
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
    })
  );
  pRunner.position.set(0, 0.02, 1.2);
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

  // 7. Vaulted Wrought-Iron & Luminous Glass Skylight Roof (y = 14.0 .. 18.6)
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

  // Left & Right Sloped Glass Skylight Wings
  const slopeSpan = 6.2;
  const slopeRise = 3.2;
  const slopeLen = Math.hypot(slopeSpan, slopeRise);
  const slopeAngle = Math.atan2(slopeRise, slopeSpan);
  const roofLength = layout.hallHalfLength * 2 - 0.6;

  for (const side of [-1, 1]) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * (layout.hallHalfWidth - slopeSpan / 2), 15.6, 0);
    wingPivot.rotation.z = -side * slopeAngle;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen, roofLength), skylightGlassMat);
    panel.rotation.x = Math.PI / 2;
    wingPivot.add(panel);
    skylightGroup.add(wingPivot);
  }

  // Central Raised Coffered Skylight Canopy
  const centerSkylight = new THREE.Mesh(
    new THREE.PlaneGeometry(10.8, roofLength),
    skylightGlassMat
  );
  centerSkylight.rotation.x = Math.PI / 2;
  centerSkylight.position.set(0, 17.25, 0);
  skylightGroup.add(centerSkylight);

  // North & South Triangular Gable Glazing
  for (const side of [-1, 1]) {
    const endSkylight = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 3.4), skylightGlassMat);
    endSkylight.position.set(0, 15.55, side * (layout.hallHalfLength - 0.4));
    skylightGroup.add(endSkylight);
  }

  // Transverse Dark Wrought-Iron Roof Trusses (spanning X across the hall)
  for (let pz = -15.5; pz <= 15.6; pz += layout.baySpacing) {
    const centerBeam = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.34, 0.28), ironMat);
    centerBeam.position.set(0, 17.15, pz);
    skylightGroup.add(centerBeam);

    for (const side of [-1, 1]) {
      const slopeBeam = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.4, 0.34, 0.28), ironMat);
      slopeBeam.position.set(side * (layout.hallHalfWidth - slopeSpan / 2), 15.52, pz);
      slopeBeam.rotation.z = -side * slopeAngle;
      skylightGroup.add(slopeBeam);
    }
  }

  // Longitudinal Iron Purlins framing the central coffer
  for (const px of [-5.4, 5.4, -11.1, 11.1]) {
    const purlin = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, roofLength),
      ironMat
    );
    purlin.position.set(px, Math.abs(px) > 8 ? 14.05 : 17.15, 0);
    skylightGroup.add(purlin);
  }

  atriumGroup.add(skylightGroup);

  scene.add(atriumGroup);

  return {
    updateLeaderboard: leaderboardSign.update,
    update: (elapsed: number) => {
      skyMat.uniforms.uTime.value = elapsed;
    },
  };
}

function HALL_HALF_LENGTH_VAL(layout: WorldLayout): number {
  return layout.hallHalfLength;
}
