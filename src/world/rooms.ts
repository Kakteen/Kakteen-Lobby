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
    playerY: number,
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
  extTrimMat: THREE.Material,
  centerXOffset = 0,
  options: {
    skipLeftExt?: boolean;
    skipRightExt?: boolean;
    /** Clip exterior front cladding left-wing at minLocalX (world-aligned for South-West corner clearance). */
    clipLeftFrontExtTo?: number;
  } = {}
) {
  const cx = centerXOffset;
  const minX = cx - width / 2;
  const maxX = cx + width / 2;
  const halfDoor = doorOpeningWidth / 2;

  // Floor extends slightly into threshold (lz: +0.20 .. -depth) without overlapping Atrium runners
  floorMat.polygonOffset = true;
  floorMat.polygonOffsetFactor = -1;
  floorMat.polygonOffsetUnits = -1;
  const floorDepth = depth + 0.2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.12, floorDepth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0.024, 0.2 - floorDepth / 2);
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Ceiling strictly inset within interior walls
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.16, depth - 0.42), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cx, height, -(0.28 + depth - 0.14) / 2);
  roomGroup.add(ceiling);

  // Left & Right walls (trimmed lz: -0.49 .. -(depth - 0.18) so zero corner or front-wall overlap!)
  const sideSpan = Math.max(0.5, depth - 0.67);
  const sideCenterZ = -(0.49 + depth - 0.18) / 2;
  const sideWallGeo = new THREE.BoxGeometry(0.32, height, sideSpan);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(minX, height / 2, sideCenterZ);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(maxX, height / 2, sideCenterZ);
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  // Back wall spans full width including corner caps cleanly (lz: -(depth - 0.17) .. -(depth + 0.17))
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width + 0.32, height, 0.34), wallMat);
  backWall.position.set(cx, height / 2, -depth);
  backWall.receiveShadow = true;
  roomGroup.add(backWall);

  // Exterior Neo-Renaissance Travertine Cladding & Roof Cornice (strictly non-overlapping!)
  const extDepth = depth - 0.46; // lz: -0.30 .. -(depth + 0.16)
  const extCenterZ = -0.3 - extDepth / 2;
  const extSideH = height + 0.12;
  const extSideGeo = new THREE.BoxGeometry(0.16, extSideH, extDepth);

  if (!options.skipLeftExt) {
    const extLeft = new THREE.Mesh(extSideGeo, extStoneMat);
    extLeft.position.set(minX - 0.25, extSideH / 2, extCenterZ);
    roomGroup.add(extLeft);
  }
  if (!options.skipRightExt) {
    const extRight = new THREE.Mesh(extSideGeo, extStoneMat);
    extRight.position.set(maxX + 0.25, extSideH / 2, extCenterZ);
    roomGroup.add(extRight);
  }

  const backLeftPad = options.skipLeftExt ? 0.0 : 0.33;
  const backRightPad = options.skipRightExt ? 0.0 : 0.33;
  const extBackW = width + backLeftPad + backRightPad;
  const extBack = new THREE.Mesh(new THREE.BoxGeometry(extBackW, extSideH, 0.18), extStoneMat);
  extBack.position.set(cx + (backRightPad - backLeftPad) / 2, extSideH / 2, -depth - 0.27);
  const roofLeftPad = options.skipLeftExt ? 0.06 : 0.36;
  const roofRightPad = options.skipRightExt ? 0.06 : 0.36;
  const extRoofW = width + roofLeftPad + roofRightPad;
  const extRoofDepth = depth - 0.18; // lz: -0.45 .. -(depth + 0.33), strictly clear of Atrium belt cornice!
  const extRoof = new THREE.Mesh(
    new THREE.BoxGeometry(extRoofW, 0.18, extRoofDepth),
    extTrimMat
  );
  extRoof.position.set(cx + (roofRightPad - roofLeftPad) / 2, extSideH + 0.09, -0.45 - extRoofDepth / 2);
  roomGroup.add(extBack, extRoof);

  // Inner front doorway surround walls strictly behind Atrium bay wall (lz: -0.48 .. -0.24)
  // and clear of doorway jambs (|x| >= halfDoor + 0.06)
  const leftInnerStop = -halfDoor - 0.06;
  const leftWingW = leftInnerStop - (minX - 0.16);
  if (leftWingW > 0.1) {
    const wingCenterX = minX - 0.16 + leftWingW / 2;
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(leftWingW, height, 0.24), wallMat);
    frontL.position.set(wingCenterX, height / 2, -0.36);
    roomGroup.add(frontL);

    if (leftWingW > 1.2) {
      const clipEnd = options.clipLeftFrontExtTo ?? leftInnerStop;
      const extSpan = clipEnd - (minX - 0.33);
      if (extSpan > 0.4) {
        const extFrontL = new THREE.Mesh(
          new THREE.BoxGeometry(extSpan, extSideH, 0.18),
          extStoneMat
        );
        extFrontL.position.set(minX - 0.33 + extSpan / 2, extSideH / 2, -0.14);
        roomGroup.add(extFrontL);
      }
    }
  }

  const rightInnerStart = halfDoor + 0.06;
  const rightWingW = maxX + 0.16 - rightInnerStart;
  if (rightWingW > 0.1) {
    const wingCenterX = rightInnerStart + rightWingW / 2;
    const frontR = new THREE.Mesh(new THREE.BoxGeometry(rightWingW, height, 0.24), wallMat);
    frontR.position.set(wingCenterX, height / 2, -0.36);
    roomGroup.add(frontR);

    if (rightWingW > 1.2) {
      const extSpan = maxX + 0.33 - rightInnerStart;
      const extFrontR = new THREE.Mesh(
        new THREE.BoxGeometry(extSpan, extSideH, 0.18),
        extStoneMat
      );
      extFrontR.position.set(rightInnerStart + extSpan / 2, extSideH / 2, -0.14);
      roomGroup.add(extFrontR);
    }
  }

  // Interior header cleanly behind Atrium header (lz: -0.48 .. -0.24, y: 3.35 .. height)
  const headerH = height - 3.35;
  if (headerH > 0.1) {
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(doorOpeningWidth + 0.1, headerH, 0.24),
      wallMat
    );
    header.position.set(0, 3.35 + headerH / 2, -0.36);
    roomGroup.add(header);
  }

  // Glowing baseboard accent strip along side walls (inset 0.02m in front of wall face)
  const stripMat = new THREE.MeshStandardMaterial({
    color: trimColorHex,
    emissive: trimColorHex,
    emissiveIntensity: 1.2,
    roughness: 0.3,
  });
  const stripGeo = new THREE.BoxGeometry(0.05, 0.1, sideSpan - 0.4);
  const stripL = new THREE.Mesh(stripGeo, stripMat);
  stripL.position.set(minX + 0.19, 0.15, sideCenterZ);
  roomGroup.add(stripL);

  const stripR = new THREE.Mesh(stripGeo, stripMat);
  stripR.position.set(maxX - 0.19, 0.15, sideCenterZ);
  roomGroup.add(stripR);
}

/** Theme 1: Pathogenesis — Neon Biolab Containment Chamber */
function decorateBiolabRoom(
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
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.28,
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

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#FACC15',
    extStoneMat,
    extTrimMat
  );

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

  // Soft clouds near ceiling
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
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
  const castleStoneMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.85,
  });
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

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#6EE7B7',
    extStoneMat,
    extTrimMat
  );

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

/** Theme 5: Kartlstubn — Bavarian Wirtshaus Card Parlor & Schafkopf Hall */
function decorateKartlstubnRoom(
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
  const h = 4.58;
  const cx = placement.shellCenterRightOffset;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.tavernFloor,
    bumpMap: textures.woodBump,
    bumpScale: 0.015,
    roughness: 0.62,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.tavernWall,
    roughness: 0.72,
    metalness: 0.04,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.82,
    metalness: 0.05,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#38BDF8',
    extStoneMat,
    extTrimMat,
    cx
  );

  const oakMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0x7c4a26,
    roughness: 0.64,
    metalness: 0.06,
  });
  const darkOakMat = new THREE.MeshStandardMaterial({
    color: 0x3d2210,
    roughness: 0.68,
    metalness: 0.08,
  });
  const feltMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.9,
    metalness: 0.02,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.85,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.25,
    metalness: 0.88,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });
  const bavarianBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d8fe1,
    roughness: 0.55,
  });
  const whiteCeramicMat = new THREE.MeshStandardMaterial({
    color: 0xe7e5e4,
    roughness: 0.28,
    metalness: 0.05,
  });

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Exposed Heavy Oak Ceiling Beams
  for (let z = -2.4; z >= -13.6; z -= 2.8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.32, 0.26, 0.28), darkOakMat);
    beam.position.set(cx, h - 0.13, z);
    roomGroup.add(beam);
  }

  // Two Hanging Wrought-Iron & Warm-Amber Candle Wagon-Wheel Chandeliers
  const chandeliers: THREE.Group[] = [];
  for (const cz of [-5.2, -10.8]) {
    const chand = new THREE.Group();
    chand.position.set(cx, h - 0.2, cz);

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), ironMat);
    chain.position.y = -0.45;
    chand.add(chain);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.055, 8, 22), ironMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.y = -0.92;
    chand.add(wheel);

    for (let s = 0; s < 4; s++) {
      const ang = (s / 4) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.04, 0.04), ironMat);
      spoke.rotation.y = ang;
      spoke.position.y = -0.92;
      chand.add(spoke);
    }

    for (let c = 0; c < 6; c++) {
      const a = (c / 6) * Math.PI * 2;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 8), whiteCeramicMat);
      cup.position.set(Math.cos(a) * 0.85, -0.78, Math.sin(a) * 0.85);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), amberGlowMat);
      flame.position.set(Math.cos(a) * 0.85, -0.65, Math.sin(a) * 0.85);
      chand.add(cup, flame);
    }
    roomGroup.add(chand);
    chandeliers.push(chand);
  }

  // Bavarian Coat-of-Arms Wall Shields & Pennants along North & South walls
  for (const lz of [-4.5, -8.5, -12.5]) {
    for (const side of [-1, 1]) {
      const shield = new THREE.Group();
      shield.position.set(cx + side * (w / 2 - 0.22), 2.55, lz);
      shield.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;

      const board = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12), oakMat);
      board.rotation.x = Math.PI / 2;
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8), bavarianBlueMat);
      crest.rotation.x = Math.PI / 2;
      crest.position.z = 0.02;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 16), brassMat);
      trim.position.z = 0.05;
      shield.add(board, crest, trim);
      roomGroup.add(shield);
    }
  }

  // Wirtshaus Schänke (Oak Bar Counter & Stacked Beer Kegs) at South-Front corner
  const barGroup = new THREE.Group();
  const barX = cx - 3.05;
  const barZ = -3.8;
  barGroup.position.set(barX, 0, barZ);

  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 1.15), oakMat);
  barCounter.position.y = 0.525;
  barCounter.castShadow = true;
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.28), darkOakMat);
  barTop.position.y = 1.08;
  barGroup.add(barCounter, barTop);

  // Brass Beer Tap & Cream Beer Steins (Maßkrüge)
  const tapPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.55, 10), brassMat);
  tapPillar.position.set(-0.55, 1.4, -0.2);
  const tapCross = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.08), brassMat);
  tapCross.position.set(-0.55, 1.62, -0.15);
  barGroup.add(tapPillar, tapCross);

  for (const sx of [0.15, 0.55]) {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.24, 10), whiteCeramicMat);
    mug.position.set(sx, 1.25, 0.12);
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.05, 10), amberGlowMat);
    foam.position.set(sx, 1.38, 0.12);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 10), ironMat);
    lid.position.set(sx, 1.41, 0.08);
    barGroup.add(mug, foam, lid);
  }

  // Oak Beer Barrel next to bar
  const keg = new THREE.Group();
  keg.position.set(0.85, 0.48, -0.75);
  keg.rotation.z = Math.PI / 2;
  const kegBody = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.9, 12), oakMat);
  const hoopL = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 6, 14), ironMat);
  hoopL.rotation.x = Math.PI / 2;
  hoopL.position.y = -0.26;
  const hoopR = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 6, 14), ironMat);
  hoopR.rotation.x = Math.PI / 2;
  hoopR.position.y = 0.26;
  keg.add(kegBody, hoopL, hoopR);
  barGroup.add(keg);
  roomGroup.add(barGroup);

  const [bxW, bzW] = toWorld(barX, barZ);
  propColliders.push({ x: bxW, z: bzW, radius: 1.35, minY: 0, maxY: 4.4 });

  // Prepare 4 Schafkopf card textures
  const cardSuits: Array<'eichel' | 'gras' | 'herz' | 'schellen'> = [
    'eichel',
    'gras',
    'herz',
    'schellen',
  ];
  const cardMaterials = cardSuits.map(
    (suit) =>
      new THREE.MeshStandardMaterial({
        map: textures.createSchafkopfCardTexture(suit),
        roughness: 0.35,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
  );

  // Two Traditional Stammtisch Card Tables with Green Baize, Stools, Steins & Spread Cards
  const tablePositions: Array<[number, number]> = [
    [cx - 2.95, -11.4],
    [cx + 2.95, -11.4],
  ];
  for (const [tx, tz] of tablePositions) {
    const tbl = new THREE.Group();
    tbl.position.set(tx, 0, tz);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 2.7),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.028;
    tbl.add(shadow);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.78, 8), darkOakMat);
    ped.position.y = 0.39;
    const footBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.1), darkOakMat);
    footBase.position.y = 0.05;
    const tableSlab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.75), oakMat);
    tableSlab.position.y = 0.82;
    tableSlab.castShadow = true;
    const felt = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.025, 1.42), feltMat);
    felt.position.y = 0.885;
    tbl.add(ped, footBase, tableSlab, felt);

    // Warm tabletop brass candle lantern
    const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 8), brassMat);
    lanternBase.position.y = 0.93;
    const lanternOrb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), amberGlowMat);
    lanternOrb.position.y = 1.04;
    tbl.add(lanternBase, lanternOrb);

    // 4 Oversized Schafkopf cards fanned on the felt
    for (let c = 0; c < 4; c++) {
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), cardMaterials[c]);
      const ang = (c / 4) * Math.PI * 2 + 0.35;
      card.rotation.x = -Math.PI / 2;
      card.rotation.z = ang;
      card.position.set(Math.cos(ang) * 0.36, 0.905 + c * 0.002, Math.sin(ang) * 0.36);
      tbl.add(card);
    }

    // 4 Low Oak Tavern Stools around the table
    for (let st = 0; st < 4; st++) {
      const ang = (st / 4) * Math.PI * 2 + Math.PI / 4;
      const sx = Math.cos(ang) * 1.12;
      const sz = Math.sin(ang) * 1.12;
      const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.08, 10), oakMat);
      stoolSeat.position.set(sx, 0.48, sz);
      const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.45, 8), darkOakMat);
      stoolLeg.position.set(sx, 0.225, sz);
      tbl.add(stoolSeat, stoolLeg);
    }

    roomGroup.add(tbl);
    const [wtX, wtZ] = toWorld(tx, tz);
    propColliders.push({ x: wtX, z: wtZ, radius: 1.28, minY: 0, maxY: 4.4 });
  }

  // Back-Wall Bavarian Hearth ("Kachelofen") & Floating Giant Rotating Schafkopf Cards
  const hearth = new THREE.Group();
  hearth.position.set(cx, 0, -d + 1.1);

  const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 1.15), bavarianBlueMat);
  stoveBody.position.y = 0.95;
  const stoveTrim = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.18, 1.28), brassMat);
  stoveTrim.position.y = 1.92;
  const fireBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.12), amberGlowMat);
  fireBox.position.set(0, 0.62, 0.56);
  hearth.add(stoveBody, stoveTrim, fireBox);

  const floatingCardsGroup = new THREE.Group();
  floatingCardsGroup.position.y = 2.85;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const gCard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.03), cardMaterials[i]);
    gCard.position.set(Math.cos(a) * 0.9, Math.sin(i) * 0.12, Math.sin(a) * 0.35);
    gCard.rotation.y = -a * 0.35;
    floatingCardsGroup.add(gCard);
  }
  hearth.add(floatingCardsGroup);
  roomGroup.add(hearth);

  const [hxW, hzW] = toWorld(cx, -d + 1.1);
  propColliders.push({ x: hxW, z: hzW, radius: 1.35, minY: 0, maxY: 4.4 });

  animators.push((elapsed) => {
    floatingCardsGroup.rotation.y = elapsed * 0.65;
    floatingCardsGroup.position.y = 2.85 + Math.sin(elapsed * 2.0) * 0.1;
    chandeliers.forEach((ch, idx) => {
      ch.rotation.y = elapsed * 0.12 * (idx === 0 ? 1 : -1);
      ch.rotation.z = Math.sin(elapsed * 1.1 + idx) * 0.025;
    });
  });
}

