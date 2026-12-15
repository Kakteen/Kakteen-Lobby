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
  /** Optional toggleable secret door ID; skipped when that door ID is open. */
  doorId?: string;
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

export type AtriumSolidVolume =
  | {
      kind: 'box';
      id: string;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      bottomY: number;
      topY: number;
      walkableTop?: boolean;
      stepUpHeight?: number;
    }
  | {
      kind: 'half_cylinder';
      id: string;
      centerX: number;
      centerZ: number;
      radius: number;
      /** Volume exists for z >= minZ inside the circle radius. */
      minZ: number;
      bottomY: number;
      topY: number;
      walkableTop?: boolean;
      stepUpHeight?: number;
      pushRadius?: number;
    }
  | {
      kind: 'slope_wedge';
      id: string;
      axis: 'z' | 'abs_x';
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      coordStart: number;
      coordEnd: number;
      bottomYStart: number;
      bottomYEnd: number;
      topYStart: number;
      topYEnd: number;
      /** Optional parabolic arch ceiling override under the wing flights (blocks head-clipping). */
      archCrownX?: number;
      archCrownY?: number;
      walkableTop?: boolean;
      stepUpHeight?: number;
    };

export interface CurvedFootStepSpec {
  index: number;
  outerRadius: number;
  bottomY: number;
  topY: number;
}

export interface ImperialStairSpec {
  footCenterX: number;
  footCenterZ: number;
  footMaxRadius: number;
  footStepCount: number;
  footStepDepth: number;
  footTopY: number;
  footSteps: CurvedFootStepSpec[];
  cheekCenterX: number;
  cheekHalfWidth: number;
  cheekOuterX: number;
  centralStepCount: number;
  centralHalfWidth: number;
  centralRun: number;
  centralZStart: number;
  centralZEnd: number;
  centralYStart: number;
  centralYEnd: number;
  midHalfWidth: number;
  midZFront: number;
  midZBack: number;
  midY: number;
  wingWalkZFront: number;
  wingWalkZBack: number;
  wingStepCount: number;
  wingXStart: number;
  wingXEnd: number;
  wingYStart: number;
  wingYEnd: number;
  soffitOffset: number;
  archInnerPierAbsX: number;
  archOuterPierAbsX: number;
  archPierHalfW: number;
  archClearMinAbsX: number;
  archClearMaxAbsX: number;
  archSpringInnerY: number;
  archCrownAbsX: number;
  archCrownY: number;
  archSpringOuterY: number;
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
  /** Door threshold elevation (0 for ground floor, UPPER_GALLERY_Y for 1st floor). */
  floorY: number;
  roomWidth: number;
  roomDepth: number;
  doorOpeningWidth: number;
  /** Offset of room shell center along placement.right relative to doorway (0 if symmetric). */
  shellCenterRightOffset: number;
  /** Optional entry corridor length (m) before widening to full roomWidth. */
  corridorDepth?: number;
  /** Optional entry corridor half-width (m) when corridorDepth is set. */
  corridorHalfWidth?: number;
}

export type UpperRoomTheme = 'library' | 'gallery' | 'observatory' | 'vault';

export interface UpperRoomPlacement {
  id: UpperRoomTheme;
  title: string;
  subtitle: string;
  accentColor: string;
  side: 'west' | 'east';
  zCenter: number;
  angle: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  doorX: number;
  doorZ: number;
  floorY: number;
  roomWidth: number;
  roomDepth: number;
}

export interface WardrobePlacement {
  doorX: number;
  doorZ: number;
  doorWidth: number;
  centerX: number;
  centerZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  mannequinX: number;
  mannequinZ: number;
  approachX: number;
  approachZ: number;
}

export interface BenchSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  seatY: number;
  faceYaw: number;
  exitX: number;
  exitZ: number;
}

export interface SecretSwitchSpec {
  id: string;
  roomId: UpperRoomTheme | 'stair_secret';
  label: string;
  closeLabel: string;
  x: number;
  y: number;
  z: number;
  doorIds: string[];
}

export interface RelicSpec {
  id: string;
  name: string;
  locationLabel: string;
  x: number;
  y: number;
  z: number;
  color: string;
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
  isWardrobe?: boolean;
}

export interface WorldLayout {
  hallHalfWidth: number;
  aisleOuterHalfWidth: number;
  hallHalfLength: number;
  hallMinZ: number;
  hallMaxZ: number;
  hallCenterZ: number;
  hallLength: number;
  baySpacing: number;
  bayZCenters: number[];
  gardenBedCenters: Array<[number, number]>;
  upperGalleryY: number;
  midLandingY: number;
  doorOpeningWidth: number;
  roomWidth: number;
  roomDepth: number;
  fountainCenter: THREE.Vector2;
  spawnPosition: THREE.Vector3;
  spawnYaw: number;
  arcadeBays: ArcadeBaySlot[];
  rooms: RoomPlacement[];
  upperRooms: UpperRoomPlacement[];
  wardrobe: WardrobePlacement;
  benches: BenchSpec[];
  secretSwitches: SecretSwitchSpec[];
  relics: RelicSpec[];
  parkour: ParkourPlacement;
  stairSpec: ImperialStairSpec;
  solidVolumes: AtriumSolidVolume[];
  walkableSurfaces: AtriumWalkableSurface[];
  walls: WallSegment[];
  pillars: CircleCollider[];
}

export const HALL_HALF_WIDTH = 11.2;
export const AISLE_OUTER_HALF_WIDTH = 14.2;
export const HALL_MIN_Z = -15.5;
export const HALL_MAX_Z = 40.3;
export const HALL_CENTER_Z = (HALL_MIN_Z + HALL_MAX_Z) / 2; // 12.4
export const HALL_LENGTH = HALL_MAX_Z - HALL_MIN_Z; // 55.8
export const HALL_HALF_LENGTH = HALL_LENGTH / 2; // 27.9
export const BAY_SPACING = 6.2;
export const BAY_Z_CENTERS = [-12.4, -6.2, 0.0, 6.2, 12.4, 18.6, 24.8, 31.0, 37.2];
export const UPPER_GALLERY_Y = 5.0;
export const MID_LANDING_Y = 3.25;

const DOOR_OPENING_WIDTH = 3.6;
const ROOM_WIDTH = 10.6;
const ROOM_DEPTH = 15.2;
const UPPER_ROOM_DEPTH = 13.8;
const TELEPORTER_LOCAL_Z = 7.8;

/**
 * Computes the lengthened 9-bay, two-story Lobby Atrium layout:
 * - Ground mosaic hall (-15.5..+40.3) with Conservatory Garden, central Fountain, & Sittable Benches
 * - Ground arcade portal wings (Pathogenesis, Infinite Mario, GaslightTogether, Stickman2DPlatformer, Kartlstubn, CipherMesh, Trash Cash Casino)
 * - Atelier Wardrobe Dressing Room at East Bay 4 (z = +12.0..+18.0) for custom skins & accessories
 * - Architect's Secret Study hidden behind the Grand Staircase (West Golden Vestibule secret door)
 * - Walkable curved marble Imperial staircase up to the 1st Floor (y = 5.0)
 * - Four decorated 1st-floor exploration rooms with secret passages & 9 collectible relics
 * - Two 1st-floor arcade game wings (Stickman Fighter & Sunline Drift) at Bay 5 (z = +18.6)
 * - Two 1st-floor south arcade game wings (Organhaendler-Simulator & Silvester in Berlin) at Bay 7 (z = +31.0)
 * - South archway (z = +40.3) into the Skyline Gauntlet Jump & Run
 */
