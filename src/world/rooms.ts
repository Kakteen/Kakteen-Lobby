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

  buildRoomShell(roomGroup, w, d, h, 3.6, floorMat, wallMat, ceilingMat, '#FACC15', extStoneMat, extTrimMat, 0, {
    skipRightExt: true, // Corridor alley at z = -1.14 .. +1.14 is enclosed behind Atrium & CipherMesh tunnel
  });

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

  buildRoomShell(roomGroup, w, d, h, 3.6, floorMat, wallMat, ceilingMat, '#6EE7B7', extStoneMat, extTrimMat, 0, {
    skipLeftExt: true, // Corridor alley at z = -1.14 .. +1.14 is enclosed behind Atrium & CipherMesh tunnel
  });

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

/** Theme 6: CipherMesh — Zero-Trust Security Airlock Corridor & Encrypted Mesh Sanctum */
function decorateCipherMeshRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  textures: TextureLibrary,
  propColliders: CircleCollider[],
  animators: Array<(elapsed: number) => void>,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const cDepth = placement.corridorDepth ?? 15.6;
  const cHalfW = placement.corridorHalfWidth ?? 0.9;
  const cWidth = cHalfW * 2;
  const cHeight = 4.44; // Keeps exterior cornice cleanly below y = 4.68 upper passage slab!

  const vWidth = placement.roomWidth;
  const vTotalDepth = placement.roomDepth;
  const vDepth = vTotalDepth - cDepth;
  const vHeight = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.cipherFloor,
    roughness: 0.28,
    metalness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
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

  // 1. Entry Zero-Trust Airlock Corridor (lz: -0.29 .. -cDepth, cleanly clear of Atrium bay walls & adjacent rooms)
  const cFloorLen = cDepth + 0.18;
  const cFloor = new THREE.Mesh(new THREE.PlaneGeometry(cWidth + 0.08, cFloorLen), floorMat);
  cFloor.rotation.x = -Math.PI / 2;
  cFloor.position.set(0, 0.024, 0.18 - cFloorLen / 2);
  cFloor.receiveShadow = true;

  const cWallLen = cDepth - 0.45; // lz: -0.29 .. -(cDepth - 0.16)
  const cWallMidZ = -(0.29 + (cDepth - 0.16)) / 2;
  const cCeiling = new THREE.Mesh(new THREE.PlaneGeometry(cWidth - 0.02, cWallLen), ceilingMat);
  cCeiling.rotation.x = Math.PI / 2;
  cCeiling.position.set(0, cHeight, cWallMidZ);
  roomGroup.add(cFloor, cCeiling);

  const cWallGeo = new THREE.BoxGeometry(0.16, cHeight, cWallLen);
  const cLeft = new THREE.Mesh(cWallGeo, wallMat);
  cLeft.position.set(-cHalfW - 0.08, cHeight / 2, cWallMidZ);
  const cRight = new THREE.Mesh(cWallGeo, wallMat);
  cRight.position.set(cHalfW + 0.08, cHeight / 2, cWallMidZ);
  roomGroup.add(cLeft, cRight);

  // Exterior Neo-Renaissance roof cap along airlock tunnel (strictly above ceiling & below y=4.68 passage!)
  const cExtRoof = new THREE.Mesh(new THREE.BoxGeometry(cWidth + 0.34, 0.16, cWallLen - 0.08), extTrimMat);
  cExtRoof.position.set(0, cHeight + 0.1, cWallMidZ);
  roomGroup.add(cExtRoof);

  // Header above doorway inside corridor (trimmed between cLeft/cRight with zero wall/ceiling overlap)
  const headerH = cHeight - 3.37;
  if (headerH > 0.05) {
    const header = new THREE.Mesh(new THREE.BoxGeometry(cWidth - 0.02, headerH, 0.2), wallMat);
    header.position.set(0, 3.36 + headerH / 2, -0.42);
    roomGroup.add(header);
  }

  // 5 Laser Security Decryption Arch Ribs & Floor Chevron Guides (clean 0.02m+ inset, zero Z-fighting)
  const ribRingMats: THREE.Mesh[] = [];
  for (let lz = -2.2; lz >= -cDepth + 1.4; lz -= 3.1) {
    const ribTop = new THREE.Mesh(new THREE.BoxGeometry(cWidth - 0.06, 0.15, 0.22), titaniumMat);
    ribTop.position.set(0, cHeight - 0.095, lz);
    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.11, cHeight - 0.28, 0.22), titaniumMat);
    ribL.position.set(-cHalfW + 0.075, 0.06 + (cHeight - 0.28) / 2, lz);
    const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.11, cHeight - 0.28, 0.22), titaniumMat);
    ribR.position.set(cHalfW - 0.075, 0.06 + (cHeight - 0.28) / 2, lz);

    const laserBar = new THREE.Mesh(
      new THREE.BoxGeometry(cWidth - 0.28, 0.05, 0.08),
      emeraldGlowMat
    );
    laserBar.position.set(0, cHeight - 0.205, lz);
    ribRingMats.push(laserBar);

    const floorLead = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.018, 0.14), cyanGlowMat);
    floorLead.position.set(0, 0.039, lz);
    roomGroup.add(ribTop, ribL, ribR, laserBar, floorLead);
  }

  // 2. Main Command Sanctum Shell (lz: -cDepth .. -vTotalDepth, zero corner or tunnel overlaps)
  const vCenterZ = -cDepth - vDepth / 2;
  const vFloor = new THREE.Mesh(new THREE.PlaneGeometry(vWidth - 0.12, vDepth - 0.02), floorMat);
  vFloor.rotation.x = -Math.PI / 2;
  vFloor.position.set(0, 0.024, vCenterZ - 0.01);
  vFloor.receiveShadow = true;
  const vCeiling = new THREE.Mesh(new THREE.PlaneGeometry(vWidth - 0.16, vDepth - 0.28), ceilingMat);
  vCeiling.rotation.x = Math.PI / 2;
  vCeiling.position.set(0, vHeight, vCenterZ);
  roomGroup.add(vFloor, vCeiling);

  const vSideLen = vDepth - 0.34;
  const vSideGeo = new THREE.BoxGeometry(0.32, vHeight, vSideLen);
  const vLeft = new THREE.Mesh(vSideGeo, wallMat);
  vLeft.position.set(-vWidth / 2, vHeight / 2, vCenterZ);
  const vRight = new THREE.Mesh(vSideGeo, wallMat);
  vRight.position.set(vWidth / 2, vHeight / 2, vCenterZ);
  const vBack = new THREE.Mesh(new THREE.BoxGeometry(vWidth + 0.32, vHeight, 0.34), wallMat);
  vBack.position.set(0, vHeight / 2, -vTotalDepth);
  roomGroup.add(vLeft, vRight, vBack);

  // Front return walls meeting airlock tunnel cleanly at lz = -cDepth
  const wingW = (vWidth - cWidth) / 2;
  const frontL = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.16, vHeight, 0.3), wallMat);
  frontL.position.set(-cHalfW - (wingW + 0.16) / 2, vHeight / 2, -cDepth);
  const frontR = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.16, vHeight, 0.3), wallMat);
  frontR.position.set(cHalfW + (wingW + 0.16) / 2, vHeight / 2, -cDepth);
  const sanctumHeaderH = vHeight - cHeight;
  if (sanctumHeaderH > 0.06) {
    const sanctumHeader = new THREE.Mesh(
      new THREE.BoxGeometry(cWidth - 0.02, sanctumHeaderH, 0.3),
      wallMat
    );
    sanctumHeader.position.set(0, cHeight + sanctumHeaderH / 2, -cDepth);
    roomGroup.add(sanctumHeader);
  }
  roomGroup.add(frontL, frontR);

  // Exterior Neo-Renaissance Cladding on Sanctum Pavilion (cleanly clear of Mario & Stickman at x=29.6)
  const extSanctumH = vHeight + 0.12;
  const extSide = new THREE.BoxGeometry(0.18, extSanctumH, vDepth + 0.24);
  const extL = new THREE.Mesh(extSide, extStoneMat);
  extL.position.set(-vWidth / 2 - 0.25, extSanctumH / 2, vCenterZ - 0.04);
  const extR = new THREE.Mesh(extSide, extStoneMat);
  extR.position.set(vWidth / 2 + 0.25, extSanctumH / 2, vCenterZ - 0.04);
  const extBack = new THREE.Mesh(new THREE.BoxGeometry(vWidth + 0.68, extSanctumH, 0.2), extStoneMat);
  extBack.position.set(0, extSanctumH / 2, -vTotalDepth - 0.27);
  const extWingSpan = wingW + 0.12;
  const extFrontL = new THREE.Mesh(new THREE.BoxGeometry(extWingSpan, extSanctumH, 0.18), extStoneMat);
  extFrontL.position.set(-cHalfW - 0.2 - extWingSpan / 2, extSanctumH / 2, -cDepth + 0.25);
  const extFrontR = new THREE.Mesh(new THREE.BoxGeometry(extWingSpan, extSanctumH, 0.18), extStoneMat);
  extFrontR.position.set(cHalfW + 0.2 + extWingSpan / 2, extSanctumH / 2, -cDepth + 0.25);
  const extRoof = new THREE.Mesh(new THREE.BoxGeometry(vWidth + 0.74, 0.2, vDepth + 0.42), extTrimMat);
  extRoof.position.set(0, extSanctumH + 0.1, vCenterZ - 0.05);
  roomGroup.add(extL, extR, extBack, extFrontL, extFrontR, extRoof);

  // Baseboard emerald optical glow strip around sanctum
  const stripGeo = new THREE.BoxGeometry(0.05, 0.09, vSideLen - 0.4);
  const stripL = new THREE.Mesh(stripGeo, emeraldGlowMat);
  stripL.position.set(-vWidth / 2 + 0.19, 0.14, vCenterZ);
  const stripR = new THREE.Mesh(stripGeo, emeraldGlowMat);
  stripR.position.set(vWidth / 2 - 0.19, 0.14, vCenterZ);
  roomGroup.add(stripL, stripR);

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // 4 Encrypted Server & Zero-Trust Mesh Monoliths in Sanctum Corners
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
    [-3.75, -cDepth - 2.6, 0x10b981],
    [3.75, -cDepth - 2.6, 0x06b6d4],
    [-3.75, -vTotalDepth + 2.8, 0x06b6d4],
    [3.75, -vTotalDepth + 2.8, 0x10b981],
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
    propColliders.push({ x: wx, z: wz, radius: 0.95, minY: 0, maxY: 4.5 });
  });

  // Overhead P2P Mesh Topology Lattice spanning ceiling above Teleporter
  const meshNodesPos: Array<[number, number, number]> = [
    [0, 3.85, vCenterZ],
    [-3.2, 4.05, -cDepth - 3.4],
    [3.2, 4.05, -cDepth - 3.4],
    [-3.4, 3.95, -vTotalDepth + 3.4],
    [3.4, 3.95, -vTotalDepth + 3.4],
    [0, 4.15, -cDepth - 1.8],
    [0, 4.15, -vTotalDepth + 2.0],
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
  cipherCore.position.set(0, 0, -vTotalDepth + 1.45);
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

  const [cxW, czW] = toWorld(0, -vTotalDepth + 1.45);
  propColliders.push({ x: cxW, z: czW, radius: 1.2, minY: 0, maxY: 4.5 });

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

/** Theme 10: Organhaendler-Simulator — Schwarzmarkt operations and cryo-storage wing */
/** Theme 10: Organhaendler-Simulator — Oakbridge Kryo-Bunker, OP-Saal & Live-EKG-Terminal */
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
  const h = 4.65;
  const cx = placement.shellCenterRightOffset;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.organFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.015,
    roughness: 0.3,
    metalness: 0.58,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.organWall,
    bumpMap: textures.stoneBump,
    bumpScale: 0.018,
    roughness: 0.5,
    metalness: 0.38,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0b1017,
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
    placement.game.accentColor,
    extStoneMat,
    extTrimMat,
    cx
  );

  const stainless = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.18, metalness: 0.92 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.38, metalness: 0.82 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.28, metalness: 0.85 });
  const drapeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 });
  const cryoGlassMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x0891b2,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.2,
    transparent: true,
    opacity: 0.62,
  });
  const redLight = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.1,
    roughness: 0.22,
  });
  const cyanLight = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.9,
    roughness: 0.22,
  });
  const sterileLampMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });

  // Note: roomGroup has rotation.y = -placement.angle, so local -Z equals +forward in world coords.
  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Ceiling surgical LED light troffers
  for (const lz of [-3.4, -7.8, -12.0]) {
    const trofferFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 0.56), darkSteel);
    trofferFrame.position.set(cx, h - 0.04, lz);
    const trofferGlow = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.04, 0.38), sterileLampMat);
    trofferGlow.position.set(cx, h - 0.075, lz);
    roomGroup.add(trofferFrame, trofferGlow);
  }

  // Cryo-Vault Organ Banks along West/East walls (2 banks on each side, leaving center aisle clear)
  for (const side of [-1, 1]) {
    for (const bankZ of [-4.9, -11.2]) {
      const rack = new THREE.Group();
      rack.position.set(cx + side * 3.45, 0, bankZ);
      rack.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 3.28, 1.16), darkSteel);
      chassis.position.set(0, 1.64, 0);
      rack.add(chassis);

      for (let row = 0; row < 3; row++) {
        const yOff = 0.62 + row * 1.02;
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.84, 0.08), stainless);
        doorFrame.position.set(0, yOff, 0.58);
        const glassPane = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.54, 0.05), cryoGlassMat);
        glassPane.position.set(-0.08, yOff, 0.61);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.08), stainless);
        handle.position.set(0.6, yOff, 0.65);
        const statusLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.08, 0.04),
          row === 1 ? redLight : cyanLight
        );
        statusLed.position.set(0.56, yOff + 0.28, 0.62);
        rack.add(doorFrame, glassPane, handle, statusLed);
      }

      // External nitrogen cylinder & copper coolant pipe beside vault
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.45, 12), stainless);
      tank.position.set(0.98, 0.725, 0.12);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8), copperMat);
      pipe.position.set(0.98, 2.2, 0.12);
      rack.add(tank, pipe);

      roomGroup.add(rack);
      const [wx, wz] = toWorld(cx + side * 3.45, bankZ);
      propColliders.push({
        x: wx,
        z: wz,
        radius: 0.96,
        minY: placement.floorY,
        maxY: placement.floorY + 3.6,
      });
    }
  }

  // Live Animated ECG Vital Monitor & Oakbridge Terminal Desk (Left middle alcove)
  const ecgCanvas = document.createElement('canvas');
  ecgCanvas.width = 512;
  ecgCanvas.height = 256;
  const ecgCtx = ecgCanvas.getContext('2d');
  const ecgTexture = new THREE.CanvasTexture(ecgCanvas);
  ecgTexture.colorSpace = THREE.SRGBColorSpace;
  ecgTexture.needsUpdate = true;

  const drawEcgScreen = (phase: number) => {
    if (!ecgCtx) return;
    ecgCtx.fillStyle = '#06121a';
    ecgCtx.fillRect(0, 0, 512, 256);

    ecgCtx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
    ecgCtx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 32) {
      ecgCtx.beginPath();
      ecgCtx.moveTo(x, 0);
      ecgCtx.lineTo(x, 256);
      ecgCtx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ecgCtx.beginPath();
      ecgCtx.moveTo(0, y);
      ecgCtx.lineTo(512, y);
      ecgCtx.stroke();
    }

    ecgCtx.fillStyle = '#38bdf8';
    ecgCtx.font = '700 18px monospace';
    ecgCtx.fillText('OAKBRIDGE SCHWARZMARKT · KRYO -196°C', 18, 30);
    ecgCtx.fillStyle = '#f87171';
    ecgCtx.font = '700 22px monospace';
    ecgCtx.fillText('BPM 74   AB-   TRESOR AKTIV', 18, 234);

    // Animated green ECG waveform trace
    ecgCtx.strokeStyle = '#34d399';
    ecgCtx.lineWidth = 3;
    ecgCtx.beginPath();
    for (let px = 0; px <= 512; px += 4) {
      const cycle = ((px / 110 + phase * 0.75) % 1 + 1) % 1;
      let spike = 0;
      if (cycle > 0.36 && cycle < 0.4) spike = -10;
      else if (cycle >= 0.4 && cycle < 0.43) spike = 14;
      else if (cycle >= 0.43 && cycle < 0.47) spike = -62;
      else if (cycle >= 0.47 && cycle < 0.51) spike = 24;
      else if (cycle >= 0.58 && cycle < 0.68) spike = -12;
      const py = 132 + spike;
      if (px === 0) ecgCtx.moveTo(px, py);
      else ecgCtx.lineTo(px, py);
    }
    ecgCtx.stroke();
    ecgTexture.needsUpdate = true;
  };
  drawEcgScreen(0);

  const terminalGroup = new THREE.Group();
  terminalGroup.position.set(cx - 3.25, 0, -8.1);
  terminalGroup.rotation.y = Math.PI / 2;

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.85), stainless);
  deskTop.position.set(0, 0.92, 0);
  const deskBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.88, 0.72), darkSteel);
  deskBase.position.set(0, 0.44, 0);
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), darkSteel);
  monStand.position.set(0, 1.18, -0.18);
  const monBezel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 0.08), darkSteel);
  monBezel.position.set(0, 1.56, -0.14);
  const monScreenMat = new THREE.MeshStandardMaterial({
    map: ecgTexture,
    emissiveMap: ecgTexture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.92,
    roughness: 0.25,
  });
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.62), monScreenMat);
  monScreen.position.set(0, 1.56, -0.095);
  terminalGroup.add(deskTop, deskBase, monStand, monBezel, monScreen);
  roomGroup.add(terminalGroup);

  const [termX, termZ] = toWorld(cx - 3.25, -8.1);
  propColliders.push({
    x: termX,
    z: termZ,
    radius: 0.95,
    minY: placement.floorY,
    maxY: placement.floorY + 2.2,
  });

  // Oakbridge Insulated Bio-Transport Cooler Crates (Right middle alcove)
  const crateGroup = new THREE.Group();
  crateGroup.position.set(cx + 3.25, 0, -8.1);
  const lowerCrate = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.68, 1.45), stainless);
  lowerCrate.position.set(0, 0.34, 0);
  const upperCrate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 1.05), darkSteel);
  upperCrate.position.set(0.05, 0.93, 0);
  upperCrate.rotation.y = 0.22;
  const bioLatch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 1.1), redLight);
  bioLatch.position.set(0.05, 0.96, 0);
  bioLatch.rotation.y = 0.22;
  crateGroup.add(lowerCrate, upperCrate, bioLatch);
  roomGroup.add(crateGroup);

  const [crateX, crateZ] = toWorld(cx + 3.25, -8.1);
  propColliders.push({
    x: crateX,
    z: crateZ,
    radius: 0.9,
    minY: placement.floorY,
    maxY: placement.floorY + 1.6,
  });

  // Central Back Stainless Operating Table + Articulated 3-Pod OR Surgical Lamp
  const opGroup = new THREE.Group();
  opGroup.position.set(cx, 0, -12.3);
  const tablePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 0.88, 16), darkSteel);
  tablePedestal.position.y = 0.44;
  const tableSlab = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.14, 1.38), stainless);
  tableSlab.position.y = 0.95;
  const drape = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 1.24), drapeMat);
  drape.position.set(-0.2, 1.05, 0);
  const trayStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 8), stainless);
  trayStand.position.set(1.75, 0.55, 0.62);
  const trayTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.44), stainless);
  trayTop.position.set(1.75, 1.12, 0.62);
  const cryoVial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10), cyanLight);
  cryoVial.position.set(1.68, 1.25, 0.62);
  opGroup.add(tablePedestal, tableSlab, drape, trayStand, trayTop, cryoVial);
  roomGroup.add(opGroup);

  // Articulated ceiling OR lamp assembly
  const lampRig = new THREE.Group();
  lampRig.position.set(cx, h - 0.05, -12.3);
  const boomStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.15, 10), stainless);
  boomStem.position.y = -0.58;
  const armBar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.12), darkSteel);
  armBar.position.y = -1.16;
  lampRig.add(boomStem, armBar);
  for (const lx of [-0.65, 0, 0.65]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 14), stainless);
    pod.position.set(lx, -1.28, 0);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 14), sterileLampMat);
    lens.position.set(lx, -1.345, 0);
    lampRig.add(pod, lens);
  }
  roomGroup.add(lampRig);

  const [tableX, tableZ] = toWorld(cx, -12.3);
  propColliders.push({
    x: tableX,
    z: tableZ,
    radius: 1.65,
    minY: placement.floorY,
    maxY: placement.floorY + 2.4,
  });

  // Back wall rotating crimson security beacon
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(cx, 3.65, -d + 0.36);
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 24), redLight);
  const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 0.06), redLight);
  const beaconCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 12), redLight);
  beaconCore.rotation.x = Math.PI / 2;
  beaconGroup.add(beaconRing, beaconBar, beaconCore);
  roomGroup.add(beaconGroup);

  const roomGlow = new THREE.PointLight(0x7dd3fc, 1.25, 16, 1.6);
  roomGlow.position.set(cx, 3.25, -8.5);
  roomGroup.add(roomGlow);

  let lastEcgUpdate = -1;
  animators.push((elapsed) => {
    beaconGroup.rotation.z = elapsed * 1.45;
    redLight.emissiveIntensity = 1.6 + Math.sin(elapsed * 3.6) * 0.65;
    lampRig.rotation.y = Math.sin(elapsed * 0.45) * 0.14;
    if (elapsed - lastEcgUpdate > 0.06) {
      lastEcgUpdate = elapsed;
      drawEcgScreen(elapsed);
    }
  });
}

