import * as THREE from 'three';
import type {
  AtriumWalkableSurface,
  CircleCollider,
  ParkourPlacement,
  RoomPlacement,
  SecretSwitchSpec,
  UpperRoomPlacement,
  WallSegment,
  WorldLayout,
} from '../world/layout';
import type { ParkourObstacleBox, ParkourPlatformBox, ParkourSurface } from '../world/parkour';

const PLAYER_RADIUS = 0.55;
const PARKOUR_OBSTACLE_RADIUS = 0.3;
const PLAYER_HEIGHT = 1.82;
const FOOT_CONTACT_RADIUS = 0.28;
const STAIR_STEP_TOLERANCE = 0.58;

/**
 * Resolves level-aware sliding circle-vs-capsule-wall and circle-vs-pillar collisions in XZ.
 * Toggleable secret doors (`w.doorId`) are skipped when present in `openDoors`.
 */
export function resolvePlayerCollisions(
  position: THREE.Vector3,
  walls: WallSegment[],
  pillars: CircleCollider[],
  openDoors?: ReadonlySet<string>
) {
  const playerFootY = position.y;
  const playerHeadY = position.y + 1.65;

  for (let iter = 0; iter < 3; iter++) {
    // 1. Capsule wall segments
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.doorId && openDoors?.has(w.doorId)) continue;
      if (w.minY !== undefined && playerHeadY < w.minY) continue;
      if (w.maxY !== undefined && playerFootY > w.maxY) continue;

      const abx = w.bx - w.ax;
      const abz = w.bz - w.az;
      const abLenSq = abx * abx + abz * abz;
      if (abLenSq < 1e-6) continue;

      const apx = position.x - w.ax;
      const apz = position.z - w.az;
      const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq));

      const closestX = w.ax + abx * t;
      const closestZ = w.az + abz * t;
      const dx = position.x - closestX;
      const dz = position.z - closestZ;
      const distSq = dx * dx + dz * dz;
      const minDist = PLAYER_RADIUS + w.radius;

      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = minDist - dist;
          position.x += (dx / dist) * push;
          position.z += (dz / dist) * push;
        } else {
          position.x += minDist;
        }
      }
    }

    // 2. Cylindrical pillars & props
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      if (p.minY !== undefined && playerHeadY < p.minY) continue;
      if (p.maxY !== undefined && playerFootY > p.maxY) continue;

      const dx = position.x - p.x;
      const dz = position.z - p.z;
      const distSq = dx * dx + dz * dz;
      const minDist = PLAYER_RADIUS + p.radius;

      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = minDist - dist;
          position.x += (dx / dist) * push;
          position.z += (dz / dist) * push;
        } else {
          position.z += minDist;
        }
      }
    }
  }
}

function sampleWalkableSurfaceHeight(
  s: AtriumWalkableSurface,
  x: number,
  z: number
): number | null {
  const pad = 0.22;
  if (x < s.minX - pad || x > s.maxX + pad || z < s.minZ - pad || z > s.maxZ + pad) {
    return null;
  }

  if (s.kind === 'flat') {
    if (s.maxRadius !== undefined && s.centerX !== undefined && s.centerZ !== undefined) {
      const r = Math.hypot(x - s.centerX, z - s.centerZ);
      if (r > s.maxRadius + 0.15) return null;
    }
    return s.yStart;
  }

  if (s.kind === 'radial_stairs') {
    const cx = s.centerX ?? 0;
    const cz = s.centerZ ?? 0;
    const r = Math.hypot(x - cx, z - cz);
    const minR = s.minRadius ?? 2.2;
    const maxR = s.maxRadius ?? 3.45;
    if (r > maxR + 0.12 || z < s.minZ - 0.1) return null;
    const t = Math.max(0, Math.min(1, (maxR - r) / (maxR - minR)));
    return s.yStart + (s.yEnd - s.yStart) * t;
  }

  if (s.kind === 'ramp_z') {
    const span = Math.max(0.01, s.maxZ - s.minZ);
    const t = Math.max(0, Math.min(1, (s.maxZ - z) / span));
    return s.yStart + (s.yEnd - s.yStart) * t;
  }

  if (s.kind === 'ramp_x') {
    const span = Math.max(0.01, s.maxX - s.minX);
    const risesTowardMinX = Math.abs(s.minX) > Math.abs(s.maxX);
    const t = risesTowardMinX
      ? Math.max(0, Math.min(1, (s.maxX - x) / span))
      : Math.max(0, Math.min(1, (x - s.minX) / span));
    return s.yStart + (s.yEnd - s.yStart) * t;
  }

  return null;
}