/** Theme 6: CipherMesh — Encrypted Zero-Trust Mesh Sanctum */
function decorateCipherMeshRoom(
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
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;
  const minCY = floorY;
  const maxCY = floorY + 4.5;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.cipherFloor,
    roughness: 0.28,
    metalness: 0.65,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.cipherWall,
    roughness: 0.38,
    metalness: 0.78,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x050a0f,
    roughness: 0.55,
    metalness: 0.65,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x162230,
    roughness: 0.28,
    metalness: 0.88,
  });
  const emeraldGlowMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#10B981',
    extStoneMat,
    extTrimMat,
    cx
  );

  // Baseboard emerald optical glow strip around room sides
  const stripGeo = new THREE.BoxGeometry(0.05, 0.09, d - 1.2);
  const stripL = new THREE.Mesh(stripGeo, emeraldGlowMat);
  stripL.position.set(cx - w / 2 + 0.19, 0.14, -d / 2);
  const stripR = new THREE.Mesh(stripGeo, emeraldGlowMat);
  stripR.position.set(cx + w / 2 - 0.19, 0.14, -d / 2);
  roomGroup.add(stripL, stripR);

  // 4 Overhead Laser Decryption Arches & Entrance Floor Chevrons (clear of central teleporter at lz = -8.0)
  const ribRingMats: THREE.Mesh[] = [];
  for (const lz of [-2.6, -5.3, -10.7, -13.4]) {
    const ribTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, 0.16, 0.22), titaniumMat);
    ribTop.position.set(cx, h - 0.12, lz);
    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.14, h - 0.28, 0.22), titaniumMat);
    ribL.position.set(cx - w / 2 + 0.23, 0.08 + (h - 0.28) / 2, lz);
    const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.14, h - 0.28, 0.22), titaniumMat);
    ribR.position.set(cx + w / 2 - 0.23, 0.08 + (h - 0.28) / 2, lz);

    const laserBar = new THREE.Mesh(
      new THREE.BoxGeometry(w - 1.2, 0.05, 0.08),
      emeraldGlowMat
    );
    laserBar.position.set(cx, h - 0.24, lz);
    ribRingMats.push(laserBar);
    roomGroup.add(ribTop, ribL, ribR, laserBar);

    if (lz > -6.0) {
      const floorLead = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.018, 0.14), cyanGlowMat);
      floorLead.position.set(cx, 0.036, lz);
      roomGroup.add(floorLead);
    }
  }

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // 4 Encrypted Server & Zero-Trust Mesh Monoliths in Room Corners
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99f6e4,
    roughness: 0.06,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  const rackNodes: THREE.Mesh[] = [];
  const rackSpots: Array<[number, number, number]> = [
    [cx - 3.65, -3.6, 0x10b981],
    [cx + 3.65, -3.6, 0x06b6d4],
    [cx - 3.65, -12.0, 0x06b6d4],
    [cx + 3.65, -12.0, 0x10b981],
  ];

  rackSpots.forEach(([rx, rz, hue]) => {
    const rack = new THREE.Group();
    rack.position.set(rx, 0, rz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.35, 1.35), titaniumMat);
    base.position.y = 0.175;
    rack.add(base);

    const coreCol = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.75, 0.92), titaniumMat);
    coreCol.position.y = 1.72;
    rack.add(coreCol);

    const busMat = new THREE.MeshStandardMaterial({
      color: hue,
      emissive: hue,
      emissiveIntensity: 1.75,
    });
    for (let b = 0; b < 4; b++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.98), busMat);
      bar.position.y = 0.72 + b * 0.62;
      rack.add(bar);
    }

    const glassShield = new THREE.Mesh(new THREE.BoxGeometry(1.14, 2.5, 1.14), glassMat);
    glassShield.position.y = 1.65;
    glassShield.renderOrder = 5;
    rack.add(glassShield);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), busMat);
    beacon.position.y = 3.45;
    rack.add(beacon);
    rackNodes.push(beacon);

    roomGroup.add(rack);
    const [wx, wz] = toWorld(rx, rz);
    propColliders.push({ x: wx, z: wz, radius: 0.95, minY: minCY, maxY: maxCY });
  });

  // Overhead P2P Mesh Topology Lattice spanning ceiling above Teleporter (lz = -8.0)
  const meshNodesPos: Array<[number, number, number]> = [
    [cx, 3.85, -8.0],
    [cx - 3.2, 4.05, -4.4],
    [cx + 3.2, 4.05, -4.4],
    [cx - 3.4, 3.95, -11.6],
    [cx + 3.4, 3.95, -11.6],
    [cx, 4.15, -2.8],
    [cx, 4.15, -12.8],
  ];
  const nodeMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < meshNodesPos.length; i++) {
    const [nx, ny, nz] = meshNodesPos[i];
    const node = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      i % 2 === 0 ? emeraldGlowMat : cyanGlowMat
    );
    node.position.set(nx, ny, nz);
    roomGroup.add(node);
    nodeMeshes.push(node);
  }
  const meshEdges: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [0, 6],
    [1, 5],
    [2, 5],
    [1, 3],
    [2, 4],
    [3, 6],
    [4, 6],
    [1, 2],
    [3, 4],
  ];
  const linkPoints: THREE.Vector3[] = [];
  for (const [a, b] of meshEdges) {
    linkPoints.push(new THREE.Vector3(...meshNodesPos[a]), new THREE.Vector3(...meshNodesPos[b]));
  }
  const meshLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(linkPoints),
    new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72 })
  );
  roomGroup.add(meshLines);

  // Back-Wall Rotating Cryptographic Key Core & Terminal Desk
  const cipherCore = new THREE.Group();
  cipherCore.position.set(cx, 0, -d + 1.45);
  const consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.96, 1.05), titaniumMat);
  consoleDesk.position.y = 0.48;
  cipherCore.add(consoleDesk);

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  for (const sx of [-1.05, 1.05]) {
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.08), screenMat);
    screen.position.set(sx, 1.32, 0.12);
    screen.rotation.x = -0.22;
    cipherCore.add(screen);
  }

  const gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 8, 28), emeraldGlowMat);
  gyroOuter.position.y = 2.45;
  const gyroInner = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 8, 24), cyanGlowMat);
  gyroInner.position.y = 2.45;
  const keyCrystal = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: 0x10b981,
      emissiveIntensity: 2.0,
      flatShading: true,
    })
  );
  keyCrystal.position.y = 2.45;
  cipherCore.add(gyroOuter, gyroInner, keyCrystal);
  roomGroup.add(cipherCore);

  const [cxW, czW] = toWorld(cx, -d + 1.45);
  propColliders.push({ x: cxW, z: czW, radius: 1.2, minY: minCY, maxY: maxCY });

  animators.push((elapsed) => {
    gyroOuter.rotation.y = elapsed * 1.1;
    gyroOuter.rotation.x = elapsed * 0.45;
    gyroInner.rotation.y = -elapsed * 1.45;
    gyroInner.rotation.z = elapsed * 0.65;
    keyCrystal.rotation.y = elapsed * 1.8;
    keyCrystal.position.y = 2.45 + Math.sin(elapsed * 2.2) * 0.08;
    rackNodes.forEach((n, i) => {
      n.rotation.y = elapsed * 1.4 + i;
      n.position.y = 3.45 + Math.sin(elapsed * 2.4 + i) * 0.07;
    });
    nodeMeshes.forEach((n, i) => {
      n.rotation.y = elapsed * 1.2 + i * 0.5;
    });
    ribRingMats.forEach((r, i) => {
      r.scale.x = 0.94 + Math.sin(elapsed * 3.0 - i * 0.9) * 0.06;
    });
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
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    placement.game.accentColor,
    extStoneMat,
    extTrimMat,
    placement.shellCenterRightOffset
  );
}

/** Helper to construct an articulated 3D combat stickman figure with pivoting shoulder, elbow, hip & knee limbs */
function createSparringStickman(bodyColorHex: number, headbandHex: number) {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColorHex,
    emissive: bodyColorHex,
    emissiveIntensity: 0.42,
    roughness: 0.35,
    metalness: 0.25,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: headbandHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: headbandHex,
    emissive: headbandHex,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.85;
  root.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.62, 10), bodyMat);
  torso.position.y = 0.31;
  pelvis.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), bodyMat);
  head.position.y = 0.78;
  pelvis.add(head);

  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.188, 0.06, 12), bandMat);
  headband.position.y = 0.82;
  pelvis.add(headband);

  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.56, side * 0.16);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.34, 8), bodyMat);
    upper.position.y = -0.17;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.32, 8), bodyMat);
    fore.position.y = -0.16;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), gloveMat);
    glove.position.y = -0.34;
    elbow.add(fore, glove);
    shoulder.add(elbow);
    pelvis.add(shoulder);
    return { shoulder, elbow };
  };

  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(0, 0.04, side * 0.12);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.42, 8), bodyMat);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.42, 8), bodyMat);
    shin.position.y = -0.21;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.09), gloveMat);
    foot.position.set(0.05, -0.42, 0);
    knee.add(shin, foot);
    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  return {
    root,
    pelvis,
    armL: makeArm(-1),
    armR: makeArm(1),
    legL: makeLeg(-1),
    legR: makeLeg(1),
  };
}

/** Theme 7: Stickman Fighter — 1st-Floor Combat Dojo & Sparring Ring */
function decorateStickmanFighterRoom(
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
  const h = 4.65;
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.fighterFloor,
    roughness: 0.42,
    metalness: 0.16,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.fighterWall,
    roughness: 0.58,
    metalness: 0.2,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x160c10,
    roughness: 0.78,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#EF4444',
    extStoneMat,
    extTrimMat,
    cx
  );

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.85,
  });
  const ringCanvasMat = new THREE.MeshStandardMaterial({
    color: 0x291820,
    roughness: 0.65,
    metalness: 0.08,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0x6e4324,
    roughness: 0.65,
  });

  // Overhead Steel Arena Lighting Truss Beams & Downward Flood Lamps
  for (const bz of [-4.2, -9.2, -13.2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.16, 0.22), steelMat);
    beam.position.set(cx, h - 0.18, bz);
    roomGroup.add(beam);

    for (const sx of [-2.4, 0, 2.4]) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.08, 0.16),
        bz === -13.2 ? amberMat : crimsonMat
      );
      lamp.position.set(cx + sx, h - 0.28, bz);
      roomGroup.add(lamp);
    }
  }

  // Elevated Crimson & Amber Sparring Ring Platform at Rear (lz: -12.9, center clear of teleporter at -8.0)
  const ringZ = -d + 2.75; // -12.85
  const ringW = 6.2;
  const ringD = 3.8;
  const ringGroup = new THREE.Group();
  ringGroup.position.set(cx, 0, ringZ);

  const ringBase = new THREE.Mesh(new THREE.BoxGeometry(ringW, 0.34, ringD), steelMat);
  ringBase.position.y = 0.17;
  const ringMatDeck = new THREE.Mesh(new THREE.BoxGeometry(ringW - 0.32, 0.06, ringD - 0.32), ringCanvasMat);
  ringMatDeck.position.y = 0.37;
  const ringCenterEmblem = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.85, 24), crimsonMat);
  ringCenterEmblem.rotation.x = -Math.PI / 2;
  ringCenterEmblem.position.y = 0.405;
  ringGroup.add(ringBase, ringMatDeck, ringCenterEmblem);

  // Corner Posts & Three Tiers of Glowing Arena Ropes
  const halfRW = ringW / 2 - 0.18;
  const halfRD = ringD / 2 - 0.18;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, 1.55, 10),
        sx < 0 ? crimsonMat : amberMat
      );
      post.position.set(sx * halfRW, 0.96, sz * halfRD);
      ringGroup.add(post);
    }
  }
  const ropeYList = [0.78, 1.14, 1.48];
  ropeYList.forEach((ry, idx) => {
    const rMat = idx === 1 ? amberMat : crimsonMat;
    const frontRope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, halfRW * 2, 8), rMat);
    frontRope.rotation.z = Math.PI / 2;
    frontRope.position.set(0, ry, halfRD);
    const backRope = frontRope.clone();
    backRope.position.set(0, ry, -halfRD);
    const leftRope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, halfRD * 2, 8), rMat);
    leftRope.rotation.x = Math.PI / 2;
    leftRope.position.set(-halfRW, ry, 0);
    const rightRope = leftRope.clone();
    rightRope.position.set(halfRW, ry, 0);
    ringGroup.add(frontRope, backRope, leftRope, rightRope);
  });

  // Dual Articulated Stickman Fighters Sparring Inside the Ring
  const fighterRed = createSparringStickman(0xef4444, 0xfef08a);
  fighterRed.root.position.set(-1.15, 0.4, 0.1);
  fighterRed.root.rotation.y = 0; // faces +X toward fighterGold

  const fighterGold = createSparringStickman(0x38bdf8, 0xf59e0b);
  fighterGold.root.position.set(1.15, 0.4, -0.1);
  fighterGold.root.rotation.y = Math.PI; // faces -X toward fighterRed

  // Central Starburst Impact Flash Between Fighters
  const impactBurst = new THREE.Group();
  impactBurst.position.set(0, 1.55, 0);
  const impactCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), amberMat);
  const impactRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 16), crimsonMat);
  impactBurst.add(impactCore, impactRing);

  ringGroup.add(fighterRed.root, fighterGold.root, impactBurst);
  roomGroup.add(ringGroup);

  // Add colliders across the ring so player walks cleanly around the ropes
  for (const rOffX of [-1.85, 0, 1.85]) {
    const [wx, wz] = toWorld(cx + rOffX, ringZ);
    propColliders.push({ x: wx, z: wz, radius: 1.85, minY: minCY, maxY: maxCY });
  }

  // Back Wall Giant "ROUND 1 · FIGHT!" Arena Plaque
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 768;
  signCanvas.height = 192;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#18090e';
  sctx.fillRect(0, 0, 768, 192);
  sctx.strokeStyle = '#EF4444';
  sctx.lineWidth = 8;
  sctx.strokeRect(10, 10, 748, 172);
  sctx.fillStyle = '#F59E0B';
  sctx.font = 'bold 34px "Space Grotesk", sans-serif';
  sctx.textAlign = 'center';
  sctx.fillText('ARENA SHOWDOWN · STICKMAN FIGHTER', 384, 72);
  sctx.fillStyle = '#FFFFFF';
  sctx.font = 'bold 58px "JetBrains Mono", monospace';
  sctx.fillText('ROUND 1 — K.O.!', 384, 146);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const arenaBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.3),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  arenaBanner.position.set(cx, 3.35, -d + 0.24);
  roomGroup.add(arenaBanner);

  // Left Front Flank: Steel Gantry & Swinging Heavy Punching Bag
  const bagStand = new THREE.Group();
  bagStand.position.set(cx - 3.55, 0, -4.1);
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.1), steelMat);
  standBase.position.y = 0.05;
  const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.75, 10), steelMat);
  standPost.position.set(-0.35, 1.38, 0);
  const standArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), steelMat);
  standArm.position.set(0.08, 2.72, 0);
  bagStand.add(standBase, standPost, standArm);

  const bagPivot = new THREE.Group();
  bagPivot.position.set(0.42, 2.68, 0);
  const bagChain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), steelMat);
  bagChain.position.y = -0.21;
  const bagBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 14), crimsonMat);
  bagBody.position.y = -0.98;
  const bagBand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 14), amberMat);
  bagBand.position.y = -0.78;
  bagPivot.add(bagChain, bagBody, bagBand);
  bagStand.add(bagPivot);
  roomGroup.add(bagStand);
  const [bagWX, bagWZ] = toWorld(cx - 3.55, -4.1);
  propColliders.push({ x: bagWX, z: bagWZ, radius: 0.9, minY: minCY, maxY: maxCY });

  // Right Front Flank: Dojo Weapon & Championship Belt Rack
  const rackGroup = new THREE.Group();
  rackGroup.position.set(cx + 3.65, 0, -4.1);
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 1.75), woodMat);
  rackBase.position.y = 0.08;
  rackGroup.add(rackBase);
  for (const rz of [-0.65, 0.65]) {
    const rackUpright = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.75, 0.12), woodMat);
    rackUpright.position.set(0, 0.92, rz);
    rackGroup.add(rackUpright);
  }
  for (const ry of [0.65, 1.1, 1.55]) {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.5, 8), ry === 1.1 ? amberMat : steelMat);
    staff.rotation.x = Math.PI / 2;
    staff.position.set(-0.08, ry, 0);
    rackGroup.add(staff);
  }
  roomGroup.add(rackGroup);
  const [rackWX, rackWZ] = toWorld(cx + 3.65, -4.1);
  propColliders.push({ x: rackWX, z: rackWZ, radius: 0.92, minY: minCY, maxY: maxCY });

  // Left & Right Mid-Flank Fighter Corner Benches
  for (const side of [-1, 1]) {
    const benchX = cx + side * 3.7;
    const benchZ = -8.4;
    const bench = new THREE.Group();
    bench.position.set(benchX, 0, benchZ);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 1.6), woodMat);
    seat.position.y = 0.48;
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.45, 0.12), steelMat);
    legA.position.set(0, 0.225, -0.55);
    const legB = legA.clone();
    legB.position.z = 0.55;
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.13, 0.28, 10),
      side < 0 ? crimsonMat : amberMat
    );
    bucket.position.set(0, 0.66, 0.42);
    bench.add(seat, legA, legB, bucket);
    roomGroup.add(bench);
    const [bWX, bWZ] = toWorld(benchX, benchZ);
    propColliders.push({ x: bWX, z: bWZ, radius: 0.88, minY: minCY, maxY: maxCY });
  }

  animators.push((elapsed) => {
    bagPivot.rotation.z = Math.sin(elapsed * 2.4) * 0.09;
    bagPivot.rotation.x = Math.cos(elapsed * 1.7) * 0.04;

    // Animated Stickman Sparring Choreography
    const t = elapsed * 3.8;
    const redBounce = Math.abs(Math.sin(t)) * 0.08;
    const goldBounce = Math.abs(Math.cos(t * 0.95)) * 0.08;
    fighterRed.pelvis.position.y = 0.85 + redBounce;
    fighterGold.pelvis.position.y = 0.85 + goldBounce;

    // Alternating punches and guard stance
    const punchPhase = Math.sin(t * 1.3);
    fighterRed.armR.shoulder.rotation.z = 0.55 + Math.max(0, punchPhase) * 1.05;
    fighterRed.armR.elbow.rotation.z = 1.25 - Math.max(0, punchPhase) * 1.05;
    fighterRed.armL.shoulder.rotation.z = 0.72;
    fighterRed.armL.elbow.rotation.z = 1.35;

    const kickPhase = Math.max(0, -Math.sin(t * 0.9));
    fighterGold.armL.shoulder.rotation.z = 0.65 + Math.max(0, -punchPhase) * 0.95;
    fighterGold.armL.elbow.rotation.z = 1.2 - Math.max(0, -punchPhase) * 0.95;
    fighterGold.armR.shoulder.rotation.z = 0.78;
    fighterGold.armR.elbow.rotation.z = 1.4;

    fighterRed.legL.hip.rotation.z = -0.28 + Math.sin(t) * 0.12;
    fighterRed.legR.hip.rotation.z = 0.28 - Math.sin(t) * 0.12;
    fighterGold.legL.hip.rotation.z = -0.25 + kickPhase * 0.95;
    fighterGold.legL.knee.rotation.z = -kickPhase * 0.45;
    fighterGold.legR.hip.rotation.z = 0.28;

    // Impact burst flash scales up at peak strike
    const flash = Math.max(0.25, Math.abs(punchPhase));
    impactBurst.scale.setScalar(0.55 + flash * 0.75);
    impactBurst.rotation.z = elapsed * 3.5;
    impactBurst.rotation.y = elapsed * 2.2;
  });
}

