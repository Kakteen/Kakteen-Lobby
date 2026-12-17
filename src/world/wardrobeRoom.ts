import * as THREE from 'three';
import {
  createAvatarRig,
  DEFAULT_APPEARANCE,
  disposeAvatarRig,
  type AvatarAppearance,
  type AvatarRig,
} from './avatar';
import type { WorldLayout } from './layout';
import type { TextureLibrary } from './textures';

export interface WardrobeRoomContext {
  setAppearance: (appearance: AvatarAppearance, aura: boolean) => void;
  update: (elapsed: number, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Builds the Atelier Wardrobe Dressing Room in East Slot 7 (x: +14.2..+29.4, z: +26.0..+36.0)
 * matching the symmetric 15.2m x 10.0m wing footprint of all Atrium game rooms.
 */
export function buildWardrobeRoom(
  scene: THREE.Scene,
  layout: WorldLayout,
  textures: TextureLibrary,
  initialBaseColor: number,
  isLowEnd: boolean
): WardrobeRoomContext {
  const root = new THREE.Group();
  root.name = 'AtelierWardrobeRoom';

  const w = layout.wardrobe;
  const wallH = 4.66;
  const roomW = w.maxX - w.minX; // 7.2
  const roomD = w.maxZ - w.minZ; // 6.0

  const parquetMat = new THREE.MeshStandardMaterial({
    map: textures.libraryWood,
    bumpMap: textures.woodBump,
    bumpScale: 0.015,
    roughness: 0.52,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x261a24,
    roughness: 0.72,
    metalness: 0.06,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    bumpMap: textures.marbleBump,
    bumpScale: 0.01,
    roughnessMap: textures.marbleRoughness,
    roughness: 0.58,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a446,
    roughness: 0.28,
    metalness: 0.86,
  });
  const velvetCarpetMat = new THREE.MeshStandardMaterial({
    color: 0x581c2c,
    roughness: 0.86,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x3b4f6e,
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.92,
  });

  // 1. Floor & Coffered Ceiling (inset cleanly inside walls & beneath East Upper Deck at y = 4.66..5.0)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.36, 0.24, roomD - 0.32), parquetMat);
  floor.position.set(w.centerX + 0.02, -0.1, w.centerZ);
  floor.receiveShadow = true;
  root.add(floor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.36, 0.22, roomD - 0.32), wallMat);
  ceiling.position.set(w.centerX + 0.02, wallH - 0.08, w.centerZ);
  root.add(ceiling);

  // Velvet carpet runner leading from doorway to mannequin turntable
  const rug = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.025, 3.6), velvetCarpetMat);
  rug.position.set(w.centerX + 0.2, 0.024, w.mannequinZ);
  root.add(rug);

  // 2. Perimeter Interior Walls (miter-clean corners: North/South span x=14.44..21.24; East caps z=11.68..17.96)
  const addWall = (x: number, y: number, z: number, bw: number, bh: number, bd: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    root.add(m);
  };
  addWall(w.centerX + 0.04, wallH / 2, w.minZ, roomW - 0.4, wallH, 0.28);
  addWall(w.maxX, wallH / 2, w.centerZ, 0.32, wallH, roomD + 0.28);
  addWall(w.centerX + 0.04, wallH / 2, w.maxZ, roomW - 0.4, wallH, 0.28);

  // Exterior Neo-Renaissance travertine stone cladding & roof cornice (strictly East of Atrium South belt cornice!)
  const extStoneMat = new THREE.MeshStandardMaterial({
    map: textures.atriumUpperStone,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.68,
    metalness: 0.04,
  });
  const extN = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.16, wallH + 0.12, 0.18), extStoneMat);
  extN.position.set(w.centerX + 0.18, (wallH + 0.12) / 2, w.minZ - 0.23);
  const extE = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH + 0.12, roomD + 0.64), extStoneMat);
  extE.position.set(w.maxX + 0.25, (wallH + 0.12) / 2, w.centerZ);
  const extS = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.16, wallH + 0.12, 0.18), extStoneMat);
  extS.position.set(w.centerX + 0.18, (wallH + 0.12) / 2, w.maxZ + 0.23);
  const extRoof = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.08, 0.16, roomD + 0.72), marbleMat);
  extRoof.position.set(w.centerX + 0.16, wallH + 0.14, w.centerZ);
  root.add(extN, extE, extS, extRoof);

  // Decorative gilded wall wainscoting pilasters
  for (const px of [16.6, 20.2, 23.8, 27.4]) {
    const ribN = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH - 0.3, 0.12), brassMat);
    ribN.position.set(px, wallH / 2, w.minZ + 0.16);
    const ribS = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH - 0.3, 0.12), brassMat);
    ribS.position.set(px, wallH / 2, w.maxZ - 0.16);
    root.add(ribN, ribS);
  }

  // 3. Triptych Vanity Mirrors behind the Mannequin along East wall (x = maxX - 0.2)
  const mirrorPositions: Array<[number, number, number]> = [
    [w.maxX - 0.24, w.mannequinZ - 1.65, -0.18],
    [w.maxX - 0.2, w.mannequinZ, 0],
    [w.maxX - 0.24, w.mannequinZ + 1.65, 0.18],
  ];
  for (const [mx, mz, yaw] of mirrorPositions) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.85, 1.38), brassMat);
    frame.position.set(mx, 1.65, mz);
    frame.rotation.y = yaw;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.62, 1.18), mirrorMat);
    glass.position.set(mx - 0.02, 1.65, mz);
    glass.rotation.y = yaw;
    root.add(frame, glass);
  }

  // 4. Display Busts & Accessory Plinths symmetrically along North & South walls
  const displayColors = [0xd99b26, 0x3b82f6, 0x10b981, 0xf43f5e, 0xa855f7, 0xf59e0b];
  const standPositions: Array<[number, number]> = [
    [16.8, w.minZ + 0.6],
    [21.8, w.minZ + 0.6],
    [26.8, w.minZ + 0.6],
    [16.8, w.maxZ - 0.6],
    [21.8, w.maxZ - 0.6],
    [26.8, w.maxZ - 0.6],
  ];
  standPositions.forEach(([sx, sz], idx) => {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.92, 12), marbleMat);
    plinth.position.set(sx, 0.46, sz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8), brassMat);
    pole.position.set(sx, 1.16, sz);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 1),
      new THREE.MeshStandardMaterial({
        color: displayColors[idx % displayColors.length],
        emissive: displayColors[idx % displayColors.length],
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.65,
      })
    );
    orb.position.set(sx, 1.5, sz);
    root.add(plinth, pole, orb);
  });

  // 5. Rotating Circular Brass & Marble Mannequin Pedestal at (mannequinX, mannequinZ)
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.32, 20), marbleMat);
  dais.position.set(w.mannequinX, 0.16, w.mannequinZ);
  dais.receiveShadow = true;
  const daisTrim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.045, 8, 24), brassMat);
  daisTrim.rotation.x = Math.PI / 2;
  daisTrim.position.set(w.mannequinX, 0.32, w.mannequinZ);
  root.add(dais, daisTrim);

  // Chandelier Globe & Dynamic Wardrobe PointLight
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: 0xffc66d,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const chandelier = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), lampMat);
  chandelier.position.set(w.mannequinX - 0.6, wallH - 0.55, w.mannequinZ);
  const chandelierStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), brassMat);
  chandelierStem.position.set(w.mannequinX - 0.6, wallH - 0.3, w.mannequinZ);
  root.add(chandelier, chandelierStem);

  const wardrobeLight = new THREE.PointLight(0xffd494, isLowEnd ? 1.2 : 1.7, 19, 1.35);
  wardrobeLight.position.set(w.mannequinX - 1.2, wallH - 0.85, w.mannequinZ);
  root.add(wardrobeLight);

  // Live 3D Rotating Mannequin AvatarRig
  let mannequinRig: AvatarRig | null = null;
  const mannequinAnchor = new THREE.Group();
  mannequinAnchor.position.set(w.mannequinX, 0.32, w.mannequinZ);
  root.add(mannequinAnchor);

  const rebuildMannequin = (appearance: AvatarAppearance, aura: boolean) => {
    if (mannequinRig) {
      mannequinAnchor.remove(mannequinRig.group);
      disposeAvatarRig(mannequinRig);
      mannequinRig = null;
    }
    mannequinRig = createAvatarRig({
      baseColor: initialBaseColor,
      appearance,
      aura,
      showNameplate: false,
    });
    mannequinRig.shadowMesh.visible = false;
    mannequinAnchor.add(mannequinRig.group);
  };

  rebuildMannequin(DEFAULT_APPEARANCE, false);
  scene.add(root);

  return {
    setAppearance: (appearance: AvatarAppearance, aura: boolean) => {
      rebuildMannequin(appearance, aura);
    },
    update: (elapsed: number, playerPos: THREE.Vector3) => {
      mannequinAnchor.rotation.y = elapsed * 0.65;
      if (mannequinRig?.auraGroup.visible) {
        mannequinRig.auraGroup.rotation.y = -elapsed * 1.4;
      }
      const dist = Math.hypot(playerPos.x - w.centerX, playerPos.z - w.centerZ);
      wardrobeLight.intensity = playerPos.y < 3.5 && dist < 15.0 ? (isLowEnd ? 1.2 : 1.7) : 0;
    },
    dispose: () => {
      if (mannequinRig) {
        disposeAvatarRig(mannequinRig);
        mannequinRig = null;
      }
    },
  };
}
