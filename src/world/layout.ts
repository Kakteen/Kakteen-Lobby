import * as THREE from 'three';
import type { GameEntry } from '../config/games';

export interface WallSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  radius: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface RoomPlacement {
  game: GameEntry;
  bayIndex: number;
  /** Angle around Y axis (0 = straight North / -Z, positive = clockwise toward +X). */
  angle: number;
  /** Outward unit vector from courtyard center through the doorway. */
  forwardX: number;
  forwardZ: number;
  /** Rightward unit vector perpendicular to outward direction. */
  rightX: number;
  rightZ: number;
  /** World-space position of the doorway threshold center on the courtyard perimeter. */
  doorX: number;
  doorZ: number;
  /** World-space position of the room center and teleporter pad. */
  teleporterX: number;
  teleporterZ: number;
  /** World-space position just inside the courtyard facing the doorway (for quick-warp). */
  approachX: number;
  approachZ: number;
  /** Dimensions of the room wing. */
  roomWidth: number;
  roomDepth: number;
}

export interface ParkourPlacement {
  bayIndex: number;
  angle: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  doorX: number;
  doorZ: number;
  /** Start respawn point inside the parkour launch deck. */
  startX: number;
  startZ: number;
  /** Courtyard approach point facing the parkour archway (for quick-warp). */
  approachX: number;
  approachZ: number;
}

export interface CourtyardBay {
  bayIndex: number;
  angle: number;
  centerX: number;
  centerZ: number;
  rightX: number;
  rightZ: number;
  forwardX: number;
  forwardZ: number;
  room: RoomPlacement | null;
  isParkour: boolean;
}

export interface WorldLayout {
  sides: number;
  sideWidth: number;
  apothem: number;
  circumradius: number;
  doorOpeningWidth: number;
  roomWidth: number;
  roomDepth: number;
  spawnPosition: THREE.Vector3;
  spawnYaw: number;
  bays: CourtyardBay[];
  rooms: RoomPlacement[];
  parkour: ParkourPlacement;
  walls: WallSegment[];
  pillars: CircleCollider[];
}

const SIDE_WIDTH = 12.0;
const DOOR_OPENING_WIDTH = 3.6;
const ROOM_WIDTH = 10.6;
const ROOM_DEPTH = 15.2;
const TELEPORTER_LOCAL_Z = 7.8;

/**
 * Computes a regular polygonal twilight courtyard with `sides >= 8` so that
 * game rooms cluster across the North horizon while the South bay (back of lobby)
 * always hosts the competitive Jump & Run Gauntlet.
 */
