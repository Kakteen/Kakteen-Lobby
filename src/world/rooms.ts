import * as THREE from 'three';
import type { GameEntry } from '../config/games';
import type { CircleCollider, RoomPlacement, WorldLayout } from './layout';
import type { TextureLibrary } from './textures';
import { createTeleporterPad, type TeleporterInstance } from './teleporter';

export interface ActiveRoomHandle {
  placement: RoomPlacement;
  teleporter: TeleporterInstance;
}

export interface RoomsUpdateContext {
  rooms: ActiveRoomHandle[];
  propColliders: CircleCollider[];
  update: (
    elapsed: number,
    activeTeleportGameId: string | null,
    teleportProgress: number,
    playerX: number,
    playerZ: number
  ) => void;
}

export interface FirstPersonVoxelSwarm {
  update: (camera: THREE.Camera, progress: number, accentColor: string, elapsed: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

/**
 * First-person voxelization cube swarm that erupts around the camera lens
 * when the player stands on a teleporter pad.
 */
export function createFirstPersonVoxelSwarm(scene: THREE.Scene): FirstPersonVoxelSwarm {
  const count = 180;
  const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.3,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const specs = Array.from({ length: count }, (_, i) => ({
    angle: (i / count) * Math.PI * 2 * 5,
    radial: 0.45 + ((i * 23) % 100) * 0.018,
    depth: 0.65 + ((i * 41) % 100) * 0.022,
    spin: 1.5 + ((i * 11) % 7) * 0.4,
    phase: (i / count) * Math.PI * 2,
  }));

  return {
    update: (camera: THREE.Camera, progress: number, accentColor: string, elapsed: number) => {
      if (progress <= 0.01) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      mat.emissive.set(accentColor);

      camera.getWorldDirection(_camForward);
      _camRight.crossVectors(_camForward, camera.up).normalize();
      _camUp.crossVectors(_camRight, _camForward).normalize();

      const activeCount = Math.floor(count * Math.min(1, progress * 1.25));
      for (let i = 0; i < count; i++) {
        if (i >= activeCount) {
          _dummy.scale.setScalar(0.0001);
          _dummy.position.copy(camera.position);
          _dummy.updateMatrix();
          mesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const s = specs[i];
        const spiralAngle = s.angle + elapsed * s.spin * (1 + progress * 2.5);
        // Cubes start wide around periphery and converge inward as progress -> 1
        const radius = s.radial * (1.25 - progress * 0.85);
        const forwardDist = s.depth * (1.1 - progress * 0.55);

        _dummy.position
          .copy(camera.position)
          .addScaledVector(_camForward, forwardDist)
          .addScaledVector(_camRight, Math.cos(spiralAngle) * radius)
          .addScaledVector(_camUp, Math.sin(spiralAngle) * radius + (progress - 0.5) * 0.3);

        _dummy.rotation.set(spiralAngle, elapsed * s.spin, s.phase);
        const cubeSize = 0.45 + progress * 1.35;
        _dummy.scale.setScalar(cubeSize);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Shared structural shell (floor, walls, ceiling) for a themed room extending from Z = 0 to Z = -roomDepth. */
function buildRoomShell(
  roomGroup: THREE.Group,
  width: number,
  depth: number,
  height: number,
  doorOpeningWidth: number,
  floorMat: THREE.Material,
  wallMat: THREE.Material,
  ceilingMat: THREE.Material,
  trimColorHex: string,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  // Floor (offset +0.025 on Y + polygonOffset to prevent Z-fighting with Lobby Atrium floor)
  floorMat.polygonOffset = true;
  floorMat.polygonOffsetFactor = -1;
  floorMat.polygonOffsetUnits = -1;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.025, -depth / 2);
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Ceiling
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, height, -depth / 2);
  roomGroup.add(ceiling);

  // Left & Right walls
  const sideWallGeo = new THREE.BoxGeometry(0.32, height, depth);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-width / 2, height / 2, -depth / 2);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(width / 2, height / 2, -depth / 2);
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.34), wallMat);
  backWall.position.set(0, height / 2, -depth);
  backWall.receiveShadow = true;
  roomGroup.add(backWall);

  // Exterior Neo-Renaissance Travertine Cladding & Roof Cornice (matches main Atrium facade from outside)
  const extDepth = depth - 0.12;
  const extCenterZ = -0.22 - extDepth / 2;
  const extSideGeo = new THREE.BoxGeometry(0.18, height + 0.18, extDepth + 0.16);
  const extLeft = new THREE.Mesh(extSideGeo, extStoneMat);
  extLeft.position.set(-width / 2 - 0.24, (height + 0.18) / 2, extCenterZ);
  const extRight = new THREE.Mesh(extSideGeo, extStoneMat);
  extRight.position.set(width / 2 + 0.24, (height + 0.18) / 2, extCenterZ);
  const extBack = new THREE.Mesh(new THREE.BoxGeometry(width + 0.66, height + 0.18, 0.2), extStoneMat);
  extBack.position.set(0, (height + 0.18) / 2, -depth - 0.26);
  const extRoof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.72, 0.24, extDepth + 0.32), extTrimMat);
  extRoof.position.set(0, height + 0.14, extCenterZ - 0.06);
  roomGroup.add(extLeft, extRight, extBack, extRoof);