/** Theme 11: Silvester in Berlin — Winterliche Kiez-Straße, Tram M10, Spree-Brücke & Feuerwerk */
function decorateSilvesterBerlinRoom(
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

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.berlinStreetFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.022,
    roughness: 0.42,
    metalness: 0.16,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.berlinFacadeWall,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.68,
    metalness: 0.08,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: textures.berlinCanopySky,
    emissiveMap: textures.berlinCanopySky,
    emissive: new THREE.Color(0x3b82f6),
    emissiveIntensity: 0.42,
    roughness: 0.85,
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
    cx
  );

  const railMat = new THREE.MeshStandardMaterial({ color: 0xaab4c2, roughness: 0.24, metalness: 0.88 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.88 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 });
  const bvgYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.22,
  });
  const chassisDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
  const tramWinMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.05,
    roughness: 0.22,
  });
  const amberLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const copperWireMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.35, metalness: 0.85 });

  // Note: roomGroup has rotation.y = -placement.angle, so local -Z equals +forward in world coords.
  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // Tram rails & wooden sleepers along the West lane of the Kiez street
  const tramLaneX = cx - 2.35;
  for (const railOffset of [-0.66, 0.66]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, d - 2.0), railMat);
    rail.position.set(tramLaneX + railOffset, 0.045, -7.2);
    roomGroup.add(rail);
  }
  for (let sz = -1.6; sz >= -12.6; sz -= 0.75) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.03, 0.16), sleeperMat);
    tie.position.set(tramLaneX, 0.03, sz);
    roomGroup.add(tie);
  }

  // Overhead copper catenary wire running down the tramway
  const catenary = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, d - 2.2, 6), copperWireMat);
  catenary.rotation.x = Math.PI / 2;
  catenary.position.set(tramLaneX, 3.88, -7.5);
  roomGroup.add(catenary);

  // Granite sidewalks with snowbanks along East & West room margins
  for (const side of [-1, 1]) {
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, d - 1.4), graniteMat);
    sidewalk.position.set(cx + side * 4.1, 0.07, -7.4);
    const snowEdge = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, d - 1.8), snowMat);
    snowEdge.position.set(cx + side * 4.18, 0.16, -7.4);
    roomGroup.add(sidewalk, snowEdge);
  }

  // Multi-Part BVG Berliner Straßenbahn (Tram Car M10)
  const tram = new THREE.Group();
  tram.position.set(tramLaneX, 0, -9.8);

  const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.32, 4.6), chassisDarkMat);
  bogie.position.y = 0.24;
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.85, 5.2), bvgYellowMat);
  body.position.y = 1.32;
  const roofPod = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.22, 4.2), chassisDarkMat);
  roofPod.position.y = 2.34;
  const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 4.0), snowMat);
  snowRoof.position.y = 2.47;
  tram.add(bogie, body, roofPod, snowRoof);

  // Side illuminated passenger windows + BVG door trim
  for (const wz of [-1.7, -0.55, 0.6, 1.75]) {
    for (const wx of [-0.99, 0.99]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.84), tramWinMat);
      win.position.set(wx, 1.48, wz);
      tram.add(win);
    }
  }

  // Front cab windshield, M10 Kiez route display & warm twin headlights facing +lz toward doorway
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.82, 0.05), tramWinMat);
  windshield.position.set(0, 1.5, 2.61);
  const destCanvas = document.createElement('canvas');
  destCanvas.width = 256;
  destCanvas.height = 64;
  const dCtx = destCanvas.getContext('2d');
  if (dCtx) {
    dCtx.fillStyle = '#0f172a';
    dCtx.fillRect(0, 0, 256, 64);
    dCtx.fillStyle = '#facc15';
    dCtx.font = '800 28px sans-serif';
    dCtx.textAlign = 'center';
    dCtx.textBaseline = 'middle';
    dCtx.fillText('M10 WARSZAWA', 128, 32);
  }
  const destTex = new THREE.CanvasTexture(destCanvas);
  destTex.colorSpace = THREE.SRGBColorSpace;
  const destMat = new THREE.MeshStandardMaterial({
    map: destTex,
    emissiveMap: destTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.9,
  });
  const destBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.28), destMat);
  destBoard.position.set(0, 2.08, 2.62);
  tram.add(windshield, destBoard);

  for (const hx of [-0.62, 0.62]) {
    const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), amberLampMat);
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(hx, 0.68, 2.62);
    tram.add(headlight);
  }

  // Diamond Pantograph reaching overhead wire
  const pantoL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.45, 0.05), railMat);
  pantoL.position.set(0, 3.05, 0.45);
  pantoL.rotation.x = 0.45;
  const pantoR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.45, 0.05), railMat);
  pantoR.position.set(0, 3.05, -0.45);
  pantoR.rotation.x = -0.45;
  const pantoShoe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.12), copperWireMat);
  pantoShoe.position.set(0, 3.74, 0);
  tram.add(pantoL, pantoR, pantoShoe);
  roomGroup.add(tram);

  for (const colZ of [-8.4, -11.3]) {
    const [tx, tz] = toWorld(tramLaneX, colZ);
    propColliders.push({
      x: tx,
      z: tz,
      radius: 1.32,
      minY: placement.floorY,
      maxY: placement.floorY + 2.8,
    });
  }

  // Far-Back Spree Canal Basin & Arched Iron Footbridge
  const canalWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0c4a6e,
    emissive: 0x0369a1,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.45,
  });
  const canalWater = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.08, 2.1), canalWaterMat);
  canalWater.position.set(cx, 0.06, -13.95);
  const canalCurb = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.24, 0.28), graniteMat);
  canalCurb.position.set(cx, 0.12, -12.82);
  const bridgeArch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.09, 8, 22, Math.PI), chassisDarkMat);
  bridgeArch.position.set(cx, 0.14, -13.1);
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 1.15), sleeperMat);
  bridgeDeck.position.set(cx, 0.32, -13.6);
  roomGroup.add(canalWater, canalCurb, bridgeArch, bridgeDeck);

  const [canalX, canalZ] = toWorld(cx, -13.6);
  propColliders.push({
    x: canalX,
    z: canalZ,
    radius: 1.5,
    minY: placement.floorY,
    maxY: placement.floorY + 2.2,
  });

  // Berliner Silvester Pyro / Glühwein Stand (East Sidewalk)
  const standGroup = new THREE.Group();
  standGroup.position.set(cx + 3.1, 0, -10.4);
  standGroup.rotation.y = -Math.PI / 2;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.96, 1.05), sleeperMat);
  counter.position.y = 0.48;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.28), bvgYellowMat);
  canopy.position.set(0, 2.28, 0.06);
  canopy.rotation.x = 0.14;
  for (const px of [-0.98, 0.98]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), chassisDarkMat);
    post.position.set(px, 1.62, 0.42);
    standGroup.add(post);
  }
  // Stacked firework battery crates + golden champagne bottles
  const pyroMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0x9f1239,
    emissiveIntensity: 0.45,
    roughness: 0.38,
  });
  const pyroBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.42), pyroMat);
  pyroBox.position.set(-0.48, 1.14, 0.08);
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.2, metalness: 0.3 });
  for (const bx of [0.22, 0.44, 0.66]) {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 8), bottleMat);
    bottle.position.set(bx, 1.13, 0.12);
    standGroup.add(bottle);
  }
  standGroup.add(counter, canopy, pyroBox);
  roomGroup.add(standGroup);

  const [standX, standZ] = toWorld(cx + 3.1, -10.4);
  propColliders.push({
    x: standX,
    z: standZ,
    radius: 1.15,
    minY: placement.floorY,
    maxY: placement.floorY + 2.4,
  });

  // Cast-iron Berlin Kiez Streetlamps
  for (const lz of [-3.8, -11.6]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 2.95, 8), chassisDarkMat);
    pole.position.set(cx + 3.85, 1.475, lz);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), amberLampMat);
    globe.position.set(cx + 3.85, 3.04, lz);
    roomGroup.add(pole, globe);
  }

  const streetGlow = new THREE.PointLight(0xfbbf24, 1.35, 17, 1.6);
  streetGlow.position.set(cx + 1.2, 3.2, -8.5);
  roomGroup.add(streetGlow);

  // Pre-allocated Multi-Stage New Year's Fireworks Chrysanthemums
  const burstConfigs = [
    { x: cx - 1.1, y: 3.55, z: -13.2, color: 0xfacc15, phase: 0.0, radius: 1.15 },
    { x: cx + 1.9, y: 3.65, z: -12.3, color: 0xf43f5e, phase: 0.33, radius: 1.05 },
    { x: cx + 0.35, y: 3.78, z: -13.9, color: 0x38bdf8, phase: 0.66, radius: 1.22 },
  ];
  const burstGroups: Array<{
    group: THREE.Group;
    mat: THREE.MeshStandardMaterial;
    phase: number;
    maxRadius: number;
  }> = [];

  for (const cfg of burstConfigs) {
    const bGroup = new THREE.Group();
    bGroup.position.set(cfg.x, cfg.y, cfg.z);
    const sparkMat = new THREE.MeshStandardMaterial({
      color: cfg.color,
      emissive: cfg.color,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      transparent: true,
      opacity: 1,
    });
    const sparkGeo = new THREE.IcosahedronGeometry(0.075, 0);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const ring = i % 2 === 0 ? 1.0 : 0.62;
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.set(Math.cos(a) * ring, Math.sin(a) * ring, Math.sin(a * 2) * 0.24);
      bGroup.add(spark);
    }
    roomGroup.add(bGroup);
    burstGroups.push({ group: bGroup, mat: sparkMat, phase: cfg.phase, maxRadius: cfg.radius });
  }

  animators.push((elapsed) => {
    for (let i = 0; i < burstGroups.length; i++) {
      const b = burstGroups[i];
      const cycle = (elapsed * 0.38 + b.phase) % 1;
      const expand = Math.pow(cycle, 0.55);
      const scale = 0.2 + expand * b.maxRadius;
      b.group.scale.setScalar(scale);
      b.group.rotation.z = elapsed * (0.16 + i * 0.04);
      const fade = cycle < 0.15 ? cycle / 0.15 : Math.max(0, 1 - (cycle - 0.15) / 0.85);
      b.mat.opacity = fade;
      b.mat.emissiveIntensity = 0.8 + fade * 1.9;
    }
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

/** Theme 9: Trash Cash Casino — Gritty Back-Alley Street Gambling Courtyard */
function decorateTrashCashRoom(
  roomGroup: THREE.Group,
  placement: RoomPlacement,
  textures: TextureLibrary,
  propColliders: CircleCollider[],
  animators: Array<(elapsed: number) => void>,
  extStoneMat: THREE.Material,
  extTrimMat: THREE.Material
) {
  const cDepth = placement.corridorDepth ?? 16.0;
  const cHalfW = placement.corridorHalfWidth ?? 0.86;
  const cWidth = cHalfW * 2;
  const cHeight = 4.44; // Keeps exterior trim cleanly below y = 4.68 upper passage slab

  const vWidth = placement.roomWidth;
  const vTotalDepth = placement.roomDepth;
  const vDepth = vTotalDepth - cDepth;
  const vHeight = 4.68;

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.casinoFloor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.02,
    roughness: 0.42,
    metalness: 0.18,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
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

  // 1. Back-Alley Entry Corridor (lz: -0.29 .. -cDepth, cleanly clear of Pathogenesis & GaslightTogether)
  const cFloorLen = cDepth + 0.18;
  const cFloor = new THREE.Mesh(new THREE.PlaneGeometry(cWidth + 0.08, cFloorLen), floorMat);
  cFloor.rotation.x = -Math.PI / 2;
  cFloor.position.set(0, 0.024, 0.18 - cFloorLen / 2);
  cFloor.receiveShadow = true;

  const cWallLen = cDepth - 0.45;
  const cWallMidZ = -(0.29 + (cDepth - 0.16)) / 2;
  const cCeiling = new THREE.Mesh(new THREE.PlaneGeometry(cWidth - 0.02, cWallLen), ceilingMat);
  cCeiling.rotation.x = Math.PI / 2;
  cCeiling.position.set(0, cHeight, cWallMidZ);
  roomGroup.add(cFloor, cCeiling);

  // 0.10m side walls sit cleanly inside the 1.94m alley gap without touching adjacent stone cladding
  const cWallGeo = new THREE.BoxGeometry(0.1, cHeight, cWallLen);
  const cLeft = new THREE.Mesh(cWallGeo, wallMat);
  cLeft.position.set(-cHalfW - 0.05, cHeight / 2, cWallMidZ);
  const cRight = new THREE.Mesh(cWallGeo, wallMat);
  cRight.position.set(cHalfW + 0.05, cHeight / 2, cWallMidZ);
  roomGroup.add(cLeft, cRight);

  // Exterior Neo-Renaissance roof cap along back-alley tunnel (cleanly below y = 4.68 and clear of neighbors)
  const cExtRoof = new THREE.Mesh(new THREE.BoxGeometry(cWidth + 0.18, 0.16, cWallLen - 0.08), extTrimMat);
  cExtRoof.position.set(0, cHeight + 0.1, cWallMidZ);
  roomGroup.add(cExtRoof);

  // Header above doorway inside alley corridor
  const headerH = cHeight - 3.37;
  if (headerH > 0.05) {
    const header = new THREE.Mesh(new THREE.BoxGeometry(cWidth - 0.02, headerH, 0.2), wallMat);
    header.position.set(0, 3.36 + headerH / 2, -0.42);
    roomGroup.add(header);
  }

  // Overhead Pipe Conduit Arches & Neon Alley Guide Strips
  const pipeBars: THREE.Mesh[] = [];
  for (let lz = -2.2; lz >= -cDepth + 1.4; lz -= 3.1) {
    const pipeTop = new THREE.Mesh(new THREE.BoxGeometry(cWidth - 0.04, 0.14, 0.2), rustySteelMat);
    pipeTop.position.set(0, cHeight - 0.09, lz);
    const pipeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, cHeight - 0.26, 0.16), rustySteelMat);
    pipeL.position.set(-cHalfW + 0.05, 0.06 + (cHeight - 0.26) / 2, lz);
    const pipeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, cHeight - 0.26, 0.16), rustySteelMat);
    pipeR.position.set(cHalfW - 0.05, 0.06 + (cHeight - 0.26) / 2, lz);

    const tube = new THREE.Mesh(
      new THREE.BoxGeometry(cWidth - 0.24, 0.05, 0.08),
      Math.round(Math.abs(lz)) % 2 === 0 ? neonGoldMat : neonPinkMat
    );
    tube.position.set(0, cHeight - 0.19, lz);
    pipeBars.push(tube);

    const floorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.016, 0.12), neonGoldMat);
    floorStripe.position.set(0, 0.036, lz);
    roomGroup.add(pipeTop, pipeL, pipeR, tube, floorStripe);
  }

  // 2. Main Street Gambling Courtyard Shell (lz: -cDepth .. -vTotalDepth)
  const vCenterZ = -cDepth - vDepth / 2;
  const vFloor = new THREE.Mesh(new THREE.PlaneGeometry(vWidth - 0.12, vDepth - 0.02), floorMat);
  vFloor.rotation.x = -Math.PI / 2;
  vFloor.position.set(0, 0.024, vCenterZ - 0.01);
  vFloor.receiveShadow = true;
  const vCeiling = new THREE.Mesh(new THREE.PlaneGeometry(vWidth - 0.16, vDepth - 0.28), ceilingMat);
  vCeiling.rotation.x = Math.PI / 2;
  vCeiling.position.set(0, vHeight, vCenterZ);
  roomGroup.add(vFloor, vCeiling);

  const vSideLen = vDepth - 0.34;
  const vSideGeo = new THREE.BoxGeometry(0.32, vHeight, vSideLen);
  const vLeft = new THREE.Mesh(vSideGeo, wallMat);
  vLeft.position.set(-vWidth / 2, vHeight / 2, vCenterZ);
  const vRight = new THREE.Mesh(vSideGeo, wallMat);
  vRight.position.set(vWidth / 2, vHeight / 2, vCenterZ);
  const vBack = new THREE.Mesh(new THREE.BoxGeometry(vWidth + 0.32, vHeight, 0.34), wallMat);
  vBack.position.set(0, vHeight / 2, -vTotalDepth);
  roomGroup.add(vLeft, vRight, vBack);

  // Front return walls meeting alley corridor cleanly at lz = -cDepth
  const wingW = (vWidth - cWidth) / 2;
  const frontL = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.16, vHeight, 0.3), wallMat);
  frontL.position.set(-cHalfW - (wingW + 0.16) / 2, vHeight / 2, -cDepth);
  const frontR = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.16, vHeight, 0.3), wallMat);
  frontR.position.set(cHalfW + (wingW + 0.16) / 2, vHeight / 2, -cDepth);
  const hallHeaderH = vHeight - cHeight;
  if (hallHeaderH > 0.06) {
    const hallHeader = new THREE.Mesh(
      new THREE.BoxGeometry(cWidth - 0.02, hallHeaderH, 0.3),
      wallMat
    );
    hallHeader.position.set(0, cHeight + hallHeaderH / 2, -cDepth);
    roomGroup.add(hallHeader);
  }
  roomGroup.add(frontL, frontR);

  // Exterior Neo-Renaissance Cladding on Pavilion
  const extPavH = vHeight + 0.12;
  const extSide = new THREE.BoxGeometry(0.18, extPavH, vDepth + 0.24);
  const extL = new THREE.Mesh(extSide, extStoneMat);
  extL.position.set(-vWidth / 2 - 0.25, extPavH / 2, vCenterZ - 0.04);
  const extR = new THREE.Mesh(extSide, extStoneMat);
  extR.position.set(vWidth / 2 + 0.25, extPavH / 2, vCenterZ - 0.04);
  const extBack = new THREE.Mesh(new THREE.BoxGeometry(vWidth + 0.68, extPavH, 0.2), extStoneMat);
  extBack.position.set(0, extPavH / 2, -vTotalDepth - 0.27);
  const extWingSpan = wingW + 0.12;
  const extFrontL = new THREE.Mesh(new THREE.BoxGeometry(extWingSpan, extPavH, 0.18), extStoneMat);
  extFrontL.position.set(-cHalfW - 0.2 - extWingSpan / 2, extPavH / 2, -cDepth + 0.25);
  const extFrontR = new THREE.Mesh(new THREE.BoxGeometry(extWingSpan, extPavH, 0.18), extStoneMat);
  extFrontR.position.set(cHalfW + 0.2 + extWingSpan / 2, extPavH / 2, -cDepth + 0.25);
  const extRoof = new THREE.Mesh(new THREE.BoxGeometry(vWidth + 0.74, 0.2, vDepth + 0.42), extTrimMat);
  extRoof.position.set(0, extPavH + 0.1, vCenterZ - 0.05);
  roomGroup.add(extL, extR, extBack, extFrontL, extFrontR, extRoof);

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
  marqueeSign.position.set(0, 3.2, -vTotalDepth + 0.28);
  roomGroup.add(marqueeSign);

  // Warm Festoon String Lights Overhead
  for (const zLine of [-cDepth - 3.0, -cDepth - 6.6, -cDepth - 10.2]) {
    const wire = new THREE.Mesh(new THREE.BoxGeometry(vWidth - 0.6, 0.03, 0.03), rustySteelMat);
    wire.position.set(0, 4.18, zLine);
    roomGroup.add(wire);
    for (let b = -3; b <= 3; b++) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 6),
        b % 2 === 0 ? neonGoldMat : neonPinkMat
      );
      bulb.position.set(b * 1.35, 4.02 + Math.abs(b) * 0.025, zLine);
      roomGroup.add(bulb);
    }
  }

  const toWorld = (lx: number, lz: number): [number, number] => [
    placement.doorX + placement.rightX * lx - placement.forwardX * lz,
    placement.doorZ + placement.rightZ * lx - placement.forwardZ * lz,
  ];

  // 4 Street Craps & Alley Poker Tables on Oil Drums / Cable Spools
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
    [-3.35, -cDepth - 3.1, 0.18],
    [3.35, -cDepth - 3.1, -0.18],
    [-3.35, -vTotalDepth + 3.2, -0.22],
    [3.35, -vTotalDepth + 3.2, 0.22],
  ];

  tableSpots.forEach(([tx, tz, yaw], idx) => {
    const tbl = new THREE.Group();
    tbl.position.set(tx, 0, tz);
    tbl.rotation.y = yaw;

    // Two weathered steel drums supporting a wooden street table board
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

    // Pair of giant street dice + poker chip stacks + stacked green cash bricks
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
    propColliders.push({ x: wx, z: wz, radius: 1.08, minY: 0, maxY: 2.2 });
  });

  // 4 Glowing Trash Barrel Fire Braziers along the Alley Side Walls
  const fireEmberMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xf97316,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const flamePlumes: THREE.Mesh[] = [];
  const barrelSpots: Array<[number, number]> = [
    [-4.35, vCenterZ - 1.4],
    [4.35, vCenterZ - 1.4],
    [-4.35, vCenterZ + 1.5],
    [4.35, vCenterZ + 1.5],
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
    propColliders.push({ x: wx, z: wz, radius: 0.65, minY: 0, maxY: 2.0 });
  });

  // Stacked Street Cash Crates & Trash Bags by the Back Wall Corners
  for (const side of [-1, 1]) {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.75), woodCrateMat);
    c1.position.set(side * 4.1, 0.36, -vTotalDepth + 0.9);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.62), woodCrateMat);
    c2.position.set(side * 4.12, 0.99, -vTotalDepth + 0.9);
    c2.rotation.y = side * 0.22;
    roomGroup.add(c1, c2);
    const [wx, wz] = toWorld(side * 4.1, -vTotalDepth + 0.9);
    propColliders.push({ x: wx, z: wz, radius: 0.78, minY: 0, maxY: 2.0 });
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
    } else if (placement.game.theme === 'silvester_berlin') {
      decorateSilvesterBerlinRoom(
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
            : active.game.accentColor;
        dynamicRoomLight.color.set(themeColor);
        dynamicRoomLight.position.set(active.teleporterX, active.floorY + 4.2, active.teleporterZ);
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
