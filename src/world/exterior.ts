import * as THREE from 'three';
import type { WorldLayout } from './layout';
import type { TextureLibrary } from './textures';

/**
 * Builds a low-profile hipped/sloped Mediterranean roof cap (four-sided pyramid frustum)
 * strictly inset inside the cornice below it to avoid any exterior Z-fighting.
 */
function buildTerracottaHipRoof(
  width: number,
  depth: number,
  height: number,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, height, 4);
  geo.rotateY(Math.PI / 4);
  geo.scale(width, 1, depth);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = height / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a carved stone exterior arched window (proud of outer wall face by >= 0.08m so zero Z-fighting).
 * Local +Z faces outward from the wall.
 */
function buildExteriorArchedWindow(
  w: number,
  h: number,
  trimMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.24, 0.16), trimMat);
  frame.position.set(0, 0, 0.08);
  g.add(frame);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.48, 0.16, 0.24), trimMat);
  sill.position.set(0, -h / 2 - 0.12, 0.12);
  g.add(sill);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  glass.position.set(0, 0, 0.175);
  g.add(glass);

  const archGlow = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 16, 0, Math.PI), glassMat);
  archGlow.position.set(0, h / 2, 0.175);
  g.add(archGlow);

  const archRim = new THREE.Mesh(
    new THREE.TorusGeometry(w / 2 + 0.08, 0.09, 6, 16, Math.PI),
    trimMat
  );
  archRim.position.set(0, h / 2, 0.15);
  g.add(archRim);

  // Subtle vertical & horizontal mullion bars
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + w * 0.42, 0.05), trimMat);
  vBar.position.set(0, w * 0.18, 0.19);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.05), trimMat);
  hBar.position.set(0, 0.08, 0.19);
  g.add(vBar, hBar);

  return g;
}

/** Builds a lightweight stone roof parapet balustrade segment along local X. */
function buildRoofBalustrade(
  length: number,
  trimMat: THREE.Material,
  height = 0.84
): THREE.Group {
  const g = new THREE.Group();

  const bot = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.26), trimMat);
  bot.position.y = 0.07;
  const top = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.3), trimMat);
  top.position.y = height - 0.07;
  g.add(bot, top);

  const count = Math.max(2, Math.floor(length / 0.56));
  const spacing = length / count;
  const postGeo = new THREE.CylinderGeometry(0.06, 0.075, height - 0.28, 7);
  const posts = new THREE.InstancedMesh(postGeo, trimMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    dummy.position.set(-length / 2 + spacing * (i + 0.5), height / 2, 0);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.computeBoundingSphere();
  g.add(posts);

  return g;
}

/** Builds a Neo-Renaissance finial urn plinth for roof corners. */
function buildUrnFinial(trimMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.45, 0.48), trimMat);
  base.position.y = 0.225;
  const urn = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), brassMat);
  urn.scale.set(1, 1.3, 1);
  urn.position.y = 0.65;
  g.add(base, urn);
  return g;
}

/** Builds a streamlined classical Corinthian column for exterior facades. */
function buildExtColumn(
  height: number,
  radius: number,
  shaftMat: THREE.Material,
  trimMat: THREE.Material
): THREE.Group {
  const col = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.7, 0.3, radius * 2.7), trimMat);
  base.position.y = 0.15;
  const shaftH = height - 0.68;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, shaftH, 12), shaftMat);
  shaft.position.y = 0.3 + shaftH / 2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.4, radius * 0.9, 0.28, 10), trimMat);
  cap.position.y = height - 0.22;
  const abacus = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.8, 0.1, radius * 2.8), trimMat);
  abacus.position.y = height - 0.05;
  col.add(base, shaft, cap, abacus);
  return col;
}

/**
 * Grounds the entire Palace Atrium & all projecting wings on a continuous Acropolis cliff promontory
 * and multi-tiered travertine stylobate, closes missing upper aisle roofs, and wraps all 360° exterior
 * facades (North, West, East, upper wings, Kartlstubn, Wardrobe, CipherMesh Sanctum, and Study)
 * in cohesive Neo-Renaissance / Ancient Greek palace architecture.
 */