  // Inner front doorway surround walls (connecting doorway gap to room corners)
  const wingSide = (width - doorOpeningWidth) / 2;
  if (wingSide > 0.1) {
    const frontWingGeo = new THREE.BoxGeometry(wingSide, height, 0.3);
    const frontL = new THREE.Mesh(frontWingGeo, wallMat);
    frontL.position.set(-doorOpeningWidth / 2 - wingSide / 2, height / 2, -0.35);
    roomGroup.add(frontL);

    const frontR = new THREE.Mesh(frontWingGeo, wallMat);
    frontR.position.set(doorOpeningWidth / 2 + wingSide / 2, height / 2, -0.35);
    roomGroup.add(frontR);
  }

  // Interior header above doorway
  const headerH = height - 3.25;
  if (headerH > 0.1) {
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(doorOpeningWidth + 0.4, headerH, 0.32),
      wallMat
    );
    header.position.set(0, 3.25 + headerH / 2, -0.35);
    roomGroup.add(header);
  }

  // Glowing baseboard accent strip along side walls
  const stripMat = new THREE.MeshStandardMaterial({
    color: trimColorHex,
    emissive: trimColorHex,
    emissiveIntensity: 1.2,
    roughness: 0.3,
  });
  const stripGeo = new THREE.BoxGeometry(0.06, 0.1, depth - 0.8);
  const stripL = new THREE.Mesh(stripGeo, stripMat);
  stripL.position.set(-width / 2 + 0.18, 0.15, -depth / 2);
  roomGroup.add(stripL);

  const stripR = new THREE.Mesh(stripGeo, stripMat);
  stripR.position.set(width / 2 - 0.18, 0.15, -depth / 2);
  roomGroup.add(stripR);
}

