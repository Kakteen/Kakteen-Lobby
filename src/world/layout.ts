import * as THREE from 'three';
import type { GameEntry } from '../config/games';

export interface WallSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  radius: number;
  /** Optional vertical band [minY..maxY] in which this wall blocks player movement. */
  minY?: number;
  maxY?: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  minY?: number;
  maxY?: number;
}

export type AtriumSurfaceKind = 'flat' | 'radial_stairs' | 'ramp_z' | 'ramp_x';

export interface AtriumWalkableSurface {
  id: string;
  kind: AtriumSurfaceKind;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Base elevation (used for 'flat', or start elevation for ramps). */
  yStart: number;
  /** End elevation (used for ramps). */
  yEnd: number;
  /** Optional circle constraint for the curved stair foot. */
  centerX?: number;
  centerZ?: number;
  maxRadius?: number;
  minRadius?: number;
}

export interface RoomPlacement {
  game: GameEntry;
  bayIndex: number;
  /** Direction vector angle around Y (0 = -Z, +PI/2 = +X, -PI/2 = -X). */
  angle: number;
  /** Outward unit vector from atrium into the room. */
  forwardX: number;
  forwardZ: number;
  /** Rightward unit vector perpendicular to outward direction. */
  rightX: number;
  rightZ: number;
  /** World-space position of the doorway threshold center on the outer arcade wall. */
  doorX: number;
  doorZ: number;
  /** World-space position of the room center and teleporter pad. */
  teleporterX: number;
  teleporterZ: number;
  /** Approach point inside the atrium arcade aisle facing the doorway (for quick-warp). */
  approachX: number;
  approachZ: number;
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
  startX: number;
  startZ: number;
  approachX: number;
  approachZ: number;
}

export interface ArcadeBaySlot {
  side: 'west' | 'east';
  slotIndex: number;
  zCenter: number;
  outerX: number;
  pierX: number;
  room: RoomPlacement | null;
}

export interface WorldLayout {
  hallHalfWidth: number;
  aisleOuterHalfWidth: number;
  hallHalfLength: number;
  baySpacing: number;
  bayZCenters: number[];
  upperGalleryY: number;
  midLandingY: number;
  doorOpeningWidth: number;
  roomWidth: number;
  roomDepth: number;
  spawnPosition: THREE.Vector3;
  spawnYaw: number;
  arcadeBays: ArcadeBaySlot[];
  rooms: RoomPlacement[];
  parkour: ParkourPlacement;
  walkableSurfaces: AtriumWalkableSurface[];
  walls: WallSegment[];
  pillars: CircleCollider[];
}

export const HALL_HALF_WIDTH = 11.2;
export const AISLE_OUTER_HALF_WIDTH = 14.2;
export const HALL_HALF_LENGTH = 15.5;
export const BAY_SPACING = 6.2;
export const BAY_Z_CENTERS = [-12.4, -6.2, 0.0, 6.2, 12.4];
export const UPPER_GALLERY_Y = 5.0;
export const MID_LANDING_Y = 3.25;

const DOOR_OPENING_WIDTH = 3.6;
const ROOM_WIDTH = 10.6;
const ROOM_DEPTH = 15.2;
const TELEPORTER_LOCAL_Z = 7.8;

/**
 * Computes the rectangular neo-Renaissance Lobby Atrium floorplan matching the Vienna
 * Palace of Justice hall: ground floor mosaic plaza, 5-bay West & East arcades hosting
 * the themed game wings, walkable central marble staircase & split upper gallery colonnades,
 * and the South archway leading to the Skyline Gauntlet Jump & Run.
 */
