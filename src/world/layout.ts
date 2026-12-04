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

export interface SecretSwitchSpec {
  id: string;
  roomId: UpperRoomTheme;
  label: string;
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
  fountainCenter: THREE.Vector2;
  spawnPosition: THREE.Vector3;
  spawnYaw: number;
  arcadeBays: ArcadeBaySlot[];
  rooms: RoomPlacement[];
  upperRooms: UpperRoomPlacement[];
  secretSwitches: SecretSwitchSpec[];
  relics: RelicSpec[];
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
const UPPER_ROOM_DEPTH = 13.8;
const TELEPORTER_LOCAL_Z = 7.8;

/**
 * Computes the multi-level Lobby Atrium layout:
 * - Ground mosaic hall with Conservatory Garden beds & central Marble Water Fountain
 * - West/East arcade portal wings (Pathogenesis, Infinite Mario, GaslightTogether, Stickman2DPlatformer)
 * - Walkable curved marble staircase & split flights up to the 1st Floor (y = 5.0)
 * - Four decorated 1st-floor rooms (Grand Library, Art Gallery, Celestial Observatory, Treasury Vault),
 *   secret connecting passages, 4 hidden switches, and 8 collectible relics
 * - South archway into the Skyline Gauntlet Jump & Run
 */
export function buildWorldLayout(games: GameEntry[]): WorldLayout {
  const walls: WallSegment[] = [];
  const pillars: CircleCollider[] = [];
  const rooms: RoomPlacement[] = [];
  const arcadeBays: ArcadeBaySlot[] = [];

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

  // 1. West & East Ground-Floor Arcade Piers + Upper Gallery Columns
  const pierZPositions = [-15.5, -9.3, -3.1, 3.1, 9.3, 15.5];
  for (const pz of pierZPositions) {
    pillars.push({ x: -HALL_HALF_WIDTH, z: pz, radius: 0.65, minY: 0, maxY: 4.8 });
    pillars.push({ x: HALL_HALF_WIDTH, z: pz, radius: 0.65, minY: 0, maxY: 4.8 });
    if (Math.abs(pz) < 15.0) {
      pillars.push({ x: -HALL_HALF_WIDTH, z: pz, radius: 0.42, minY: 4.4, maxY: 11.2 });
      pillars.push({ x: HALL_HALF_WIDTH, z: pz, radius: 0.42, minY: 4.4, maxY: 11.2 });
    }
  }

  // Ground-floor Game Wings & Arcade Outer Walls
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
      const game = slotMap.get(`${side}:${slotIndex}`) ?? null;
      const zMin = zCenter - BAY_SPACING / 2;
      const zMax = zCenter + BAY_SPACING / 2;
      let roomPlacement: RoomPlacement | null = null;

      if (game) {
        const halfDoor = DOOR_OPENING_WIDTH / 2;
        const halfRoom = ROOM_WIDTH / 2;

        // Ground-floor doorway facade segments along outer arcade wall
        walls.push({
          ax: outerX,
          az: zMin,
          bx: outerX,
          bz: zCenter - halfDoor,
          radius: 0.32,
          minY: 0,
          maxY: 4.3,
        });
        walls.push({
          ax: outerX,
          az: zCenter + halfDoor,
          bx: outerX,
          bz: zMax,
          radius: 0.32,
          minY: 0,
          maxY: 4.3,
        });

        const toWorld = (lx: number, lz: number): [number, number] => [
          outerX + rightX * lx + forwardX * lz,
          zCenter + rightZ * lx + forwardZ * lz,
        ];

        // Ground room shell colliders (capped cleanly below y = 4.72 under the 1st floor)
        const [rl1x, rl1z] = toWorld(-halfRoom, 0.25);
        const [rl2x, rl2z] = toWorld(-halfRoom, ROOM_DEPTH);
        walls.push({ ax: rl1x, az: rl1z, bx: rl2x, bz: rl2z, radius: 0.35, minY: 0, maxY: 4.72 });

        const [rr1x, rr1z] = toWorld(halfRoom, 0.25);
        const [rr2x, rr2z] = toWorld(halfRoom, ROOM_DEPTH);
        walls.push({ ax: rr1x, az: rr1z, bx: rr2x, bz: rr2z, radius: 0.35, minY: 0, maxY: 4.72 });

        walls.push({ ax: rl2x, az: rl2z, bx: rr2x, bz: rr2z, radius: 0.35, minY: 0, maxY: 4.72 });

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
          minY: 0,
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

  // Solid Upper Outer Wall along X = ±14.2 with carved doorways at z = -6.2 and z = +6.2
  const halfUpperDoor = DOOR_OPENING_WIDTH / 2;
  for (const outerX of [-AISLE_OUTER_HALF_WIDTH, AISLE_OUTER_HALF_WIDTH]) {
    // North solid section: z = -15.5 .. -8.0
    walls.push({ ax: outerX, az: -HALL_HALF_LENGTH, bx: outerX, bz: -6.2 - halfUpperDoor, radius: 0.34, minY: 4.5, maxY: 11.0 });
    // Center solid section: z = -4.4 .. +4.4
    walls.push({ ax: outerX, az: -6.2 + halfUpperDoor, bx: outerX, bz: 6.2 - halfUpperDoor, radius: 0.34, minY: 4.5, maxY: 11.0 });
    // South solid section: z = +8.0 .. +15.5
    walls.push({ ax: outerX, az: 6.2 + halfUpperDoor, bx: outerX, bz: HALL_HALF_LENGTH, radius: 0.34, minY: 4.5, maxY: 11.0 });
  }

  // Upper Room Shells & Secret Passage Colliders (minY: 4.5, maxY: 10.2)
  // West Upper Side (x: -14.2 .. -28.0)
  // Grand Library outer perimeter (z: -11.5 .. -0.9, x: -14.2 .. -28.0)
  walls.push({ ax: -14.4, az: -11.5, bx: -28.0, bz: -11.5, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Library North
  walls.push({ ax: -28.0, az: -11.5, bx: -28.0, bz: -0.9, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Library Back
  // Library South wall (z = -0.9) split around West Secret Passage opening (x: -23.0 .. -20.8)
  walls.push({ ax: -14.4, az: -0.9, bx: -20.8, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -23.0, az: -0.9, bx: -28.0, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -20.8, az: -0.9, bx: -23.0, bz: -0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_library_bookcase' });

  // West Secret Passage side walls (x = -20.2 & x = -23.6, z: -0.9 .. +0.9)
  walls.push({ ax: -20.2, az: -0.9, bx: -20.2, bz: 0.9, radius: 0.24, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -23.6, az: -0.9, bx: -23.6, bz: 0.9, radius: 0.24, minY: 4.5, maxY: 10.2 });

  // Art Gallery outer perimeter (z: +0.9 .. +11.5, x: -14.2 .. -28.0)
  walls.push({ ax: -14.4, az: 11.5, bx: -28.0, bz: 11.5, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Gallery South
  walls.push({ ax: -28.0, az: 0.9, bx: -28.0, bz: 11.5, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Gallery Back
  // Gallery North wall (z = +0.9) split around West Secret Passage opening (x: -23.0 .. -20.8)
  walls.push({ ax: -14.4, az: 0.9, bx: -20.8, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -23.0, az: 0.9, bx: -28.0, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: -20.8, az: 0.9, bx: -23.0, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_gallery_painting' });

  // East Upper Side (x: +14.2 .. +28.0 + Sanctum to +32.2)
  // Celestial Observatory outer perimeter (z: -11.5 .. -0.9, x: +14.2 .. +28.0)
  walls.push({ ax: 14.4, az: -11.5, bx: 28.0, bz: -11.5, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Obs North
  walls.push({ ax: 28.0, az: -11.5, bx: 28.0, bz: -0.9, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Obs Back
  // Obs South wall (z = -0.9) split around East Secret Passage opening (x: +20.8 .. +23.0)
  walls.push({ ax: 14.4, az: -0.9, bx: 20.8, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 23.0, az: -0.9, bx: 28.0, bz: -0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 20.8, az: -0.9, bx: 23.0, bz: -0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_observatory_hatch' });

  // East Secret Passage side walls (x = +20.2 & x = +23.6, z: -0.9 .. +0.9)
  walls.push({ ax: 20.2, az: -0.9, bx: 20.2, bz: 0.9, radius: 0.24, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 23.6, az: -0.9, bx: 23.6, bz: 0.9, radius: 0.24, minY: 4.5, maxY: 10.2 });

  // Treasury Vault outer perimeter (z: +0.9 .. +11.5, x: +14.2 .. +28.0) + Back Strongroom (x: +28.0 .. +32.2, z: +3.9 .. +8.5)
  walls.push({ ax: 14.4, az: 11.5, bx: 28.0, bz: 11.5, radius: 0.32, minY: 4.5, maxY: 10.2 }); // Vault South
  // Vault North wall (z = +0.9) split around East Secret Passage opening (x: +20.8 .. +23.0)
  walls.push({ ax: 14.4, az: 0.9, bx: 20.8, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 23.0, az: 0.9, bx: 28.0, bz: 0.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 20.8, az: 0.9, bx: 23.0, bz: 0.9, radius: 0.26, minY: 4.5, maxY: 10.2, doorId: 'door_vault_passage' });

  // Vault Back wall (x = +28.0) split around Inner Strongroom Safe Door (z: +5.1 .. +7.3)
  walls.push({ ax: 28.0, az: 0.9, bx: 28.0, bz: 5.1, radius: 0.3, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: 7.3, bx: 28.0, bz: 11.5, radius: 0.3, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: 5.1, bx: 28.0, bz: 7.3, radius: 0.28, minY: 4.5, maxY: 10.2, doorId: 'door_vault_safe' });

  // Vault Inner Sanctum Strongroom shell (x: +28.0 .. +32.2, z: +3.9 .. +8.5)
  walls.push({ ax: 28.0, az: 3.9, bx: 32.2, bz: 3.9, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 28.0, az: 8.5, bx: 32.2, bz: 8.5, radius: 0.28, minY: 4.5, maxY: 10.2 });
  walls.push({ ax: 32.2, az: 3.9, bx: 32.2, bz: 8.5, radius: 0.3, minY: 4.5, maxY: 10.2 });

  // 4 Secret Interactive Switches
  const secretSwitches: SecretSwitchSpec[] = [
    {
      id: 'switch_library',
      roomId: 'library',
      label: 'Pull the tilted Emerald Codex on the Library shelf',
      x: -19.6,
      y: UPPER_GALLERY_Y + 1.25,
      z: -1.45,
      doorIds: ['door_library_bookcase'],
    },
    {
      id: 'switch_gallery',
      roomId: 'gallery',
      label: 'Shift the crooked Atrium Blueprint painting',
      x: -24.1,
      y: UPPER_GALLERY_Y + 1.4,
      z: 1.45,
      doorIds: ['door_gallery_painting'],
    },
    {
      id: 'switch_observatory',
      roomId: 'observatory',
      label: 'Align the Brass Orrery lever',
      x: 21.9,
      y: UPPER_GALLERY_Y + 1.15,
      z: -3.25,
      doorIds: ['door_observatory_hatch'],
    },
    {
      id: 'switch_vault',
      roomId: 'vault',
      label: 'Turn the Twin Brass Vault Gear dial',
      x: 27.3,
      y: UPPER_GALLERY_Y + 1.3,
      z: 3.95,
      doorIds: ['door_vault_safe', 'door_vault_passage'],
    },
  ];

  // 8 Collectible Relics scattered through the 4 Upper Rooms + Secret Passages & Sanctum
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
  ];

  // 2. North Wall (Upper Terrace Back Wall + Statue Pedestal + Ground Under-Stair Wall)
  walls.push({
    ax: -AISLE_OUTER_HALF_WIDTH,
    az: -HALL_HALF_LENGTH,
    bx: AISLE_OUTER_HALF_WIDTH,
    bz: -HALL_HALF_LENGTH,
    radius: 0.4,
  });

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
  for (const sx of [-6.2, 6.2]) {
    walls.push({ ax: sx - 1.8, az: -11.4, bx: sx - 1.8, bz: -13.4, radius: 0.28, maxY: 4.3 });
    walls.push({ ax: sx + 1.8, az: -11.4, bx: sx + 1.8, bz: -13.4, radius: 0.28, maxY: 4.3 });
    walls.push({ ax: sx - 1.8, az: -13.4, bx: sx + 1.8, bz: -13.4, radius: 0.3, maxY: 4.3 });
  }

  pillars.push({ x: 0, z: -13.8, radius: 1.75, minY: 4.3 });
  pillars.push({ x: -2.4, z: -13.2, radius: 0.45, minY: 4.3 });
  pillars.push({ x: 2.4, z: -13.2, radius: 0.45, minY: 4.3 });

  // 2B. Ground Courtyard Conservatory Garden & Water Fountain Colliders
  const fountainCenter = new THREE.Vector2(0, 7.0);
  pillars.push({ x: fountainCenter.x, z: fountainCenter.y, radius: 2.22, minY: 0, maxY: 3.4 });

  // 4 Symmetrical Parterre Garden Beds (center x = ±6.0, z = +4.4 and +9.6, width 3.3m, depth 2.3m)
  const gardenCenters: Array<[number, number]> = [
    [-6.0, 4.4],
    [6.0, 4.4],
    [-6.0, 9.6],
    [6.0, 9.6],
  ];
  for (const [gx, gz] of gardenCenters) {
    const hw = 1.6;
    const hd = 1.1;
    walls.push({ ax: gx - hw, az: gz - hd, bx: gx + hw, bz: gz - hd, radius: 0.2, minY: 0, maxY: 2.8 });
    walls.push({ ax: gx - hw, az: gz + hd, bx: gx + hw, bz: gz + hd, radius: 0.2, minY: 0, maxY: 2.8 });
    walls.push({ ax: gx - hw, az: gz - hd, bx: gx - hw, bz: gz + hd, radius: 0.2, minY: 0, maxY: 2.8 });
    walls.push({ ax: gx + hw, az: gz - hd, bx: gx + hw, bz: gz + hd, radius: 0.2, minY: 0, maxY: 2.8 });
  }
  // 2 Marble Garden Benches flanking the Fountain Crosswalk at x = ±3.4, z = 7.0
  for (const bx of [-3.35, 3.35]) {
    walls.push({ ax: bx, az: 6.35, bx, bz: 7.65, radius: 0.34, minY: 0, maxY: 1.4 });
  }

  // 3. Central Staircase & Split Upper Flights Balustrade Colliders
  walls.push({ ax: -2.35, az: 0.1, bx: -2.35, bz: -7.2, radius: 0.25, minY: 0, maxY: 2.8 });
  walls.push({ ax: 2.35, az: 0.1, bx: 2.35, bz: -7.2, radius: 0.25, minY: 0, maxY: 2.8 });
  walls.push({ ax: -8.6, az: -7.2, bx: -2.35, bz: -7.2, radius: 0.25, minY: 0, maxY: 3.1 });
  walls.push({ ax: 2.35, az: -7.2, bx: 8.6, bz: -7.2, radius: 0.25, minY: 0, maxY: 3.1 });

  walls.push({ ax: -2.38, az: 0.1, bx: -2.38, bz: -7.25, radius: 0.22, minY: 0.4, maxY: 4.3 });
  walls.push({ ax: 2.38, az: 0.1, bx: 2.38, bz: -7.25, radius: 0.22, minY: 0.4, maxY: 4.3 });
  walls.push({ ax: -8.6, az: -7.25, bx: -2.38, bz: -7.25, radius: 0.22, minY: 2.9, maxY: 6.1 });
  walls.push({ ax: 2.38, az: -7.25, bx: 8.6, bz: -7.25, radius: 0.22, minY: 2.9, maxY: 6.1 });
  walls.push({ ax: -8.6, az: -9.85, bx: 8.6, bz: -9.85, radius: 0.24, minY: 2.9, maxY: 6.1 });

  pillars.push({ x: -2.42, z: 0.05, radius: 0.46, minY: 0, maxY: 2.4 });
  pillars.push({ x: 2.42, z: 0.05, radius: 0.46, minY: 0, maxY: 2.4 });
  pillars.push({ x: -2.42, z: -7.2, radius: 0.46, minY: 2.8, maxY: 4.8 });
  pillars.push({ x: 2.42, z: -7.2, radius: 0.46, minY: 2.8, maxY: 4.8 });

  // Upper Gallery Balustrade Railings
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
  walls.push({ ax: -3.2, az: HALL_HALF_LENGTH + 0.25, bx: -3.2, bz: HALL_HALF_LENGTH + 4.5, radius: 0.3, maxY: 3.0 });
  walls.push({ ax: 3.2, az: HALL_HALF_LENGTH + 0.25, bx: 3.2, bz: HALL_HALF_LENGTH + 4.5, radius: 0.3, maxY: 3.0 });

  pillars.push({ x: -3.85, z: HALL_HALF_LENGTH - 1.35, radius: 1.05, maxY: 3.0 });

  const parkour: ParkourPlacement = {
    bayIndex: 99,
    angle: Math.PI,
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

  // 5. Walkable Multi-Level Surfaces (Stairs, Galleries, Upper Rooms, Secret Passages & Sanctum)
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
      yStart: 0.85,
      yEnd: MID_LANDING_Y,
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
      yStart: MID_LANDING_Y,
      yEnd: UPPER_GALLERY_Y,
    },
    {
      id: 'stair_east_wing',
      kind: 'ramp_x',
      minX: 3.8,
      maxX: 8.6,
      minZ: -9.8,
      maxZ: -7.2,
      yStart: MID_LANDING_Y,
      yEnd: UPPER_GALLERY_Y,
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
    // Upper 1st-Floor Rooms & Secret Passages (y = 5.0)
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
    baySpacing: BAY_SPACING,
    bayZCenters: BAY_Z_CENTERS,
    upperGalleryY: UPPER_GALLERY_Y,
    midLandingY: MID_LANDING_Y,
    doorOpeningWidth: DOOR_OPENING_WIDTH,
    roomWidth: ROOM_WIDTH,
    roomDepth: ROOM_DEPTH,
    fountainCenter,
    spawnPosition: new THREE.Vector3(0, 0, 11.4),
    spawnYaw: 0,
    arcadeBays,
    rooms,
    upperRooms,
    secretSwitches,
    relics,
    parkour,
    walkableSurfaces,
    walls,
    pillars,
  };
}