/** Helper to build a sleek two-tone coastal sports coupe posed mid-drift */
function createDriftCoupe(textures: TextureLibrary) {
  const car = new THREE.Group();

  const bodyPaintMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    roughness: 0.22,
    metalness: 0.55,
  });
  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.35,
    metalness: 0.15,
  });
  const cabinGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.88,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.85,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde68a,
    emissiveIntensity: 2.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf97316,
    emissiveIntensity: 2.0,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.032;
  car.add(shadow);

  // Lower chassis + sculpted hood & trunk deck
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.46, 3.88), bodyPaintMat);
  chassis.position.y = 0.46;
  chassis.castShadow = true;
  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.11, 3.55), creamTrimMat);
  sideStripe.position.y = 0.36;
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 0.35), tireMat);
  frontSplitter.position.set(0, 0.24, 1.85);
  car.add(chassis, sideStripe, frontSplitter);

  // Tapered Tinted Cabin Canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.44, 1.82), cabinGlassMat);
  cabin.position.set(0, 0.88, -0.18);
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 1.32), creamTrimMat);
  roofCap.position.set(0, 1.11, -0.22);
  car.add(cabin, roofCap);

  // Rear GT Drift Wing
  for (const sx of [-0.56, 0.56]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.18), tireMat);
    pylon.position.set(sx, 0.82, -1.72);
    car.add(pylon);
  }
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.28), bodyPaintMat);
  spoiler.position.set(0, 0.96, -1.76);
  car.add(spoiler);

  // Headlights & Sunset LED Tailbar
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), headlightMat);
    hl.position.set(sx, 0.5, 1.94);
    car.add(hl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.05), taillightMat);
  tailBar.position.set(0, 0.56, -1.94);
  car.add(tailBar);

  // Four Wheels (front steered left into the drift!)
  const wheelRims: THREE.Mesh[] = [];
  const wheelSpecs: Array<[number, number, boolean]> = [
    [-0.9, 1.18, true],
    [0.9, 1.18, true],
    [-0.9, -1.18, false],
    [0.9, -1.18, false],
  ];
  for (const [wx, wz, isFront] of wheelSpecs) {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wx, 0.33, wz);
    if (isFront) {
      wheelPivot.rotation.y = -0.34; // Counter-steer!
    }
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.26, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.275, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    wheelPivot.add(tire, rim);
    car.add(wheelPivot);
    wheelRims.push(rim);
  }

  return { car, wheelRims };
}

/** Theme 8: Sunline Drift — 1st-Floor Golden-Hour Coastal Scenic Turnout */
function decorateSunlineDriftRoom(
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
  const h = 4.65;
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.sunlineRoad,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.016,
    roughness: 0.48,
    metalness: 0.14,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x221b28,
    roughness: 0.65,
    metalness: 0.12,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x191322,
    roughness: 0.82,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#FB923C',
    extStoneMat,
    extTrimMat,
    cx
  );

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const cedarMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0x8b5a36,
    roughness: 0.72,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.35,
    metalness: 0.75,
  });
  const palmLeafMat = new THREE.MeshStandardMaterial({
    color: 0x228b4d,
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xc2633e,
    roughness: 0.66,
  });
  const sunsetBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    emissive: 0xfb923c,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const cyanNeonMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
  });

  // Back-Wall Panoramic Golden-Hour Sunset Ocean Horizon Mural
  const sunsetBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.55, h - 0.45),
    new THREE.MeshBasicMaterial({ map: textures.sunlineBackdrop })
  );
  sunsetBackdrop.position.set(cx, h / 2 + 0.05, -d + 0.24);
  roomGroup.add(sunsetBackdrop);

  // Overhead Warm Amber Coastal String-Light Festoons
  for (const sz of [-3.6, -7.8, -12.0]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, w - 0.6, 6), steelMat);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(cx, h - 0.35, sz);
    roomGroup.add(cable);
    for (let i = -3; i <= 3; i++) {
      const sag = (1 - (i * i) / 12) * 0.22;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), sunsetBulbMat);
      bulb.position.set(cx + i * 1.15, h - 0.38 - sag, sz);
      roomGroup.add(bulb);
    }
  }

  // Hero Coastal Drift Coupe Posed Mid-Power-Slide near Back-Left Apex
  const { car, wheelRims } = createDriftCoupe(textures);
  const carX = cx - 1.95;
  const carZ = -12.4;
  car.position.set(carX, 0, carZ);
  car.rotation.y = 0.58;
  roomGroup.add(car);

  // Twin colliders covering the coupe's diagonal wheelbase cleanly
  for (const offset of [-1.05, 1.05]) {
    const lx = carX + Math.sin(0.58) * offset;
    const lz = carZ + Math.cos(0.58) * offset;
    const [wx, wz] = toWorld(lx, lz);
    propColliders.push({ x: wx, z: wz, radius: 1.12, minY: minCY, maxY: maxCY });
  }

  // Animated Drift Tire Smoke Puffs Rising off the Rear Tires
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0.36,
    roughness: 0.95,
    depthWrite: false,
  });
  const smokePuffs: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), smokeMat);
    puff.position.set(carX - 1.1, 0.32, carZ - 1.1);
    roomGroup.add(puff);
    smokePuffs.push({ mesh: puff, phase: i / 6 });
  }

  // Coastal Apex Rumble Curb & Cedar W-Beam Guardrail on Right Rear Shoulder
  for (let s = 0; s < 6; s++) {
    const curbColor = s % 2 === 0 ? 0xfb923c : 0xfef3c7;
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.11, 0.72),
      new THREE.MeshStandardMaterial({ color: curbColor, roughness: 0.7 })
    );
    curb.position.set(cx + 3.05, 0.055, -10.5 - s * 0.74);
    roomGroup.add(curb);
  }
  for (const pz of [-10.7, -12.2, -13.7]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.14), cedarMat);
    post.position.set(cx + 3.65, 0.44, pz);
    roomGroup.add(post);
  }
  const guardBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 3.6), steelMat);
  guardBeam.position.set(cx + 3.55, 0.62, -12.2);
  const railStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 3.55), cyanNeonMat);
  railStrip.position.set(cx + 3.5, 0.62, -12.2);
  roomGroup.add(guardBeam, railStrip);
  for (const pz of [-11.3, -13.1]) {
    const [wx, wz] = toWorld(cx + 3.45, pz);
    propColliders.push({ x: wx, z: wz, radius: 0.9, minY: minCY, maxY: maxCY });
  }

  // Overhead Checkered Coastal Gantry Sign near Front Entryway (y = 3.55m overhead, clear!)
  const archGroup = new THREE.Group();
  archGroup.position.set(cx, 0, -4.0);
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.7, 10), steelMat);
    pylon.position.set(side * 3.85, 1.85, 0);
    archGroup.add(pylon);
  }
  const archCross = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.42, 0.18), cedarMat);
  archCross.position.set(0, 3.58, 0);
  const archNeon = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.1, 0.22), sunsetBulbMat);
  archNeon.position.set(0, 3.36, 0);
  archGroup.add(archCross, archNeon);
  roomGroup.add(archGroup);

  // Three Warm Potted California Palms flanking the Turnout
  const palmSpots: Array<[number, number]> = [
    [cx - 3.65, -4.0],
    [cx + 3.65, -4.0],
    [cx - 3.65, -8.2],
  ];
  for (const [px, pz] of palmSpots) {
    const palm = new THREE.Group();
    palm.position.set(px, 0, pz);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.62, 12), terracottaMat);
    pot.position.y = 0.31;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.85, 10), cedarMat);
    trunk.position.y = 1.42;
    palm.add(pot, trunk);

    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.05, 5), palmLeafMat);
      frond.position.set(Math.cos(ang) * 0.46, 2.38, Math.sin(ang) * 0.46);
      frond.rotation.z = -Math.PI / 2.7;
      frond.rotation.y = -ang;
      palm.add(frond);
    }
    roomGroup.add(palm);
    const [wx, wz] = toWorld(px, pz);
    propColliders.push({ x: wx, z: wz, radius: 0.85, minY: minCY, maxY: maxCY });
  }

  // Right Mid-Flank Wooden Observation Bench & Route 08 Milepost
  const scenicBench = new THREE.Group();
  scenicBench.position.set(cx + 3.65, 0, -8.2);
  const bSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 1.5), cedarMat);
  bSeat.position.y = 0.46;
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 1.5), cedarMat);
  bBack.position.set(0.28, 0.72, 0);
  const bLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.1), steelMat);
  bLeg1.position.set(0, 0.22, -0.52);
  const bLeg2 = bLeg1.clone();
  bLeg2.position.z = 0.52;
  const postSign = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.65, 8), steelMat);
  postSign.position.set(0.15, 0.825, 0.95);
  const markerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.42), sunsetBulbMat);
  markerPlate.position.set(0.15, 1.52, 0.95);
  scenicBench.add(bSeat, bBack, bLeg1, bLeg2, postSign, markerPlate);
  roomGroup.add(scenicBench);
  const [sbWX, sbWZ] = toWorld(cx + 3.65, -8.2);
  propColliders.push({ x: sbWX, z: sbWZ, radius: 0.92, minY: minCY, maxY: maxCY });

  animators.push((elapsed) => {
    for (const rim of wheelRims) {
      rim.rotation.x = elapsed * 6.5;
    }
    // Gentle engine idle & tire smoke drift
    car.position.y = Math.sin(elapsed * 8.0) * 0.008;
    for (const puff of smokePuffs) {
      const life = (elapsed * 0.6 + puff.phase) % 1;
      puff.mesh.position.set(
        carX - 0.95 - life * 1.15,
        0.26 + life * 0.95,
        carZ - 1.05 - life * 0.45
      );
      const s = 0.45 + life * 1.45;
      puff.mesh.scale.setScalar(s);
    }
  });
}