export function buildAtriumExterior(
  atriumGroup: THREE.Group,
  layout: WorldLayout,
  textures: TextureLibrary
): void {
  const ext = new THREE.Group();
  ext.name = 'PalaceExterior360';

  const SEA_Y = -12.5;
  const PODIUM_TOP_Y = -0.25; // Strictly 0.01m below Atrium mainFloor bottom (-0.24)

  // Shared exterior architectural & Acropolis cliff materials
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    bumpMap: textures.marbleBump,
    bumpScale: 0.01,
    roughness: 0.36,
    metalness: 0.06,
  });
  const upperStoneMat = new THREE.MeshStandardMaterial({
    map: textures.atriumUpperStone,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.7,
    metalness: 0.04,
  });
  const rusticatedMat = new THREE.MeshStandardMaterial({
    map: textures.atriumRusticated,
    bumpMap: textures.stoneBump,
    bumpScale: 0.025,
    roughness: 0.76,
    metalness: 0.04,
  });
  const roseMarbleMat = new THREE.MeshStandardMaterial({
    color: 0xa28f7f,
    bumpMap: textures.marbleBump,
    bumpScale: 0.008,
    roughness: 0.38,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb98936,
    roughness: 0.32,
    metalness: 0.82,
  });
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xc8b89b,
    bumpMap: textures.stoneBump,
    bumpScale: 0.025,
    roughness: 0.85,
    metalness: 0.03,
  });
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0xa68d6f,
    bumpMap: textures.stoneBump,
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.02,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x6b7f4f,
    roughness: 0.9,
    metalness: 0.02,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb45c3e,
    roughness: 0.7,
    metalness: 0.05,
  });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    color: 0x3b4958,
    roughness: 0.52,
    metalness: 0.2,
  });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xf7e7c4,
    emissive: 0xffc66e,
    emissiveIntensity: 0.45,
    roughness: 0.24,
  });
  const emeraldGlassMat = new THREE.MeshStandardMaterial({
    color: 0xa7f3d0,
    emissive: 0x10b981,
    emissiveIntensity: 0.85,
    roughness: 0.22,
  });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b3,
    emissive: 0xffb347,
    emissiveIntensity: 1.25,
    roughness: 0.24,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    map: textures.atriumCrest,
    roughness: 0.45,
    metalness: 0.22,
  });

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    ext.add(m);
    return m;
  };

  // Helper: adds a 2-tier limestone stylobate plinth from y = topY down to y = bottomY
  const addWingFoundation = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    bottomY = -6.2
  ) => {
    addBox(cx, PODIUM_TOP_Y - 0.22, cz, w + 0.7, 0.44, d + 0.7, marbleMat);
    const bodyH = PODIUM_TOP_Y - 0.44 - bottomY;
    addBox(cx, bottomY + bodyH / 2, cz, w + 0.2, bodyH, d + 0.2, limestoneMat);
  };

  // ============================================================================
  // 1. ACROPOLIS COASTAL PROMONTORY & STEPPED TRAVERTINE STYLOBATE (y <= -0.25)
  // ============================================================================
  // Main Atrium Grand Stepped Crepidoma + Retaining Bastion (x = -14.8..+14.8, z = -16.1..+28.5)
  addBox(0, PODIUM_TOP_Y - 0.22, layout.hallCenterZ, 29.8, 0.44, layout.hallLength + 1.3, marbleMat);
  addBox(0, PODIUM_TOP_Y - 0.72, layout.hallCenterZ, 30.8, 0.56, layout.hallLength + 2.3, limestoneMat);
  addBox(0, -3.9, layout.hallCenterZ, 31.8, 5.8, layout.hallLength + 3.3, limestoneMat);

  // Decorative buttress piers framing the South/North seawall retaining bastion
  for (const bx of [-14.2, -9.8, -5.2, 5.2, 9.8, 14.2]) {
    addBox(bx, -3.9, layout.hallMaxZ + 1.75, 1.05, 5.8, 0.48, marbleMat);
    addBox(bx, -3.9, layout.hallMinZ - 1.75, 1.05, 5.8, 0.48, marbleMat);
  }

  // Twin Stone Bridge Abutment Piers grounding the South Parkour Launch Deck (z = 27.9..32.5, y <= -1.2)
  const parkourPierZ = layout.hallMaxZ + 2.35;
  for (const px of [-2.45, 2.45]) {
    addBox(px, -6.95, parkourPierZ, 1.25, 11.4, 3.6, limestoneMat);
    addBox(px, -1.42, parkourPierZ, 1.48, 0.44, 3.85, marbleMat);
  }
  addBox(0, -2.15, parkourPierZ, 4.1, 1.05, 2.8, limestoneMat);

  // Foundations beneath EVERY projecting wing so zero walls hover above the Aegean Sea!
  // North Secret Study (x = -8.12..+4.52, z = -15.5..-17.89)
  addWingFoundation(-1.8, -16.7, 12.8, 2.5, -6.6);
  // West Ground Wings: Pathogenesis + GaslightTogether (x = -29.8..-14.2, z = -11.8..+11.8)
  addWingFoundation(-22.0, 0, 15.8, 23.6, -6.4);
  // West Bay 5 Wing: Kartlstubn + Sunline Drift (x = -29.8..-14.2, z = +13.5..+23.7)
  addWingFoundation(-22.0, 18.6, 15.8, 10.2, -6.8);
  // West Bay 7 Wing: Organhaendler-Simulator (x = -29.8..-14.2, z = +25.9..+36.1)
  addWingFoundation(-22.0, 31.0, 15.8, 10.2, -6.8);
  // East Ground Wings: Mario + Tunnel + Stickman (x = +14.2..+29.9, z = -11.4..+11.4)
  addWingFoundation(22.05, 0, 15.9, 22.8, -6.4);
  // East South-East Wing: Atelier Wardrobe (x = +14.2..+21.8, z = +11.6..+18.2)
  addWingFoundation(18.0, 14.9, 7.7, 6.6, -6.8);
  // East Bay 5 Stone Arcade & Stickman Fighter (two non-overlapping podium blocks clear of Wardrobe)
  addWingFoundation(22.0, 20.95, 15.6, 5.5, -6.8);
  addWingFoundation(25.75, 15.85, 7.9, 4.7, -6.8);
  // East Bay 7 Wing: Silvester in Berlin (x = +14.2..+29.8, z = +25.9..+36.1)
  addWingFoundation(22.0, 31.0, 15.8, 10.2, -6.8);
  // East CipherMesh Sanctum Fortress Bastion (x = +29.9..+43.7, z = -5.6..+5.6)
  addWingFoundation(36.8, 0, 13.8, 11.4, -6.8);
  // West Trash Cash Casino Back-Alley Pavilion (x = -29.9..-43.7, z = -5.6..+5.6)
  addWingFoundation(-36.8, 0, 13.8, 11.4, -6.8);

  // Sculpted Aegean Acropolis Coastal Rock Shelves rising out of y = -12.5 up to y = -4.8
  // (Kept strictly below the wings and clear of the South Parkour sea gorge at |x| < 12, z > 28!)
  const cliffClusters: Array<[number, number, number, number, number, boolean]> = [
    [0, -14, -4.6, 20, 16, false],
    [-22, -4, -4.8, 18, 22, true],
    [-24, 19, -5.2, 16, 14, true],
    [-25, 31, -5.2, 13, 12, true],
    [-38, 0, -5.2, 16, 14, true],
    [22, -4, -4.8, 18, 22, true],
    [22, 19, -5.2, 16, 14, true],
    [25, 31, -5.2, 13, 12, true],
    [38, 0, -5.2, 16, 14, true],
    [-44, -12, -4.2, 15, 16, true],
    [48, -12, -4.5, 14, 15, true],
    [-8, -28, -4.0, 22, 14, true],
    [14, -27, -4.2, 20, 14, true],
  ];
  for (const [cx, cz, topY, rx, rz, hasGrass] of cliffClusters) {
    const h = topY - SEA_Y;
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.78, rx * 1.05, h, 14), cliffMat);
    rock.scale.set(1, 1, rz / rx);
    rock.position.set(cx, SEA_Y + h / 2, cz);
    rock.receiveShadow = true;
    ext.add(rock);

    if (hasGrass) {
      const ledge = new THREE.Mesh(
        new THREE.CylinderGeometry(rx * 0.72, rx * 0.8, 0.75, 14),
        grassMat
      );
      ledge.scale.set(1, 1, rz / rx);
      ledge.position.set(cx, topY - 0.15, cz);
      ext.add(ledge);
    }
  }

  // Coastal Mediterranean Cypress, Olive Trees, Umbrella Pines, Flowering Scrub & Mossy Boulders
  const cliffTrees: Array<[number, number, number, number]> = [
    [-44, -4.1, -16, 1.15],
    [-48, -4.1, -6, 1.35],
    [-47, -4.1, 4, 1.1],
    [-36, -5.1, 24, 1.05],
    [-35, -5.1, 33, 1.08],
    [-34, -5.1, 14, 1.2],
    [35, -5.1, 24, 1.05],
    [35, -5.1, 33, 1.08],
    [33, -5.1, 13, 1.18],
    [47, -4.4, -14, 1.25],
    [49, -5.1, -4, 1.4],
    [47, -5.1, 7, 1.1],
    [-16, -3.9, -29, 1.3],
    [-22, -3.9, -24, 1.15],
    [0, -3.9, -31, 1.45],
    [16, -3.9, -29, 1.25],
    [23, -4.1, -24, 1.12],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    bumpMap: textures.barkBump,
    bumpScale: 0.03,
    roughness: 0.9,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
  });
  const cTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 1.6, 6), trunkMat, cliffTrees.length);
  const cCrowns = new THREE.InstancedMesh(new THREE.ConeGeometry(0.95, 5.4, 9), foliageMat, cliffTrees.length);
  const oCrowns = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.45, 1), foliageMat, cliffTrees.length);
  const oTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.24, 1.4, 6), trunkMat, cliffTrees.length);
  const extShrubs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.75, 0), foliageMat, cliffTrees.length * 2);
  const extBoulders = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.9, 0), cliffMat, cliffTrees.length);

  const dummy = new THREE.Object3D();
  const extTint = new THREE.Color();
  cliffTrees.forEach(([tx, ty, tz, s], idx) => {
    // Slender cypress
    dummy.position.set(tx, ty + 0.75 * s, tz);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    cTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, ty + 3.6 * s, tz);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    cCrowns.setMatrixAt(idx, dummy.matrix);
    extTint.setHex(idx % 2 === 0 ? 0x2a4b2e : 0x355c39);
    cCrowns.setColorAt(idx, extTint);

    // Adjacent spreading Mediterranean olive / umbrella pine
    const ox = tx + (tx < 0 ? -2.2 : 2.2);
    const oz = tz + (idx % 2 === 0 ? 1.8 : -1.8);
    const os = s * 0.92;
    dummy.position.set(ox, ty + 0.65 * os, oz);
    dummy.rotation.set(0.05, idx * 1.1, 0.04);
    dummy.scale.setScalar(os);
    dummy.updateMatrix();
    oTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(ox, ty + 2.0 * os, oz);
    dummy.scale.set(os * 1.25, os * 0.75, os * 1.15);
    dummy.updateMatrix();
    oCrowns.setMatrixAt(idx, dummy.matrix);
    extTint.setHex(idx % 3 === 0 ? 0x6f895b : idx % 3 === 1 ? 0x4b7744 : 0x7a9465);
    oCrowns.setColorAt(idx, extTint);

    // Flowering coastal scrub bushes
    for (let k = 0; k < 2; k++) {
      const sIdx = idx * 2 + k;
      dummy.position.set(
        tx + (k === 0 ? 1.3 : -1.1),
        ty + 0.34,
        tz + (k === 0 ? 1.4 : -1.2)
      );
      dummy.rotation.set(0.2, sIdx * 1.3, 0.1);
      dummy.scale.set(s * 1.1, s * 0.68, s);
      dummy.updateMatrix();
      extShrubs.setMatrixAt(sIdx, dummy.matrix);
      extTint.setHex(sIdx % 4 === 0 ? 0xe11d74 : sIdx % 5 === 0 ? 0xf59e0b : 0x487442);
      extShrubs.setColorAt(sIdx, extTint);
    }

    // Mossy coastal limestone boulders
    dummy.position.set(tx - (tx < 0 ? 1.4 : -1.4), ty + 0.28, tz - 1.4);
    dummy.rotation.set(idx * 0.4, idx * 0.9, 0.18);
    dummy.scale.set(s * 1.15, s * 0.58, s * 0.92);
    dummy.updateMatrix();
    extBoulders.setMatrixAt(idx, dummy.matrix);
  });
  cTrunks.computeBoundingSphere();
  cCrowns.computeBoundingSphere();
  oTrunks.computeBoundingSphere();
  oCrowns.computeBoundingSphere();
  extShrubs.computeBoundingSphere();
  extBoulders.computeBoundingSphere();
  if (cCrowns.instanceColor) cCrowns.instanceColor.needsUpdate = true;
  if (oCrowns.instanceColor) oCrowns.instanceColor.needsUpdate = true;
  if (extShrubs.instanceColor) extShrubs.instanceColor.needsUpdate = true;
  ext.add(cTrunks, cCrowns, oTrunks, oCrowns, extShrubs, extBoulders);

  // ============================================================================
  // 2. UPPER ATRIUM SIDE-AISLE ROOFS, BALUSTRADES & NORTH TEMPLE PEDIMENT (y >= 13.9)
  // ============================================================================
  // Seal the West & East Side-Aisle Roofs spanning |x| = 11.20..14.32
  const aisleSpanW = 3.12;
  const aisleTilt = 0.085;
  const aisleRoofLen = layout.hallLength - 0.16;
  for (const side of [-1, 1]) {
    const aisleRoof = new THREE.Mesh(
      new THREE.BoxGeometry(aisleSpanW, 0.22, aisleRoofLen),
      slateRoofMat
    );
    aisleRoof.position.set(side * 12.76, 14.16, layout.hallCenterZ);
    aisleRoof.rotation.z = -side * aisleTilt;
    aisleRoof.receiveShadow = true;
    ext.add(aisleRoof);

    // Roofline Balustrade Parapet along West & East outer Atrium eaves (x = ±14.24, y = 14.20)
    const roofBal = buildRoofBalustrade(aisleRoofLen - 1.2, marbleMat, 0.86);
    roofBal.rotation.y = Math.PI / 2;
    roofBal.position.set(side * 14.24, 14.2, layout.hallCenterZ);
    ext.add(roofBal);

    // Side Exterior Upper Cornices along x = ±14.43..±14.84 (y = 11.22 belt + y = 13.98 eaves)
    const sideCorniceLen = layout.hallLength - 0.04;
    addBox(side * 14.63, 11.22, layout.hallCenterZ, 0.4, 0.44, sideCorniceLen, marbleMat);
    addBox(side * 14.65, 13.98, layout.hallCenterZ, 0.44, 0.44, sideCorniceLen, marbleMat);

    // West & East Lower-Gallery End Pilasters (y = 5.04..10.98) strictly outside upper wing bays
    for (const pz of [-15.1, -12.3, 12.3, 24.9, 36.7, 39.9]) {
      addBox(side * 14.54, 8.01, pz, 0.22, 5.94, 0.52, marbleMat);
    }
    // West & East Upper Clerestory Pilasters (y = 11.46..13.74) strictly between belt & eaves cornices
    for (const pz of [-15.1, -12.3, -9.3, -3.1, 3.1, 9.3, 12.3, 15.5, 21.7, 24.8, 27.9, 34.1, 37.2, 39.9]) {
      addBox(side * 14.54, 12.6, pz, 0.22, 2.28, 0.52, marbleMat);
    }

    // West & East Upper Clerestory Exterior Windows (y = 12.5, visible above ALL upper wings!)
    for (const bz of layout.bayZCenters) {
      for (const zOff of [-1.45, 1.45]) {
        const clWin = buildExteriorArchedWindow(0.95, 1.15, marbleMat, windowGlassMat);
        clWin.position.set(side * 14.43, 12.5, bz + zOff);
        clWin.rotation.y = side === -1 ? -Math.PI / 2 : Math.PI / 2;
        ext.add(clWin);
      }
    }

    // Outer N/S Upper Gallery Windows on West/East faces (z = -13.6 & +38.3 where no upper wing sits)
    for (const zEnd of [-13.6, 38.3]) {
      const endWin = buildExteriorArchedWindow(1.65, 2.75, marbleMat, windowGlassMat);
      endWin.position.set(side * 14.43, 7.85, zEnd);
      endWin.rotation.y = side === -1 ? -Math.PI / 2 : Math.PI / 2;
      ext.add(endWin);
    }
  }

  // North & South Return Roof Slabs behind the Temple Pediments + Apex Gold Acroteria
  for (const zEnd of [-1, 1]) {
    const facadeZ = zEnd < 0 ? layout.hallMinZ : layout.hallMaxZ;
    addBox(0, 14.12, facadeZ - zEnd * 0.18, 28.5, 0.24, 0.88, slateRoofMat);
    for (const cx of [-14.24, 14.24]) {
      const cornerUrn = buildUrnFinial(marbleMat, brassMat);
      cornerUrn.position.set(cx, 14.2, facadeZ + zEnd * 0.05);
      ext.add(cornerUrn);
    }
    const apexUrn = buildUrnFinial(marbleMat, brassMat);
    apexUrn.position.set(0, 17.55, facadeZ + zEnd * 0.42);
    ext.add(apexUrn);
  }

  // ============================================================================
  // 3. NORTH CLASSICAL TEMPLE FACADE & NORTH SECRET STUDY BAY (z = -15.78..-18.1)
  // ============================================================================
  const northExtZ = layout.hallMinZ - 0.28;

  // North Belt Cornice flanking the projecting Secret Study Bay (-14.45..-8.22 & +4.62..+14.45)
  addBox(-11.34, 4.96, northExtZ - 0.1, 6.22, 0.42, 0.65, marbleMat);
  addBox(9.54, 4.96, northExtZ - 0.1, 9.84, 0.42, 0.65, marbleMat);

  // Ground-floor North Pilasters & Ornamental Panels (flanking Secret Study Bay)
  for (const gx of [-13.5, -10.8, -8.35, 4.75, 7.2, 10.8, 13.5]) {
    addBox(gx, 2.37, northExtZ - 0.08, 0.64, 4.74, 0.34, marbleMat);
  }
  for (const px of [-12.15, 9.0, 12.15]) {
    const gfWin = buildExteriorArchedWindow(1.55, 2.15, marbleMat, windowGlassMat);
    gfWin.position.set(px, 2.15, northExtZ - 0.04);
    gfWin.rotation.y = Math.PI;
    ext.add(gfWin);
  }

  // Upper North Temple Colonnade (strictly y=5.17..10.95 between cornices), Windows & Pediment
  for (const ux of [-11.2, -7.6, -3.8, 3.8, 7.6, 11.2]) {
    const col = buildExtColumn(5.78, 0.36, roseMarbleMat, marbleMat);
    col.position.set(ux, 5.17, northExtZ - 0.26);
    ext.add(col);
  }
  for (const [wx, wW, wH] of [
    [-9.4, 1.85, 3.2],
    [-5.7, 1.85, 3.2],
    [0, 3.1, 3.9],
    [5.7, 1.85, 3.2],
    [9.4, 1.85, 3.2],
  ] as Array<[number, number, number]>) {
    const nWin = buildExteriorArchedWindow(wW, wH, marbleMat, windowGlassMat);
    nWin.position.set(wx, 7.85, northExtZ - 0.02);
    nWin.rotation.y = Math.PI;
    ext.add(nWin);
  }

  addBox(0, 11.22, northExtZ - 0.14, layout.aisleOuterHalfWidth * 2 + 0.7, 0.52, 0.78, marbleMat);
  addBox(0, 13.98, northExtZ - 0.18, layout.aisleOuterHalfWidth * 2 + 0.9, 0.44, 0.86, marbleMat);

  const northPedShape = new THREE.Shape();
  northPedShape.moveTo(-11.8, 0);
  northPedShape.lineTo(11.8, 0);
  northPedShape.lineTo(0, 3.35);
  northPedShape.closePath();
  const northPed = new THREE.Mesh(
    new THREE.ExtrudeGeometry(northPedShape, { depth: 0.72, bevelEnabled: false }),
    marbleMat
  );
  northPed.position.set(0, 14.2, northExtZ - 0.54);
  ext.add(northPed);

  const northPedCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 22), crestMat);
  northPedCrest.rotation.x = Math.PI / 2;
  northPedCrest.position.set(0, 15.56, northExtZ - 0.64);
  ext.add(northPedCrest);

  // Projecting North Secret Study Bay Ornamentation (back face at z = -17.89, cornice y = 4.74..4.94)
  for (const sx of [-8.0, -4.6, -1.8, 1.0, 4.4]) {
    addBox(sx, 2.37, -17.99, 0.52, 4.74, 0.2, marbleMat);
  }
  for (const wx of [-6.3, -1.8, 2.7]) {
    const sWin = buildExteriorArchedWindow(1.35, 1.95, marbleMat, windowGlassMat);
    sWin.position.set(wx, 2.15, -17.88);
    sWin.rotation.y = Math.PI;
    ext.add(sWin);
  }
  const studyRoofBal = buildRoofBalustrade(12.2, marbleMat, 0.76);
  studyRoofBal.position.set(-1.8, 4.94, -17.74);
  ext.add(studyRoofBal);

  // ============================================================================
  // 4. PROJECTING UPPER WING ARCHITECTURE (Exploration Chambers + 1F Game Portals)
  // ============================================================================
  const upperWingSpecs = [
    { side: -1, cz: -6.2, isVault: false },
    { side: -1, cz: 6.2, isVault: false },
    { side: 1, cz: -6.2, isVault: false },
    { side: 1, cz: 6.2, isVault: true },
  ];

  for (const uw of upperWingSpecs) {
    const cx = uw.side * 21.22;
    const roof = buildTerracottaHipRoof(13.6, 11.0, 1.85, terracottaMat);
    roof.position.set(cx, 10.22, uw.cz);
    ext.add(roof);

    // Outer N/S facade pilasters (flush against outerSideZ ±11.83, height below roof slab 9.84) + twin arched windows
    const pilZ = uw.cz < 0 ? -11.92 : 11.92;
    const winZ = uw.cz < 0 ? -11.84 : 11.84;
    for (const px of [uw.side * 15.2, uw.side * 21.2, uw.side * 27.6]) {
      addBox(px, 7.4, pilZ, 0.46, 4.78, 0.18, marbleMat);
    }
    for (const wx of [uw.side * 18.2, uw.side * 24.4]) {
      const wMesh = buildExteriorArchedWindow(1.65, 2.15, marbleMat, windowGlassMat);
      wMesh.position.set(wx, 7.25, winZ);
      wMesh.rotation.y = uw.cz < 0 ? Math.PI : 0;
      ext.add(wMesh);
    }

    // Back wall exterior treatment (outer face at |x| = 28.35)
    const pilBackX = uw.side * 28.44;
    const winBackX = uw.side * 28.36;
    if (!uw.isVault) {
      for (const pz of [uw.cz - 4.4, uw.cz, uw.cz + 4.4]) {
        addBox(pilBackX, 7.4, pz, 0.18, 4.78, 0.46, marbleMat);
      }
      for (const wz of [uw.cz - 2.2, uw.cz + 2.2]) {
        const wMesh = buildExteriorArchedWindow(1.55, 2.1, marbleMat, windowGlassMat);
        wMesh.position.set(winBackX, 7.25, wz);
        wMesh.rotation.y = uw.side === -1 ? -Math.PI / 2 : Math.PI / 2;
        ext.add(wMesh);
      }
    } else {
      // Treasury Sanctum projecting eaves cornice, roof cap & East ornamental window (walls end at x=32.36, y=9.83)
      addBox(30.27, 9.91, 6.2, 4.35, 0.16, 5.05, marbleMat);
      const sRoof = buildTerracottaHipRoof(4.15, 4.85, 1.05, slateRoofMat);
      sRoof.position.set(30.27, 9.99, 6.2);
      ext.add(sRoof);

      for (const sz of [4.1, 8.3]) {
        addBox(32.45, 7.28, sz, 0.18, 4.54, 0.42, marbleMat);
      }
      const sWin = buildExteriorArchedWindow(1.45, 2.0, marbleMat, windowGlassMat);
      sWin.position.set(32.37, 7.25, 6.2);
      sWin.rotation.y = Math.PI / 2;
      ext.add(sWin);
    }

    // Stone Corbel Brackets beneath upper floor overhangs (y = 4.66..5.00)
    for (const czOff of [-4.6, -1.6, 1.6, 4.6]) {
      addBox(uw.side * 28.1, 4.82, uw.cz + czOff, 0.45, 0.36, 0.34, marbleMat);
    }
  }

  // 1st-Floor Bay 5 (z = 18.6) & Bay 7 (z = 31.0) Game Portal Wings
  // extRoof top sits at y = 9.95, walls span |x| = 14.2..29.76, z = cz ± 5.15
  for (const cz of [18.6, 31.0]) {
    for (const side of [-1, 1]) {
      const northZ = cz - 5.23;
      const southZ = cz + 5.23;
      const roof = buildTerracottaHipRoof(15.2, 10.2, 1.55, terracottaMat);
      roof.position.set(side * 21.95, 9.96, cz);
      ext.add(roof);

      // North & South pilasters & glowing arched windows
      for (const px of [side * 15.2, side * 22.0, side * 29.1]) {
        addBox(px, 7.4, northZ, 0.48, 4.65, 0.18, marbleMat);
        addBox(px, 7.4, southZ, 0.48, 4.65, 0.18, marbleMat);
      }
      for (const wx of [side * 18.4, side * 25.4]) {
        const wN = buildExteriorArchedWindow(1.55, 2.05, marbleMat, windowGlassMat);
        wN.position.set(wx, 7.25, cz - 5.16);
        wN.rotation.y = Math.PI;
        ext.add(wN);

        const wS = buildExteriorArchedWindow(1.55, 2.05, marbleMat, windowGlassMat);
        wS.position.set(wx, 7.25, cz + 5.16);
        ext.add(wS);
      }

      // Back wall pilasters & windows at |x| = 29.76
      const backPilX = side * 29.85;
      const backWinX = side * 29.77;
      for (const pz of [cz - 4.3, cz, cz + 4.3]) {
        addBox(backPilX, 7.4, pz, 0.18, 4.65, 0.46, marbleMat);
      }
      for (const wz of [cz - 2.15, cz + 2.15]) {
        const wBack = buildExteriorArchedWindow(1.45, 2.0, marbleMat, windowGlassMat);
        wBack.position.set(backWinX, 7.25, wz);
        wBack.rotation.y = side === -1 ? -Math.PI / 2 : Math.PI / 2;
        ext.add(wBack);
      }

      // Clean marble belt frieze ring between ground tier (y<=4.88) and 1st-floor wing (y=5.0)
      addBox(side * 21.95, 4.94, cz, 15.5, 0.14, 10.55, marbleMat);
    }
  }

  // ============================================================================
  // 5. SOUTH & OUTER GROUND-WING FACADES (Kartlstubn, Wardrobe, Bay 5 Arcade, CipherMesh)
  // ============================================================================
  // A. Kartlstubn Bavarian Wing (West Bay 5: x = -29.76..-14.2, z = +13.7..+23.5, supporting Sunline Drift)
  const kSouthZ = 23.76;
  const kNorthZ = 13.44;
  const kBackX = -29.77;

  for (const kx of [-29.3, -25.8, -22.0, -18.2, -14.8]) {
    addBox(kx, 2.39, 23.83, 0.5, 4.78, 0.18, marbleMat);
    addBox(kx, 2.39, 13.37, 0.5, 4.78, 0.18, marbleMat);
  }
  for (const kwx of [-27.55, -23.9, -20.1, -16.5]) {
    const kWin = buildExteriorArchedWindow(1.5, 2.05, marbleMat, windowGlassMat);
    kWin.position.set(kwx, 2.25, kSouthZ);
    ext.add(kWin);
  }
  for (const kwx of [-27.55, -20.1]) {
    const kNorthWin = buildExteriorArchedWindow(1.5, 2.05, marbleMat, windowGlassMat);
    kNorthWin.position.set(kwx, 2.25, kNorthZ);
    kNorthWin.rotation.y = Math.PI;
    ext.add(kNorthWin);
  }
  for (const kwz of [16.4, 20.8]) {
    const kSideWin = buildExteriorArchedWindow(1.55, 2.05, marbleMat, windowGlassMat);
    kSideWin.position.set(kBackX, 2.25, kwz);
    kSideWin.rotation.y = -Math.PI / 2;
    ext.add(kSideWin);
  }

  // B. Atelier Wardrobe Wing (East Bay 4: x = +14.2..+21.4, z = +12.0..+18.0, tucked cleanly under Stickman Fighter terrace)
  const wSouthZ = layout.wardrobe.maxZ + 0.33; // 18.33 (flush against Wardrobe extS outer face 18.32)
  const wEastX = layout.wardrobe.maxX + 0.35; // 21.75 (flush against Wardrobe extE outer face 21.74)
  for (const wx of [15.1, 21.1]) {
    addBox(wx, 2.38, wSouthZ + 0.08, 0.44, 4.76, 0.18, marbleMat);
  }
  const wWinS = buildExteriorArchedWindow(1.65, 2.1, marbleMat, windowGlassMat);
  wWinS.position.set(18.1, 2.28, wSouthZ);
  ext.add(wWinS);

  const wWinE = buildExteriorArchedWindow(1.75, 2.1, marbleMat, windowGlassMat);
  wWinE.position.set(wEastX, 2.28, layout.wardrobe.centerZ);
  wWinE.rotation.y = Math.PI / 2;
  ext.add(wWinE);

  // C. Grounded East Bay 5 Classical Stone Colonnade Undercroft supporting Stickman Fighter (y = 0 .. 4.94)
  addBox(21.95, 0.12, 20.95, 15.3, 0.24, 5.4, marbleMat);
  addBox(25.75, 0.12, 15.9, 7.6, 0.24, 4.7, marbleMat);
  for (const cx of [15.2, 18.8, 22.3, 25.8, 29.2]) {
    const colS = buildExtColumn(4.62, 0.34, roseMarbleMat, marbleMat);
    colS.position.set(cx, 0.24, 23.35);
    ext.add(colS);
  }
  for (const cz of [13.9, 17.1, 20.3]) {
    const colE = buildExtColumn(4.62, 0.34, roseMarbleMat, marbleMat);
    colE.position.set(29.2, 0.24, cz);
    ext.add(colE);
  }
  for (const cx of [22.6, 26.0]) {
    const colN = buildExtColumn(4.62, 0.34, roseMarbleMat, marbleMat);
    colN.position.set(cx, 0.24, 13.9);
    ext.add(colN);
  }

  // C2. Grounded Bay 7 Classical Colonnade Undercrofts supporting Organhaendler (West) & Silvester in Berlin (East)
  for (const side of [-1, 1]) {
    addBox(side * 21.95, 0.12, 31.0, 15.3, 0.24, 10.1, marbleMat);
    for (const cx of [side * 15.2, side * 18.8, side * 22.3, side * 25.8, side * 29.2]) {
      const colN7 = buildExtColumn(4.62, 0.34, roseMarbleMat, marbleMat);
      colN7.position.set(cx, 0.24, 26.4);
      ext.add(colN7);

      const colS7 = buildExtColumn(4.62, 0.34, roseMarbleMat, marbleMat);
      colS7.position.set(cx, 0.24, 35.6);
      ext.add(colS7);
    }
    for (const cz of [29.45, 32.55]) {
      const colOuter7 = buildExtColumn(4.62, 0.34, roseMarbleMat, marbleMat);
      colOuter7.position.set(side * 29.2, 0.24, cz);
      ext.add(colOuter7);
    }
  }

  // D. West & East Back Ground Wings (outer extBack face at x = ±29.76)
  for (const [side, wzList] of [
    [-1, [-9.2, -3.2, 3.2, 9.2]],
    [1, [-9.2, -3.2, 3.2, 9.2]],
  ] as Array<[number, number[]]>) {
    const pilX = side * 29.85;
    const winX = side * 29.77;
    for (const pz of [-11.0, -6.2, -1.6, 1.6, 6.2, 11.0]) {
      addBox(pilX, 2.38, pz, 0.18, 4.76, 0.44, marbleMat);
    }
    for (const wz of wzList) {
      const gWin = buildExteriorArchedWindow(1.4, 1.95, marbleMat, windowGlassMat);
      gWin.position.set(winX, 2.25, wz);
      gWin.rotation.y = side === -1 ? -Math.PI / 2 : Math.PI / 2;
      ext.add(gWin);
    }
  }

  // E. CipherMesh Tunnel Junction Collars & East Sanctum Fortress Pavilion (x = 29.86..43.77, z = ±5.74)
  // Neat travertine corner piers sealing the 0.19m junction between Mario/Stickman and CipherMesh Sanctum
  for (const tSide of [-1, 1]) {
    addBox(29.85, 2.37, tSide * 1.12, 0.22, 4.74, 0.22, marbleMat);
  }
  // Sanctum roof sitting strictly atop Sanctum extRoof (y = 5.00)
  const cmRoof = buildTerracottaHipRoof(13.0, 10.6, 1.1, slateRoofMat);
  cmRoof.position.set(36.8, 5.0, 0);
  ext.add(cmRoof);

  for (const cx of [31.2, 36.8, 42.6]) {
    for (const sz of [-5.84, 5.84]) {
      addBox(cx, 2.39, sz, 0.48, 4.78, 0.18, marbleMat);
    }
  }
  for (const cz of [-4.6, 0, 4.6]) {
    addBox(43.87, 2.39, cz, 0.18, 4.78, 0.48, marbleMat);
  }
  // Emerald-lit CipherMesh architectural slit windows & sconce globes on Sanctum exterior
  for (const wx of [34.0, 39.7]) {
    for (const sz of [-1, 1]) {
      const cWin = buildExteriorArchedWindow(1.25, 2.15, marbleMat, emeraldGlassMat);
      cWin.position.set(wx, 2.32, sz * 5.75);
      if (sz < 0) cWin.rotation.y = Math.PI;
      ext.add(cWin);
    }
  }
  for (const wz of [-2.3, 2.3]) {
    const cEastWin = buildExteriorArchedWindow(1.35, 2.2, marbleMat, emeraldGlassMat);
    cEastWin.position.set(43.78, 2.32, wz);
    cEastWin.rotation.y = Math.PI / 2;
    ext.add(cEastWin);
  }

  // E2. Trash Cash Casino Tunnel Junction Collars & West Street-Casino Pavilion (x = -29.86..-43.77, z = ±5.74)
  for (const tSide of [-1, 1]) {
    addBox(-29.85, 2.37, tSide * 1.12, 0.22, 4.74, 0.22, marbleMat);
  }
  const tcRoof = buildTerracottaHipRoof(13.0, 10.6, 1.1, slateRoofMat);
  tcRoof.position.set(-36.8, 5.0, 0);
  ext.add(tcRoof);

  for (const cx of [-31.2, -36.8, -42.6]) {
    for (const sz of [-5.84, 5.84]) {
      addBox(cx, 2.39, sz, 0.48, 4.78, 0.18, marbleMat);
    }
  }
  for (const cz of [-4.6, 0, 4.6]) {
    addBox(-43.87, 2.39, cz, 0.18, 4.78, 0.48, marbleMat);
  }
  const goldWindowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.85,
    roughness: 0.22,
  });
  for (const wx of [-34.0, -39.7]) {
    for (const sz of [-1, 1]) {
      const tcWin = buildExteriorArchedWindow(1.25, 2.15, marbleMat, goldWindowMat);
      tcWin.position.set(wx, 2.32, sz * 5.75);
      if (sz < 0) tcWin.rotation.y = Math.PI;
      ext.add(tcWin);
    }
  }
  for (const wz of [-2.3, 2.3]) {
    const tcWestWin = buildExteriorArchedWindow(1.35, 2.2, marbleMat, goldWindowMat);
    tcWestWin.position.set(-43.78, 2.32, wz);
    tcWestWin.rotation.y = -Math.PI / 2;
    ext.add(tcWestWin);
  }

  // F. Warm Exterior Sconce Orbs along projecting South/East pilasters (night/day jewel accents)
  for (const [sx, sy, sz] of [
    [-25.8, 3.15, kSouthZ + 0.18],
    [-18.2, 3.15, kSouthZ + 0.18],
    [-22.3, 3.3, 35.85],
    [-29.45, 3.3, 35.85],
    [15.2, 3.3, 23.62],
    [22.4, 3.3, 23.62],
    [29.5, 3.3, 23.62],
    [22.3, 3.3, 35.85],
    [29.45, 3.3, 35.85],
    [15.1, 3.15, wSouthZ + 0.18],
    [21.1, 3.15, wSouthZ + 0.18],
    [-8.0, 3.1, -18.08],
    [4.4, 3.1, -18.08],
  ] as Array<[number, number, number]>) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), sconceGlowMat);
    orb.position.set(sx, sy, sz);
    ext.add(orb);
  }

  // Silence unused material warning cleanly if any fallback uses rusticatedMat
  void rusticatedMat;

  atriumGroup.add(ext);
}