export interface VerticalPhysicsResult {
  grounded: boolean;
  surface: ParkourSurface;
  bounced: boolean;
  headBonked: boolean;
  landedStage: number | null;
  reachedGoal: boolean;
  fellInAbyss: boolean;
  inParkourCourse: boolean;
  pastStartGate: boolean;
}

/**
 * Resolves Minecraft-tuned 3D vertical gravity (-31.5 m/s^2), walkable Lobby Atrium
 * staircases & upper gallery balconies/rooms, parkour platforms, bounce/ice pads, and abyss resets.
 */
export function resolveVerticalPhysics(
  feetPos: THREE.Vector3,
  prevFeetY: number,
  velocityY: number,
  dt: number,
  parkour: ParkourPlacement,
  walkableSurfaces: AtriumWalkableSurface[],
  platforms: ParkourPlatformBox[],
  obstacles: ParkourObstacleBox[],
  gravityScale = 1
): { nextFeetY: number; nextVy: number; result: VerticalPhysicsResult } {
  const GRAVITY = -31.5 * gravityScale;
  let nextVy = velocityY + GRAVITY * dt;
  let nextFeetY = feetPos.y + nextVy * dt;

  const relX = feetPos.x - parkour.doorX;
  const relZ = feetPos.z - parkour.doorZ;
  const alongForward = relX * parkour.forwardX + relZ * parkour.forwardZ;
  let lx = relX * parkour.rightX + relZ * parkour.rightZ;
  let lz = -alongForward;

  const inParkourCourse = alongForward > 0.15;
  const pastStartGate = alongForward > 3.9 && Math.abs(lx) < 12.5 && alongForward < 63;

  let grounded = false;
  let surface: ParkourSurface = 'normal';
  let bounced = false;
  let headBonked = false;
  let landedStage: number | null = null;
  let reachedGoal = false;

  if (!inParkourCourse) {
    let bestAtriumY = 0;

    for (let i = 0; i < walkableSurfaces.length; i++) {
      const h = sampleWalkableSurfaceHeight(walkableSurfaces[i], feetPos.x, feetPos.z);
      if (h === null) continue;
      if (prevFeetY >= h - STAIR_STEP_TOLERANCE && nextFeetY <= h + 0.14 && nextVy <= 3.5) {
        if (h > bestAtriumY) {
          bestAtriumY = h;
        }
      }
    }

    if (nextFeetY <= bestAtriumY + 0.04 && (nextVy <= 0.6 || bestAtriumY > prevFeetY)) {
      if (nextFeetY <= bestAtriumY) {
        nextFeetY = bestAtriumY;
        nextVy = Math.max(0, nextVy);
        if (nextVy <= 0.6) {
          nextVy = 0;
          grounded = true;
        }
      }
    }

    if (nextFeetY <= 0) {
      nextFeetY = 0;
      nextVy = 0;
      grounded = true;
    }
  } else {
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const hitX = Math.abs(lx - obs.lx) < obs.halfW + PARKOUR_OBSTACLE_RADIUS;
      const hitZ = Math.abs(lz - obs.lz) < obs.halfD + PARKOUR_OBSTACLE_RADIUS;
      if (!hitX || !hitZ) continue;

      const prevHeadY = prevFeetY + PLAYER_HEIGHT;
      const nextHeadY = nextFeetY + PLAYER_HEIGHT;
      if (nextVy > 0 && prevHeadY <= obs.bottomY + 0.18 && nextHeadY >= obs.bottomY) {
        nextFeetY = obs.bottomY - PLAYER_HEIGHT;
        nextVy = -0.8;
        headBonked = true;
        continue;
      }

      if (nextFeetY + PLAYER_HEIGHT > obs.bottomY + 0.05 && nextFeetY < obs.topY - 0.05) {
        const penX = obs.halfW + PARKOUR_OBSTACLE_RADIUS - Math.abs(lx - obs.lx);
        const penZ = obs.halfD + PARKOUR_OBSTACLE_RADIUS - Math.abs(lz - obs.lz);
        let pushLx = 0;
        let pushLz = 0;
        if (penX < penZ) {
          pushLx = lx >= obs.lx ? penX : -penX;
        } else {
          pushLz = lz >= obs.lz ? penZ : -penZ;
        }
        lx += pushLx;
        lz += pushLz;
        feetPos.x += pushLx * parkour.rightX - pushLz * parkour.forwardX;
        feetPos.z += pushLx * parkour.rightZ - pushLz * parkour.forwardZ;
      }
    }

    let bestTopY = -Infinity;
    let bestPlatform: ParkourPlatformBox | null = null;

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (
        Math.abs(lx - p.lx) <= p.halfW + FOOT_CONTACT_RADIUS &&
        Math.abs(lz - p.lz) <= p.halfD + FOOT_CONTACT_RADIUS
      ) {
        const prevTop = p.topY - p.deltaY;
        if (prevFeetY >= prevTop - 0.3 && nextFeetY <= p.topY + 0.09 && nextVy <= 0.6) {
          if (p.topY > bestTopY) {
            bestTopY = p.topY;
            bestPlatform = p;
          }
        }
      }
    }

    if (bestPlatform) {
      landedStage = bestPlatform.stage;
      reachedGoal = bestPlatform.isGoal;
      surface = bestPlatform.surface;

      if (bestPlatform.surface === 'bounce') {
        nextFeetY = bestPlatform.topY + 0.03;
        nextVy = 14.2;
        grounded = false;
        bounced = true;
      } else {
        nextFeetY = bestPlatform.topY;
        nextVy = 0;
        grounded = true;

        if (bestPlatform.deltaLx !== 0 || bestPlatform.deltaLz !== 0) {
          feetPos.x += bestPlatform.deltaLx * parkour.rightX - bestPlatform.deltaLz * parkour.forwardX;
          feetPos.z += bestPlatform.deltaLx * parkour.rightZ - bestPlatform.deltaLz * parkour.forwardZ;
        }
      }
    }
  }

  const fellInAbyss =
    inParkourCourse &&
    (nextFeetY < -0.85 ||
      (!grounded && nextVy < -16.0) ||
      (!grounded && nextVy < -2.0 && (Math.abs(lx) > 8.5 || alongForward > 62.0)));

  return {
    nextFeetY,
    nextVy,
    result: {
      grounded,
      surface,
      bounced,
      headBonked,
      landedStage,
      reachedGoal,
      fellInAbyss,
      inParkourCourse,
      pastStartGate,
    },
  };
}