/** Theme 9: Trash Cash Casino — Gritty Back-Alley Street Gambling Hall (1st Floor) */
function decorateTrashCashRoom(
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
  const h = 4.65;
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.casinoFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.02,
    roughness: 0.42,
    metalness: 0.18,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.casinoWall,
    bumpMap: textures.stoneBump,
    bumpScale: 0.025,
    roughness: 0.84,
    metalness: 0.08,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0a0b10,
    roughness: 0.9,
    metalness: 0.15,
  });
  const rustySteelMat = new THREE.MeshStandardMaterial({
    color: 0x3b383c,
    roughness: 0.58,
    metalness: 0.72,
  });
  const woodCrateMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    bumpMap: textures.woodBump,
    bumpScale: 0.018,
    roughness: 0.82,
    metalness: 0.04,
  });
  const neonGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const neonPinkMat = new THREE.MeshStandardMaterial({
    color: 0xf9a8d4,
    emissive: 0xec4899,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#FACC15',
    extStoneMat,
    extTrimMat,
    cx
  );

  // Overhead Steel Conduit Arches & Neon Tubes
  const pipeBars: THREE.Mesh[] = [];
  for (const [idx, lz] of [-3.0, -5.6, -10.4, -13.0].entries()) {
    const pipeTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, 0.14, 0.2), rustySteelMat);
    pipeTop.position.set(cx, h - 0.11, lz);
    const pipeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, h - 0.28, 0.16), rustySteelMat);
    pipeL.position.set(cx - w / 2 + 0.22, 0.08 + (h - 0.28) / 2, lz);
    const pipeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, h - 0.28, 0.16), rustySteelMat);
    pipeR.position.set(cx + w / 2 - 0.22, 0.08 + (h - 0.28) / 2, lz);

    const tube = new THREE.Mesh(
      new THREE.BoxGeometry(w - 1.4, 0.05, 0.08),
      idx % 2 === 0 ? neonGoldMat : neonPinkMat
    );
    tube.position.set(cx, h - 0.22, lz);
    pipeBars.push(tube);
    roomGroup.add(pipeTop, pipeL, pipeR, tube);
  }

  // Giant Back-Wall Glowing Neon Marquee ("TRASH CASH CASINO")
  const marqueeTex = textures.createTrashCashNeonTexture();
  const marqueeFaceMat = new THREE.MeshStandardMaterial({
    map: marqueeTex,
    emissiveMap: marqueeTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.05,
    roughness: 0.25,
  });
  const marqueeSign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.75, 0.16), [
    rustySteelMat,
    rustySteelMat,
    rustySteelMat,
    rustySteelMat,
    marqueeFaceMat,
    rustySteelMat,
  ]);
  marqueeSign.position.set(cx, 3.2, -d + 0.28);
  roomGroup.add(marqueeSign);

  // Warm Festoon String Lights Overhead
  for (const zLine of [-3.8, -7.8, -11.8]) {
    const wire = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.03, 0.03), rustySteelMat);
    wire.position.set(cx, 4.18, zLine);
    roomGroup.add(wire);
    for (let b = -3; b <= 3; b++) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 6),
        b % 2 === 0 ? neonGoldMat : neonPinkMat
      );
      bulb.position.set(cx + b * 1.25, 4.02 + Math.abs(b) * 0.025, zLine);
      roomGroup.add(bulb);
    }
  }

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // 4 Street Craps & Alley Poker Tables on Oil Drums (clear of central teleporter at lz = -8.0)
  const feltMat = new THREE.MeshStandardMaterial({
    map: textures.casinoTableFelt,
    roughness: 0.85,
  });
  const diceWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 });
  const cashGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x15803d,
    emissiveIntensity: 0.22,
    roughness: 0.7,
  });
  const chipColors = [0xfacc15, 0xec4899, 0x38bdf8, 0xef4444];
  const floatingDice: THREE.Mesh[] = [];

  const tableSpots: Array<[number, number, number]> = [
    [cx - 3.15, -3.9, 0.18],
    [cx + 3.15, -3.9, -0.18],
    [cx - 3.15, -11.9, -0.22],
    [cx + 3.15, -11.9, 0.22],
  ];

  tableSpots.forEach(([tx, tz, yaw], idx) => {
    const tbl = new THREE.Group();
    tbl.position.set(tx, 0, tz);
    tbl.rotation.y = yaw;

    for (const dx of [-0.65, 0.65]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.82, 12), rustySteelMat);
      drum.position.set(dx, 0.41, 0);
      tbl.add(drum);
    }

    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.15), woodCrateMat);
    slab.position.y = 0.86;
    tbl.add(slab);

    const felt = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.025, 0.98), feltMat);
    felt.position.y = 0.92;
    tbl.add(felt);

    const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), diceWhiteMat);
    d1.position.set(-0.24, 1.03, 0.06);
    d1.rotation.set(0.25, 0.5, 0.15);
    const d2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), diceWhiteMat);
    d2.position.set(0.08, 1.03, -0.08);
    d2.rotation.set(-0.15, 0.9, 0.3);
    tbl.add(d1, d2);
    floatingDice.push(d1, d2);

    for (let c = 0; c < 3; c++) {
      const stackH = 0.14 + ((c + idx) % 3) * 0.08;
      const chipStack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, stackH, 10),
        new THREE.MeshStandardMaterial({
          color: chipColors[(c + idx) % chipColors.length],
          roughness: 0.3,
        })
      );
      chipStack.position.set(0.45 + c * 0.14, 0.93 + stackH / 2, (c % 2 === 0 ? 1 : -1) * 0.16);
      tbl.add(chipStack);
    }

    for (let b = 0; b < 3; b++) {
      const cashBrick = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.12), cashGreenMat);
      cashBrick.position.set(-0.62 + b * 0.08, 0.95 + b * 0.04, -0.18);
      cashBrick.rotation.y = (b - 1) * 0.25;
      tbl.add(cashBrick);
    }

    roomGroup.add(tbl);
    const [wx, wz] = toWorld(tx, tz);
    propColliders.push({ x: wx, z: wz, radius: 1.08, minY: minCY, maxY: maxCY });
  });

  // 4 Glowing Trash Barrel Fire Braziers along the Side Walls
  const fireEmberMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xf97316,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const flamePlumes: THREE.Mesh[] = [];
  const barrelSpots: Array<[number, number]> = [
    [cx - 4.25, -6.4],
    [cx + 4.25, -6.4],
    [cx - 4.25, -9.6],
    [cx + 4.25, -9.6],
  ];

  barrelSpots.forEach(([bx, bz]) => {
    const barrel = new THREE.Group();
    barrel.position.set(bx, 0, bz);

    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.96, 12), rustySteelMat);
    can.position.y = 0.48;
    barrel.add(can);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 6, 14), rustySteelMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.96;
    barrel.add(rim);

    const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.12, 10), fireEmberMat);
    embers.position.y = 0.92;
    barrel.add(embers);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 7), fireEmberMat);
    flame.position.y = 1.18;
    barrel.add(flame);
    flamePlumes.push(flame);

    roomGroup.add(barrel);
    const [wx, wz] = toWorld(bx, bz);
    propColliders.push({ x: wx, z: wz, radius: 0.65, minY: minCY, maxY: maxCY });
  });

  // Stacked Street Cash Crates by the Back Wall Corners
  for (const side of [-1, 1]) {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.75), woodCrateMat);
    c1.position.set(cx + side * 4.0, 0.36, -d + 0.9);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.62), woodCrateMat);
    c2.position.set(cx + side * 4.02, 0.99, -d + 0.9);
    c2.rotation.y = side * 0.22;
    roomGroup.add(c1, c2);
    const [wx, wz] = toWorld(cx + side * 4.0, -d + 0.9);
    propColliders.push({ x: wx, z: wz, radius: 0.78, minY: minCY, maxY: maxCY });
  }

  animators.push((elapsed) => {
    pipeBars.forEach((bar, i) => {
      const m = bar.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 1.35 + Math.sin(elapsed * 4.0 + i * 1.1) * 0.45;
    });
    flamePlumes.forEach((flame, i) => {
      const s = 0.85 + Math.sin(elapsed * 8.5 + i * 2.1) * 0.22;
      flame.scale.set(s, 0.85 + Math.cos(elapsed * 10.5 + i) * 0.28, s);
      flame.rotation.y = elapsed * 2.0 + i;
    });
    floatingDice.forEach((d, i) => {
      d.rotation.y += 0.008 * (i % 2 === 0 ? 1 : -1);
    });
  });
}

/** Articulated composite 3D Kangaroo (facing +Z, grounded at y = 0) with a baby Joey peeking out of the pouch. */
function buildKangarooModel() {
  const root = new THREE.Group();

  const furMat = new THREE.MeshStandardMaterial({
    color: 0xc97035,
    roughness: 0.86,
    metalness: 0.02,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf6e6cb,
    roughness: 0.88,
    metalness: 0.02,
  });
  const joeyFurMat = new THREE.MeshStandardMaterial({
    color: 0xd9874c,
    roughness: 0.82,
    metalness: 0.02,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.24,
    metalness: 0.15,
  });

  // Main upper body pivot (rotates pitch during launch/apex/landing)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.52, 0);
  root.add(bodyPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 6, 12), furMat);
  torso.position.set(0, 0.15, 0.04);
  torso.rotation.x = 0.36;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.28, 6, 10), creamMat);
  belly.position.set(0, 0.14, 0.11);
  belly.rotation.x = 0.36;
  bodyPivot.add(belly);

  // Front pouch + tiny baby Joey peeking out
  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), furMat);
  pouch.rotation.x = Math.PI + 0.35;
  pouch.position.set(0, 0.04, 0.2);
  bodyPivot.add(pouch);

  const joeyPivot = new THREE.Group();
  joeyPivot.position.set(0, 0.12, 0.23);
  const joeyHead = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), joeyFurMat);
  const joeyNose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), darkMat);
  joeyNose.position.set(0, -0.005, 0.072);
  for (const side of [-1, 1]) {
    const jEar = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 6), joeyFurMat);
    jEar.position.set(side * 0.036, 0.08, -0.01);
    jEar.rotation.z = -side * 0.22;
    const jEye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), darkMat);
    jEye.position.set(side * 0.035, 0.02, 0.056);
    joeyPivot.add(jEar, jEye);
  }
  joeyPivot.add(joeyHead, joeyNose);
  bodyPivot.add(joeyPivot);

  // Head, muzzle & tall alert ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.44, 0.18);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), furMat);
  cranium.position.set(0, 0.03, 0.01);
  cranium.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.086, 0.18, 10), furMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.005, 0.14);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), darkMat);
  nose.position.set(0, 0.02, 0.235);
  headPivot.add(cranium, muzzle, nose);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), darkMat);
    eye.position.set(side * 0.072, 0.068, 0.095);
    const earOuter = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.2, 8), furMat);
    earOuter.position.set(side * 0.062, 0.19, -0.02);
    earOuter.rotation.z = -side * 0.18;
    earOuter.rotation.x = 0.16;
    const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 6), creamMat);
    earInner.position.set(side * 0.062, 0.18, 0.005);
    earInner.rotation.z = -side * 0.18;
    earInner.rotation.x = 0.16;
    headPivot.add(eye, earOuter, earInner);
  }
  bodyPivot.add(headPivot);

  // Short forelimbs tucked forward
  const armPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.145, 0.26, 0.15);
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.18, 8), furMat);
    upperArm.rotation.x = 0.85;
    upperArm.position.set(0, -0.04, 0.08);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), creamMat);
    paw.position.set(0, -0.1, 0.16);
    armPivot.add(upperArm, paw);
    bodyPivot.add(armPivot);
    armPivots.push(armPivot);
  }

  // Long counterbalancing tail extending back (-Z)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.08, -0.12);
  const tailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.115, 0.48, 10), furMat);
  tailBase.rotation.x = -1.18;
  tailBase.position.set(0, -0.08, -0.22);
  tailBase.castShadow = true;
  const tailTip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.066, 0.44, 8), furMat);
  tailTip.rotation.x = -0.92;
  tailTip.position.set(0, -0.1, -0.58);
  tailPivot.add(tailBase, tailTip);
  bodyPivot.add(tailPivot);

  // Powerful hind legs (hip at y = 0.44 -> foot bottom exactly y = 0.00)
  const legPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.145, 0.44, -0.02);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 6, 10), furMat);
    thigh.position.set(0, -0.11, 0.03);
    thigh.rotation.x = -0.35;
    thigh.castShadow = true;

    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.062, 0.25, 8), furMat);
    shank.position.set(0, -0.28, -0.01);
    shank.rotation.x = 0.52;

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.056, 0.34), creamMat);
    foot.position.set(0, -0.412, 0.09);
    foot.castShadow = true;

    legPivot.add(thigh, shank, foot);
    root.add(legPivot);
    legPivots.push(legPivot);
  }

  return {
    root,
    bodyPivot,
    headPivot,
    joeyPivot,
    tailPivot,
    armPivots,
    legPivots,
  };
}

/** Composite eco-city building with glass windows, living-wall ivy strips, and green rooftop terrace. */
function buildEcoBuilding(
  width: number,
  depth: number,
  height: number,
  facadeColor: number,
  glassMat: THREE.Material,
  roofTurfMat: THREE.Material,
  foliageMat: THREE.Material,
  timberMat: THREE.Material
): THREE.Group {
  const bldg = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: facadeColor,
    roughness: 0.78,
    metalness: 0.05,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), concreteMat);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  bldg.add(body);

  // Horizontal window ribbon bands on front/side faces
  const floors = Math.max(2, Math.floor(height / 0.72));
  for (let f = 0; f < floors; f++) {
    const wy = 0.48 + f * 0.68;
    if (wy > height - 0.32) break;
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.34, depth - 0.26), glassMat);
    winBand.position.y = wy;
    const winCross = new THREE.Mesh(new THREE.BoxGeometry(width - 0.26, 0.34, depth + 0.03), glassMat);
    winCross.position.y = wy;
    bldg.add(winBand, winCross);
  }

  // Vertical green living-wall planter strip on street-facing corners
  const mossStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, height - 0.16, depth + 0.04), foliageMat);
  mossStrip.position.set(0, height / 2, 0);
  bldg.add(mossStrip);

  // Green rooftop terrace + mini shrubs + timber pergola beam
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.12, depth + 0.08), roofTurfMat);
  roofCap.position.y = height + 0.06;
  bldg.add(roofCap);

  for (const [sx, sz] of [
    [-width * 0.24, -depth * 0.22],
    [width * 0.24, depth * 0.22],
  ]) {
    const roofShrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), foliageMat);
    roofShrub.position.set(sx, height + 0.24, sz);
    bldg.add(roofShrub);
  }
  const pergola = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.08, 0.16), timberMat);
  pergola.position.set(0, height + 0.34, 0);
  bldg.add(pergola);

  return bldg;
}