export function buildWorldLayout(games: GameEntry[]): WorldLayout {
  const walls: WallSegment[] = [];
  const pillars: CircleCollider[] = [];
  const rooms: RoomPlacement[] = [];
  const arcadeBays: ArcadeBaySlot[] = [];

  interface BayPlacementSpec {
    game: GameEntry;
    floorY: number;
    doorZ?: number;
    doorOpeningWidth?: number;
    roomWidth?: number;
    roomDepth?: number;
    shellCenterRightOffset?: number;
    teleporterLocalRight?: number;
    teleporterLocalForward?: number;
    corridorDepth?: number;
    corridorHalfWidth?: number;
  }

  const preferredSlots: Array<{
    side: 'west' | 'east';
    slotIndex: number;
    floorY: number;
    overrides?: Omit<BayPlacementSpec, 'game' | 'floorY'>;
  }> = [
    { side: 'west', slotIndex: 1, floorY: 0, overrides: { roomWidth: 9.8 } }, // z = -6.2 (Pathogenesis)
    { side: 'east', slotIndex: 1, floorY: 0, overrides: { roomWidth: 9.8 } }, // z = -6.2 (Infinite Mario)
    { side: 'west', slotIndex: 3, floorY: 0, overrides: { roomWidth: 9.8 } }, // z = +6.2 (GaslightTogether)
    { side: 'east', slotIndex: 3, overrides: { roomWidth: 9.8 }, floorY: 0 }, // z = +6.2 (Stickman2DPlatformer)
    {
      side: 'west',
      slotIndex: 5, // z = +18.6 (Kartlstubn Bavarian Card Hall - ground floor)
      floorY: 0,
      overrides: {
        roomWidth: 9.8,
        roomDepth: 15.2,
        doorOpeningWidth: 3.6,
        shellCenterRightOffset: 0,
        teleporterLocalForward: 8.0,
      },
    },
    {
      side: 'east',
      slotIndex: 2, // z = 0.0, 16.0m Zero-Trust Security Airlock Corridor -> CipherMesh Vault
      floorY: 0,
      overrides: {
        doorOpeningWidth: 1.9,
        roomWidth: 10.6,
        roomDepth: 29.2,
        corridorDepth: 16.0,
        corridorHalfWidth: 0.9,
        teleporterLocalForward: 22.6,
      },
    },
    {
      side: 'east',
      slotIndex: 5, // z = +18.6 (Stickman Fighter - 1st Floor!)
      floorY: UPPER_GALLERY_Y,
      overrides: {
        roomWidth: 9.8,
        roomDepth: 15.2,
        doorOpeningWidth: 3.6,
        teleporterLocalForward: 8.0,
      },
    },
    {
      side: 'west',
      slotIndex: 5, // z = +18.6 (Sunline Drift - 1st Floor directly above Kartlstubn!)
      floorY: UPPER_GALLERY_Y,
      overrides: {
        roomWidth: 9.8,
        roomDepth: 15.2,
        doorOpeningWidth: 3.6,
        teleporterLocalForward: 8.0,
      },
    },
    {
      side: 'west',
      slotIndex: 2, // z = 0.0, 16.0m Neon Back-Alley Passage -> Trash Cash Casino
      floorY: 0,
      overrides: {
        doorOpeningWidth: 1.86,
        roomWidth: 10.6,
        roomDepth: 29.2,
        corridorDepth: 16.0,
        corridorHalfWidth: 0.86,
        teleporterLocalForward: 22.6,
      },
    },
    {
      side: 'west',
      slotIndex: 7, // z = +31.0 (Organhaendler-Simulator - 1st Floor South-West Wing)
      floorY: UPPER_GALLERY_Y,
      overrides: {
        roomWidth: 9.8,
        roomDepth: 15.2,
        doorOpeningWidth: 3.6,
        teleporterLocalForward: 8.0,
      },
    },
    {
      side: 'east',
      slotIndex: 7, // z = +31.0 (Silvester in Berlin - 1st Floor South-East Wing)
      floorY: UPPER_GALLERY_Y,
      overrides: {
        roomWidth: 9.8,
        roomDepth: 15.2,
        doorOpeningWidth: 3.6,
        teleporterLocalForward: 8.0,
      },
    },
  ];

  const groundSlotMap = new Map<string, BayPlacementSpec>();
  const upperGameSpecs: Array<{
    side: 'west' | 'east';
    slotIndex: number;
    spec: BayPlacementSpec;
  }> = [];

  games.forEach((game, idx) => {
    const slot = preferredSlots[idx];
    if (!slot) return;
    const spec: BayPlacementSpec = {
      game,
      floorY: slot.floorY,
      ...slot.overrides,
    };
    if (slot.floorY > 0) {
      upperGameSpecs.push({ side: slot.side, slotIndex: slot.slotIndex, spec });
    } else {
      groundSlotMap.set(`${slot.side}:${slot.slotIndex}`, spec);
    }
  });

  // Wardrobe Dressing Room occupies East bay slot 4 (z = +12.0..+18.0, cleanly clear of Stickman2DPlatformer at +11.43)
  const wardrobe: WardrobePlacement = {
    doorX: AISLE_OUTER_HALF_WIDTH,
    doorZ: 13.8,
    doorWidth: 2.8,
    centerX: 17.8,
    centerZ: 15.0,
    minX: AISLE_OUTER_HALF_WIDTH,
    maxX: 21.4,
    minZ: 12.0,
    maxZ: 18.0,
    mannequinX: 19.3,
    mannequinZ: 15.0,
    approachX: 11.2,
    approachZ: 13.8,
  };

  // 1. West & East Ground-Floor Arcade Piers + Upper Gallery Columns
  const pierZPositions = [-15.5, -9.3, -3.1, 3.1, 9.3, 15.5, 21.7, 27.9, 34.1, 40.3];
  for (const pz of pierZPositions) {
    pillars.push({ x: -HALL_HALF_WIDTH, z: pz, radius: 0.65, minY: 0, maxY: 4.8 });
    pillars.push({ x: HALL_HALF_WIDTH, z: pz, radius: 0.65, minY: 0, maxY: 4.8 });
    if (pz > HALL_MIN_Z + 0.5 && pz < HALL_MAX_Z - 0.5) {
      pillars.push({ x: -HALL_HALF_WIDTH, z: pz, radius: 0.42, minY: 4.4, maxY: 11.2 });
      pillars.push({ x: HALL_HALF_WIDTH, z: pz, radius: 0.42, minY: 4.4, maxY: 11.2 });
    }
  }

  const pushRoomPerimeterColliders = (
    outerX: number,
    doorZ: number,
    forwardX: number,
    forwardZ: number,
    rightX: number,
    rightZ: number,
    baySpec: BayPlacementSpec
  ): {
    doorOpeningWidth: number;
    roomWidth: number;
    roomDepth: number;
    shellCenterRightOffset: number;
    teleporterX: number;
    teleporterZ: number;
    approachX: number;
    approachZ: number;
  } => {
    const floorY = baySpec.floorY;
    const minY = floorY;
    const maxY = floorY + 4.72;
    const doorOpeningWidth = baySpec.doorOpeningWidth ?? DOOR_OPENING_WIDTH;
    const roomWidth = baySpec.roomWidth ?? ROOM_WIDTH;
    const roomDepth = baySpec.roomDepth ?? ROOM_DEPTH;
    const shellCenterRightOffset = baySpec.shellCenterRightOffset ?? 0;
    const corridorDepth = baySpec.corridorDepth;
    const corridorHalfWidth = baySpec.corridorHalfWidth;
    const halfDoor = doorOpeningWidth / 2;
    const halfRoom = roomWidth / 2;

    const toWorld = (lx: number, lz: number): [number, number] => [
      outerX + rightX * lx + forwardX * lz,
      doorZ + rightZ * lx + forwardZ * lz,
    ];

    const minRight = shellCenterRightOffset - halfRoom;
    const maxRight = shellCenterRightOffset + halfRoom;

    if (corridorDepth && corridorHalfWidth) {
      const cHalf = corridorHalfWidth + 0.22;
      const [cl1x, cl1z] = toWorld(-cHalf, 0.25);
      const [cl2x, cl2z] = toWorld(-cHalf, corridorDepth);
      walls.push({ ax: cl1x, az: cl1z, bx: cl2x, bz: cl2z, radius: 0.22, minY, maxY: floorY + 4.55 });

      const [cr1x, cr1z] = toWorld(cHalf, 0.25);
      const [cr2x, cr2z] = toWorld(cHalf, corridorDepth);
      walls.push({ ax: cr1x, az: cr1z, bx: cr2x, bz: cr2z, radius: 0.22, minY, maxY: floorY + 4.55 });

      const [rl1x, rl1z] = toWorld(minRight, corridorDepth);
      const [rl2x, rl2z] = toWorld(minRight, roomDepth);
      walls.push({ ax: cl2x, az: cl2z, bx: rl1x, bz: rl1z, radius: 0.32, minY, maxY });
      walls.push({ ax: rl1x, az: rl1z, bx: rl2x, bz: rl2z, radius: 0.35, minY, maxY });

      const [rr1x, rr1z] = toWorld(maxRight, corridorDepth);
      const [rr2x, rr2z] = toWorld(maxRight, roomDepth);
      walls.push({ ax: cr2x, az: cr2z, bx: rr1x, bz: rr1z, radius: 0.32, minY, maxY });
      walls.push({ ax: rr1x, az: rr1z, bx: rr2x, bz: rr2z, radius: 0.35, minY, maxY });

      walls.push({ ax: rl2x, az: rl2z, bx: rr2x, bz: rr2z, radius: 0.35, minY, maxY });
    } else {
      const [rl1x, rl1z] = toWorld(minRight, 0.25);
      const [rl2x, rl2z] = toWorld(minRight, roomDepth);
      walls.push({ ax: rl1x, az: rl1z, bx: rl2x, bz: rl2z, radius: 0.35, minY, maxY });

      const [rr1x, rr1z] = toWorld(maxRight, 0.25);
      const [rr2x, rr2z] = toWorld(maxRight, roomDepth);
      walls.push({ ax: rr1x, az: rr1z, bx: rr2x, bz: rr2z, radius: 0.35, minY, maxY });

      const [flx, flz] = toWorld(-halfDoor, 0.25);
      walls.push({ ax: flx, az: flz, bx: rl1x, bz: rl1z, radius: 0.32, minY, maxY });
      const [frx, frz] = toWorld(halfDoor, 0.25);
      walls.push({ ax: frx, az: frz, bx: rr1x, bz: rr1z, radius: 0.32, minY, maxY });

      walls.push({ ax: rl2x, az: rl2z, bx: rr2x, bz: rr2z, radius: 0.35, minY, maxY });
    }

    const teleRight = baySpec.teleporterLocalRight ?? shellCenterRightOffset;
    const teleForward = baySpec.teleporterLocalForward ?? TELEPORTER_LOCAL_Z;
    const [teleporterX, teleporterZ] = toWorld(teleRight, teleForward);
    const [approachX, approachZ] = toWorld(0, -4.4);

    return {
      doorOpeningWidth,
      roomWidth,
      roomDepth,
      shellCenterRightOffset,
      teleporterX,
      teleporterZ,
      approachX,
      approachZ,
    };
  };

  // Ground-floor Game Wings, Wardrobe Bay & Solid Outer Walls
  for (const side of ['west', 'east'] as const) {
    const isWest = side === 'west';
    const outerX = isWest ? -AISLE_OUTER_HALF_WIDTH : AISLE_OUTER_HALF_WIDTH;
    const pierX = isWest ? -HALL_HALF_WIDTH : HALL_HALF_WIDTH;
    const angle = isWest ? -Math.PI / 2 : Math.PI / 2;
    const forwardX = Math.sin(angle);
    const forwardZ = -Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = Math.sin(angle);

    BAY_Z_CENTERS.forEach((zCenter, slotIndex) => {
      const baySpec = groundSlotMap.get(`${side}:${slotIndex}`) ?? null;
      const isWardrobe = side === 'east' && slotIndex === 4;
      const zMin = zCenter - BAY_SPACING / 2;
      const zMax = zCenter + BAY_SPACING / 2;
      let roomPlacement: RoomPlacement | null = null;

      if (baySpec) {
        const { game } = baySpec;
        const doorZ = baySpec.doorZ ?? zCenter;
        const doorOpeningWidth = baySpec.doorOpeningWidth ?? DOOR_OPENING_WIDTH;
        const halfDoor = doorOpeningWidth / 2;

        // Ground-floor doorway facade segments along outer arcade wall
        walls.push({
          ax: outerX,
          az: zMin,
          bx: outerX,
          bz: doorZ - halfDoor,
          radius: 0.32,
          minY: 0,
          maxY: 4.65,
        });
        walls.push({
          ax: outerX,
          az: doorZ + halfDoor,
          bx: outerX,
          bz: zMax,
          radius: 0.32,
          minY: 0,
          maxY: 4.65,
        });

        const geom = pushRoomPerimeterColliders(
          outerX,
          doorZ,
          forwardX,
          forwardZ,
          rightX,
          rightZ,
          baySpec
        );

        roomPlacement = {
          game,
          bayIndex: rooms.length,
          angle,
          forwardX,
          forwardZ,
          rightX,
          rightZ,
          doorX: outerX,
          doorZ,
          teleporterX: geom.teleporterX,
          teleporterZ: geom.teleporterZ,
          approachX: geom.approachX,
          approachZ: geom.approachZ,
          floorY: 0,
          roomWidth: geom.roomWidth,
          roomDepth: geom.roomDepth,
          doorOpeningWidth: geom.doorOpeningWidth,
          shellCenterRightOffset: geom.shellCenterRightOffset,
          corridorDepth: baySpec.corridorDepth,
          corridorHalfWidth: baySpec.corridorHalfWidth,
        };
        rooms.push(roomPlacement);
      } else if (isWardrobe) {
        // Carved archway at z = +12.4 .. +15.2 on East bay 4 outer wall
        const halfDoor = wardrobe.doorWidth / 2;
        walls.push({
          ax: outerX,
          az: zMin,
          bx: outerX,
          bz: wardrobe.doorZ - halfDoor,
          radius: 0.32,
          minY: 0,
          maxY: 4.65,
        });
        walls.push({
          ax: outerX,
          az: wardrobe.doorZ + halfDoor,
          bx: outerX,
          bz: wardrobe.maxZ,
          radius: 0.32,
          minY: 0,
          maxY: 4.65,
        });
        // Wardrobe perimeter walls (x: +14.2 .. +21.4, z: +12.0 .. +18.0)
        walls.push({ ax: outerX, az: wardrobe.minZ, bx: wardrobe.maxX, bz: wardrobe.minZ, radius: 0.32, minY: 0, maxY: 4.72 });
        walls.push({ ax: wardrobe.maxX, az: wardrobe.minZ, bx: wardrobe.maxX, bz: wardrobe.maxZ, radius: 0.32, minY: 0, maxY: 4.72 });
        walls.push({ ax: outerX, az: wardrobe.maxZ, bx: wardrobe.maxX, bz: wardrobe.maxZ, radius: 0.32, minY: 0, maxY: 4.72 });
        // Wardrobe display mannequin pedestal collider
        pillars.push({ x: wardrobe.mannequinX, z: wardrobe.mannequinZ, radius: 0.65, minY: 0, maxY: 3.0 });
      } else {
        // Solid ground-floor outer gallery bay wall (leave bay 5 East wall clear up to wardrobe.maxZ = 18.0)
        const wallZStart = side === 'east' && slotIndex === 5 ? wardrobe.maxZ : zMin;
        walls.push({
          ax: outerX,
          az: wallZStart,
          bx: outerX,
          bz: zMax,
          radius: 0.35,
          minY: 0,
          maxY: 4.65,
        });
      }

      arcadeBays.push({
        side,
        slotIndex,
        zCenter,
        outerX,
        pierX,
        room: roomPlacement,
        isWardrobe,
      });
    });
  }

  // Register 1st-Floor Game Portal Wings (y = 5.0, Bay 5 at z = +18.6)
  for (const uGame of upperGameSpecs) {
    const isWest = uGame.side === 'west';
    const outerX = isWest ? -AISLE_OUTER_HALF_WIDTH : AISLE_OUTER_HALF_WIDTH;
    const angle = isWest ? -Math.PI / 2 : Math.PI / 2;
    const forwardX = Math.sin(angle);
    const forwardZ = -Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = Math.sin(angle);
    const zCenter = BAY_Z_CENTERS[uGame.slotIndex];
    const doorZ = uGame.spec.doorZ ?? zCenter;

    const geom = pushRoomPerimeterColliders(
      outerX,
      doorZ,
      forwardX,
      forwardZ,
      rightX,
      rightZ,
      uGame.spec
    );

    rooms.push({
      game: uGame.spec.game,
      bayIndex: rooms.length,
      angle,
      forwardX,
      forwardZ,
      rightX,
      rightZ,
      doorX: outerX,
      doorZ,
      teleporterX: geom.teleporterX,
      teleporterZ: geom.teleporterZ,
      approachX: geom.approachX,
      approachZ: geom.approachZ,
      floorY: uGame.spec.floorY,
      roomWidth: geom.roomWidth,
      roomDepth: geom.roomDepth,
      doorOpeningWidth: geom.doorOpeningWidth,
      shellCenterRightOffset: geom.shellCenterRightOffset,
      corridorDepth: uGame.spec.corridorDepth,
      corridorHalfWidth: uGame.spec.corridorHalfWidth,
    });
  }

  // 1B. Upper Floor (y = 5.0) Outer Walls, 4 Decorated Rooms & Secret Connecting Passages
  const upperRooms: UpperRoomPlacement[] = [
    {
      id: 'library',
      title: 'Grand Library',
      subtitle: 'Tomes, Reading Galleries & Hidden Stacks',
      accentColor: '#F59E0B',
      side: 'west',
      zCenter: -6.2,
      angle: -Math.PI / 2,
      forwardX: -1,
      forwardZ: 0,
      rightX: 0,
      rightZ: -1,
      doorX: -AISLE_OUTER_HALF_WIDTH,
      doorZ: -6.2,
      floorY: UPPER_GALLERY_Y,
      roomWidth: ROOM_WIDTH,
      roomDepth: UPPER_ROOM_DEPTH,
    },
    {
      id: 'gallery',
      title: 'Art Gallery',
      subtitle: 'Curated Portraits & Atrium Blueprints',
      accentColor: '#FB7185',
      side: 'west',
      zCenter: 6.2,
      angle: -Math.PI / 2,
      forwardX: -1,
      forwardZ: 0,
      rightX: 0,
      rightZ: -1,
      doorX: -AISLE_OUTER_HALF_WIDTH,
      doorZ: 6.2,
      floorY: UPPER_GALLERY_Y,
      roomWidth: ROOM_WIDTH,
      roomDepth: UPPER_ROOM_DEPTH,
    },
    {
      id: 'observatory',
      title: 'Celestial Observatory',
      subtitle: 'Brass Orrery & Star-Dome Alcove',
      accentColor: '#60A5FA',
      side: 'east',
      zCenter: -6.2,
      angle: Math.PI / 2,
      forwardX: 1,
      forwardZ: 0,
      rightX: 0,
      rightZ: 1,
      doorX: AISLE_OUTER_HALF_WIDTH,
      doorZ: -6.2,
      floorY: UPPER_GALLERY_Y,
      roomWidth: ROOM_WIDTH,
      roomDepth: UPPER_ROOM_DEPTH,
    },
    {
      id: 'vault',
      title: 'Treasury Vault',
      subtitle: 'Armored Gear Door & Gilded Sanctum',
      accentColor: '#34D399',
      side: 'east',
      zCenter: 6.2,
      angle: Math.PI / 2,
      forwardX: 1,
      forwardZ: 0,
      rightX: 0,
      rightZ: 1,
      doorX: AISLE_OUTER_HALF_WIDTH,
      doorZ: 6.2,
      floorY: UPPER_GALLERY_Y,
      roomWidth: ROOM_WIDTH,
      roomDepth: UPPER_ROOM_DEPTH,
    },
  ];

  // Solid Upper Outer Wall along X = ±14.2 with carved doorways at z = -6.2, +6.2 (Chambers), +18.6 & +31.0 (1F Game Portals)
  const halfUpperDoor = DOOR_OPENING_WIDTH / 2;
  for (const outerX of [-AISLE_OUTER_HALF_WIDTH, AISLE_OUTER_HALF_WIDTH]) {
    walls.push({ ax: outerX, az: HALL_MIN_Z, bx: outerX, bz: -6.2 - halfUpperDoor, radius: 0.34, minY: 4.5, maxY: 11.0 });
    walls.push({ ax: outerX, az: -6.2 + halfUpperDoor, bx: outerX, bz: 6.2 - halfUpperDoor, radius: 0.34, minY: 4.5, maxY: 11.0 });
    walls.push({ ax: outerX, az: 6.2 + halfUpperDoor, bx: outerX, bz: 18.6 - halfUpperDoor, radius: 0.34, minY: 4.5, maxY: 11.0 });
    walls.push({ ax: outerX, az: 18.6 + halfUpperDoor, bx: outerX, bz: 31.0 - halfUpperDoor, radius: 0.34, minY: 4.5, maxY: 11.0 });
    walls.push({ ax: outerX, az: 31.0 + halfUpperDoor, bx: outerX, bz: HALL_MAX_Z, radius: 0.34, minY: 4.5, maxY: 11.0 });
  }

  // Upper Room Shells & Secret Passage Colliders (minY: 4.5, maxY: 10.2)
  walls.push({ ax: -14.2, az: -11.5, bx: -28.0, bz: -11.5, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -28.0, az: -11.5, bx: -28.0, bz: -0.9, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -14.2, az: -0.9, bx: -20.8, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -23.0, az: -0.9, bx: -28.0, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -20.8, az: -0.9, bx: -23.0, bz: -0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_library_bookcase' });

  walls.push({ ax: -20.2, az: -0.9, bx: -20.2, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -23.6, az: -0.9, bx: -23.6, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2 });

  walls.push({ ax: -14.2, az: 11.5, bx: -28.0, bz: 11.5, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -28.0, az: 0.9, bx: -28.0, bz: 11.5, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -14.2, az: 0.9, bx: -20.8, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -23.0, az: 0.9, bx: -28.0, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -20.8, az: 0.9, bx: -23.0, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_gallery_painting' });

  walls.push({ ax: 14.2, az: -11.5, bx: 28.0, bz: -11.5, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: -11.5, bx: 28.0, bz: -0.9, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 14.2, az: -0.9, bx: 20.8, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 23.0, az: -0.9, bx: 28.0, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 20.8, az: -0.9, bx: 23.0, bz: -0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_observatory_hatch' });

  walls.push({ ax: 20.2, az: -0.9, bx: 20.2, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 23.6, az: -0.9, bx: 23.6, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2 });

  walls.push({ ax: 14.2, az: 11.5, bx: 28.0, bz: 11.5, radius: 0.32, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 14.2, az: 0.9, bx: 20.8, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 23.0, az: 0.9, bx: 28.0, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 20.8, az: 0.9, bx: 23.0, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_vault_passage' });

  walls.push({ ax: 28.0, az: 0.9, bx: 28.0, bz: 4.9, radius: 0.3, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: 7.5, bx: 28.0, bz: 11.5, radius: 0.3, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: 4.9, bx: 28.0, bz: 7.5, radius: 0.28, minY: 4.5, maxY: 10.2, doorId: 'door_vault_safe' });

  walls.push({ ax: 28.0, az: 3.9, bx: 32.2, bz: 3.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: 8.5, bx: 32.2, bz: 8.5, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 32.2, az: 3.9, bx: 32.2, bz: 8.5, radius: 0.3, minY: 4.5, maxY: 10.2 });

  // Bidirectional Secret Interactive Switches (front & back of every secret door)
  const secretSwitches: SecretSwitchSpec[] = [
    {
      id: 'switch_library',
      roomId: 'library',
      label: 'Open Secret Bookcase',
      closeLabel: 'Close Secret Bookcase',
      x: -19.6,
      y: UPPER_GALLERY_Y + 1.25,
      z: -1.45,
      doorIds: ['door_library_bookcase'],
    },
    {
      id: 'switch_library_inner',
      roomId: 'library',
      label: 'Open Library Bookcase',
      closeLabel: 'Close Library Bookcase',
      x: -20.6,
      y: UPPER_GALLERY_Y + 1.25,
      z: -0.25,
      doorIds: ['door_library_bookcase'],
    },
    {
      id: 'switch_gallery',
      roomId: 'gallery',
      label: 'Open Secret Mural Door',
      closeLabel: 'Close Secret Mural Door',
      x: -24.1,
      y: UPPER_GALLERY_Y + 1.4,
      z: 1.45,
      doorIds: ['door_gallery_painting'],
    },
    {
      id: 'switch_gallery_inner',
      roomId: 'gallery',
      label: 'Open Art Gallery Mural',
      closeLabel: 'Close Art Gallery Mural',
      x: -23.2,
      y: UPPER_GALLERY_Y + 1.25,
      z: 0.25,
      doorIds: ['door_gallery_painting'],
    },
    {
      id: 'switch_observatory',
      roomId: 'observatory',
      label: 'Slide Star-Chart Hatch Open',
      closeLabel: 'Close Star-Chart Hatch',
      x: 21.9,
      y: UPPER_GALLERY_Y + 1.15,
      z: -3.25,
      doorIds: ['door_observatory_hatch'],
    },
    {
      id: 'switch_observatory_inner',
      roomId: 'observatory',
      label: 'Open Star-Chart Hatch',
      closeLabel: 'Close Star-Chart Hatch',
      x: 20.6,
      y: UPPER_GALLERY_Y + 1.25,
      z: -0.25,
      doorIds: ['door_observatory_hatch'],
    },
    {
      id: 'switch_vault',
      roomId: 'vault',
      label: 'Open Vault Sanctum & Passage',
      closeLabel: 'Close Vault Doors',
      x: 27.3,
      y: UPPER_GALLERY_Y + 1.3,
      z: 3.95,
      doorIds: ['door_vault_safe', 'door_vault_passage'],
    },
    {
      id: 'switch_vault_passage_inner',
      roomId: 'vault',
      label: 'Open Treasury Passage Gate',
      closeLabel: 'Close Treasury Passage Gate',
      x: 23.2,
      y: UPPER_GALLERY_Y + 1.25,
      z: 0.25,
      doorIds: ['door_vault_passage'],
    },
    {
      id: 'switch_vault_sanctum_inner',
      roomId: 'vault',
      label: 'Open Armored Vault Door',
      closeLabel: 'Close Armored Vault Door',
      x: 28.45,
      y: UPPER_GALLERY_Y + 1.25,
      z: 4.5,
      doorIds: ['door_vault_safe'],
    },
    {
      id: 'switch_stair_secret',
      roomId: 'stair_secret',
      label: 'Unlock Under-Stair Vestibule Door',
      closeLabel: 'Close Under-Stair Door',
      x: -8.35,
      y: 1.45,
      z: -11.85,
      doorIds: ['door_stair_secret'],
    },
    {
      id: 'switch_stair_secret_inner',
      roomId: 'stair_secret',
      label: 'Open Secret Study Exit Door',
      closeLabel: 'Close Secret Study Exit Door',
      x: -4.85,
      y: 1.45,
      z: -15.45,
      doorIds: ['door_stair_secret'],
    },
  ];

  // 9 Collectible Relics (8 on 1st Floor + 1 hidden in the Behind-Stairs Secret Study)
  const relics: RelicSpec[] = [
    {
      id: 'relic_lexicon',
      name: 'Gilded Lexicon',
      locationLabel: 'Grand Library · Hearth Alcove',
      x: -26.2,
      y: UPPER_GALLERY_Y + 1.15,
      z: -9.7,
      color: '#F59E0B',
    },
    {
      id: 'relic_quill',
      name: 'Emerald Quill',
      locationLabel: 'Grand Library · Upper Stacks',
      x: -21.2,
      y: UPPER_GALLERY_Y + 1.15,
      z: -6.2,
      color: '#34D399',
    },
    {
      id: 'relic_blueprint',
      name: 'Atrium Medallion',
      locationLabel: 'West Whispering Passage',
      x: -21.9,
      y: UPPER_GALLERY_Y + 1.2,
      z: 0.0,
      color: '#FBBF24',
    },
    {
      id: 'relic_palette',
      name: 'Royal Brush',
      locationLabel: 'Art Gallery · Sculptor Pedestal',
      x: -25.8,
      y: UPPER_GALLERY_Y + 1.15,
      z: 9.6,
      color: '#FB7185',
    },
    {
      id: 'relic_astrolabe',
      name: 'Star Astrolabe',
      locationLabel: 'Celestial Observatory · Orrery Ring',
      x: 25.4,
      y: UPPER_GALLERY_Y + 1.15,
      z: -9.5,
      color: '#60A5FA',
    },
    {
      id: 'relic_comet',
      name: 'Astral Prism',
      locationLabel: 'East Astral Passage',
      x: 21.9,
      y: UPPER_GALLERY_Y + 1.2,
      z: 0.0,
      color: '#38BDF8',
    },
    {
      id: 'relic_chalice',
      name: 'Sovereign Goblet',
      locationLabel: 'Treasury Vault · Velvet Plinth',
      x: 18.6,
      y: UPPER_GALLERY_Y + 1.15,
      z: 9.7,
      color: '#A78BFA',
    },
    {
      id: 'relic_crown',
      name: 'Crown of Sol',
      locationLabel: 'Treasury Inner Sanctum',
      x: 30.2,
      y: UPPER_GALLERY_Y + 1.2,
      z: 6.2,
      color: '#FDE047',
    },
    {
      id: 'relic_architect',
      name: "Architect's Compass",
      locationLabel: 'Behind Stairs · Secret Study',
      x: 2.6,
      y: 1.18,
      z: -15.35,
      color: '#22D3EE',
    },
  ];

  // 2. North Wall (Upper Terrace Back Wall + Broader Behind-Stairs Hallway + Secret Study)
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: HALL_MIN_Z,
    bx: -8.0,
    bz: HALL_MIN_Z,
    radius: 0.4,
  });
  walls.push({
    ax: 4.4,
    az: HALL_MIN_Z,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: HALL_MIN_Z,
    radius: 0.4,
  });
  // Keep upper-level (y >= 4.6) North wall solid across center terrace behind statue
  walls.push({
    ax: -8.0,
    az: HALL_MIN_Z,
    bx: 4.4,
    bz: HALL_MIN_Z,
    radius: 0.4,
    minY: 4.6,
  });

  // Under-terrace front mask walls shifted north to z = -12.4 for a broad 2.55m behind-stairs corridor
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: -12.4,
    bx: -8.0,
    bz: -12.4,
    radius: 0.35,
    minY: 0,
    maxY: 4.65,
  });
  walls.push({
    ax: -4.4,
    az: -12.4,
    bx: 4.4,
    bz: -12.4,
    radius: 0.35,
    minY: 0,
    maxY: 4.65,
  });
  walls.push({
    ax: 8.0,
    az: -12.4,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: -12.4,
    radius: 0.35,
    minY: 0,
    maxY: 4.65,
  });

  // West Golden Vestibule -> Secret Corridor & Broader Behind-Stairs Secret Study (-8.0..+4.4, -12.4..-17.6)
  walls.push({ ax: -8.0, az: -12.4, bx: -8.0, bz: -17.6, radius: 0.28, minY: 0, maxY: 4.65 });
  walls.push({ ax: -8.0, az: -17.6, bx: 4.4, bz: -17.6, radius: 0.35, minY: 0, maxY: 4.65 });
  walls.push({ ax: 4.4, az: -12.4, bx: 4.4, bz: -17.6, radius: 0.28, minY: 0, maxY: 4.65 });
  walls.push({ ax: -4.4, az: -12.4, bx: -4.4, bz: -14.24, radius: 0.28, minY: 0, maxY: 4.65 });
  walls.push({
    ax: -8.0,
    az: -14.24,
    bx: -4.4,
    bz: -14.24,
    radius: 0.26,
    minY: 0,
    maxY: 4.65,
    doorId: 'door_stair_secret',
  });

  // Inside Behind-Stairs Secret Study props (drafting table & relic pedestal)
  pillars.push({ x: 0, z: -15.35, radius: 0.78, minY: 0, maxY: 2.2 });
  pillars.push({ x: 2.6, z: -15.35, radius: 0.44, minY: 0, maxY: 2.2 });

  // East Decorative Golden Vestibule (enclosed solid alcove at x = +6.2)
  walls.push({ ax: 8.0, az: -12.4, bx: 8.0, bz: -14.4, radius: 0.28, minY: 0, maxY: 4.65 });
  walls.push({ ax: 4.4, az: -14.4, bx: 8.0, bz: -14.4, radius: 0.3, minY: 0, maxY: 4.65 });

  // Upper Statue Monument on North Terrace
  pillars.push({ x: 0, z: -13.8, radius: 1.75, minY: 4.3 });
  pillars.push({ x: -2.4, z: -13.2, radius: 0.45, minY: 4.3 });
  pillars.push({ x: 2.4, z: -13.2, radius: 0.45, minY: 4.3 });

  // 2B. Ground Courtyard Conservatory Garden & Water Fountain Colliders + Lustiger Knopf Pedestal
  const fountainCenter = new THREE.Vector2(0, 14.5);
  pillars.push({ x: fountainCenter.x, z: fountainCenter.y, radius: 2.22, minY: 0, maxY: 3.4 });
  // Solid pedestal collider for the Lustiger Knopf benchmark button at (0, 0, 5.5)
  pillars.push({ x: 0, z: 5.5, radius: 0.92, minY: 0, maxY: 0.72 });

  // 4 Symmetrical Parterre Garden Beds flanking the Fountain promenade
  const gardenCenters: Array<[number, number]> = [
    [-6.45, 11.7],
    [6.45, 11.7],
    [-6.45, 17.3],
    [6.45, 17.3],
  ];
  for (const [gx, gz] of gardenCenters) {
    const hw = 1.6;
    const hd = 1.1;
    walls.push({ ax: gx - hw, az: gz - hd, bx: gx + hw, bz: gz - hd, radius: 0.2, minY: 0, maxY: 2.8 });
    walls.push({ ax: gx - hw, az: gz + hd, bx: gx + hw, bz: gz + hd, radius: 0.2, minY: 0, maxY: 2.8 });
    walls.push({ ax: gx - hw, az: gz - hd, bx: gx - hw, bz: gz + hd, radius: 0.2, minY: 0, maxY: 2.8 });
    walls.push({ ax: gx + hw, az: gz - hd, bx: gx + hw, bz: gz + hd, radius: 0.2, minY: 0, maxY: 2.8 });
  }

  // 2 Sittable Marble Garden Benches at x = ±4.72, z = 14.5
  const benches: BenchSpec[] = [
    {
      id: 'bench_west',
      label: 'Sit on Marble Bench',
      x: -4.72,
      z: 14.5,
      seatY: 0.48,
      faceYaw: -Math.PI / 2,
      exitX: -3.72,
      exitZ: 14.5,
    },
    {
      id: 'bench_east',
      label: 'Sit on Marble Bench',
      x: 4.72,
      z: 14.5,
      seatY: 0.48,
      faceYaw: Math.PI / 2,
      exitX: 3.72,
      exitZ: 14.5,
    },
  ];
  for (const bench of benches) {
    walls.push({
      ax: bench.x,
      az: bench.z - 0.65,
      bx: bench.x,
      bz: bench.z + 0.65,
      radius: 0.32,
      minY: 0,
      maxY: 1.4,
    });
  }

  // 3. Shared Imperial Split Staircase Spec + Exact 3D Solid Volumes (Zero Noclip)
  const footStepCount = 5;
  const footStepDepth = 0.3;
  const footMaxRadius = 3.45;
  const footTopY = 0.85;
  const footSteps: CurvedFootStepSpec[] = [];
  for (let s = 0; s < footStepCount; s++) {
    const outerRadius = footMaxRadius - s * footStepDepth;
    const bottomY = (s / footStepCount) * footTopY;
    const topY = ((s + 1) / footStepCount) * footTopY;
    footSteps.push({ index: s, outerRadius, bottomY, topY });
  }

  const stairSpec: ImperialStairSpec = {
    footCenterX: 0,
    footCenterZ: 0,
    footMaxRadius,
    footStepCount,
    footStepDepth,
    footTopY,
    footSteps,
    cheekCenterX: 2.45,
    cheekHalfWidth: 0.2,
    cheekOuterX: 3.55,
    centralStepCount: 14,
    centralHalfWidth: 2.25,
    centralRun: 7.2,
    centralZStart: 0.0,
    centralZEnd: -7.2,
    centralYStart: footTopY,
    centralYEnd: MID_LANDING_Y,
    midHalfWidth: 3.8,
    midZFront: -7.2,
    midZBack: -9.85,
    midY: MID_LANDING_Y,
    wingWalkZFront: -7.42,
    wingWalkZBack: -9.58,
    wingStepCount: 10,
    wingXStart: 3.8,
    wingXEnd: 8.6,
    wingYStart: MID_LANDING_Y,
    wingYEnd: UPPER_GALLERY_Y,
    soffitOffset: 0.3,
    archInnerPierAbsX: 4.02,
    archOuterPierAbsX: 8.4,
    archPierHalfW: 0.22,
    archClearMinAbsX: 4.24,
    archClearMaxAbsX: 8.18,
    archSpringInnerY: 2.38,
    archCrownAbsX: 6.2,
    archCrownY: 3.36,
    archSpringOuterY: 2.75,
  };

  const solidVolumes: AtriumSolidVolume[] = [];

  // 3A. Five solid half-cylinder curved foot steps + solid marble cheek buttresses
  for (const fs of stairSpec.footSteps) {
    solidVolumes.push({
      kind: 'half_cylinder',
      id: `stair_foot_step_${fs.index}`,
      centerX: stairSpec.footCenterX,
      centerZ: stairSpec.footCenterZ,
      radius: fs.outerRadius,
      minZ: -0.25,
      bottomY: fs.bottomY,
      topY: fs.topY,
      walkableTop: true,
      stepUpHeight: 0.42,
      pushRadius: 0.14,
    });
  }

  for (const side of [-1, 1]) {
    // Solid marble cheek buttress pedestals receiving the curved step outer ends (z = -0.34..+0.28)
    solidVolumes.push({
      kind: 'box',
      id: `stair_foot_buttress_${side > 0 ? 'e' : 'w'}`,
      minX: side > 0 ? stairSpec.centralHalfWidth : -stairSpec.cheekOuterX,
      maxX: side > 0 ? stairSpec.cheekOuterX : -stairSpec.centralHalfWidth,
      minZ: -0.34,
      maxZ: 0.28,
      bottomY: 0,
      topY: 1.18,
      walkableTop: true,
    });

    // Central flight closed cheek wall + balustrade handrail (solid from y=0 up to rail cap!)
    const railMinX = side > 0 ? stairSpec.cheekCenterX - stairSpec.cheekHalfWidth : -stairSpec.cheekCenterX - stairSpec.cheekHalfWidth;
    const railMaxX = side > 0 ? stairSpec.cheekCenterX + stairSpec.cheekHalfWidth : -stairSpec.cheekCenterX + stairSpec.cheekHalfWidth;
    solidVolumes.push({
      kind: 'slope_wedge',
      id: `stair_central_rail_${side > 0 ? 'e' : 'w'}`,
      axis: 'z',
      minX: railMinX,
      maxX: railMaxX,
      minZ: stairSpec.centralZEnd - 0.25,
      maxZ: 0.28,
      coordStart: 0.0,
      coordEnd: stairSpec.centralZEnd,
      bottomYStart: 0,
      bottomYEnd: 0,
      topYStart: stairSpec.centralYStart + 1.06,
      topYEnd: stairSpec.centralYEnd + 1.06,
      walkableTop: true,
    });

    // Central foot & mid-landing lamp newel pedestals
    solidVolumes.push({
      kind: 'box',
      id: `stair_newel_foot_${side > 0 ? 'e' : 'w'}`,
      minX: side * stairSpec.cheekCenterX - 0.28,
      maxX: side * stairSpec.cheekCenterX + 0.28,
      minZ: -0.22,
      maxZ: 0.36,
      bottomY: 0,
      topY: stairSpec.centralYStart + 1.32,
      walkableTop: true,
    });
    solidVolumes.push({
      kind: 'box',
      id: `stair_newel_mid_${side > 0 ? 'e' : 'w'}`,
      minX: side * stairSpec.cheekCenterX - 0.28,
      maxX: side * stairSpec.cheekCenterX + 0.28,
      minZ: stairSpec.midZFront - 0.28,
      maxZ: stairSpec.midZFront + 0.28,
      bottomY: 0,
      topY: stairSpec.midY + 1.32,
      walkableTop: true,
    });
  }

  // 3B. Central Flight Solid Wedge Core (y=0 up to stair slope 0.85..3.25)
  solidVolumes.push({
    kind: 'slope_wedge',
    id: 'stair_central_core',
    axis: 'z',
    minX: -stairSpec.centralHalfWidth,
    maxX: stairSpec.centralHalfWidth,
    minZ: stairSpec.centralZEnd,
    maxZ: stairSpec.centralZStart,
    coordStart: stairSpec.centralZStart,
    coordEnd: stairSpec.centralZEnd,
    bottomYStart: 0,
    bottomYEnd: 0,
    topYStart: stairSpec.centralYStart,
    topYEnd: stairSpec.centralYEnd,
    walkableTop: true,
    stepUpHeight: 0.4,
  });

  // 3C. Solid Mid-Landing Core + North Rear Masonry Wall + North Terrace Center Balustrade
  solidVolumes.push({
    kind: 'box',
    id: 'stair_mid_landing_core',
    minX: -stairSpec.midHalfWidth,
    maxX: stairSpec.midHalfWidth,
    minZ: stairSpec.midZBack,
    maxZ: stairSpec.midZFront,
    bottomY: 0,
    topY: stairSpec.midY,
    walkableTop: true,
    stepUpHeight: 0.36,
  });
  solidVolumes.push({
    kind: 'box',
    id: 'stair_mid_back_wall_and_rail',
    minX: -stairSpec.midHalfWidth,
    maxX: stairSpec.midHalfWidth,
    minZ: stairSpec.midZBack - 0.2,
    maxZ: stairSpec.wingWalkZBack,
    bottomY: 0,
    topY: UPPER_GALLERY_Y + 1.02,
    walkableTop: true,
  });

  // 3D. Split Wing Flights, Flush Sloped Soffits, Vaulted Under-Wing Archways & Balustrades
  for (const side of [-1, 1]) {
    const tag = side > 0 ? 'e' : 'w';
    const wMinX = side > 0 ? stairSpec.wingXStart : -stairSpec.wingXEnd;
    const wMaxX = side > 0 ? stairSpec.wingXEnd : -stairSpec.wingXStart;

    // Mid-landing front connector balustrade (from ±2.45 to ±3.80 at z=-7.22)
    solidVolumes.push({
      kind: 'box',
      id: `stair_mid_front_bal_${tag}`,
      minX: side > 0 ? stairSpec.cheekCenterX : -stairSpec.wingXStart,
      maxX: side > 0 ? stairSpec.wingXStart : -stairSpec.cheekCenterX,
      minZ: stairSpec.wingWalkZFront,
      maxZ: stairSpec.midZFront + 0.2,
      bottomY: 0,
      topY: stairSpec.midY + 1.02,
      walkableTop: true,
    });

    // Wing walkable stair carriage wedge + vaulted arch ceiling underneath (exact barrel vault match!)
    solidVolumes.push({
      kind: 'slope_wedge',
      id: `stair_wing_flight_${tag}`,
      axis: 'abs_x',
      minX: wMinX,
      maxX: wMaxX,
      minZ: stairSpec.wingWalkZBack,
      maxZ: stairSpec.wingWalkZFront,
      coordStart: stairSpec.wingXStart,
      coordEnd: stairSpec.wingXEnd,
      bottomYStart: stairSpec.archSpringInnerY,
      bottomYEnd: stairSpec.archSpringOuterY,
      topYStart: stairSpec.wingYStart,
      topYEnd: stairSpec.wingYEnd,
      archCrownX: stairSpec.archCrownAbsX,
      archCrownY: stairSpec.archCrownY,
      walkableTop: true,
      stepUpHeight: 0.4,
    });

    // Under-wing vaulted arch ceiling + front sloped wing balustrade (z = -7.42..-7.00)
    solidVolumes.push({
      kind: 'slope_wedge',
      id: `stair_wing_front_arch_bal_${tag}`,
      axis: 'abs_x',
      minX: wMinX,
      maxX: wMaxX,
      minZ: stairSpec.wingWalkZFront,
      maxZ: stairSpec.midZFront + 0.2,
      coordStart: stairSpec.wingXStart,
      coordEnd: stairSpec.wingXEnd,
      bottomYStart: stairSpec.archSpringInnerY,
      bottomYEnd: stairSpec.archSpringOuterY,
      topYStart: stairSpec.wingYStart + 1.02,
      topYEnd: stairSpec.wingYEnd + 1.02,
      archCrownX: stairSpec.archCrownAbsX,
      archCrownY: stairSpec.archCrownY,
      walkableTop: true,
    });

    // Under-wing vaulted arch ceiling + solid back spandrel + north terrace rail (z = -10.02..-9.58)
    solidVolumes.push({
      kind: 'slope_wedge',
      id: `stair_wing_back_arch_wall_${tag}`,
      axis: 'abs_x',
      minX: wMinX,
      maxX: wMaxX,
      minZ: stairSpec.midZBack - 0.18,
      maxZ: stairSpec.wingWalkZBack,
      coordStart: stairSpec.wingXStart,
      coordEnd: stairSpec.wingXEnd,
      bottomYStart: stairSpec.archSpringInnerY,
      bottomYEnd: stairSpec.archSpringOuterY,
      topYStart: UPPER_GALLERY_Y + 1.02,
      topYEnd: UPPER_GALLERY_Y + 1.02,
      archCrownX: stairSpec.archCrownAbsX,
      archCrownY: stairSpec.archCrownY,
      walkableTop: true,
    });

    // Inner archway pier cheek wall flush with mid-landing (|x| = 3.80..4.24)
    solidVolumes.push({
      kind: 'box',
      id: `stair_arch_inner_pier_${tag}`,
      minX: side > 0 ? stairSpec.wingXStart : -stairSpec.archClearMinAbsX,
      maxX: side > 0 ? stairSpec.archClearMinAbsX : -stairSpec.wingXStart,
      minZ: stairSpec.midZBack - 0.18,
      maxZ: stairSpec.midZFront + 0.2,
      bottomY: 0,
      topY: stairSpec.midY,
      walkableTop: true,
    });

    // Twin outer archway piers at |x| = 8.18..8.64 (front z=-7.22 & back z=-9.80) rising into newel posts!
    for (const [pTag, pz] of [
      ['f', stairSpec.midZFront - 0.02],
      ['b', stairSpec.midZBack + 0.05],
    ] as const) {
      solidVolumes.push({
        kind: 'box',
        id: `stair_arch_outer_pier_${tag}_${pTag}`,
        minX: side > 0 ? stairSpec.archClearMaxAbsX : -stairSpec.archOuterPierAbsX - stairSpec.archPierHalfW,
        maxX: side > 0 ? stairSpec.archOuterPierAbsX + stairSpec.archPierHalfW : -stairSpec.archClearMaxAbsX,
        minZ: pz - 0.24,
        maxZ: pz + 0.24,
        bottomY: 0,
        topY: UPPER_GALLERY_Y + 1.08,
        walkableTop: true,
      });
    }

    // Corner upper landing floor slab (|x| = 8.60..11.00, z = -9.80..-7.20, open underneath!)
    solidVolumes.push({
      kind: 'box',
      id: `stair_corner_landing_${tag}`,
      minX: side > 0 ? stairSpec.wingXEnd : -11.0,
      maxX: side > 0 ? 11.0 : -stairSpec.wingXEnd,
      minZ: -9.8,
      maxZ: -7.2,
      bottomY: UPPER_GALLERY_Y - 0.36,
      topY: UPPER_GALLERY_Y,
      walkableTop: true,
      stepUpHeight: 0.36,
    });

    // Corner landing front balustrade (|x| = 8.60..11.00, z = -7.42..-7.02)
    solidVolumes.push({
      kind: 'box',
      id: `stair_corner_front_bal_${tag}`,
      minX: side > 0 ? stairSpec.wingXEnd : -11.0,
      maxX: side > 0 ? 11.0 : -stairSpec.wingXEnd,
      minZ: -7.42,
      maxZ: -7.02,
      bottomY: UPPER_GALLERY_Y,
      topY: UPPER_GALLERY_Y + 1.02,
      walkableTop: true,
    });

    // Newel posts at wing foot (±3.80, -7.22) and gallery corner (±11.00, -7.22)
    solidVolumes.push({
      kind: 'box',
      id: `stair_newel_wing_foot_${tag}`,
      minX: side * stairSpec.wingXStart - 0.25,
      maxX: side * stairSpec.wingXStart + 0.25,
      minZ: -7.47,
      maxZ: -6.97,
      bottomY: stairSpec.midY,
      topY: stairSpec.midY + 1.12,
      walkableTop: true,
    });
    solidVolumes.push({
      kind: 'box',
      id: `stair_newel_corner_${tag}`,
      minX: side * 11.0 - 0.25,
      maxX: side * 11.0 + 0.25,
      minZ: -7.47,
      maxZ: -6.97,
      bottomY: UPPER_GALLERY_Y - 0.36,
      topY: UPPER_GALLERY_Y + 1.12,
      walkableTop: true,
    });
  }

  // 3E. Upper Gallery Floor Slabs (underside head-bonks at y=4.64!) & Exact Balustrades
  solidVolumes.push({
    kind: 'box',
    id: 'deck_north_terrace',
    minX: -AISLE_OUTER_HALF_WIDTH,
    maxX: AISLE_OUTER_HALF_WIDTH,
    minZ: HALL_MIN_Z,
    maxZ: -9.8,
    bottomY: UPPER_GALLERY_Y - 0.36,
    topY: UPPER_GALLERY_Y,
    walkableTop: true,
    stepUpHeight: 0.36,
  });
  const southGalleryMinZ = HALL_MAX_Z - 2.9; // 37.4
  solidVolumes.push({
    kind: 'box',
    id: 'deck_south_gallery',
    minX: -AISLE_OUTER_HALF_WIDTH,
    maxX: AISLE_OUTER_HALF_WIDTH,
    minZ: southGalleryMinZ,
    maxZ: HALL_MAX_Z,
    bottomY: UPPER_GALLERY_Y - 0.36,
    topY: UPPER_GALLERY_Y,
    walkableTop: true,
    stepUpHeight: 0.36,
  });
  solidVolumes.push({
    kind: 'box',
    id: 'bal_south_gallery',
    minX: -HALL_HALF_WIDTH + 0.18,
    maxX: HALL_HALF_WIDTH - 0.18,
    minZ: southGalleryMinZ - 0.2,
    maxZ: southGalleryMinZ + 0.2,
    bottomY: UPPER_GALLERY_Y,
    topY: UPPER_GALLERY_Y + 1.02,
    walkableTop: true,
  });
  for (const side of [-1, 1]) {
    const tag = side > 0 ? 'e' : 'w';
    solidVolumes.push({
      kind: 'box',
      id: `deck_side_gallery_${tag}`,
      minX: side > 0 ? 11.0 : -AISLE_OUTER_HALF_WIDTH,
      maxX: side > 0 ? AISLE_OUTER_HALF_WIDTH : -11.0,
      minZ: -9.8,
      maxZ: southGalleryMinZ,
      bottomY: UPPER_GALLERY_Y - 0.36,
      topY: UPPER_GALLERY_Y,
      walkableTop: true,
      stepUpHeight: 0.36,
    });
    solidVolumes.push({
      kind: 'box',
      id: `bal_side_gallery_${tag}`,
      minX: side * (HALL_HALF_WIDTH - 0.2) - 0.2,
      maxX: side * (HALL_HALF_WIDTH - 0.2) + 0.2,
      minZ: -7.25,
      maxZ: southGalleryMinZ,
      bottomY: UPPER_GALLERY_Y,
      topY: UPPER_GALLERY_Y + 1.02,
      walkableTop: true,
    });
  }

  // Structural floor slabs for 1st-floor Bay 5 & Bay 7 Game Wings (prevents falling through & underside head-bonk/clipping)
  solidVolumes.push({
    kind: 'box',
    id: 'upper_west_game_wing_slab',
    minX: -29.4,
    maxX: -AISLE_OUTER_HALF_WIDTH,
    minZ: 13.7,
    maxZ: 23.5,
    bottomY: UPPER_GALLERY_Y - 0.36,
    topY: UPPER_GALLERY_Y,
    walkableTop: true,
    stepUpHeight: 0.36,
  });
  solidVolumes.push({
    kind: 'box',
    id: 'upper_east_game_wing_slab',
    minX: AISLE_OUTER_HALF_WIDTH,
    maxX: 29.4,
    minZ: 13.7,
    maxZ: 23.5,
    bottomY: UPPER_GALLERY_Y - 0.36,
    topY: UPPER_GALLERY_Y,
    walkableTop: true,
    stepUpHeight: 0.36,
  });
  solidVolumes.push({
    kind: 'box',
    id: 'upper_west_organhaendler_slab',
    minX: -29.4,
    maxX: -AISLE_OUTER_HALF_WIDTH,
    minZ: 26.1,
    maxZ: 35.9,
    bottomY: UPPER_GALLERY_Y - 0.36,
    topY: UPPER_GALLERY_Y,
    walkableTop: true,
    stepUpHeight: 0.36,
  });
  solidVolumes.push({
    kind: 'box',
    id: 'upper_east_silvester_slab',
    minX: AISLE_OUTER_HALF_WIDTH,
    maxX: 29.4,
    minZ: 26.1,
    maxZ: 35.9,
    bottomY: UPPER_GALLERY_Y - 0.36,
    topY: UPPER_GALLERY_Y,
    walkableTop: true,
    stepUpHeight: 0.36,
  });

  // 4. South Wall & Skyline Gauntlet Archway (z = +HALL_MAX_Z, opening toward +Z)
  const halfDoor = DOOR_OPENING_WIDTH / 2;
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: HALL_MAX_Z,
    bx: -halfDoor,
    bz: HALL_MAX_Z,
    radius: 0.35,
  });
  walls.push({
    ax: halfDoor,
    az: HALL_MAX_Z,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: HALL_MAX_Z,
    radius: 0.35,
  });
  walls.push({ ax: -3.2, az: HALL_MAX_Z + 0.25, bx: -3.2, bz: HALL_MAX_Z + 4.5, radius: 0.3, maxY: 3.0 });
  walls.push({ ax: 3.2, az: HALL_MAX_Z + 0.25, bx: 3.2, bz: HALL_MAX_Z + 4.5, radius: 0.3, maxY: 3.0 });

  pillars.push({ x: -3.85, z: HALL_MAX_Z - 1.35, radius: 1.05, maxY: 3.0 });

  const parkour: ParkourPlacement = {
    bayIndex: 99,
    angle: Math.PI,
    forwardX: 0,
    forwardZ: 1,
    rightX: -1,
    rightZ: 0,
    doorX: 0,
    doorZ: HALL_MAX_Z,
    startX: 0,
    startZ: HALL_MAX_Z + 1.8,
    approachX: 0,
    approachZ: HALL_MAX_Z - 3.6,
  };

  // 5. Walkable Multi-Level Surfaces (Exact Bounds Matched 1:1 to Stair Spec)
  const walkableSurfaces: AtriumWalkableSurface[] = [
    {
      id: 'stair_foot_curve',
      kind: 'radial_stairs',
      minX: -stairSpec.footMaxRadius,
      maxX: stairSpec.footMaxRadius,
      minZ: 0.0,
      maxZ: stairSpec.footMaxRadius,
      yStart: 0.0,
      yEnd: stairSpec.footTopY,
      centerX: stairSpec.footCenterX,
      centerZ: stairSpec.footCenterZ,
      minRadius: stairSpec.centralHalfWidth,
      maxRadius: stairSpec.footMaxRadius,
    },
    {
      id: 'stair_foot_core',
      kind: 'flat',
      minX: -stairSpec.centralHalfWidth,
      maxX: stairSpec.centralHalfWidth,
      minZ: 0.0,
      maxZ: stairSpec.centralHalfWidth,
      yStart: stairSpec.footTopY,
      yEnd: stairSpec.footTopY,
      centerX: 0,
      centerZ: 0,
      maxRadius: stairSpec.centralHalfWidth,
    },
    {
      id: 'stair_main_flight',
      kind: 'ramp_z',
      minX: -stairSpec.centralHalfWidth,
      maxX: stairSpec.centralHalfWidth,
      minZ: stairSpec.centralZEnd,
      maxZ: stairSpec.centralZStart,
      yStart: stairSpec.centralYStart,
      yEnd: stairSpec.centralYEnd,
    },
    {
      id: 'mid_landing',
      kind: 'flat',
      minX: -stairSpec.midHalfWidth,
      maxX: stairSpec.midHalfWidth,
      minZ: stairSpec.wingWalkZBack,
      maxZ: stairSpec.wingWalkZFront,
      yStart: stairSpec.midY,
      yEnd: stairSpec.midY,
    },
    {
      id: 'stair_west_wing',
      kind: 'ramp_x',
      minX: -stairSpec.wingXEnd,
      maxX: -stairSpec.wingXStart,
      minZ: stairSpec.wingWalkZBack,
      maxZ: stairSpec.wingWalkZFront,
      yStart: stairSpec.wingYStart,
      yEnd: stairSpec.wingYEnd,
    },
    {
      id: 'stair_east_wing',
      kind: 'ramp_x',
      minX: stairSpec.wingXStart,
      maxX: stairSpec.wingXEnd,
      minZ: stairSpec.wingWalkZBack,
      maxZ: stairSpec.wingWalkZFront,
      yStart: stairSpec.wingYStart,
      yEnd: stairSpec.wingYEnd,
    },
    {
      id: 'west_corner_landing',
      kind: 'flat',
      minX: -AISLE_OUTER_HALF_WIDTH,
      maxX: -stairSpec.wingXEnd,
      minZ: -9.8,
      maxZ: stairSpec.wingWalkZFront,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'east_corner_landing',
      kind: 'flat',
      minX: stairSpec.wingXEnd,
      maxX: AISLE_OUTER_HALF_WIDTH,
      minZ: -9.8,
      maxZ: stairSpec.wingWalkZFront,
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
      minZ: HALL_MIN_Z,
      maxZ: HALL_MAX_Z,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'east_upper_gallery',
      kind: 'flat',
      minX: 11.0,
      maxX: 14.2,
      minZ: HALL_MIN_Z,
      maxZ: HALL_MAX_Z,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'south_upper_gallery',
      kind: 'flat',
      minX: -14.2,
      maxX: 14.2,
      minZ: southGalleryMinZ,
      maxZ: HALL_MAX_Z,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_west_sunline_drift',
      kind: 'flat',
      minX: -29.4,
      maxX: -AISLE_OUTER_HALF_WIDTH,
      minZ: 13.7,
      maxZ: 23.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_east_stickman_fighter',
      kind: 'flat',
      minX: AISLE_OUTER_HALF_WIDTH,
      maxX: 29.4,
      minZ: 13.7,
      maxZ: 23.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_west_organhaendler',
      kind: 'flat',
      minX: -29.4,
      maxX: -AISLE_OUTER_HALF_WIDTH,
      minZ: 26.1,
      maxZ: 35.9,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_east_silvester',
      kind: 'flat',
      minX: AISLE_OUTER_HALF_WIDTH,
      maxX: 29.4,
      minZ: 26.1,
      maxZ: 35.9,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_west_library',
      kind: 'flat',
      minX: -28.0,
      maxX: -14.2,
      minZ: -11.5,
      maxZ: -0.9,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_west_passage',
      kind: 'flat',
      minX: -23.6,
      maxX: -20.2,
      minZ: -0.9,
      maxZ: 0.9,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_west_gallery',
      kind: 'flat',
      minX: -28.0,
      maxX: -14.2,
      minZ: 0.9,
      maxZ: 11.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_east_observatory',
      kind: 'flat',
      minX: 14.2,
      maxX: 28.0,
      minZ: -11.5,
      maxZ: -0.9,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_east_passage',
      kind: 'flat',
      minX: 20.2,
      maxX: 23.6,
      minZ: -0.9,
      maxZ: 0.9,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_east_vault',
      kind: 'flat',
      minX: 14.2,
      maxX: 28.0,
      minZ: 0.9,
      maxZ: 11.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'upper_vault_sanctum',
      kind: 'flat',
      minX: 28.0,
      maxX: 32.2,
      minZ: 3.9,
      maxZ: 8.5,
      yStart: UPPER_GALLERY_Y,
      yEnd: UPPER_GALLERY_Y,
    },
  ];

  return {
    hallHalfWidth: HALL_HALF_WIDTH,
    aisleOuterHalfWidth: AISLE_OUTER_HALF_WIDTH,
    hallHalfLength: HALL_HALF_LENGTH,
    hallMinZ: HALL_MIN_Z,
    hallMaxZ: HALL_MAX_Z,
    hallCenterZ: HALL_CENTER_Z,
    hallLength: HALL_LENGTH,
    baySpacing: BAY_SPACING,
    bayZCenters: BAY_Z_CENTERS,
    gardenBedCenters: gardenCenters,
    upperGalleryY: UPPER_GALLERY_Y,
    midLandingY: MID_LANDING_Y,
    doorOpeningWidth: DOOR_OPENING_WIDTH,
    roomWidth: ROOM_WIDTH,
    roomDepth: ROOM_DEPTH,
    fountainCenter,
    spawnPosition: new THREE.Vector3(0, 0, 21.8),
    spawnYaw: 0,
    arcadeBays,
    rooms,
    upperRooms,
    wardrobe,
    benches,
    secretSwitches,
    relics,
    parkour,
    stairSpec,
    solidVolumes,
    walkableSurfaces,
    walls,
    pillars,
  };
}