export interface ZoneProximity {
  activeRoom: RoomPlacement | null;
  nearbyDoor: RoomPlacement | null;
  nearTeleporter: RoomPlacement | null;
  onTeleporter: RoomPlacement | null;
  activeUpperRoom: UpperRoomPlacement | null;
  inSecretPassage: 'west' | 'east' | 'sanctum' | null;
  nearSwitch: SecretSwitchSpec | null;
  nearParkourArch: boolean;
  nearFountainGarden: boolean;
  onUpperGallery: boolean;
}

export function detectPlayerZone(
  position: THREE.Vector3,
  layout: WorldLayout,
  activatedSwitches?: ReadonlySet<string>
): ZoneProximity {
  let activeRoom: RoomPlacement | null = null;
  let nearbyDoor: RoomPlacement | null = null;
  let nearTeleporter: RoomPlacement | null = null;
  let onTeleporter: RoomPlacement | null = null;
  let activeUpperRoom: UpperRoomPlacement | null = null;
  let inSecretPassage: 'west' | 'east' | 'sanctum' | null = null;
  let nearSwitch: SecretSwitchSpec | null = null;

  let bestDoorDist = 4.6;

  if (position.y < 3.6) {
    for (const room of layout.rooms) {
      const relX = position.x - room.doorX;
      const relZ = position.z - room.doorZ;
      const alongForward = relX * room.forwardX + relZ * room.forwardZ;
      const alongRight = relX * room.rightX + relZ * room.rightZ;

      if (
        position.y < 3.0 &&
        alongForward > 0.2 &&
        alongForward < room.roomDepth + 0.5 &&
        Math.abs(alongRight) < room.roomWidth / 2 + 0.5
      ) {
        activeRoom = room;
      }

      const doorDist = Math.hypot(relX, relZ);
      if (position.y < 2.8 && doorDist < bestDoorDist && alongForward < 0.8) {
        bestDoorDist = doorDist;
        nearbyDoor = room;
      }

      const teleDist = Math.hypot(position.x - room.teleporterX, position.z - room.teleporterZ);
      if (position.y < 2.5 && teleDist < 1.85) {
        onTeleporter = room;
        nearTeleporter = room;
      } else if (position.y < 2.5 && teleDist < 4.2) {
        nearTeleporter = room;
      }
    }
  } else if (position.y >= 4.4) {
    // Detect which 1st-floor room or secret passage the explorer is inside
    for (const uRoom of layout.upperRooms) {
      const relX = position.x - uRoom.doorX;
      const relZ = position.z - uRoom.doorZ;
      const alongForward = relX * uRoom.forwardX + relZ * uRoom.forwardZ;
      const alongRight = relX * uRoom.rightX + relZ * uRoom.rightZ;

      if (
        alongForward > 0.2 &&
        alongForward < uRoom.roomDepth + 0.2 &&
        Math.abs(alongRight) < uRoom.roomWidth / 2 + 0.15
      ) {
        activeUpperRoom = uRoom;
      }
    }

    if (position.x <= -20.1 && position.x >= -23.7 && Math.abs(position.z) <= 0.95) {
      inSecretPassage = 'west';
    } else if (position.x >= 20.1 && position.x <= 23.7 && Math.abs(position.z) <= 0.95) {
      inSecretPassage = 'east';
    } else if (position.x >= 28.0 && position.z >= 3.8 && position.z <= 8.6) {
      inSecretPassage = 'sanctum';
    }

    // Closest unactivated secret switch within reach (2.75m)
    let bestSwitchDist = 2.75;
    for (const sw of layout.secretSwitches) {
      if (activatedSwitches?.has(sw.id)) continue;
      const dist = Math.hypot(position.x - sw.x, position.z - sw.z);
      if (dist < bestSwitchDist) {
        bestSwitchDist = dist;
        nearSwitch = sw;
      }
    }
  }

  const pRelX = position.x - layout.parkour.doorX;
  const pRelZ = position.z - layout.parkour.doorZ;
  const pForward = pRelX * layout.parkour.forwardX + pRelZ * layout.parkour.forwardZ;
  const nearParkourArch =
    position.y < 2.8 && Math.hypot(pRelX, pRelZ) < 4.5 && pForward < 0.8;

  const fountainDist = Math.hypot(
    position.x - layout.fountainCenter.x,
    position.z - layout.fountainCenter.y
  );
  const nearFountainGarden = position.y < 2.8 && fountainDist < 6.4;

  const onUpperGallery = position.y >= 4.4;

  return {
    activeRoom,
    nearbyDoor,
    nearTeleporter,
    onTeleporter,
    activeUpperRoom,
    inSecretPassage,
    nearSwitch,
    nearParkourArch,
    nearFountainGarden,
    onUpperGallery,
  };
}