/** Theme 10: Kangaroo City — Sunny Green Eco-City with Streets, Parks, Towers & Hopping Kangaroo (1st Floor) */
function decorateKangarooCityRoom(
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
  const h = 4.65;
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const cityFloorMat = new THREE.MeshStandardMaterial({
    map: textures.kangarooCityFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.014,
    roughness: 0.68,
    metalness: 0.06,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.kangarooCityWall,
    roughness: 0.72,
    metalness: 0.05,
  });
  const skyCeilingMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.42,
    roughness: 0.45,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.65,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.78,
    metalness: 0.02,
  });
  const darkFoliageMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.82,
    metalness: 0.02,
  });
  const roofTurfMat = new THREE.MeshStandardMaterial({
    map: textures.gardenTurf,
    roughness: 0.85,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    bumpMap: textures.woodBump,
    bumpScale: 0.015,
    color: 0x9a643b,
    roughness: 0.74,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    bumpMap: textures.barkBump,
    bumpScale: 0.025,
    roughness: 0.9,
  });
  const ecoLedMat = new THREE.MeshStandardMaterial({
    color: 0xdcfce7,
    emissive: 0x4ade80,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    cityFloorMat,
    wallMat,
    skyCeilingMat,
    '#4ADE80',
    extStoneMat,
    extTrimMat,
    cx
  );

  // Coffered White Sky-Atrium Ceiling Ribs overhead
  for (const zBeam of [-3.2, -6.5, -9.8, -13.1]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, 0.18, 0.22), timberMat);
    rib.position.set(cx, h - 0.09, zBeam);
    const ribLed = new THREE.Mesh(new THREE.BoxGeometry(w - 1.4, 0.05, 0.08), ecoLedMat);
    ribLed.position.set(cx, h - 0.2, zBeam);
    roomGroup.add(rib, ribLed);
  }

  // Panoramic Sunny Green City Skyline Mural along the Back Wall
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.45, h - 0.35),
    new THREE.MeshBasicMaterial({ map: textures.kangarooCityBackdrop })
  );
  backdrop.position.set(cx, h / 2 + 0.04, -d + 0.24);
  roomGroup.add(backdrop);

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Green Eco-Skyscrapers & Rooftop Gardens along Left & Right City Blocks (|lx| = 4.18)
  const buildingSpecs: Array<[number, number, number, number, number, number]> = [
    [cx - 4.18, -4.0, 1.32, 1.65, 3.35, 0xf1f5f9],
    [cx + 4.18, -4.0, 1.32, 1.65, 3.65, 0xe2e8f0],
    [cx - 4.18, -12.0, 1.32, 1.65, 3.55, 0xd1fae5],
    [cx + 4.18, -12.0, 1.32, 1.65, 3.85, 0xe0f2fe],
  ];
  for (const [bx, bz, bw, bd, bh, col] of buildingSpecs) {
    const bldg = buildEcoBuilding(bw, bd, bh, col, glassMat, roofTurfMat, foliageMat, timberMat);
    bldg.position.set(bx, 0, bz);
    roomGroup.add(bldg);
    const [wx, wz] = toWorld(bx, bz);
    propColliders.push({ x: wx, z: wz, radius: 0.98, minY: minCY, maxY: maxCY });
  }

  // Lush City Park Trees between the Skyscrapers (|lx| = 4.18, lz = -8.0)
  const treeSpots: Array<[number, number, number]> = [
    [cx - 4.18, -8.0, 1.06],
    [cx + 4.18, -8.0, 1.0],
  ];
  for (const [tx, tz, s] of treeSpots) {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);

    const planter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 1.45), roofTurfMat);
    planter.position.y = 0.12;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.16 * s, 1.35 * s, 8), barkMat);
    trunk.position.y = 0.22 + 0.65 * s;
    const crownA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58 * s, 1), foliageMat);
    crownA.position.set(0, 1.65 * s, 0);
    const crownB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 * s, 1), darkFoliageMat);
    crownB.position.set(0.18 * s, 1.98 * s, -0.1 * s);
    tree.add(planter, trunk, crownA, crownB);
    roomGroup.add(tree);

    const [wx, wz] = toWorld(tx, tz);
    propColliders.push({ x: wx, z: wz, radius: 0.78, minY: minCY, maxY: maxCY });
  }

  // Four Corner Streetlamps with Red/Amber/Green Traffic Signals
  const redSignalMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 });
  const amberSignalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.8 });
  const greenSignalMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.8 });
  const greenLights: THREE.Mesh[] = [];

  for (const [sx, sz, armDirX] of [
    [cx - 3.2, -4.6, 1],
    [cx + 3.2, -4.6, -1],
    [cx - 3.2, -11.4, 1],
    [cx + 3.2, -11.4, -1],
  ] as Array<[number, number, number]>) {
    const postGroup = new THREE.Group();
    postGroup.position.set(sx, 0, sz);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.28, 10), steelMat);
    plinth.position.y = 0.14;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 2.75, 10), steelMat);
    pole.position.y = 1.5;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.055, 0.055), steelMat);
    arm.position.set(armDirX * 0.26, 2.82, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.14), steelMat);
    head.position.set(armDirX * 0.48, 2.78, 0);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.1), warmLampMat);
    bulb.position.set(armDirX * 0.48, 2.74, 0);

    const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.14), steelMat);
    sigBox.position.set(armDirX * 0.12, 2.18, 0);
    const lRed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), redSignalMat);
    lRed.position.set(armDirX * 0.12, 2.3, 0.07);
    const lAmb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), amberSignalMat);
    lAmb.position.set(armDirX * 0.12, 2.18, 0.07);
    const lGrn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), greenSignalMat);
    lGrn.position.set(armDirX * 0.12, 2.06, 0.07);
    greenLights.push(lGrn);

    postGroup.add(plinth, pole, arm, head, bulb, sigBox, lRed, lAmb, lGrn);
    roomGroup.add(postGroup);

    const [wx, wz] = toWorld(sx, sz);
    propColliders.push({ x: wx, z: wz, radius: 0.34, minY: minCY, maxY: maxCY });
  }

  // Australian Diamond "Kangaroo Crossing" Street Sign by Front-Right Boulevard Corner
  const signGroup = new THREE.Group();
  signGroup.position.set(cx + 1.9, 0, -2.5);
  signGroup.rotation.y = -0.32;
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 1.52, 8), steelMat);
  signPole.position.y = 0.76;
  const signPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.46, 0.04),
    [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      new THREE.MeshStandardMaterial({ map: textures.kangarooSignTexture, roughness: 0.38 }),
      steelMat,
    ]
  );
  signPlate.position.y = 1.58;
  signPlate.rotation.z = Math.PI / 4;
  signGroup.add(signPole, signPlate);
  roomGroup.add(signGroup);
  const [signWX, signWZ] = toWorld(cx + 1.9, -2.5);
  propColliders.push({ x: signWX, z: signWZ, radius: 0.32, minY: minCY, maxY: maxCY });

  // Rounded-Rectangle Street Loop Path & Animated Hopping Kangaroo around the Central Teleporter (lz = -8.0)
  const loopHalfX = 2.25;
  const loopCenterZ = -8.0;
  const loopHalfZ = 3.55;
  const loopR = 0.85;
  const straightXLen = (loopHalfX - loopR) * 2;
  const straightZLen = (loopHalfZ - loopR) * 2;
  const arcLen = (Math.PI / 2) * loopR;
  const totalLoopLen = straightXLen * 2 + straightZLen * 2 + arcLen * 4;

  const sampleStreetLoop = (
    uNorm: number,
    outPos: { x: number; z: number },
    outDir: { x: number; z: number }
  ) => {
    const u = ((uNorm % 1) + 1) % 1;
    let dLen = u * totalLoopLen;
    const minX = cx - loopHalfX;
    const maxX = cx + loopHalfX;
    const minZ = loopCenterZ - loopHalfZ;
    const maxZ = loopCenterZ + loopHalfZ;

    if (dLen < straightZLen) {
      outPos.x = maxX;
      outPos.z = maxZ - loopR - dLen;
      outDir.x = 0;
      outDir.z = -1;
      return;
    }
    dLen -= straightZLen;

    if (dLen < arcLen) {
      const a = (dLen / arcLen) * (Math.PI / 2);
      outPos.x = maxX - loopR + Math.cos(a) * loopR;
      outPos.z = minZ + loopR - Math.sin(a) * loopR;
      outDir.x = -Math.sin(a);
      outDir.z = -Math.cos(a);
      return;
    }
    dLen -= arcLen;

    if (dLen < straightXLen) {
      outPos.x = maxX - loopR - dLen;
      outPos.z = minZ;
      outDir.x = -1;
      outDir.z = 0;
      return;
    }
    dLen -= straightXLen;

    if (dLen < arcLen) {
      const a = (dLen / arcLen) * (Math.PI / 2);
      outPos.x = minX + loopR - Math.sin(a) * loopR;
      outPos.z = minZ + loopR - Math.cos(a) * loopR;
      outDir.x = -Math.cos(a);
      outDir.z = Math.sin(a);
      return;
    }
    dLen -= arcLen;

    if (dLen < straightZLen) {
      outPos.x = minX;
      outPos.z = minZ + loopR + dLen;
      outDir.x = 0;
      outDir.z = 1;
      return;
    }
    dLen -= straightZLen;

    if (dLen < arcLen) {
      const a = (dLen / arcLen) * (Math.PI / 2);
      outPos.x = minX + loopR - Math.cos(a) * loopR;
      outPos.z = maxZ - loopR + Math.sin(a) * loopR;
      outDir.x = Math.sin(a);
      outDir.z = Math.cos(a);
      return;
    }
    dLen -= arcLen;

    if (dLen < straightXLen) {
      outPos.x = minX + loopR + dLen;
      outPos.z = maxZ;
      outDir.x = 1;
      outDir.z = 0;
      return;
    }
    dLen -= straightXLen;

    const a = Math.min(1, dLen / arcLen) * (Math.PI / 2);
    outPos.x = maxX - loopR + Math.sin(a) * loopR;
    outPos.z = maxZ - loopR + Math.cos(a) * loopR;
    outDir.x = Math.cos(a);
    outDir.z = -Math.sin(a);
  };

  const hopsPerLap = 16;
  const lapDurationSec = 10.6;
  const hurdlePos = { x: 0, z: 0 };
  const hurdleDir = { x: 0, z: 0 };
  for (const hurdleHopIdx of [1, 9]) {
    sampleStreetLoop((hurdleHopIdx + 0.5) / hopsPerLap, hurdlePos, hurdleDir);
    const hurdle = new THREE.Group();
    hurdle.position.set(hurdlePos.x, 0, hurdlePos.z);
    hurdle.rotation.y = Math.atan2(hurdleDir.x, hurdleDir.z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.24), timberMat);
    box.position.y = 0.11;
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.2), foliageMat);
    hedge.position.y = 0.28;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.04, 0.25), warmLampMat);
    stripe.position.y = 0.19;
    hurdle.add(box, hedge, stripe);
    roomGroup.add(hurdle);
    const [hWX, hWZ] = toWorld(hurdlePos.x, hurdlePos.z);
    propColliders.push({ x: hWX, z: hWZ, radius: 0.42, minY: minCY, maxY: floorY + 0.9 });
  }

  const kangaroo = buildKangarooModel();
  kangaroo.root.scale.setScalar(1.06);
  roomGroup.add(kangaroo.root);

  const kShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  kShadow.rotation.x = -Math.PI / 2;
  kShadow.position.set(cx + loopHalfX, 0.038, loopCenterZ);
  roomGroup.add(kShadow);

  const kPos = { x: 0, z: 0 };
  const kDir = { x: 0, z: 0 };

  animators.push((elapsed) => {
    const rawU = (elapsed / lapDurationSec) % 1;
    const hopFloat = rawU * hopsPerLap;
    const hopIdx = Math.floor(hopFloat);
    const phase = hopFloat - hopIdx;

    let easedPhase = phase;
    let hopY = 0;
    let crouchFactor = 0;
    let flightT = 0;
    const inFlight = phase >= 0.16 && phase < 0.88;
    if (phase < 0.16) {
      easedPhase = phase * 0.35;
      crouchFactor = Math.sin((phase / 0.16) * Math.PI);
    } else if (inFlight) {
      flightT = (phase - 0.16) / 0.72;
      easedPhase = 0.056 + flightT * 0.888;
      hopY = Math.sin(flightT * Math.PI) * 1.15;
    } else {
      const landT = (phase - 0.88) / 0.12;
      easedPhase = 0.944 + landT * 0.056;
      crouchFactor = Math.sin(landT * Math.PI) * 0.75;
    }

    const uSample = (hopIdx + easedPhase) / hopsPerLap;
    sampleStreetLoop(uSample, kPos, kDir);

    kangaroo.root.position.set(kPos.x, hopY, kPos.z);
    kangaroo.root.rotation.y = Math.atan2(kDir.x, kDir.z);

    const flightPitch = inFlight
      ? (0.5 - flightT) * 0.34
      : crouchFactor * 0.22;
    kangaroo.bodyPivot.position.y = 0.52 - crouchFactor * 0.09;
    kangaroo.bodyPivot.rotation.x = flightPitch;

    const legSwing = inFlight
      ? Math.cos(flightT * Math.PI) * 0.54
      : -0.28 * crouchFactor;
    for (const leg of kangaroo.legPivots) {
      leg.rotation.x = legSwing;
    }
    for (const arm of kangaroo.armPivots) {
      arm.rotation.x = -0.14 + legSwing * 0.32;
    }

    kangaroo.tailPivot.rotation.x = inFlight
      ? Math.sin(flightT * Math.PI) * 0.28 - 0.08
      : -0.18 * crouchFactor;
    kangaroo.headPivot.rotation.x = -flightPitch * 0.45 + Math.sin(elapsed * 4.2) * 0.05;
    kangaroo.joeyPivot.position.y = 0.12 + Math.max(0, Math.sin(phase * Math.PI)) * 0.035;
    kangaroo.joeyPivot.rotation.y = Math.sin(elapsed * 2.1) * 0.22;

    kShadow.position.set(kPos.x, 0.038, kPos.z);
    const shadowScale = 1 / (1 + hopY * 0.55);
    kShadow.scale.setScalar(shadowScale);

    for (let i = 0; i < greenLights.length; i++) {
      const mat = greenLights[i].material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.35 + Math.sin(elapsed * 2.8 + i * 0.8) * 0.45;
    }
  });
}

/** Detailed Black Cargo Van with Medical Cooler & Glowing Headlights for Organhaendler-Simulator */
function createBlackVan(textures: TextureLibrary) {
  const van = new THREE.Group();

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d13,
    roughness: 0.26,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x09111e,
    roughness: 0.12,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.88,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.3,
    metalness: 0.8,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 2.0,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 1.85,
  });
  const coolerMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.2,
  });
  const bioGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xe11d48,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const cargoGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfcd34d,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
  });

  // Ground contact shadow under van
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.032;
  van.add(shadow);

  // Chassis underbody & bumpers
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.22, 4.35), trimMat);
  chassis.position.set(0, 0.36, 0);
  van.add(chassis);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.16), trimMat);
  frontBumper.position.set(0, 0.36, 2.22);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.2, 0.16), trimMat);
  rearBumper.position.set(0, 0.35, -2.22);
  van.add(frontBumper, rearBumper);

  // Main high-roof cargo body (left/right walls + roof + front bulkhead so rear interior peeks out!)
  const cargoLen = 3.05;
  const cargoCenterZ = -0.62;
  const sideWallGeo = new THREE.BoxGeometry(0.1, 1.54, cargoLen);
  const sideL = new THREE.Mesh(sideWallGeo, paintMat);
  sideL.position.set(-0.85, 1.24, cargoCenterZ);
  const sideR = new THREE.Mesh(sideWallGeo, paintMat);
  sideR.position.set(0.85, 1.24, cargoCenterZ);
  const cargoRoof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, cargoLen + 0.04), paintMat);
  cargoRoof.position.set(0, 2.02, cargoCenterZ);
  const cargoFloor = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, cargoLen), trimMat);
  cargoFloor.position.set(0, 0.49, cargoCenterZ);
  const cargoFrontWall = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.5, 0.1), trimMat);
  cargoFrontWall.position.set(0, 1.24, cargoCenterZ + cargoLen / 2 - 0.05);
  van.add(sideL, sideR, cargoRoof, cargoFloor, cargoFrontWall);

  // Recessed dark side panel trim lines along cargo sides
  for (const sx of [-0.905, 0.905]) {
    const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, cargoLen - 0.25), trimMat);
    beltTrim.position.set(sx, 0.85, cargoCenterZ);
    const crimsonAccent = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 1.6), bioGlowMat);
    crimsonAccent.position.set(sx, 1.46, cargoCenterZ);
    van.add(beltTrim, crimsonAccent);
  }

  // Front Cab, Sloped Hood & Tinted Windshield
  const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 1.25), paintMat);
  cabBase.position.set(0, 0.82, 1.5);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.34, 0.86), paintMat);
  hood.position.set(0, 1.06, 1.72);
  hood.rotation.x = 0.14;
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 0.86), paintMat);
  cabRoof.position.set(0, 1.98, 1.22);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.68, 0.08), glassMat);
  windshield.position.set(0, 1.56, 1.55);
  windshield.rotation.x = -0.44;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.06), trimMat);
  grille.position.set(0, 0.78, 2.15);
  van.add(cabBase, hood, cabRoof, windshield, grille);

  // Cab side windows & side mirrors
  for (const sx of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.74), glassMat);
    sideWin.position.set(sx * 0.88, 1.54, 1.24);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.12), paintMat);
    pillar.position.set(sx * 0.86, 1.58, 0.88);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), trimMat);
    mirrorArm.position.set(sx * 0.96, 1.32, 1.54);
    const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.12), paintMat);
    mirrorHead.position.set(sx * 1.04, 1.34, 1.52);
    van.add(sideWin, pillar, mirrorArm, mirrorHead);
  }

  // Roof Rack & Stainless Refrigeration / Cooling Unit
  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 2.35), chromeMat);
  roofRack.position.set(0, 2.12, -0.45);
  const chillerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.72), coolerMat);
  chillerUnit.position.set(0, 2.22, 0.25);
  const chillerFan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), trimMat);
  chillerFan.position.set(0, 2.36, 0.25);
  van.add(roofRack, chillerUnit, chillerFan);

  // Headlights, Taillights & Slightly Ajar Rear Cargo Doors revealing Organ Cooler inside
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), headLightMat);
    hl.position.set(sx, 0.78, 2.15);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.06), tailLightMat);
    tl.position.set(sx * 1.15, 0.84, -2.16);
    van.add(hl, tl);
  }

  // Left & Right Rear Cargo Doors (cracked ajar so interior medical crates glow faintly!)
  const rearDoorL = new THREE.Group();
  rearDoorL.position.set(-0.84, 1.24, -2.13);
  rearDoorL.rotation.y = 0.68;
  const rDoorMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.44, 0.08), paintMat);
  rDoorMeshL.position.x = 0.4;
  rearDoorL.add(rDoorMeshL);

  const rearDoorR = new THREE.Group();
  rearDoorR.position.set(0.84, 1.24, -2.13);
  rearDoorR.rotation.y = -0.92;
  const rDoorMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.44, 0.08), paintMat);
  rDoorMeshR.position.x = -0.4;
  rearDoorR.add(rDoorMeshR);
  van.add(rearDoorL, rearDoorR);

  // Inside Cargo Bay: Medical Organ Cooler Case, Crimson Bio-Lock & Overhead Interior Lamp
  const cargoLamp = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.14), cargoGlowMat);
  cargoLamp.position.set(0, 1.92, -1.55);
  const organCooler = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 0.56), coolerMat);
  organCooler.position.set(0.14, 0.79, -1.62);
  organCooler.rotation.y = 0.15;
  const coolerBand = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.09, 0.58), bioGlowMat);
  coolerBand.position.set(0.14, 0.94, -1.62);
  coolerBand.rotation.y = 0.15;
  const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.48), trimMat);
  crateB.position.set(-0.42, 0.74, -1.05);
  van.add(cargoLamp, organCooler, coolerBand, crateB);

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 12);
  for (const [wx, wz] of [
    [-0.86, 1.42],
    [0.86, 1.42],
    [-0.86, -1.32],
    [0.86, -1.32],
  ]) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, 0.36, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, 0.36, wz);
    van.add(tire, rim);
  }

  return { van, headLightMat, bioGlowMat };
}