/** Theme 1: Pathogenesis — Neon Biolab Containment Chamber */
function decorateBiolabRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  textures: TextureLibrary,
  skipTransmission: boolean,
  propColliders: CircleCollider[],
  animators: Array<(elapsed: number) => void>,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const w = placement.roomWidth;
  const d = placement.roomDepth;
  const h = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.biolabFloor,
    roughness: 0.28,
    metalness: 0.45,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0b1523,
    roughness: 0.48,
    metalness: 0.65,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x070d17,
    roughness: 0.65,
    metalness: 0.5,
  });

  buildRoomShell(roomGroup, w, d, h, 3.6, floorMat, wallMat, ceilingMat, '#22D3EE', extStoneMat, extTrimMat);

  // Overhead neon ceiling ribs
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x162235,
    roughness: 0.35,
    metalness: 0.8,
  });
  const neonStripMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.0,
  });
  for (let z = -2.8; z >= -13.0; z -= 3.4) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.24, 0.32), ribMat);
    rib.position.set(0, h - 0.12, z);
    roomGroup.add(rib);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(w - 1.6, 0.08, 0.14), neonStripMat);
    lightBar.position.set(0, h - 0.26, z);
    roomGroup.add(lightBar);
  }

  // 4 Neon Glass Bio-Containment Vats in room corners
  const vatBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xa5f3fc,
    roughness: 0.08,
    metalness: 0.05,
    transmission: skipTransmission ? 0 : 0.88,
    transparent: true,
    opacity: skipTransmission ? 0.32 : 1.0,
    ior: 1.48,
    thickness: 0.4,
    depthWrite: false,
  });

  const specimens: THREE.Group[] = [];
  const vatCoords: Array<[number, number, number]> = [
    [-3.7, -3.5, 0x22d3ee],
    [3.7, -3.5, 0x4ade80],
    [-3.7, -11.8, 0x4ade80],
    [3.7, -11.8, 0x22d3ee],
  ];

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  vatCoords.forEach(([vx, vz, hue], idx) => {
    const vat = new THREE.Group();
    vat.position.set(vx, 0, vz);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    vat.add(shadow);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.88, 0.55, 12), vatBaseMat);
    pedestal.position.y = 0.275;
    vat.add(pedestal);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.04, 8, 24),
      new THREE.MeshStandardMaterial({ color: hue, emissive: hue, emissiveIntensity: 1.8 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.58;
    vat.add(glowRing);

    // Floating pathogen low-poly cluster inside vat
    const specimen = new THREE.Group();
    specimen.position.y = 1.65;
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: hue,
        emissive: hue,
        emissiveIntensity: 1.4,
        roughness: 0.25,
        flatShading: true,
      })
    );
    specimen.add(core);
    for (let s = 0; s < 6; s++) {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.22, 5),
        new THREE.MeshStandardMaterial({ color: 0xf0fdf4, emissive: hue, emissiveIntensity: 0.9 })
      );
      const a = (s / 6) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.36, (s % 2 === 0 ? 1 : -1) * 0.14, Math.sin(a) * 0.36);
      spike.lookAt(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5);
      spike.rotateX(Math.PI / 2);
      specimen.add(spike);
    }
    vat.add(specimen);
    specimens.push(specimen);

    const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 2.25, 16), glassMat);
    glassCyl.position.y = 1.68;
    glassCyl.renderOrder = 5;
    vat.add(glassCyl);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.25, 12), vatBaseMat);
    cap.position.y = 2.9;
    vat.add(cap);

    roomGroup.add(vat);

    const [wx, wz] = toWorld(vx, vz);
    propColliders.push({ x: wx, z: wz, radius: 0.9, minY: 0, maxY: 4.5 });
  });

  // Back-wall Holographic DNA Double Helix Console
  const dnaConsole = new THREE.Group();
  dnaConsole.position.set(0, 0, -d + 1.45);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 0.95), vatBaseMat);
  desk.position.y = 0.45;
  dnaConsole.add(desk);

  const helix = new THREE.Group();
  helix.position.y = 2.3;
  const strandMatA = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.7,
  });
  const strandMatB = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x4ade80,
    emissiveIntensity: 1.7,
  });
  const rungMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.7 });

  for (let i = 0; i < 12; i++) {
    const t = (i / 11) * Math.PI * 2.4;
    const xPos = -1.35 + (i / 11) * 2.7;
    const yOff = Math.sin(t) * 0.45;
    const zOff = Math.cos(t) * 0.45;

    const nodeA = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), strandMatA);
    nodeA.position.set(xPos, yOff, zOff);
    helix.add(nodeA);

    const nodeB = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), strandMatB);
    nodeB.position.set(xPos, -yOff, -zOff);
    helix.add(nodeB);

    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), rungMat);
    rung.position.set(xPos, 0, 0);
    rung.lookAt(xPos, yOff, zOff);
    rung.rotateX(Math.PI / 2);
    helix.add(rung);
  }
  dnaConsole.add(helix);
  roomGroup.add(dnaConsole);

  const [dx, dz] = toWorld(0, -d + 1.45);
  propColliders.push({ x: dx, z: dz, radius: 1.1, minY: 0, maxY: 4.5 });

  animators.push((elapsed) => {
    specimens.forEach((sp, i) => {
      sp.rotation.y = elapsed * (0.9 + i * 0.15);
      sp.position.y = 1.65 + Math.sin(elapsed * 2.0 + i) * 0.16;
    });
    helix.rotation.x = elapsed * 0.85;
  });
}