export function buildWorldLayout(games: GameEntry[]): WorldLayout {
  const count = Math.max(games.length, 1);
  const sides = count <= 5 ? 8 : Math.max(8, count + 3);
  const parkourBayIndex = Math.floor(sides / 2);

  const halfSide = SIDE_WIDTH / 2;
  const apothem = halfSide / Math.tan(Math.PI / sides);
  const circumradius = halfSide / Math.sin(Math.PI / sides);

  // Assign bays symmetrically around North (0), skipping the reserved South parkour bay
  const bayIndicesForGames: number[] = [];
  const offsets: number[] = [0];
  for (let step = 1; offsets.length < count + 2; step++) {
    offsets.unshift(-step);
    offsets.push(step);
  }
  for (const offset of offsets) {
    const idx = ((offset % sides) + sides) % sides;
    if (idx !== parkourBayIndex && !bayIndicesForGames.includes(idx)) {
      bayIndicesForGames.push(idx);
    }
    if (bayIndicesForGames.length >= count) break;
  }

  const gameByBay = new Map<number, GameEntry>();
  games.forEach((game, idx) => {
    const bayIdx = bayIndicesForGames[idx];
    if (bayIdx !== undefined) {
      gameByBay.set(bayIdx, game);
    }
  });

  const bays: CourtyardBay[] = [];
  const rooms: RoomPlacement[] = [];
  const walls: WallSegment[] = [];
  const pillars: CircleCollider[] = [];

  // Central courtyard fountain / sundial collider
  pillars.push({ x: 0, z: 0, radius: 2.35 });

  let parkourPlacement: ParkourPlacement | null = null;

  for (let i = 0; i < sides; i++) {
    const angle = (i * Math.PI * 2) / sides;
    const forwardX = Math.sin(angle);
    const forwardZ = -Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = Math.sin(angle);

    const centerX = forwardX * apothem;
    const centerZ = forwardZ * apothem;

    const toWorld = (lx: number, lz: number): [number, number] => [
      centerX + rightX * lx + forwardX * lz,
      centerZ + rightZ * lx + forwardZ * lz,
    ];

    const game = gameByBay.get(i) ?? null;
    const isParkour = i === parkourBayIndex;
    let roomPlacement: RoomPlacement | null = null;

    // Corner pergola column collider at the left vertex of every bay
    const [cornerX, cornerZ] = toWorld(-halfSide, 0);
    pillars.push({ x: cornerX, z: cornerZ, radius: 0.45 });

    if (game) {
      const halfDoor = DOOR_OPENING_WIDTH / 2;
      const halfRoom = ROOM_WIDTH / 2;

      const [l1x, l1z] = toWorld(-halfSide, 0);
      const [l2x, l2z] = toWorld(-halfDoor, 0);
      walls.push({ ax: l1x, az: l1z, bx: l2x, bz: l2z, radius: 0.35 });

      const [r1x, r1z] = toWorld(halfDoor, 0);
      const [r2x, r2z] = toWorld(halfSide, 0);
      walls.push({ ax: r1x, az: r1z, bx: r2x, bz: r2z, radius: 0.35 });

      const [rl1x, rl1z] = toWorld(-halfRoom, 0.25);
      const [rl2x, rl2z] = toWorld(-halfRoom, ROOM_DEPTH);
      walls.push({ ax: rl1x, az: rl1z, bx: rl2x, bz: rl2z, radius: 0.35 });

      const [rr1x, rr1z] = toWorld(halfRoom, 0.25);
      const [rr2x, rr2z] = toWorld(halfRoom, ROOM_DEPTH);
      walls.push({ ax: rr1x, az: rr1z, bx: rr2x, bz: rr2z, radius: 0.35 });

      walls.push({ ax: rl2x, az: rl2z, bx: rr2x, bz: rr2z, radius: 0.35 });

      const [teleporterX, teleporterZ] = toWorld(0, TELEPORTER_LOCAL_Z);
      const [approachX, approachZ] = toWorld(0, -3.4);

      roomPlacement = {
        game,
        bayIndex: i,
        angle,
        forwardX,
        forwardZ,
        rightX,
        rightZ,
        doorX: centerX,
        doorZ: centerZ,
        teleporterX,
        teleporterZ,
        approachX,
        approachZ,
        roomWidth: ROOM_WIDTH,
        roomDepth: ROOM_DEPTH,
      };
      rooms.push(roomPlacement);
    } else if (isParkour) {
      const halfDoor = DOOR_OPENING_WIDTH / 2;

      // Left and right doorway wall segments into the Gauntlet
      const [l1x, l1z] = toWorld(-halfSide, 0);
      const [l2x, l2z] = toWorld(-halfDoor, 0);
      walls.push({ ax: l1x, az: l1z, bx: l2x, bz: l2z, radius: 0.35 });

      const [r1x, r1z] = toWorld(halfDoor, 0);
      const [r2x, r2z] = toWorld(halfSide, 0);
      walls.push({ ax: r1x, az: r1z, bx: r2x, bz: r2z, radius: 0.35 });

      // Side vestibule guard walls for the launch deck (0..4.5m outward)
      const [vl1x, vl1z] = toWorld(-3.2, 0.25);
      const [vl2x, vl2z] = toWorld(-3.2, 4.5);
      walls.push({ ax: vl1x, az: vl1z, bx: vl2x, bz: vl2z, radius: 0.3 });

      const [vr1x, vr1z] = toWorld(3.2, 0.25);
      const [vr2x, vr2z] = toWorld(3.2, 4.5);
      walls.push({ ax: vr1x, az: vr1z, bx: vr2x, bz: vr2z, radius: 0.3 });

      const [startX, startZ] = toWorld(0, 1.8);
      const [approachX, approachZ] = toWorld(0, -3.6);

      parkourPlacement = {
        bayIndex: i,
        angle,
        forwardX,
        forwardZ,
        rightX,
        rightZ,
        doorX: centerX,
        doorZ: centerZ,
        startX,
        startZ,
        approachX,
        approachZ,
      };
    } else {
      const [w1x, w1z] = toWorld(-halfSide, 0);
      const [w2x, w2z] = toWorld(halfSide, 0);
      walls.push({ ax: w1x, az: w1z, bx: w2x, bz: w2z, radius: 0.35 });
    }

    bays.push({
      bayIndex: i,
      angle,
      centerX,
      centerZ,
      rightX,
      rightZ,
      forwardX,
      forwardZ,
      room: roomPlacement,
      isParkour,
    });
  }

  if (!parkourPlacement) {
    throw new Error('Failed to allocate parkour bay');
  }

  return {
    sides,
    sideWidth: SIDE_WIDTH,
    apothem,
    circumradius,
    doorOpeningWidth: DOOR_OPENING_WIDTH,
    roomWidth: ROOM_WIDTH,
    roomDepth: ROOM_DEPTH,
    spawnPosition: new THREE.Vector3(0, 1.72, Math.min(7.5, apothem * 0.52)),
    spawnYaw: 0,
    bays,
    rooms,
    parkour: parkourPlacement,
    walls,
    pillars,
  };
}