/** Theme 11: Organhaendler-Simulator — Twilight Countryside Turnout with Black Van & German Briefing */
function decorateOrganhaendlerRoom(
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
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.organhaendlerFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.018,
    roughness: 0.62,
    metalness: 0.12,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0e131e,
    roughness: 0.88,
    metalness: 0.08,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x070a13,
    roughness: 0.92,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#E11D48',
    extStoneMat,
    extTrimMat,
    cx
  );

  // Panoramic Twilight Countryside Horizon Backdrop along Back Wall
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.44, h - 0.34),
    new THREE.MeshBasicMaterial({ map: textures.organhaendlerBackdrop })
  );
  backdrop.position.set(cx, h / 2 + 0.04, -d + 0.24);
  roomGroup.add(backdrop);

  // Subtle Night-Sky Ceiling Beams with Dim Moonlight Strips
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.4 });
  const moonStripMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.55,
  });
  for (const bz of [-3.2, -6.5, -9.8, -13.1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, 0.14, 0.18), beamMat);
    beam.position.set(cx, h - 0.08, bz);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 1.8, 0.04, 0.06), moonStripMat);
    strip.position.set(cx, h - 0.16, bz);
    roomGroup.add(beam, strip);
  }

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Indicated Stylized Countryside Landscape: Grassy Roadside Hills & Pine Trees along Left/Right Verges
  const hillTurfMat = new THREE.MeshStandardMaterial({
    map: textures.gardenTurf,
    color: 0x243b2c,
    roughness: 0.92,
  });
  const pineNeedleMat = new THREE.MeshStandardMaterial({ color: 0x132a1e, roughness: 0.88 });
  const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x0d1f16, roughness: 0.92 });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3e2723,
    bumpMap: textures.barkBump,
    bumpScale: 0.02,
    roughness: 0.92,
  });

  // Low sloped earthen/grass hills framing the asphalt turnout
  const leftHill = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 10.6, 8), hillTurfMat);
  leftHill.rotation.x = Math.PI / 2;
  leftHill.scale.set(0.95, 1, 0.55);
  leftHill.position.set(cx - 4.45, 0.12, -8.2);

  const rightHill = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.75, 10.6, 8), hillTurfMat);
  rightHill.rotation.x = Math.PI / 2;
  rightHill.scale.set(0.9, 1, 0.52);
  rightHill.position.set(cx + 4.45, 0.12, -8.2);

  const backRidgeL = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.35, 7), hillTurfMat);
  backRidgeL.position.set(cx - 3.6, 0.58, -d + 1.05);
  const backRidgeR = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.45, 7), hillTurfMat);
  backRidgeR.position.set(cx + 3.6, 0.62, -d + 1.05);
  roomGroup.add(leftHill, rightHill, backRidgeL, backRidgeR);

  // Stylized Pine Trees along the Rural Forest Verge
  const pineSpots: Array<[number, number, number]> = [
    [cx - 4.18, -3.6, 1.05],
    [cx + 4.18, -3.7, 0.95],
    [cx - 4.22, -7.8, 1.15],
    [cx - 4.12, -13.4, 1.08],
    [cx + 4.12, -13.3, 1.02],
  ];
  for (const [px, pz, s] of pineSpots) {
    const pine = new THREE.Group();
    pine.position.set(px, 0, pz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.15 * s, 1.1 * s, 7), trunkMat);
    trunk.position.y = 0.55 * s;
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.76 * s, 1.35 * s, 7), pineNeedleMat);
    cone1.position.y = 1.45 * s;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.6 * s, 1.15 * s, 7), pineDarkMat);
    cone2.position.y = 2.15 * s;
    const cone3 = new THREE.Mesh(new THREE.ConeGeometry(0.42 * s, 0.9 * s, 7), pineNeedleMat);
    cone3.position.y = 2.75 * s;
    pine.add(trunk, cone1, cone2, cone3);
    roomGroup.add(pine);
    const [wx, wz] = toWorld(px, pz);
    propColliders.push({ x: wx, z: wz, radius: 0.72, minY: minCY, maxY: maxCY });
  }

  // Rural Steel Guardrail & Reflective Roadside Delineator Posts on East Edge
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.75 });
  const railBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 7.6), steelMat);
  railBeam.position.set(cx + 3.62, 0.62, -8.4);
  roomGroup.add(railBeam);
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
  });
  for (const rz of [-4.8, -6.6, -8.4, -10.2, -12.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.1), steelMat);
    post.position.set(cx + 3.68, 0.37, rz);
    const refDot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), reflectorMat);
    refDot.position.set(cx + 3.57, 0.64, rz);
    roomGroup.add(post, refDot);
  }

  // Rural Sodium Streetlamp overlooking the Turnout
  const lampGroup = new THREE.Group();
  lampGroup.position.set(cx + 3.45, 0, -8.2);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 3.65, 10), steelMat);
  lampPole.position.y = 1.82;
  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.06), steelMat);
  lampArm.position.set(-0.34, 3.62, 0);
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.18), steelMat);
  lampHead.position.set(-0.68, 3.58, 0);
  const sodiumBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.1,
  });
  const sodiumBulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.12), sodiumBulbMat);
  sodiumBulb.position.set(-0.68, 3.52, 0);
  lampGroup.add(lampPole, lampArm, lampHead, sodiumBulb);
  roomGroup.add(lampGroup);
  const [lWX, lWZ] = toWorld(cx + 3.45, -8.2);
  propColliders.push({ x: lWX, z: lWZ, radius: 0.42, minY: minCY, maxY: maxCY });

  // Detailed Black Van ("Schwarzer Van") parked angled on the rear-left turnout (clear of teleporter at lz = -8.0)
  const { van, headLightMat, bioGlowMat } = createBlackVan(textures);
  const vanX = cx - 2.05;
  const vanZ = -11.95;
  const vanYaw = 0.48;
  van.position.set(vanX, 0, vanZ);
  van.rotation.y = vanYaw;
  roomGroup.add(van);

  // Twin wheel-base colliders along the van body axis
  const vanFwdX = Math.sin(vanYaw);
  const vanFwdZ = Math.cos(vanYaw);
  for (const offset of [-1.05, 1.05]) {
    const [vwx, vwz] = toWorld(vanX + vanFwdX * offset, vanZ + vanFwdZ * offset);
    propColliders.push({ x: vwx, z: vwz, radius: 1.15, minY: minCY, maxY: maxCY });
  }

  // German Briefing Lectern explaining Organhaendler-Simulator near front-right walkway
  const signGroup = new THREE.Group();
  signGroup.position.set(cx + 2.55, 0, -3.25);
  signGroup.rotation.y = -0.52;
  const standPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.96, 0.32), steelMat);
  standPedestal.position.y = 0.48;
  const standBoard = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.38, 0.12), [
    steelMat,
    steelMat,
    steelMat,
    steelMat,
    new THREE.MeshStandardMaterial({
      map: textures.organhaendlerInfoSign,
      roughness: 0.35,
      emissive: new THREE.Color(0x1f0810),
      emissiveIntensity: 0.35,
    }),
    steelMat,
  ]);
  standBoard.position.y = 1.62;
  const crimsonTopBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.06, 0.14), bioGlowMat);
  crimsonTopBar.position.y = 2.32;
  signGroup.add(standPedestal, standBoard, crimsonTopBar);
  roomGroup.add(signGroup);
  const [sWX, sWZ] = toWorld(cx + 2.55, -3.25);
  propColliders.push({ x: sWX, z: sWZ, radius: 0.95, minY: minCY, maxY: floorY + 2.5 });

  animators.push((elapsed) => {
    // Subtle diesel engine idle vibration on the black van & flickering sodium streetlamp
    van.position.y = Math.sin(elapsed * 26.0) * 0.004;
    headLightMat.emissiveIntensity = 1.85 + Math.sin(elapsed * 3.1) * 0.25;
    bioGlowMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 4.2) * 0.45;
    sodiumBulbMat.emissiveIntensity =
      1.85 + Math.sin(elapsed * 7.5) * 0.18 + (Math.sin(elapsed * 19.3) > 0.94 ? -0.45 : 0);
  });
}