/** Theme 2: Infinite Mario — Mushroom Kingdom Diorama Hall */
function decorateMarioRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  textures: TextureLibrary,
  propColliders: CircleCollider[],
  animators: Array<(elapsed: number) => void>,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const w = placement.roomWidth;
  const d = placement.roomDepth;
  const h = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.marioFloor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.marioBrick,
    roughness: 0.82,
    metalness: 0.04,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    roughness: 0.9,
  });

  buildRoomShell(roomGroup, w, d, h, 3.6, floorMat, wallMat, ceilingMat, '#FACC15', extStoneMat, extTrimMat);

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // 4 Iconic Emerald Warp Pipes
  const pipeGreenMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.25,
    metalness: 0.15,
  });
  const pipeRimMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.22,
    metalness: 0.18,
  });
  const pipeDarkMat = new THREE.MeshStandardMaterial({ color: 0x052e16, roughness: 0.95 });

  const pipeSpots: Array<[number, number, number]> = [
    [-3.7, -3.2, 1.45],
    [3.7, -3.2, 1.15],
    [-3.7, -11.6, 1.75],
    [3.7, -11.6, 1.35],
  ];

  pipeSpots.forEach(([px, pz, height]) => {
    const pipe = new THREE.Group();
    pipe.position.set(px, 0, pz);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, height, 14), pipeGreenMat);
    body.position.y = height / 2;
    body.castShadow = true;
    pipe.add(body);

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.36, 14), pipeRimMat);
    lip.position.y = height + 0.12;
    lip.castShadow = true;
    pipe.add(lip);

    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 14), pipeDarkMat);
    hole.position.y = height + 0.29;
    pipe.add(hole);

    roomGroup.add(pipe);
    const [wx, wz] = toWorld(px, pz);
    propColliders.push({ x: wx, z: wz, radius: 0.85, minY: 0, maxY: 4.5 });
  });

  // Floating Question Blocks & Brick Clusters along upper flanks
  const qBlockMat = new THREE.MeshStandardMaterial({
    map: textures.marioQuestion,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.marioBrick,
    roughness: 0.75,
  });
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.5,
    roughness: 0.18,
    metalness: 0.92,
  });

  const qBlocks: THREE.Mesh[] = [];
  const coins: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const bx = side * 3.5;
    const bz = -7.6;

    const brickL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), brickMat);
    brickL.position.set(bx, 2.85, bz - 0.8);
    roomGroup.add(brickL);

    const qBlock = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), qBlockMat);
    qBlock.position.set(bx, 2.85, bz);
    roomGroup.add(qBlock);
    qBlocks.push(qBlock);

    const brickR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), brickMat);
    brickR.position.set(bx, 2.85, bz + 0.8);
    roomGroup.add(brickR);

    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), coinMat);
    coin.rotation.x = Math.PI / 2;
    coin.position.set(bx, 3.85, bz);
    roomGroup.add(coin);
    coins.push(coin);
  }

  // Low-poly puffy clouds near ceiling
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  for (const [cx, cy, cz] of [
    [-2.5, h - 0.7, -4.5],
    [2.8, h - 0.8, -6.2],
    [-1.8, h - 0.7, -11.0],
    [2.4, h - 0.75, -12.4],
  ]) {
    const cloud = new THREE.Group();
    cloud.position.set(cx, cy, cz);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.9), cloudMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.8), cloudMat);
    c2.position.y = 0.35;
    cloud.add(c1, c2);
    roomGroup.add(cloud);
  }

  // Back-wall Goal Flagpole & Mini Castle Battlement
  const castleGroup = new THREE.Group();
  castleGroup.position.set(0, 0, -d + 1.2);
  const castleStoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85, flatShading: true });
  const keep = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.5, 1.2), castleStoneMat);
  keep.position.y = 1.25;
  castleGroup.add(keep);

  const archDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 1.4, 0.25),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
  );
  archDoor.position.set(0, 0.7, 0.55);
  castleGroup.add(archDoor);

  const flagpole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 3.7, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.5 })
  );
  flagpole.position.set(-2.3, 1.85, 0.2);
  castleGroup.add(flagpole);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), coinMat);
  finial.position.set(-2.3, 3.75, 0.2);
  castleGroup.add(finial);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.55, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
  );
  flag.position.set(-1.82, 3.3, 0.2);
  castleGroup.add(flag);

  roomGroup.add(castleGroup);
  const [cwX, cwZ] = toWorld(0, -d + 1.2);
  propColliders.push({ x: cwX, z: cwZ, radius: 1.25, minY: 0, maxY: 4.5 });

  animators.push((elapsed) => {
    qBlocks.forEach((qb, i) => {
      qb.position.y = 2.85 + Math.sin(elapsed * 2.8 + i) * 0.08;
    });
    coins.forEach((c, i) => {
      c.rotation.z = elapsed * 2.4 + i;
      c.position.y = 3.85 + Math.sin(elapsed * 3.0 + i) * 0.1;
    });
  });
}

