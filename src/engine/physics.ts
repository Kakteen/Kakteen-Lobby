import * as THREE from 'three';
import type { CircleCollider, ParkourPlacement, RoomPlacement, WallSegment, WorldLayout } from '../world/layout';
import type { ParkourPlatformBox } from '../world/parkour';

const PLAYER_RADIUS = 0.55;
const FOOT_CONTACT_RADIUS = 0.36;

/**
 * Resolves sliding circle-vs-capsule-wall and circle-vs-pillar collisions in XZ.
 */
export function resolvePlayerCollisions(
  position: THREE.Vector3,
  walls: WallSegment[],
  pillars: CircleCollider[]
) {
  for (let iter = 0; iter < 3; iter++) {
    // 1. Capsule wall segments
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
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

export interface VerticalPhysicsResult {
  grounded: boolean;
  landedStage: number | null;
  reachedGoal: boolean;
  fellInAbyss: boolean;
  inParkourCourse: boolean;
  pastStartGate: boolean;
}

/**
 * Resolves 3D vertical gravity, platform landings, moving platform carry,
 * and chasm fall detection across both the Courtyard/Rooms (y = 0) and the
 * Parkour Gauntlet wing.
 */
export function resolveVerticalPhysics(
  feetPos: THREE.Vector3,
  prevFeetY: number,
  velocityY: number,
  dt: number,
  parkour: ParkourPlacement,
  platforms: ParkourPlatformBox[],
  gravityScale = 1
): { nextFeetY: number; nextVy: number; result: VerticalPhysicsResult } {
  const GRAVITY = -22.0 * gravityScale;
  let nextVy = velocityY + GRAVITY * dt;
  let nextFeetY = feetPos.y + nextVy * dt;

  // Project player into parkour-local coordinates:
  // lx = along right, lz = negative outward into chasm (0 at archway, -48 at summit)
  const relX = feetPos.x - parkour.doorX;
  const relZ = feetPos.z - parkour.doorZ;
  const alongForward = relX * parkour.forwardX + relZ * parkour.forwardZ;
  const lx = relX * parkour.rightX + relZ * parkour.rightZ;
  const lz = -alongForward;

  const inParkourCourse = alongForward > 0.15 && Math.abs(lx) < 12.5 && alongForward < 56;
  const pastStartGate = alongForward > 3.9 && Math.abs(lx) < 12.5 && alongForward < 56;

  let grounded = false;
  let landedStage: number | null = null;
  let reachedGoal = false;

  if (!inParkourCourse) {
    // Solid courtyard & game rooms floor at y = 0
    if (nextFeetY <= 0) {
      nextFeetY = 0;
      nextVy = 0;
      grounded = true;
    }
  } else {
    // Check all parkour platforms (descending or standing)
    let bestTopY = -Infinity;
    let bestPlatform: ParkourPlatformBox | null = null;

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (
        Math.abs(lx - p.lx) <= p.halfW + FOOT_CONTACT_RADIUS &&
        Math.abs(lz - p.lz) <= p.halfD + FOOT_CONTACT_RADIUS
      ) {
        // Allow landing if feet were above (with small step tolerance) and are now at/below topY
        const prevTop = p.topY - p.deltaY;
        if (prevFeetY >= prevTop - 0.34 && nextFeetY <= p.topY + 0.09 && nextVy <= 0.6) {
          if (p.topY > bestTopY) {
            bestTopY = p.topY;
            bestPlatform = p;
          }
        }
      }
    }

    if (bestPlatform) {
      nextFeetY = bestPlatform.topY;
      nextVy = 0;
      grounded = true;
      landedStage = bestPlatform.stage;
      reachedGoal = bestPlatform.isGoal;

      // Carry player horizontally with moving shuttle/lift platforms
      if (bestPlatform.deltaLx !== 0 || bestPlatform.deltaLz !== 0) {
        feetPos.x += bestPlatform.deltaLx * parkour.rightX - bestPlatform.deltaLz * parkour.forwardX;
        feetPos.z += bestPlatform.deltaLx * parkour.rightZ - bestPlatform.deltaLz * parkour.forwardZ;
      }
    }
  }

  const fellInAbyss = inParkourCourse && nextFeetY < -2.4;

  return {
    nextFeetY,
    nextVy,
    result: {
      grounded,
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
  nearParkourArch: boolean;
}

export function detectPlayerZone(
  position: THREE.Vector3,
  layout: WorldLayout
): ZoneProximity {
  let activeRoom: RoomPlacement | null = null;
  let nearbyDoor: RoomPlacement | null = null;
  let nearTeleporter: RoomPlacement | null = null;
  let onTeleporter: RoomPlacement | null = null;

  let bestDoorDist = 4.5;

  for (const room of layout.rooms) {
    const relX = position.x - room.doorX;
    const relZ = position.z - room.doorZ;
    const alongForward = relX * room.forwardX + relZ * room.forwardZ;
    const alongRight = relX * room.rightX + relZ * room.rightZ;

    if (
      alongForward > 0.2 &&
      alongForward < room.roomDepth + 0.5 &&
      Math.abs(alongRight) < room.roomWidth / 2 + 0.5
    ) {
      activeRoom = room;
    }

    const doorDist = Math.hypot(relX, relZ);
    if (doorDist < bestDoorDist && alongForward < 0.8) {
      bestDoorDist = doorDist;
      nearbyDoor = room;
    }

    const teleDist = Math.hypot(position.x - room.teleporterX, position.z - room.teleporterZ);
    if (teleDist < 1.85) {
      onTeleporter = room;
      nearTeleporter = room;
    } else if (teleDist < 4.2) {
      nearTeleporter = room;
    }
  }

  const pRelX = position.x - layout.parkour.doorX;
  const pRelZ = position.z - layout.parkour.doorZ;
  const pForward = pRelX * layout.parkour.forwardX + pRelZ * layout.parkour.forwardZ;
  const nearParkourArch = Math.hypot(pRelX, pRelZ) < 4.5 && pForward < 0.8;

  return {
    activeRoom,
    nearbyDoor,
    nearTeleporter,
    onTeleporter,
    nearParkourArch,
  };
}