/** Theme 12: Kokser-King — Golden-Hour Downtown Street, Brick Storefronts, Waypoint & Stash Diorama */
function decorateKokserKingRoom(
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
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.kokserFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.014,
    roughness: 0.64,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.kokserWall,
    bumpMap: textures.stoneBump,
    bumpScale: 0.022,
    roughness: 0.78,
    metalness: 0.05,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xc26e68,
    roughness: 0.88,
    metalness: 0.04,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#22C55E',
    extStoneMat,
    extTrimMat,
    cx
  );

  // Back-wall Panoramic Golden-Hour Downtown Sunset Horizon (matching IMG_1550)
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.44, h - 0.34),
    new THREE.MeshBasicMaterial({ map: textures.kokserBackdrop })
  );
  backdrop.position.set(cx, h / 2 + 0.04, -d + 0.24);
  roomGroup.add(backdrop);

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Shared Street & Cartel Materials
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.75 });
  const silverSteelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.8 });
  const woodPoleMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0x694228,
    roughness: 0.86,
  });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfbbf24,
    emissiveIntensity: 2.0,
  });
  const waypointMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.45,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });
  const greenStashMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.42,
    roughness: 0.55,
  });
  const pineGreenMat = new THREE.MeshStandardMaterial({ color: 0x2e8b47, roughness: 0.84 });
  const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x236f38, roughness: 0.86 });

  // White Downtown Storefront Awnings jutting from Left & Right Brick Walls
  for (const side of [-1, 1]) {
    for (const az of [-4.6, -8.4, -12.2]) {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 2.35), awningMat);
      awning.position.set(cx + side * (w / 2 - 0.52), 2.75, az);
      awning.rotation.z = side * 0.24;
      roomGroup.add(awning);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 2.37), steelMat);
      trim.position.set(cx + side * (w / 2 - 0.96), 2.64, az);
      roomGroup.add(trim);
    }
  }

  // Wooden Utility Poles & Overhead Power Lines Crossing the Street
  const poleSpots: Array<[number, number]> = [
    [cx - 3.65, -4.6],
    [cx - 3.65, -11.4],
    [cx + 3.65, -4.6],
    [cx + 3.65, -11.4],
  ];
  for (const [px, pz] of poleSpots) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.35, 9), woodPoleMat);
    pole.position.set(px, 2.175, pz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.09), woodPoleMat);
    arm.position.set(px, 4.18, pz);
    roomGroup.add(pole, arm);

    const [wx, wz] = toWorld(px, pz);
    propColliders.push({ x: wx, z: wz, radius: 0.38, minY: minCY, maxY: maxCY });
  }
  for (const wzLine of [-4.6, -11.4]) {
    for (const xOff of [-0.42, 0.42]) {
      const spanWire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 7.3, 6), wireMat);
      spanWire.rotation.z = Math.PI / 2;
      spanWire.position.set(cx, 4.22, wzLine + xOff);
      roomGroup.add(spanWire);
    }
  }
  for (const side of [-1, 1]) {
    const longWire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 11.2, 6), wireMat);
    longWire.rotation.x = Math.PI / 2;
    longWire.position.set(cx + side * 3.65, 4.22, -8.0);
    roomGroup.add(longWire);
  }

  // Left Sidewalk Props: Glowing Yellow Mission Waypoint + Blocky Downtown Avatar ("Bruno Ecke")
  const waypointPos: [number, number] = [cx - 3.05, -6.1];
  const waypointCol = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 2.35, 16), waypointMat);
  waypointCol.position.set(waypointPos[0], 1.18, waypointPos[1]);
  const waypointRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.48, 0.04, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 })
  );
  waypointRing.rotation.x = Math.PI / 2;
  waypointRing.position.set(waypointPos[0], 0.05, waypointPos[1]);
  const waypointMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 })
  );
  waypointMarker.position.set(waypointPos[0], 1.48, waypointPos[1]);
  roomGroup.add(waypointCol, waypointRing, waypointMarker);

  // Low-Poly Blocky Downtown Character standing on Left Sidewalk (navy jacket, cap, skin tone)
  const avatarGroup = new THREE.Group();
  avatarGroup.position.set(cx - 3.72, 0, -6.1);
  avatarGroup.rotation.y = Math.PI / 2 - 0.35;
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e2b42, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.75 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x111a2c, roughness: 0.65 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.16), navyMat);
  legL.position.set(-0.1, 0.34, 0);
  const legR = legL.clone();
  legR.position.set(0.1, 0.34, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.66, 0.24), navyMat);
  torso.position.set(0, 1.01, 0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.25), silverSteelMat);
  stripe.position.set(0, 1.18, 0);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.14), navyMat);
  armL.position.set(-0.3, 1.02, 0);
  const armR = armL.clone();
  armR.position.set(0.3, 1.02, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skinMat);
  head.position.set(0, 1.54, 0);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat
  );
  cap.position.set(0, 1.56, 0);
  avatarGroup.add(legL, legR, torso, stripe, armL, armR, head, cap);
  roomGroup.add(avatarGroup);
  const [avWX, avWZ] = toWorld(cx - 3.65, -6.1);
  propColliders.push({ x: avWX, z: avWZ, radius: 0.62, minY: minCY, maxY: maxCY });

  // Red Fire Hydrant, Blue Dispenser Box & Black Trash Bin on Left Curb
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.25 });
  const hydrant = new THREE.Group();
  hydrant.position.set(cx - 3.28, 0, -7.75);
  const hBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.52, 10), hydrantMat);
  hBody.position.y = 0.26;
  const hCap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), hydrantMat);
  hCap.position.y = 0.52;
  const hNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 8), hydrantMat);
  hNozzle.rotation.z = Math.PI / 2;
  hNozzle.position.y = 0.38;
  hydrant.add(hBody, hCap, hNozzle);
  roomGroup.add(hydrant);

  const trashBin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.19, 0.64, 12),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65, metalness: 0.35 })
  );
  trashBin.position.set(cx - 3.72, 0.32, -8.35);
  const blueBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.72, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.4 })
  );
  blueBox.position.set(cx - 3.28, 0.36, -9.15);
  roomGroup.add(trashBin, blueBox);
  const [tbWX, tbWZ] = toWorld(cx - 3.5, -8.45);
  propColliders.push({ x: tbWX, z: tbWZ, radius: 0.85, minY: minCY, maxY: maxCY });

  // Stash Crates, Green "Kraut-Samen" Baggie Packs & Cash Bricks at Back-Left Corner
  const stashGroup = new THREE.Group();
  stashGroup.position.set(cx - 3.55, 0, -13.1);
  const crateBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.9), woodPoleMat);
  crateBase.position.y = 0.34;
  const crateTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.58), woodPoleMat);
  crateTop.position.set(-0.22, 0.91, -0.08);
  crateTop.rotation.y = 0.25;
  stashGroup.add(crateBase, crateTop);
  for (let i = 0; i < 4; i++) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), greenStashMat);
    pack.position.set(0.18 + (i % 2) * 0.24, 0.75 + Math.floor(i / 2) * 0.15, 0.12 - (i % 2) * 0.18);
    pack.rotation.y = i * 0.35;
    stashGroup.add(pack);
  }
  const cashBrick = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 })
  );
  cashBrick.position.set(0.24, 0.73, -0.22);
  stashGroup.add(cashBrick);
  roomGroup.add(stashGroup);
  const [stWX, stWZ] = toWorld(cx - 3.55, -13.1);
  propColliders.push({ x: stWX, z: stWZ, radius: 0.92, minY: minCY, maxY: maxCY });

  // Right Sidewalk Props: Downtown Streetlamp, Traffic Signal, Cone Pines & Mini Steel Water Tower
  const lampGroup = new THREE.Group();
  lampGroup.position.set(cx + 3.45, 0, -8.4);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.7, 10), steelMat);
  lampPole.position.y = 1.85;
  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), steelMat);
  lampArm.position.set(-0.34, 3.66, 0);
  const lampBulb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.14), warmLampMat);
  lampBulb.position.set(-0.62, 3.6, 0);
  lampGroup.add(lampPole, lampArm, lampBulb);
  roomGroup.add(lampGroup);
  const [lpWX, lpWZ] = toWorld(cx + 3.45, -8.4);
  propColliders.push({ x: lpWX, z: lpWZ, radius: 0.42, minY: minCY, maxY: maxCY });

  // Traffic Light Gantry over Right Lane near Entrance (z = -4.2)
  const trafficGroup = new THREE.Group();
  trafficGroup.position.set(cx + 3.25, 0, -4.15);
  const tPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.65, 10), steelMat);
  tPost.position.y = 1.825;
  const tArm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.08), steelMat);
  tArm.position.set(-0.68, 3.58, 0);
  const tHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.18), steelMat);
  tHousing.position.set(-1.18, 3.3, 0);
  trafficGroup.add(tPost, tArm, tHousing);
  const sigColors = [0xef4444, 0xfacc15, 0x22c55e];
  const sigMaterials: THREE.MeshStandardMaterial[] = [];
  sigColors.forEach((col, i) => {
    const sMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: i === 2 ? 1.8 : 0.35,
    });
    sigMaterials.push(sMat);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.065, 12), sMat);
    lens.position.set(-1.18, 3.48 - i * 0.18, 0.095);
    trafficGroup.add(lens);
  });
  roomGroup.add(trafficGroup);

  // Stylized Green Cone Pine Trees on Right Sidewalk (matching screenshot low-poly pines)
  for (const [tx, tz, sc] of [
    [cx + 3.92, -6.5, 1.05],
    [cx + 3.85, -10.8, 0.92],
  ] as Array<[number, number, number]>) {
    const pine = new THREE.Group();
    pine.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * sc, 0.14 * sc, 0.95 * sc, 8), woodPoleMat);
    trunk.position.y = 0.48 * sc;
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.76 * sc, 1.35 * sc, 8), pineGreenMat);
    cone1.position.y = 1.45 * sc;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.56 * sc, 1.15 * sc, 8), pineDarkMat);
    cone2.position.y = 2.22 * sc;
    pine.add(trunk, cone1, cone2);
    roomGroup.add(pine);
    const [pWX, pWZ] = toWorld(tx, tz);
    propColliders.push({ x: pWX, z: pWZ, radius: 0.72, minY: minCY, maxY: maxCY });
  }

  // Steel-Legged Downtown Water Tower Miniature in Back-Right Corner
  const tower = new THREE.Group();
  tower.position.set(cx + 3.7, 0, -13.3);
  for (const [lx, lz] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.35, 8), silverSteelMat);
    leg.position.set(lx * 0.85, 1.15, lz * 0.85);
    leg.rotation.z = lx > 0 ? 0.12 : -0.12;
    leg.rotation.x = lz > 0 ? -0.12 : 0.12;
    tower.add(leg);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.15, 14), silverSteelMat);
  tank.position.y = 2.85;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.55, 14), silverSteelMat);
  roof.position.y = 3.7;
  tower.add(tank, roof);
  roomGroup.add(tower);
  const [twWX, twWZ] = toWorld(cx + 3.7, -13.3);
  propColliders.push({ x: twWX, z: twWZ, radius: 0.95, minY: minCY, maxY: maxCY });

  // Front-Left: Framed Live Screenshot Monitor displaying user's Downtown screenshot (cropped clean of browser chrome)
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(cx - 2.65, 0, -3.15);
  monitorGroup.rotation.y = 0.52;
  const mPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.96, 0.32), steelMat);
  mPedestal.position.y = 0.48;
  const screenTex = new THREE.TextureLoader().load('./assets/aistudio/IMG_1550_a5c6680c.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(1, 0.84);
    tex.offset.set(0, 0.01);
    tex.needsUpdate = true;
  });
  const mBoard = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.42, 0.12), [
    steelMat,
    steelMat,
    steelMat,
    steelMat,
    new THREE.MeshBasicMaterial({ map: screenTex }),
    steelMat,
  ]);
  mBoard.position.y = 1.65;
  const mBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.06, 0.14), greenStashMat);
  mBar.position.y = 2.38;
  monitorGroup.add(mPedestal, mBoard, mBar);
  roomGroup.add(monitorGroup);
  const [monWX, monWZ] = toWorld(cx - 2.65, -3.15);
  propColliders.push({ x: monWX, z: monWZ, radius: 0.95, minY: minCY, maxY: floorY + 2.5 });

  // Front-Right: German Syndicate Briefing Lectern
  const signGroup = new THREE.Group();
  signGroup.position.set(cx + 2.65, 0, -3.15);
  signGroup.rotation.y = -0.52;
  const standPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.96, 0.32), steelMat);
  standPedestal.position.y = 0.48;
  const standBoard = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.38, 0.12), [
    steelMat,
    steelMat,
    steelMat,
    steelMat,
    new THREE.MeshStandardMaterial({
      map: textures.kokserInfoSign,
      roughness: 0.35,
      emissive: new THREE.Color(0x0b1f14),
      emissiveIntensity: 0.35,
    }),
    steelMat,
  ]);
  standBoard.position.y = 1.62;
  const emeraldTopBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.06, 0.14), greenStashMat);
  emeraldTopBar.position.y = 2.32;
  signGroup.add(standPedestal, standBoard, emeraldTopBar);
  roomGroup.add(signGroup);
  const [sgWX, sgWZ] = toWorld(cx + 2.65, -3.15);
  propColliders.push({ x: sgWX, z: sgWZ, radius: 0.95, minY: minCY, maxY: floorY + 2.5 });

  animators.push((elapsed) => {
    waypointMarker.rotation.y = elapsed * 2.1;
    waypointMarker.position.y = 1.48 + Math.sin(elapsed * 3.0) * 0.12;
    waypointMat.opacity = 0.42 + Math.sin(elapsed * 3.4) * 0.14;
    avatarGroup.position.y = Math.abs(Math.sin(elapsed * 2.2)) * 0.03;

    // Cycle downtown intersection signal (Green -> Amber -> Red)
    const phase = Math.floor((elapsed * 0.65) % 5);
    sigMaterials[0].emissiveIntensity = phase === 4 ? 1.9 : 0.25;
    sigMaterials[1].emissiveIntensity = phase === 3 ? 1.9 : 0.25;
    sigMaterials[2].emissiveIntensity = phase < 3 ? 1.9 : 0.25;
  });
}