/** Theme 3: GaslightTogether — Deep-Space Starship Bridge / Airlock Bay */
function decorateSpaceshipRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  textures: TextureLibrary,
  propColliders: CircleCollider[],
  animators: Array<(elapsed: number) => void>,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const w = placement.roomWidth;
  const d = placement.roomDepth;
  const h = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.spaceshipFloor,
    roughness: 0.34,
    metalness: 0.78,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.spaceshipWall,
    roughness: 0.4,
    metalness: 0.72,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x111726,
    roughness: 0.45,
    metalness: 0.82,
  });

  buildRoomShell(roomGroup, w, d, h, 3.6, floorMat, wallMat, ceilingMat, '#818CF8', extStoneMat, extTrimMat);

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x29334b,
    roughness: 0.35,
    metalness: 0.85,
    flatShading: true,
  });

  // Structural Starship Bulkhead Ribs
  for (let z = -3.0; z >= -13.0; z -= 3.3) {
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.34, 0.42), hullMat);
    beamTop.position.set(0, h - 0.18, z);
    roomGroup.add(beamTop);

    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.42, h - 0.2, 0.45), hullMat);
      strut.position.set(side * (w / 2 - 0.25), h / 2, z);
      roomGroup.add(strut);
    }
  }

  // Panoramic Deep-Space Observation Window on Back Wall (ShaderMaterial Starfield & Nebula)
  const spaceShaderMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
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

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 uv = vUv;
        vec3 bg = mix(vec3(0.02, 0.03, 0.09), vec3(0.08, 0.06, 0.2), uv.y);

        // Soft indigo & amber nebula bands
        float neb = sin(uv.x * 5.0 + uTime * 0.12) * cos(uv.y * 4.0 - uTime * 0.08);
        bg += vec3(0.18, 0.16, 0.42) * smoothstep(-0.2, 0.8, neb) * 0.45;
        bg += vec3(0.38, 0.16, 0.08) * smoothstep(0.3, 0.95, -neb) * 0.3;

        // Crisp starfield layers
        vec2 grid = floor(uv * vec2(90.0, 48.0));
        float h = hash(grid);
        if (h > 0.975) {
          float tw = 0.55 + 0.45 * sin(uTime * 2.8 + h * 90.0);
          bg += vec3(0.9, 0.94, 1.0) * tw;
        }
        gl_FragColor = vec4(bg, 1.0);
      }
    `,
  });

  const viewportFrame = new THREE.Group();
  viewportFrame.position.set(0, 2.85, -d + 0.28);
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.1), spaceShaderMat);
  viewportFrame.add(windowPane);

  const frameBorderMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.28,
    metalness: 0.9,
  });
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.24, 0.25), frameBorderMat);
  frameTop.position.y = 1.62;
  const frameBot = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.24, 0.25), frameBorderMat);
  frameBot.position.y = -1.62;
  const frameMulL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.22), frameBorderMat);
  frameMulL.position.x = -1.7;
  const frameMulR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.22), frameBorderMat);
  frameMulR.position.x = 1.7;
  viewportFrame.add(frameTop, frameBot, frameMulL, frameMulR);
  roomGroup.add(viewportFrame);

  // 4 Starship Reactor / Sabotage Consoles along room corners
  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  const consoleOrbs: THREE.Mesh[] = [];
  const consoleSpots: Array<[number, number, number]> = [
    [-3.7, -3.6, 0x818cf8],
    [3.7, -3.6, 0xf97316],
    [-3.7, -11.5, 0xf97316],
    [3.7, -11.5, 0x818cf8],
  ];

  consoleSpots.forEach(([cx, cz, hue], idx) => {
    const pod = new THREE.Group();
    pod.position.set(cx, 0, cz);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.85, 1.05, 6), hullMat);
    base.position.y = 0.525;
    pod.add(base);

    const screenRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.04, 8, 18),
      new THREE.MeshStandardMaterial({ color: hue, emissive: hue, emissiveIntensity: 1.5 })
    );
    screenRing.rotation.x = Math.PI / 2;
    screenRing.position.y = 1.1;
    pod.add(screenRing);

    const holoOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({
        color: hue,
        emissive: hue,
        emissiveIntensity: 1.8,
        wireframe: idx % 2 === 0,
      })
    );
    holoOrb.position.y = 1.65;
    pod.add(holoOrb);
    consoleOrbs.push(holoOrb);

    roomGroup.add(pod);
    const [wx, wz] = toWorld(cx, cz);
    propColliders.push({ x: wx, z: wz, radius: 0.9, minY: 0, maxY: 4.5 });
  });

  animators.push((elapsed) => {
    spaceShaderMat.uniforms.uTime.value = elapsed;
    consoleOrbs.forEach((orb, i) => {
      orb.rotation.y = elapsed * (1.1 + i * 0.2);
      orb.position.y = 1.65 + Math.sin(elapsed * 2.2 + i) * 0.1;
    });
  });
}

/** Builds a Stickman2DPlatformer steel-blue block platform capped with glowing neon mint turf. */
function buildStickmanPlatform(
  width: number,
  height: number,
  depth: number,
  bodyMat: THREE.Material,
  mintMat: THREE.Material,
  dashMat: THREE.Material
): THREE.Group {
  const plat = new THREE.Group();

  const baseH = Math.max(0.24, height - 0.14);
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, baseH, depth), bodyMat);
  body.position.y = baseH / 2;
  plat.add(body);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.1, 0.14, depth + 0.1),
    mintMat
  );
  cap.position.y = baseH + 0.07;
  plat.add(cap);

  // Subtle dashed stitch line right beneath the neon mint cap (matching screenshot)
  const dashCount = Math.max(2, Math.floor(width / 0.42));
  const spacing = width / dashCount;
  for (let i = 0; i < dashCount; i++) {
    const dx = -width / 2 + spacing * (i + 0.5);
    const dashF = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.03), dashMat);
    dashF.position.set(dx, baseH - 0.09, depth / 2 + 0.01);
    const dashB = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.03), dashMat);
    dashB.position.set(dx, baseH - 0.09, -depth / 2 - 0.01);
    plat.add(dashF, dashB);
  }

  return plat;
}

/** Builds a glowing white neon Stickman character sculpture (standing or jumping pose). */
function buildStickmanFigure(jumping: boolean): THREE.Group {
  const figure = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), whiteMat);
  head.position.set(0, 1.08, 0);
  figure.add(head);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 8), whiteMat);
  torso.position.set(0, 0.72, 0);
  figure.add(torso);

  const limbGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.38, 8);
  const armL = new THREE.Mesh(limbGeo, whiteMat);
  const armR = new THREE.Mesh(limbGeo, whiteMat);
  const legL = new THREE.Mesh(limbGeo, whiteMat);
  const legR = new THREE.Mesh(limbGeo, whiteMat);

  if (jumping) {
    armL.position.set(-0.18, 0.96, 0);
    armL.rotation.z = 0.72;
    armR.position.set(0.18, 0.98, 0);
    armR.rotation.z = -0.82;

    legL.position.set(-0.14, 0.38, 0.05);
    legL.rotation.z = -0.45;
    legL.rotation.x = 0.3;
    legR.position.set(0.14, 0.34, -0.05);
    legR.rotation.z = 0.52;
    legR.rotation.x = -0.25;
  } else {
    armL.position.set(-0.16, 0.74, 0);
    armL.rotation.z = -0.58;
    armR.position.set(0.16, 0.74, 0);
    armR.rotation.z = 0.58;

    legL.position.set(-0.11, 0.34, 0);
    legL.rotation.z = -0.34;
    legR.position.set(0.11, 0.34, 0);
    legR.rotation.z = 0.34;
  }

  figure.add(armL, armR, legL, legR);
  return figure;
}

/** Builds a faceted glowing golden star collectible. */
function buildGoldenStar(scale = 1): THREE.Group {
  const star = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xfacc15,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.25,
    flatShading: true,
  });
  const tetraA = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * scale, 0), starMat);
  const tetraB = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * scale, 0), starMat);
  tetraB.rotation.z = Math.PI / 4;
  tetraB.rotation.y = Math.PI / 4;
  star.add(tetraA, tetraB);
  return star;
}

/** Theme 4: Stickman2DPlatformer — Neon Slate Sky, Mint Platforms & Goal Flag */
function decorateStickmanRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  textures: TextureLibrary,
  propColliders: CircleCollider[],
  animators: Array<(elapsed: number) => void>,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const w = placement.roomWidth;
  const d = placement.roomDepth;
  const h = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.stickmanFloor,
    roughness: 0.42,
    metalness: 0.28,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.stickmanBackdrop,
    roughness: 0.72,
    metalness: 0.08,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x10212a,
    roughness: 0.65,
    metalness: 0.3,
  });

  buildRoomShell(roomGroup, w, d, h, 3.6, floorMat, wallMat, ceilingMat, '#6EE7B7', extStoneMat, extTrimMat);

  // Overhead dark-slate ribs & mint neon ceiling bars
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x1e3545,
    roughness: 0.45,
    metalness: 0.5,
  });
  const mintGlowMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x34d399,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  for (let z = -3.0; z >= -13.0; z -= 3.3) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.22, 0.28), ribMat);
    rib.position.set(0, h - 0.11, z);
    roomGroup.add(rib);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 2.0, 0.07, 0.12), mintGlowMat);
    bar.position.set(0, h - 0.24, z);
    roomGroup.add(bar);
  }

  const platBodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b5278,
    roughness: 0.48,
    metalness: 0.24,
  });
  const platMintMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x34d399,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const platDashMat = new THREE.MeshStandardMaterial({
    color: 0x223650,
    roughness: 0.65,
  });

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Grounded Left Hero Platform + Standing Stickman + Floating Golden Star (screenshot diorama)
  const heroPlat = buildStickmanPlatform(2.4, 0.92, 1.85, platBodyMat, platMintMat, platDashMat);
  heroPlat.position.set(-3.45, 0, -4.1);
  roomGroup.add(heroPlat);

  const heroStickman = buildStickmanFigure(false);
  heroStickman.position.set(-3.45, 0.92, -4.1);
  heroStickman.rotation.y = Math.PI / 2;
  roomGroup.add(heroStickman);

  const heroStar = buildGoldenStar(1.0);
  heroStar.position.set(-3.3, 2.38, -4.1);
  roomGroup.add(heroStar);

  const [hlx, hlz] = toWorld(-3.45, -4.1);
  propColliders.push({ x: hlx, z: hlz, radius: 1.15, minY: 0, maxY: 4.5 });

  // Grounded Right Launch Platform
  const rightLow = buildStickmanPlatform(2.1, 0.88, 1.7, platBodyMat, platMintMat, platDashMat);
  rightLow.position.set(3.55, 0, -4.1);
  roomGroup.add(rightLow);
  const [rlx, rlz] = toWorld(3.55, -4.1);
  propColliders.push({ x: rlx, z: rlz, radius: 1.05, minY: 0, maxY: 4.5 });

  // Floating Stepped Platforms rising along left & right walls
  const floatingSpecs: Array<[number, number, number, number, number, number]> = [
    [-3.65, 1.85, -7.7, 2.0, 0.42, 1.4],
    [-3.5, 2.8, -11.4, 2.1, 0.42, 1.45],
    [3.65, 1.75, -7.5, 2.0, 0.42, 1.4],
    [3.5, 2.65, -11.2, 2.2, 0.42, 1.5],
  ];
  const floatingStars: THREE.Group[] = [heroStar];

  floatingSpecs.forEach(([fx, fy, fz, fw, fh, fd], idx) => {
    const stepPlat = buildStickmanPlatform(fw, fh, fd, platBodyMat, platMintMat, platDashMat);
    stepPlat.position.set(fx, fy, fz);
    roomGroup.add(stepPlat);

    if (idx === 0 || idx === 3) {
      const fStar = buildGoldenStar(0.85);
      fStar.position.set(fx, fy + fh + 0.68, fz);
      roomGroup.add(fStar);
      floatingStars.push(fStar);
    }
  });

  // Leaping Stickman over upper-right stepped platform
  const jumpStickman = buildStickmanFigure(true);
  jumpStickman.position.set(3.4, 3.25, -10.3);
  jumpStickman.rotation.y = -Math.PI * 0.38;
  roomGroup.add(jumpStickman);

  // Back-wall Goal Flag Diorama ("Zielflagge")
  const goalDeck = buildStickmanPlatform(3.8, 0.95, 1.55, platBodyMat, platMintMat, platDashMat);
  goalDeck.position.set(0, 0, -d + 1.45);
  roomGroup.add(goalDeck);

  const [gx, gz] = toWorld(0, -d + 1.45);
  propColliders.push({ x: gx, z: gz, radius: 1.35, minY: 0, maxY: 4.5 });

  const goalPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 2.75, 10),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xcbd5e1,
      emissiveIntensity: 0.3,
      roughness: 0.25,
    })
  );
  goalPole.position.set(1.25, 0.95 + 1.375, -d + 1.45);
  roomGroup.add(goalPole);

  const goalTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 1.2,
    })
  );
  goalTop.position.set(1.25, 0.95 + 2.8, -d + 1.45);
  roomGroup.add(goalTop);

  const flagPivot = new THREE.Group();
  flagPivot.position.set(1.25, 0.95 + 2.4, -d + 1.45);
  const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.05), mintGlowMat);
  flagMesh.position.set(-0.48, 0, 0);
  flagPivot.add(flagMesh);
  roomGroup.add(flagPivot);

  const centerStar = buildGoldenStar(1.35);
  centerStar.position.set(0, 2.25, -d + 1.45);
  roomGroup.add(centerStar);
  floatingStars.push(centerStar);

  animators.push((elapsed) => {
    floatingStars.forEach((star, i) => {
      star.rotation.y = elapsed * (1.8 + i * 0.25);
      const baseH = i === 0 ? 2.38 : i === floatingStars.length - 1 ? 2.25 : i === 1 ? 2.95 : 3.75;
      star.position.y = baseH + Math.sin(elapsed * 2.6 + i) * 0.14;
    });
    jumpStickman.position.y = 3.3 + Math.sin(elapsed * 2.8) * 0.18;
    flagPivot.rotation.y = Math.sin(elapsed * 3.1) * 0.14;
  });
}

/** Fallback Theme for any future custom games added to games.ts */
function decorateArcadeFallbackRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const w = placement.roomWidth;
  const d = placement.roomDepth;
  const h = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.35,
    metalness: 0.4,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.35,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.7,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    3.6,
    floorMat,
    wallMat,
    ceilingMat,
    placement.game.accentColor,
    extStoneMat,
    extTrimMat
  );
}

export function buildThemedRooms(
  scene: THREE.Scene,
  layout: WorldLayout,
  textures: TextureLibrary,
  skipTransmission: boolean
): RoomsUpdateContext {
  const rooms: ActiveRoomHandle[] = [];
  const propColliders: CircleCollider[] = [];
  const roomAnimators: Array<{
    tx: number;
    tz: number;
    animate: (elapsed: number) => void;
  }> = [];

  const extStoneMat = new THREE.MeshStandardMaterial({
    map: textures.atriumUpperStone,
    roughness: 0.68,
    metalness: 0.04,
  });
  const extTrimMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    roughness: 0.36,
    metalness: 0.06,
  });

  for (const placement of layout.rooms) {
    const roomGroup = new THREE.Group();
    roomGroup.name = `Room_${placement.game.id}`;
    roomGroup.position.set(placement.doorX, 0, placement.doorZ);
    roomGroup.rotation.y = -placement.angle;

    const anims: Array<(elapsed: number) => void> = [];
    if (placement.game.theme === 'biolab') {
      decorateBiolabRoom(
        roomGroup,
        placement,
        textures,
        skipTransmission,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'mario') {
      decorateMarioRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'spaceship') {
      decorateSpaceshipRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'stickman') {
      decorateStickmanRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else {
      decorateArcadeFallbackRoom(roomGroup, placement, extStoneMat, extTrimMat);
    }

    // Center Teleporter Pad in every room at local (0, 0, -7.8)
    const teleporter = createTeleporterPad(
      placement.game.accentColor,
      placement.game.secondaryColor,
      textures
    );
    teleporter.group.position.set(0, 0, -7.8);
    roomGroup.add(teleporter.group);

    scene.add(roomGroup);
    rooms.push({ placement, teleporter });
    roomAnimators.push({
      tx: placement.teleporterX,
      tz: placement.teleporterZ,
      animate: (elapsed) => {
        for (const fn of anims) fn(elapsed);
      },
    });
  }

  // Single dynamic room light that illuminates whichever room the player visits (cuts ~7 PointLights!)
  const dynamicRoomLight = new THREE.PointLight(0xffffff, 0, 20, 1.5);
  scene.add(dynamicRoomLight);

  return {
    rooms,
    propColliders,
    update: (
      elapsed: number,
      activeTeleportGameId: string | null,
      teleportProgress: number,
      playerX: number,
      playerZ: number
    ) => {
      let nearestIdx = -1;
      let nearestDistSq = 25 * 25;

      for (let i = 0; i < rooms.length; i++) {
        const room = rooms[i];
        const dx = playerX - room.placement.teleporterX;
        const dz = playerZ - room.placement.teleporterZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < nearestDistSq) {
          nearestDistSq = distSq;
          nearestIdx = i;
        }

        // Only update teleporter voxel swarms & room props when near enough to see inside
        if (distSq < 26 * 26 || activeTeleportGameId === room.placement.game.id) {
          roomAnimators[i].animate(elapsed);
          const charge =
            activeTeleportGameId === room.placement.game.id ? teleportProgress : 0;
          room.teleporter.update(elapsed, charge);
        }
      }

      if (nearestIdx >= 0) {
        const active = rooms[nearestIdx].placement;
        const themeColor =
          active.game.theme === 'mario'
            ? '#FFFBEB'
            : active.game.theme === 'stickman'
            ? '#A7F3D0'
            : active.game.accentColor;
        dynamicRoomLight.color.set(themeColor);
        dynamicRoomLight.position.set(active.teleporterX, 4.2, active.teleporterZ);
        dynamicRoomLight.intensity =
          active.game.theme === 'mario'
            ? 4.4
            : active.game.theme === 'stickman'
            ? 3.8 + teleportProgress * 2.2
            : 3.2 + teleportProgress * 2.5;
      } else {
        dynamicRoomLight.intensity = 0;
      }
    },
  };
}