export function buildWorldLayout(games: GameEntry[]): WorldLayout {
  const walls: WallSegment[] = [];
  const pillars: CircleCollider[] = [];
  const rooms: RoomPlacement[] = [];
  const arcadeBays: ArcadeBaySlot[] = [];

  // Assign up to 4 primary games cleanly to West/East bays at z = -6.2 and z = +6.2
  // (leaving 1.8m clearance between adjacent 10.6m-wide rooms). Extra custom entries
  // fall back to outer slots if ever appended.
  const preferredSlots: Array<{ side: 'west' | 'east'; slotIndex: number }> = [
    { side: 'west', slotIndex: 1 }, // z = -6.2
    { side: 'east', slotIndex: 1 }, // z = -6.2
    { side: 'west', slotIndex: 3 }, // z = +6.2
    { side: 'east', slotIndex: 3 }, // z = +6.2
    { side: 'west', slotIndex: 2 }, // z = 0.0
    { side: 'east', slotIndex: 2 }, // z = 0.0
  ];

  const slotMap = new Map<string, GameEntry>();
  games.forEach((game, idx) => {
    const slot = preferredSlots[idx];
    if (slot) {
      slotMap.set(`${slot.side}:${slot.slotIndex}`, game);
    }
  });

  // 1. West & East Ground-Floor Arcade Piers + Outer Gallery Walls (Ground + Upper)
  const pierZPositions = [-15.5, -9.3, -3.1, 3.1, 9.3, 15.5];
  for (const pz of pierZPositions) {
    // Ground-floor banded limestone piers
    pillars.push({ x: -HALL_HALF_WIDTH, z: pz, radius: 0.65, minY: 0, maxY: 4.8 });
    pillars.push({ x: HALL_HALF_WIDTH, z: pz, radius: 0.65, minY: 0, maxY: 4.8 });
    // Upper-gallery marble columns sitting above piers (skip corner piers that sit on solid wall edges)
    if (Math.abs(pz) < 15.0) {
      pillars.push({ x: -HALL_HALF_WIDTH, z: pz, radius: 0.42, minY: 4.4, maxY: 11.2 });
      pillars.push({ x: HALL_HALF_WIDTH, z: pz, radius: 0.42, minY: 4.4, maxY: 11.2 });
    }
  }

  for (const side of ['west', 'east'] as const) {
    const isWest = side === 'west';
    const outerX = isWest ? -AISLE_OUTER_HALF_WIDTH : AISLE_OUTER_HALF_WIDTH;
    const pierX = isWest ? -HALL_HALF_WIDTH : HALL_HALF_WIDTH;
    // Looking outward from hall into room:
    // West: forward = (-1, 0), angle = -PI/2; right = (0, -1)
    // East: forward = (+1, 0), angle = +PI/2; right = (0, +1)
    const angle = isWest ? -Math.PI / 2 : Math.PI / 2;
    const forwardX = Math.sin(angle);
    const forwardZ = -Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = Math.sin(angle);

    // Solid outer wall on Upper Gallery level (y >= 4.4)
    walls.push({
      ax: outerX,
      az: -HALL_HALF_LENGTH,
      bx: outerX,
      bz: HALL_HALF_LENGTH,
      radius: 0.35,
      minY: 4.4,
    });

    BAY_Z_CENTERS.forEach((zCenter, slotIndex) => {
      const game = slotMap.get(`${side}:${slotIndex}`) ?? null;
      const zMin = zCenter - BAY_SPACING / 2;
      const zMax = zCenter + BAY_SPACING / 2;
      let roomPlacement: RoomPlacement | null = null;

      if (game) {
        const halfDoor = DOOR_OPENING_WIDTH / 2;
        const halfRoom = ROOM_WIDTH / 2;

        // Ground-floor doorway facade segments along outer gallery wall
        walls.push({
          ax: outerX,
          az: zMin,
          bx: outerX,
          bz: zCenter - halfDoor,
          radius: 0.32,
          maxY: 4.3,
        });
        walls.push({
          ax: outerX,
          az: zCenter + halfDoor,
          bx: outerX,
          bz: zMax,
          radius: 0.32,
          maxY: 4.3,
        });

        const toWorld = (lx: number, lz: number): [number, number] => [
          outerX + rightX * lx + forwardX * lz,
          zCenter + rightZ * lx + forwardZ * lz,
        ];

        // Room shell colliders extending outward
        const [rl1x, rl1z] = toWorld(-halfRoom, 0.25);
        const [rl2x, rl2z] = toWorld(-halfRoom, ROOM_DEPTH);
        walls.push({ ax: rl1x, az: rl1z, bx: rl2x, bz: rl2z, radius: 0.35, maxY: 5.5 });

        const [rr1x, rr1z] = toWorld(halfRoom, 0.25);
        const [rr2x, rr2z] = toWorld(halfRoom, ROOM_DEPTH);
        walls.push({ ax: rr1x, az: rr1z, bx: rr2x, bz: rr2z, radius: 0.35, maxY: 5.5 });

        walls.push({ ax: rl2x, az: rl2z, bx: rr2x, bz: rr2z, radius: 0.35, maxY: 5.5 });

        const [teleporterX, teleporterZ] = toWorld(0, TELEPORTER_LOCAL_Z);
        const [approachX, approachZ] = toWorld(0, -4.4);

        roomPlacement = {
          game,
          bayIndex: rooms.length,
          angle,
          forwardX,
          forwardZ,
          rightX,
          rightZ,
          doorX: outerX,
          doorZ: zCenter,
          teleporterX,
          teleporterZ,
          approachX,
          approachZ,
          roomWidth: ROOM_WIDTH,
          roomDepth: ROOM_DEPTH,
        };
        rooms.push(roomPlacement);
      } else {
        // Solid ground-floor outer gallery bay wall
        walls.push({
          ax: outerX,
          az: zMin,
          bx: outerX,
          bz: zMax,
          radius: 0.35,
          maxY: 4.3,
        });
      }

      arcadeBays.push({
        side,
        slotIndex,
        zCenter,
        outerX,
        pierX,
        room: roomPlacement,
      });
    });
  }

  // 2. North Wall (Upper Terrace Back Wall + Statue Pedestal + Ground Under-Stair Wall)
  // Upper North wall behind Justice statue & terrace
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: -HALL_HALF_LENGTH,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: -HALL_HALF_LENGTH,
    radius: 0.4,
  });

  // Ground-floor North enclosure under the terrace (allowing shallow 1.8m twin arched vestibules at x = ±6.2)
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: -11.4,
    bx: -8.0,
    bz: -11.4,
    radius: 0.35,
    maxY: 4.3,
  });
  walls.push({
    ax: -4.4,
    az: -11.4,
    bx: 4.4,
    bz: -11.4,
    radius: 0.35,
    maxY: 4.3,
  });
  walls.push({
    ax: 8.0,
    az: -11.4,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: -11.4,
    radius: 0.35,
    maxY: 4.3,
  });
  // Twin alcove back & side walls (x = ±6.2, depth to z = -13.4)
  for (const sx of [-6.2, 6.2]) {
    walls.push({ ax: sx - 1.8, az: -11.4, bx: sx - 1.8, bz: -13.4, radius: 0.28, maxY: 4.3 });
    walls.push({ ax: sx + 1.8, az: -11.4, bx: sx + 1.8, bz: -13.4, radius: 0.28, maxY: 4.3 });
    walls.push({ ax: sx - 1.8, az: -13.4, bx: sx + 1.8, bz: -13.4, radius: 0.3, maxY: 4.3 });
  }

  // Seated Justice Statue & Corinthian Niche Pedestal Collider (Upper Terrace y = 5.0)
  pillars.push({ x: 0, z: -13.8, radius: 1.75, minY: 4.3 });
  pillars.push({ x: -2.4, z: -13.2, radius: 0.45, minY: 4.3 });
  pillars.push({ x: 2.4, z: -13.2, radius: 0.45, minY: 4.3 });

  // 3. Central Staircase & Split Upper Flights Balustrade Colliders
  // Ground-floor masonry block under mid-landing & wing stairs (blocks walking through solid stairs from floor)
  walls.push({ ax: -2.35, az: 0.1, bx: -2.35, bz: -7.2, radius: 0.25, minY: 0, maxY: 2.8 });
  walls.push({ ax: 2.35, az: 0.1, bx: 2.35, bz: -7.2, radius: 0.25, minY: 0, maxY: 2.8 });
  walls.push({ ax: -8.6, az: -7.2, bx: -2.35, bz: -7.2, radius: 0.25, minY: 0, maxY: 3.1 });
  walls.push({ ax: 2.35, az: -7.2, bx: 8.6, bz: -7.2, radius: 0.25, minY: 0, maxY: 3.1 });

  // Staircase handrails (keep climbing players safely inside treads without clipping sides)
  walls.push({ ax: -2.38, az: 0.1, bx: -2.38, bz: -7.25, radius: 0.22, minY: 0.4, maxY: 4.3 });
  walls.push({ ax: 2.38, az: 0.1, bx: 2.38, bz: -7.25, radius: 0.22, minY: 0.4, maxY: 4.3 });
  // Mid-landing front & rear walls/railings
  walls.push({ ax: -8.6, az: -7.25, bx: -2.38, bz: -7.25, radius: 0.22, minY: 2.9, maxY: 6.1 });
  walls.push({ ax: 2.38, az: -7.25, bx: 8.6, bz: -7.25, radius: 0.22, minY: 2.9, maxY: 6.1 });
  walls.push({ ax: -8.6, az: -9.85, bx: 8.6, bz: -9.85, radius: 0.24, minY: 2.9, maxY: 6.1 });

  // Newel globe lamp pedestals at bottom (z = 0.0) & mid-landing (z = -7.2)
  pillars.push({ x: -2.42, z: 0.05, radius: 0.46, minY: 0, maxY: 2.4 });
  pillars.push({ x: 2.42, z: 0.05, radius: 0.46, minY: 0, maxY: 2.4 });
  pillars.push({ x: -2.42, z: -7.2, radius: 0.46, minY: 2.8, maxY: 4.8 });
  pillars.push({ x: 2.42, z: -7.2, radius: 0.46, minY: 2.8, maxY: 4.8 });

  // Upper Gallery Balustrade Railings (West, East, South balconies overlooking the floor)
  walls.push({
    ax: -HALL_HALF_WIDTH + 0.18,
    az: -7.25,
    bx: -HALL_HALF_WIDTH + 0.18,
    bz: 12.6,
    radius: 0.24,
    minY: 4.5,
    maxY: 6.1,
  });
  walls.push({
    ax: HALL_HALF_WIDTH - 0.18,
    az: -7.25,
    bx: HALL_HALF_WIDTH - 0.18,
    bz: 12.6,
    radius: 0.24,
    minY: 4.5,
    maxY: 6.1,
  });
  walls.push({
    ax: -HALL_HALF_WIDTH + 0.18,
    az: 12.6,
    bx: HALL_HALF_WIDTH - 0.18,
    bz: 12.6,
    radius: 0.24,
    minY: 4.5,
    maxY: 6.1,
  });
  // Wing corner front railings between x = ±8.6 and ±11.0 at z = -7.25
  walls.push({ ax: -11.0, az: -7.25, bx: -8.6, bz: -7.25, radius: 0.22, minY: 4.5, maxY: 6.1 });
  walls.push({ ax: 8.6, az: -7.25, bx: 11.0, bz: -7.25, radius: 0.22, minY: 4.5, maxY: 6.1 });

  // 4. South Wall & Skyline Gauntlet Archway (z = +HALL_HALF_LENGTH, opening toward +Z)
  const halfDoor = DOOR_OPENING_WIDTH / 2;
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: HALL_HALF_LENGTH,
    bx: -halfDoor,
    bz: HALL_HALF_LENGTH,
    radius: 0.35,
  });
  walls.push({
    ax: halfDoor,
    az: HALL_HALF_LENGTH,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: HALL_HALF_LENGTH,
    radius: 0.35,
  });
  // Guard rails along the Parkour launch deck (z = +15.5 .. +20.0)
  walls.push({ ax: -3.2, az: HALL_HALF_LENGTH + 0.25, bx: -3.2, bz: HALL_HALF_LENGTH + 4.5, radius: 0.3, maxY: 3.0 });
  walls.push({ ax: 3.2, az: HALL_HALF_LENGTH + 0.25, bx: 3.2, bz: HALL_HALF_LENGTH + 4.5, radius: 0.3, maxY: 3.0 });

  // Parkour Highscore Monument collider right beside the South Gauntlet archway
  pillars.push({ x: -3.85, z: HALL_HALF_LENGTH - 1.35, radius: 1.05, maxY: 3.0 });

  const parkour: ParkourPlacement = {
    bayIndex: 99,
    angle: Math.PI, // Facing South (+Z)
    forwardX: 0,
    forwardZ: 1,
    rightX: -1,
    rightZ: 0,
    doorX: 0,
    doorZ: HALL_HALF_LENGTH,
    startX: 0,
    startZ: HALL_HALF_LENGTH + 1.8,
    approachX: 0,
    approachZ: HALL_HALF_LENGTH - 3.6,
  };

  // 5. Walkable Multi-Level Surfaces (Curved Stair Foot, Main Flight, Mid-Landing, Wing Flights, Galleries)
  const walkableSurfaces: AtriumWalkableSurface[] = [
    {
      id: 'stair_foot_curve',
      kind: 'radial_stairs',
      minX: -3.5,
      maxX: 3.5,
      minZ: 0.0,
      maxZ: 3.5,
      yStart: 0.0,
      yEnd: 0.85,
      centerX: 0,
      centerZ: 0,
      minRadius: 2.2,
      maxRadius: 3.45,
    },
    {
      id: 'stair_foot_core',
      kind: 'flat',
      minX: -2.25,
      maxX: 2.25,
      minZ: 0.0,
      maxZ: 2.25,
      yStart: 0.85,
      yEnd: 0.85,
      centerX: 0,
      centerZ: 0,
      maxRadius: 2.25,
    },
    {
      id: 'stair_main_flight',
      kind: 'ramp_z',
      minX: -2.25,
      maxX: 2.25,
      minZ: -7.2,
      maxZ: 0.0,
      yStart: 0.85, // at maxZ (z = 0)
      yEnd: MID_LANDING_Y, // at minZ (z = -7.2)
    },
    {
      id: 'mid_landing',
      kind: 'flat',
      minX: -3.8,
      maxX: 3.8,
      minZ: -9.8,
      maxZ: -7.2,
      yStart: MID_LANDING_Y,
      yEnd: MID_LANDING_Y,
    },
    {
      id: 'stair_west_wing',
      kind: 'ramp_x',
      minX: -8.6,
      maxX: -3.8,
      minZ: -9.8,
      maxZ: -7.2,
      yStart: MID_LANDING_Y, // at maxX (-3.8)
      yEnd: UPPER_GALLERY_Y, // at minX (-8.6)
    },
    {
      id: 'stair_east_wing',
      kind: 'ramp_x',
      minX: 3.8,
      maxX: 8.6,
      minZ: -9.8,
      maxZ: -7.2,
      yStart: MID_LANDING_Y, // at minX (+3.8)
      yEnd: UPPER_GALLERY_Y, // at maxX (+8.6)
    },
    {
      id: 'west_corner_landing',
      kind: 'flat',
      minX: -14.2,
      maxX: -8.6,
      minZ: -9.8,
      maxZ: -7.2,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'east_corner_landing',
      kind: 'flat',
      minX: 8.6,
      maxX: 14.2,
      minZ: -9.8,
      maxZ: -7.2,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'north_upper_terrace',
      kind: 'flat',
      minX: -14.2,
      maxX: 14.2,
      minZ: -15.5,
      maxZ: -9.8,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'west_upper_gallery',
      kind: 'flat',
      minX: -14.2,
      maxX: -11.0,
      minZ: -15.5,
      maxZ: 15.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'east_upper_gallery',
      kind: 'flat',
      minX: 11.0,
      maxX: 14.2,
      minZ: -15.5,
      maxZ: 15.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'south_upper_gallery',
      kind: 'flat',
      minX: -14.2,
      maxX: 14.2,
      minZ: 12.6,
      maxZ: 15.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
  ];

  return {
    hallHalfWidth: HALL_HALF_WIDTH,
    aisleOuterHalfWidth: AISLE_OUTER_HALF_WIDTH,
    hallHalfLength: HALL_HALF_LENGTH,
    baySpacing: BAY_SPACING,
    bayZCenters: BAY_Z_CENTERS,
    upperGalleryY: UPPER_GALLERY_Y,
    midLandingY: MID_LANDING_Y,
    doorOpeningWidth: DOOR_OPENING_WIDTH,
    roomWidth: ROOM_WIDTH,
    roomDepth: ROOM_DEPTH,
    spawnPosition: new THREE.Vector3(0, 0, 9.2),
    spawnYaw: 0,
    arcadeBays,
    rooms,
    parkour,
    walkableSurfaces,
    walls,
    pillars,
  };
}