/** Theme 13: Spannwerk — Poly-Bridge-Style Canyon Gorge Bridge Simulator & Statics Lab */
function decorateSpannwerkRoom(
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
  const cx = placement.shellCenterRightOffset;
  const floorY = placement.floorY;
  const minCY = floorY;
  const maxCY = floorY + 4.4;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.spannwerkFloor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.012,
    roughness: 0.54,
    metalness: 0.16,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.spannwerkWall,
    roughness: 0.56,
    metalness: 0.18,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.72,
    metalness: 0.35,
  });

  buildRoomShell(
    roomGroup,
    w,
    d,
    h,
    placement.doorOpeningWidth,
    floorMat,
    wallMat,
    ceilingMat,
    '#38BDF8',
    extStoneMat,
    extTrimMat,
    cx
  );

  // Back-wall Panoramic Alpine Canyon & Steel Arch Gorge Vista
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.44, h - 0.34),
    new THREE.MeshBasicMaterial({ map: textures.spannwerkBackdrop })
  );
  backdrop.position.set(cx, h / 2 + 0.04, -d + 0.24);
  roomGroup.add(backdrop);

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Shared Structural Engineering Materials
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 });
  const silverSteelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.85 });
  const trussOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.55 });
  const craneYellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.35 });
  const timberDeckMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0xb47b45,
    roughness: 0.82,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.86, metalness: 0.06 });
  const cliffRockMat = new THREE.MeshStandardMaterial({
    map: textures.parkourStone,
    bumpMap: textures.stoneBump,
    bumpScale: 0.03,
    color: 0x64748b,
    roughness: 0.9,
  });
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.38,
    roughness: 0.16,
    metalness: 0.45,
  });
  const cyanStripMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.85,
  });

  // Architectural Cyan Ceiling Strip Lights & Steel Cross-Rafters
  for (const lzRafter of [-3.4, -7.8, -11.8]) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.18, 0.22), darkSteelMat);
    rafter.position.set(cx, h - 0.12, lzRafter);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 1.4, 0.04, 0.08), cyanStripMat);
    strip.position.set(cx, h - 0.22, lzRafter);
    roomGroup.add(rafter, strip);
  }

  // Helper to place a structural member beam between two local 3D points
  const addBeam = (
    parent: THREE.Group,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radius: number,
    mat: THREE.Material
  ) => {
    const pA = new THREE.Vector3(ax, ay, az);
    const pB = new THREE.Vector3(bx, by, bz);
    const delta = new THREE.Vector3().subVectors(pB, pA);
    const len = delta.length();
    if (len < 0.001) return null;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
    mesh.position.copy(pA).addScaledVector(delta, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    parent.add(mesh);
    return mesh;
  };

  // Front-Left: CAD Blueprint Drafting Table & Live Truss Stress Monitor (cx - 2.65, -3.15)
  const cadGroup = new THREE.Group();
  cadGroup.position.set(cx - 2.65, 0, -3.15);
  cadGroup.rotation.y = 0.52;
  const cadBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.88, 0.82), darkSteelMat);
  cadBase.position.y = 0.44;
  const cadDesk = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.08, 1.02),
    new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.35, metalness: 0.2 })
  );
  cadDesk.position.set(0, 0.92, 0.04);
  cadDesk.rotation.x = 0.16;
  const cadScreenFrame = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.12, 0.09), darkSteelMat);
  cadScreenFrame.position.set(0, 1.62, -0.22);
  const cadScreenBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.74, 0.96),
    new THREE.MeshStandardMaterial({
      color: 0x082f49,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  cadScreenBg.position.set(0, 1.62, -0.17);
  cadGroup.add(cadBase, cadDesk, cadScreenFrame, cadScreenBg);

  // Miniature 2D truss graphic right on the CAD display
  const cadTrussMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
  });
  const cadStressMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
  });
  const cadPts: Array<[number, number]> = [
    [-0.7, 1.38],
    [-0.35, 1.72],
    [0, 1.38],
    [0.35, 1.72],
    [0.7, 1.38],
  ];
  for (let i = 0; i < cadPts.length - 1; i++) {
    addBeam(
      cadGroup,
      cadPts[i][0],
      cadPts[i][1],
      -0.155,
      cadPts[i + 1][0],
      cadPts[i + 1][1],
      -0.155,
      0.015,
      i === 1 || i === 2 ? cadStressMat : cadTrussMat
    );
  }
  addBeam(cadGroup, -0.7, 1.38, -0.155, 0.7, 1.38, -0.155, 0.018, cadTrussMat);
  addBeam(cadGroup, -0.35, 1.72, -0.155, 0.35, 1.72, -0.155, 0.015, cadTrussMat);
  const cadHeader = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.11), cyanStripMat);
  cadHeader.position.set(0, 2.21, -0.22);
  cadGroup.add(cadHeader);
  roomGroup.add(cadGroup);
  const [cadWX, cadWZ] = toWorld(cx - 2.65, -3.15);
  propColliders.push({ x: cadWX, z: cadWZ, radius: 0.98, minY: minCY, maxY: floorY + 2.4 });

  // Front-Right: German Statik-Briefing Lectern (cx + 2.65, -3.15)
  const signGroup = new THREE.Group();
  signGroup.position.set(cx + 2.65, 0, -3.15);
  signGroup.rotation.y = -0.52;
  const standPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.96, 0.32), darkSteelMat);
  standPedestal.position.y = 0.48;
  const standBoard = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.38, 0.12), [
    darkSteelMat,
    darkSteelMat,
    darkSteelMat,
    darkSteelMat,
    new THREE.MeshStandardMaterial({
      map: textures.spannwerkInfoSign,
      roughness: 0.32,
      emissive: new THREE.Color(0x0c2438),
      emissiveIntensity: 0.38,
    }),
    darkSteelMat,
  ]);
  standBoard.position.y = 1.62;
  const cyanTopBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.06, 0.14), cyanStripMat);
  cyanTopBar.position.y = 2.32;
  signGroup.add(standPedestal, standBoard, cyanTopBar);
  roomGroup.add(signGroup);
  const [sgWX, sgWZ] = toWorld(cx + 2.65, -3.15);
  propColliders.push({ x: sgWX, z: sgWZ, radius: 0.95, minY: minCY, maxY: floorY + 2.5 });

  // Left Bay: Structural Material Rack — Timber Planks, Steel Beams & Cable Spools (cx - 3.72, -6.8)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(cx - 3.72, 0, -6.8);
  for (const [rx, rz] of [
    [-0.45, -1.05],
    [0.45, -1.05],
    [-0.45, 1.05],
    [0.45, 1.05],
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.35, 0.09), darkSteelMat);
    post.position.set(rx, 1.175, rz);
    rackGroup.add(post);
  }
  for (const sy of [0.32, 1.08, 1.84]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 2.2), darkSteelMat);
    shelf.position.set(0, sy, 0);
    rackGroup.add(shelf);
  }
  // Timber deck planks on bottom shelf
  for (let i = 0; i < 4; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.85), timberDeckMat);
    plank.position.set(-0.26 + i * 0.18, 0.42 + (i % 2) * 0.09, 0);
    rackGroup.add(plank);
  }
  // Orange steel truss tubes on middle shelf
  for (let i = 0; i < 3; i++) {
    const steelBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.9, 10), trussOrangeMat);
    steelBar.rotation.x = Math.PI / 2;
    steelBar.position.set(-0.2 + i * 0.2, 1.18, 0);
    rackGroup.add(steelBar);
  }
  // Coiled suspension cable drums on top shelf
  for (const sz of [-0.55, 0.55]) {
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 16), silverSteelMat);
    spool.rotation.z = Math.PI / 2;
    spool.position.set(0, 2.13, sz);
    const cableWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.24, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 })
    );
    cableWrap.rotation.z = Math.PI / 2;
    cableWrap.position.set(0, 2.13, sz);
    rackGroup.add(spool, cableWrap);
  }
  roomGroup.add(rackGroup);
  const [rkWX, rkWZ] = toWorld(cx - 3.72, -6.8);
  propColliders.push({ x: rkWX, z: rkWZ, radius: 1.05, minY: minCY, maxY: floorY + 2.6 });

  // Right Bay: Hydraulic Stress-Testing Press Rig (cx + 3.72, -6.8)
  const rigGroup = new THREE.Group();
  rigGroup.position.set(cx + 3.72, 0, -6.8);
  const rigBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.52, 1.35), darkSteelMat);
  rigBase.position.y = 0.26;
  const rigFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.16), craneYellowMat);
  rigFrameL.position.set(0, 1.5, -0.52);
  const rigFrameR = rigFrameL.clone();
  rigFrameR.position.set(0, 1.5, 0.52);
  const rigTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 1.24), darkSteelMat);
  rigTop.position.set(0, 2.66, 0);
  rigGroup.add(rigBase, rigFrameL, rigFrameR, rigTop);

  // Specimen truss inside press + animated hydraulic ram & stress readout column
  const specimenGroup = new THREE.Group();
  specimenGroup.position.set(0, 0.55, 0);
  addBeam(specimenGroup, 0, 0, -0.4, 0, 0.55, 0, 0.032, trussOrangeMat);
  addBeam(specimenGroup, 0, 0, 0.4, 0, 0.55, 0, 0.032, trussOrangeMat);
  addBeam(specimenGroup, 0, 0, -0.4, 0, 0, 0.4, 0.035, timberDeckMat);
  rigGroup.add(specimenGroup);

  const hydraulicPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 12), silverSteelMat);
  hydraulicPiston.position.set(0, 2.05, 0);
  const pistonPlate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), craneYellowMat);
  pistonPlate.position.set(0, 1.58, 0);
  rigGroup.add(hydraulicPiston, pistonPlate);

  const stressLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.6,
  });
  const stressMeter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), stressLedMat);
  stressMeter.position.set(-0.36, 1.55, 0.54);
  rigGroup.add(stressMeter);
  roomGroup.add(rigGroup);
  const [rgWX, rgWZ] = toWorld(cx + 3.72, -6.8);
  propColliders.push({ x: rgWX, z: rgWZ, radius: 1.0, minY: minCY, maxY: floorY + 2.8 });

  // Rear Centerpiece: Canyon Gorge Bridge Test Diorama (lz = -11.4 .. -14.4)
  const gorgeGroup = new THREE.Group();
  gorgeGroup.position.set(cx, 0, -12.85);
  roomGroup.add(gorgeGroup);

  // Shimmering Canyon River Bed between the Abutments
  const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.0), riverMat);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(0, 0.06, 0);
  gorgeGroup.add(riverMesh);

  // Rocky Left & Right Canyon Abutments topped with Concrete Anchor Pads
  for (const side of [-1, 1]) {
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.38, 3.05), cliffRockMat);
    cliff.position.set(side * 3.55, 0.69, 0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 2.2), concreteMat);
    pad.position.set(side * 3.25, 1.44, 0);
    const anchorBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 1.8), darkSteelMat);
    anchorBlock.position.set(side * 2.82, 1.64, 0);
    gorgeGroup.add(cliff, pad, anchorBlock);
  }

  // Yellow & Black Hazard Guardrail along Front of Canyon Test Pit (lz = -10.85)
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 0.08), craneYellowMat);
  railLeft.position.set(0, 0.92, 1.85);
  gorgeGroup.add(railLeft);
  for (let rx = -3.8; rx <= 3.8; rx += 1.52) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.95, 8), darkSteelMat);
    post.position.set(rx, 0.475, 1.85);
    gorgeGroup.add(post);
  }

  // Span Steel Warren Arch Bridge across Canyon (-2.85 .. +2.85 at y = 1.54)
  const bridgeGroup = new THREE.Group();
  gorgeGroup.add(bridgeGroup);

  const deckPlanks: THREE.Mesh[] = [];
  const jointNodes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; localX: number }> = [];
  const bayXs = [-2.85, -1.9, -0.95, 0, 0.95, 1.9, 2.85];
  const topChordYs = [1.54, 2.52, 2.98, 3.14, 2.98, 2.52, 1.54];
  const railZs = [-0.72, 0.72];

  for (let b = 0; b < bayXs.length - 1; b++) {
    const x0 = bayXs[b];
    const x1 = bayXs[b + 1];
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.11, 1.48), timberDeckMat);
    plank.position.set((x0 + x1) * 0.5, 1.54, 0);
    bridgeGroup.add(plank);
    deckPlanks.push(plank);

    for (const rz of railZs) {
      addBeam(bridgeGroup, x0, 1.54, rz, x1, 1.54, rz, 0.045, darkSteelMat);
      addBeam(bridgeGroup, x0, topChordYs[b], rz, x1, topChordYs[b + 1], rz, 0.048, trussOrangeMat);
      if (b > 0 && b < bayXs.length - 1) {
        addBeam(bridgeGroup, x0, 1.54, rz, x0, topChordYs[b], rz, 0.032, silverSteelMat);
      }
      // Alternating Warren truss diagonals
      if (b % 2 === 0) {
        addBeam(bridgeGroup, x0, 1.54, rz, x1, topChordYs[b + 1], rz, 0.036, trussOrangeMat);
      } else {
        addBeam(bridgeGroup, x0, topChordYs[b], rz, x1, 1.54, rz, 0.036, trussOrangeMat);
      }
    }
    // Overhead cross-bracing between left & right arch trusses
    if (b >= 1 && b <= bayXs.length - 3) {
      addBeam(
        bridgeGroup,
        x1,
        topChordYs[b + 1],
        railZs[0],
        x1,
        topChordYs[b + 1],
        railZs[1],
        0.032,
        darkSteelMat
      );
    }
  }

  // Glowing Pin-Joint Spheres at each Truss Node (animate stress color green -> amber -> red under truck load)
  for (let i = 0; i < bayXs.length; i++) {
    for (const rz of railZs) {
      const nMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x22c55e,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      });
      const nodeDeck = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), nMat);
      nodeDeck.position.set(bayXs[i], 1.54, rz);
      bridgeGroup.add(nodeDeck);
      jointNodes.push({ mesh: nodeDeck, mat: nMat, localX: bayXs[i] });

      if (i > 0 && i < bayXs.length - 1) {
        const nodeTop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), nMat);
        nodeTop.position.set(bayXs[i], topChordYs[i], rz);
        bridgeGroup.add(nodeTop);
        jointNodes.push({ mesh: nodeTop, mat: nMat, localX: bayXs[i] });
      }
    }
  }

  // Animated Engineering Test Truck crossing the Bridge Deck
  const truckGroup = new THREE.Group();
  truckGroup.position.set(0, 1.62, 0);
  const truckChassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.66), darkSteelMat);
  truckChassis.position.y = 0.2;
  const truckCab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.62), craneYellowMat);
  truckCab.position.set(0.36, 0.48, 0);
  const truckWindshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.2, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 0.85 })
  );
  truckWindshield.position.set(0.56, 0.54, 0);
  const truckCargo = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.58), trussOrangeMat);
  truckCargo.position.set(-0.24, 0.44, 0);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
  });
  const truckBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.09, 10), beaconMat);
  truckBeacon.position.set(0.36, 0.74, 0);
  truckGroup.add(truckChassis, truckCab, truckWindshield, truckCargo, truckBeacon);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const truckWheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [
    [-0.36, -0.34],
    [-0.36, 0.34],
    [0.36, -0.34],
    [0.36, 0.34],
  ]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 12), wheelMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.14, wz);
    truckGroup.add(wheel);
    truckWheels.push(wheel);
  }
  gorgeGroup.add(truckGroup);

  // Overhead Gantry Crane Beam & Trolley above the Canyon Gorge
  const craneBeam = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.18, 0.24), craneYellowMat);
  craneBeam.position.set(0, 4.18, 0);
  const trolley = new THREE.Group();
  trolley.position.set(0, 4.02, 0);
  const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.32), darkSteelMat);
  const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.68, 6), silverSteelMat);
  hoistCable.position.y = -0.36;
  const hoistHook = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), trussOrangeMat);
  hoistHook.position.y = -0.72;
  trolley.add(trolleyBox, hoistCable, hoistHook);
  gorgeGroup.add(craneBeam, trolley);

  // Protect the canyon gorge pit with colliders along the hazard railing
  for (const gx of [-2.8, 0, 2.8]) {
    const [gWX, gWZ] = toWorld(cx + gx, -12.4);
    propColliders.push({ x: gWX, z: gWZ, radius: 1.75, minY: minCY, maxY: maxCY });
  }

  animators.push((elapsed) => {
    // Drive test truck smoothly across the bridge deck from abutment to abutment
    const cycle = (elapsed * 0.22) % 1;
    const truckX = -3.3 + cycle * 6.6;
    const midFactor = Math.max(0, 1 - Math.abs(truckX) / 2.9);
    const flexDip = -0.045 * midFactor * midFactor;

    truckGroup.position.x = truckX;
    truckGroup.position.y = 1.62 + flexDip;
    truckBeacon.visible = Math.sin(elapsed * 12) > 0;
    for (const wMesh of truckWheels) {
      wMesh.rotation.z = -elapsed * 7.5;
    }

    // Subtle elastic deck sag on center bridge planks as truck passes
    for (let i = 0; i < deckPlanks.length; i++) {
      const px = (bayXs[i] + bayXs[i + 1]) * 0.5;
      const dist = Math.abs(px - truckX);
      const localDip = dist < 1.3 ? -0.035 * (1 - dist / 1.3) : 0;
      deckPlanks[i].position.y = 1.54 + localDip;
    }

    // Joint stress glow shifts green -> amber -> red as truck crosses nearby joint
    for (const j of jointNodes) {
      const proximity = Math.max(0, 1 - Math.abs(j.localX - truckX) / 1.65);
      if (proximity > 0.55) {
        j.mat.emissive.setHex(0xf97316);
        j.mat.emissiveIntensity = 1.8;
      } else if (proximity > 0.18) {
        j.mat.emissive.setHex(0xfacc15);
        j.mat.emissiveIntensity = 1.45;
      } else {
        j.mat.emissive.setHex(0x22c55e);
        j.mat.emissiveIntensity = 1.1;
      }
    }

    // Overhead crane trolley glides gently across the canyon
    trolley.position.x = Math.sin(elapsed * 0.45) * 2.4;

    // Hydraulic stress press oscillates smoothly
    const pressWave = (Math.sin(elapsed * 1.9) + 1) * 0.5;
    pistonPlate.position.y = 1.58 - pressWave * 0.36;
    hydraulicPiston.position.y = 2.05 - pressWave * 0.18;
    specimenGroup.scale.y = 1 - pressWave * 0.12;
    stressMeter.scale.y = 0.4 + pressWave * 0.75;
    stressLedMat.emissive.setHex(pressWave > 0.72 ? 0xef4444 : pressWave > 0.38 ? 0xf59e0b : 0x22c55e);
  });
}

export function buildThemedRooms(
  scene: THREE.Scene,
  layout: WorldLayout,
  textures: TextureLibrary,
  isLowEnd: boolean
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
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.68,
    metalness: 0.04,
  });
  const extTrimMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    bumpMap: textures.marbleBump,
    bumpScale: 0.01,
    roughness: 0.36,
    metalness: 0.06,
  });

  for (const placement of layout.rooms) {
    const roomGroup = new THREE.Group();
    roomGroup.name = `Room_${placement.game.id}`;
    roomGroup.position.set(placement.doorX, placement.floorY, placement.doorZ);
    roomGroup.rotation.y = -placement.angle;

    const anims: Array<(elapsed: number) => void> = [];
    if (placement.game.theme === 'biolab') {
      decorateBiolabRoom(
        roomGroup,
        placement,
        textures,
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
    } else if (placement.game.theme === 'kartlstubn') {
      decorateKartlstubnRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'ciphermesh') {
      decorateCipherMeshRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'stickman_fighter') {
      decorateStickmanFighterRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'sunline_drift') {
      decorateSunlineDriftRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'trash_cash') {
      decorateTrashCashRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'kangaroo_city') {
      decorateKangarooCityRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'organhaendler') {
      decorateOrganhaendlerRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'kokser_king') {
      decorateKokserKingRoom(
        roomGroup,
        placement,
        textures,
        propColliders,
        anims,
        extStoneMat,
        extTrimMat
      );
    } else if (placement.game.theme === 'spannwerk') {
      decorateSpannwerkRoom(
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

    // Center Teleporter Pad projected cleanly into roomGroup local coords from placement
    const dx = placement.teleporterX - placement.doorX;
    const dz = placement.teleporterZ - placement.doorZ;
    const teleLocalX = dx * placement.rightX + dz * placement.rightZ;
    const teleLocalZ = -(dx * placement.forwardX + dz * placement.forwardZ);

    const teleporter = createTeleporterPad(
      placement.game.accentColor,
      placement.game.secondaryColor,
      textures,
      isLowEnd
    );
    teleporter.group.position.set(teleLocalX, 0, teleLocalZ);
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
      playerY: number,
      playerZ: number
    ) => {
      let nearestIdx = -1;
      let nearestDistSq = 20 * 20;

      for (let i = 0; i < rooms.length; i++) {
        const room = rooms[i];
        const dx = playerX - room.placement.teleporterX;
        const dy = playerY - room.placement.floorY;
        const dz = playerZ - room.placement.teleporterZ;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < nearestDistSq) {
          nearestDistSq = distSq;
          nearestIdx = i;
        }

        // Only update teleporter voxel swarms & room props when near enough to see inside
        if (distSq < 20 * 20 || activeTeleportGameId === room.placement.game.id) {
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
            : active.game.theme === 'kangaroo_city'
            ? '#DCFCE7'
            : active.game.theme === 'organhaendler'
            ? '#F59E0B'
            : active.game.theme === 'kokser_king'
            ? '#FBBF24'
            : active.game.theme === 'spannwerk'
            ? '#38BDF8'
            : active.game.accentColor;
        dynamicRoomLight.color.set(themeColor);
        dynamicRoomLight.position.set(active.teleporterX, active.floorY + 4.2, active.teleporterZ);
        dynamicRoomLight.intensity =
          active.game.theme === 'mario'
            ? 4.4
            : active.game.theme === 'kangaroo_city'
            ? 4.1 + teleportProgress * 2.2
            : active.game.theme === 'organhaendler'
            ? 3.8 + teleportProgress * 2.2
            : active.game.theme === 'kokser_king'
            ? 4.1 + teleportProgress * 2.2
            : active.game.theme === 'spannwerk'
            ? 4.0 + teleportProgress * 2.3
            : active.game.theme === 'stickman'
            ? 3.8 + teleportProgress * 2.2
            : 3.2 + teleportProgress * 2.5;
      } else {
        dynamicRoomLight.intensity = 0;
      }
    },
  };
}
