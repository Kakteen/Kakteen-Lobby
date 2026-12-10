import * as THREE from 'three';
import type {
  AtriumSolidVolume,
  AtriumWalkableSurface,
  BenchSpec,
  CircleCollider,
  ParkourPlacement,
  RoomPlacement,
  SecretSwitchSpec,
  UpperRoomPlacement,
  WallSegment,
  WorldLayout,
} from '../world/layout';
import type {
  ParkourHazardBox,
  ParkourObstacleBox,
  ParkourPlatformBox,
  ParkourSurface,
} from '../world/parkour';

const PLAYER_RADIUS = 0.55;
const PARKOUR_OBSTACLE_RADIUS = 0.3;
const PLAYER_HEIGHT = 1.82;
const FOOT_CONTACT_RADIUS = 0.28;
const STAIR_STEP_TOLERANCE = 0.44;
const ARCH_SPAN_MIN_X = 4.24;
const ARCH_SPAN_MAX_X = 8.18;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function sampleSlopeWedgeY(
  vol: Extract<AtriumSolidVolume, { kind: 'slope_wedge' }>,
  x: number,
  z: number
): { bottomY: number; topY: number } {
  const coord = vol.axis === 'z' ? z : Math.abs(x);
  const span = vol.coordEnd - vol.coordStart;
  const t = Math.abs(span) > 1e-5 ? clamp((coord - vol.coordStart) / span, 0, 1) : 0;
  const topY = vol.topYStart + (vol.topYEnd - vol.topYStart) * t;

  if (vol.archCrownX !== undefined && vol.archCrownY !== undefined) {
    const u = clamp((coord - ARCH_SPAN_MIN_X) / (ARCH_SPAN_MAX_X - ARCH_SPAN_MIN_X), 0, 1);
    const archCtrlY = 2 * (vol.archCrownY - 0.25 * (vol.bottomYStart + vol.bottomYEnd));
    const oneMinusU = 1 - u;
    const bottomY =
      oneMinusU * oneMinusU * vol.bottomYStart +
      2 * oneMinusU * u * archCtrlY +
      u * u * vol.bottomYEnd;
    return { bottomY, topY };
  }

  const bottomY = vol.bottomYStart + (vol.bottomYEnd - vol.bottomYStart) * t;
  return { bottomY, topY };
}

function pushOutAABB(
  position: THREE.Vector3,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  radius: number
) {
  const closestX = clamp(position.x, minX, maxX);
  const closestZ = clamp(position.z, minZ, maxZ);
  const dx = position.x - closestX;
  const dz = position.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    position.x += (dx / dist) * push;
    position.z += (dz / dist) * push;
  } else {
    // Player center inside AABB: push along shallowest exit face
    const dLeft = position.x - minX;
    const dRight = maxX - position.x;
    const dBack = position.z - minZ;
    const dFront = maxZ - position.z;
    const minPen = Math.min(dLeft, dRight, dBack, dFront);
    if (minPen === dLeft) position.x = minX - radius;
    else if (minPen === dRight) position.x = maxX + radius;
    else if (minPen === dBack) position.z = minZ - radius;
    else position.z = maxZ + radius;
  }
}

/**
 * Resolves level-aware sliding circle-vs-capsule-wall, pillar, and 3D solid stair/arch volume collisions in XZ.
 * Toggleable secret doors (`w.doorId`) are skipped when present in `openDoors`.
 */
export function resolvePlayerCollisions(
  position: THREE.Vector3,
  walls: WallSegment[],
  pillars: CircleCollider[],
  openDoors?: ReadonlySet<string>,
  solidVolumes: AtriumSolidVolume[] = []
) {
  const playerFootY = position.y;
  const playerHeadY = position.y + 1.74;

  for (let iter = 0; iter < 4; iter++) {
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
          const len = Math.sqrt(abLenSq);
          position.x += (-abz / len) * minDist;
          position.z += (abx / len) * minDist;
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

    // 3. Exact 3D Atrium Solid Stair, Archway, Balustrade & Deck Volumes (Zero Noclip)
    for (let i = 0; i < solidVolumes.length; i++) {
      const vol = solidVolumes[i];
      const stepAllowance = vol.walkableTop ? (vol.stepUpHeight ?? 0.03) : 0.0;

      if (vol.kind === 'box') {
        if (playerHeadY <= vol.bottomY + 0.04) continue;
        if (playerFootY >= vol.topY - stepAllowance) continue;
        pushOutAABB(position, vol.minX, vol.maxX, vol.minZ, vol.maxZ, PLAYER_RADIUS);
      } else if (vol.kind === 'half_cylinder') {
        if (playerHeadY <= vol.bottomY + 0.04) continue;
        if (playerFootY >= vol.topY - stepAllowance) continue;
        const effRadius = vol.pushRadius ?? PLAYER_RADIUS;
        if (position.z < vol.minZ - effRadius) continue;

        const dx = position.x - vol.centerX;
        const dz = position.z - vol.centerZ;
        const maxR = vol.radius + effRadius;

        if (position.z >= vol.minZ) {
          const distSq = dx * dx + dz * dz;
          if (distSq < maxR * maxR) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-5) {
              const push = maxR - dist;
              position.x += (dx / dist) * push;
              position.z += (dz / dist) * push;
            } else {
              position.z = vol.centerZ + maxR;
            }
          }
        } else {
          // Flat back edge z = vol.minZ across [-radius..+radius]
          const segMinX = vol.centerX - vol.radius;
          const segMaxX = vol.centerX + vol.radius;
          const cx = clamp(position.x, segMinX, segMaxX);
          const ddx = position.x - cx;
          const ddz = position.z - vol.minZ;
          const dSq = ddx * ddx + ddz * ddz;
          if (dSq < effRadius * effRadius && dSq > 1e-8) {
            const d = Math.sqrt(dSq);
            const push = effRadius - d;
            position.x += (ddx / d) * push;
            position.z += (ddz / d) * push;
          }
        }
      } else {
        // slope_wedge: evaluate height bounds at the closest point inside XZ footprint
        const cx = clamp(position.x, vol.minX, vol.maxX);
        const cz = clamp(position.z, vol.minZ, vol.maxZ);
        const { bottomY, topY } = sampleSlopeWedgeY(vol, cx, cz);
        if (playerHeadY <= bottomY + 0.04) continue;
        if (playerFootY >= topY - stepAllowance) continue;
        pushOutAABB(position, vol.minX, vol.maxX, vol.minZ, vol.maxZ, PLAYER_RADIUS);
      }
    }
  }
}

/**
 * Advances horizontal player displacement via swept sub-steps (<= 0.12m each)
 * so sprinting or jumping diagonally can never tunnel through stairs, rails, or piers.
 */
export function movePlayerWithCollisions(
  position: THREE.Vector3,
  dx: number,
  dz: number,
  walls: WallSegment[],
  pillars: CircleCollider[],
  openDoors?: ReadonlySet<string>,
  solidVolumes: AtriumSolidVolume[] = []
) {
  const travel = Math.hypot(dx, dz);
  const subSteps = Math.max(1, Math.min(8, Math.ceil(travel / 0.12)));
  const stepX = dx / subSteps;
  const stepZ = dz / subSteps;

  for (let s = 0; s < subSteps; s++) {
    position.x += stepX;
    position.z += stepZ;
    resolvePlayerCollisions(position, walls, pillars, openDoors, solidVolumes);
  }
}

/**
 * Checks if closing `doorId` would trap the player inside the door threshold;
 * if so, smoothly nudges the player clear onto the closer side before latching shut.
 */
export function nudgePlayerClearOfDoors(
  position: THREE.Vector3,
  walls: WallSegment[],
  closingDoorIds: ReadonlySet<string>
): boolean {
  let nudged = false;
  const playerFootY = position.y;
  const playerHeadY = position.y + 1.65;

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (!w.doorId || !closingDoorIds.has(w.doorId)) continue;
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
    const dist = Math.hypot(dx, dz);
    const safeDist = PLAYER_RADIUS + w.radius + 0.14;

    if (dist < safeDist) {
      if (dist > 1e-4) {
        const push = safeDist - dist;
        position.x += (dx / dist) * push;
        position.z += (dz / dist) * push;
      } else {
        const len = Math.sqrt(abLenSq);
        position.x += (-abz / len) * safeDist;
        position.z += (abx / len) * safeDist;
      }
      nudged = true;
    }
  }
  return nudged;
}

function sampleWalkableSurfaceHeight(
  s: AtriumWalkableSurface,
  x: number,
  z: number
): number | null {
  const pad = 0.04;
  if (x < s.minX - pad || x > s.maxX + pad || z < s.minZ - pad || z > s.maxZ + pad) {
    return null;
  }

  if (s.kind === 'flat') {
    if (s.maxRadius !== undefined && s.centerX !== undefined && s.centerZ !== undefined) {
      const r = Math.hypot(x - s.centerX, z - s.centerZ);
      if (r > s.maxRadius + 0.04) return null;
    }
    return s.yStart;
  }

  if (s.kind === 'radial_stairs') {
    const cx = s.centerX ?? 0;
    const cz = s.centerZ ?? 0;
    const r = Math.hypot(x - cx, z - cz);
    const minR = s.minRadius ?? 2.25;
    const maxR = s.maxRadius ?? 3.45;
    if (r > maxR + 0.04 || z < s.minZ - 0.04) return null;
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

function getSolidCeilingAt(
  solidVolumes: AtriumSolidVolume[],
  x: number,
  z: number,
  prevFeetY: number
): number {
  let lowestCeiling = Infinity;
  const r = 0.28;

  for (let i = 0; i < solidVolumes.length; i++) {
    const vol = solidVolumes[i];
    if (vol.kind === 'box') {
      if (x < vol.minX - r || x > vol.maxX + r || z < vol.minZ - r || z > vol.maxZ + r) continue;
      if (vol.bottomY > prevFeetY + 0.25 && vol.bottomY < lowestCeiling) {
        lowestCeiling = vol.bottomY;
      }
    } else if (vol.kind === 'half_cylinder') {
      if (z < vol.minZ - r) continue;
      if (Math.hypot(x - vol.centerX, z - vol.centerZ) > vol.radius + r) continue;
      if (vol.bottomY > prevFeetY + 0.25 && vol.bottomY < lowestCeiling) {
        lowestCeiling = vol.bottomY;
      }
    } else {
      if (x < vol.minX - r || x > vol.maxX + r || z < vol.minZ - r || z > vol.maxZ + r) continue;
      const cx = clamp(x, vol.minX, vol.maxX);
      const cz = clamp(z, vol.minZ, vol.maxZ);
      const { bottomY } = sampleSlopeWedgeY(vol, cx, cz);
      if (bottomY > prevFeetY + 0.25 && bottomY < lowestCeiling) {
        lowestCeiling = bottomY;
      }
    }
  }
  return lowestCeiling;
}

export interface VerticalPhysicsResult {
  grounded: boolean;
  surface: ParkourSurface;
  bounced: boolean;
  headBonked: boolean;
  landedStage: number | null;
  reachedGoal: boolean;
  fellInAbyss: boolean;
  hitHazard: boolean;
  inParkourCourse: boolean;
  pastStartGate: boolean;
}

/**
 * Resolves Minecraft-tuned 3D vertical gravity (-31.5 m/s^2), walkable Lobby Atrium
 * staircases & upper gallery balconies/rooms, 3D soffit/arch ceiling head-bonks,
 * parkour platforms, bounce/ice pads, moving obstacles/hazards, and abyss resets.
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
  gravityScale = 1,
  solidVolumes: AtriumSolidVolume[] = [],
  hazards: ParkourHazardBox[] = []
): { nextFeetY: number; nextVy: number; result: VerticalPhysicsResult } {
  const GRAVITY = -31.5 * gravityScale;
  let nextVy = velocityY + GRAVITY * dt;
  let nextFeetY = feetPos.y + nextVy * dt;

  const relX = feetPos.x - parkour.doorX;
  const relZ = feetPos.z - parkour.doorZ;
  const alongForward = relX * parkour.forwardX + relZ * parkour.forwardZ;
  let lx = relX * parkour.rightX + relZ * parkour.rightZ;
  let lz = -alongForward;

  // Exclude Wardrobe Wing (x > 4.0) from Parkour Course zone while covering full 22-stage Gauntlet
  const inParkourCourse = alongForward > 0.15 && Math.abs(lx) < 13.0;
  const pastStartGate = alongForward > 3.9 && Math.abs(lx) < 12.5 && alongForward < 108;

  let grounded = false;
  let surface: ParkourSurface = 'normal';
  let bounced = false;
  let headBonked = false;
  let landedStage: number | null = null;
  let reachedGoal = false;
  let hitHazard = false;

  if (!inParkourCourse) {
    // 1. Check solid soffit/arch/deck ceiling overhead above player's feet
    const ceilingY = getSolidCeilingAt(solidVolumes, feetPos.x, feetPos.z, prevFeetY);
    if (Number.isFinite(ceilingY)) {
      const nextHeadY = nextFeetY + PLAYER_HEIGHT;
      if (nextHeadY > ceilingY) {
        nextFeetY = Math.max(0, ceilingY - PLAYER_HEIGHT);
        if (nextVy > 0) {
          nextVy = -0.8;
          headBonked = true;
        }
      }
    }

    // 2. Sample walkable stair/gallery floors tightly (zero upward clipping through ceilings)
    let bestAtriumY = 0;

    for (let i = 0; i < walkableSurfaces.length; i++) {
      const h = sampleWalkableSurfaceHeight(walkableSurfaces[i], feetPos.x, feetPos.z);
      if (h === null) continue;
      if (Number.isFinite(ceilingY) && h + PLAYER_HEIGHT > ceilingY + 0.15 && prevFeetY + 0.5 < h) {
        continue;
      }
      if (prevFeetY >= h - STAIR_STEP_TOLERANCE && nextFeetY <= h + 0.14 && nextVy <= 0.65) {
        if (h > bestAtriumY) {
          bestAtriumY = h;
        }
      }
    }

    if (nextFeetY <= bestAtriumY + 0.04 && (nextVy <= 0.65 || bestAtriumY > prevFeetY)) {
      if (nextFeetY <= bestAtriumY) {
        nextFeetY = bestAtriumY;
        nextVy = Math.max(0, nextVy);
        if (nextVy <= 0.65) {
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
    // 1. Solid Parkour Obstacle Blocks + Full 3D Side/Underside Volumes of All Platforms
    const solidVolumes: Array<{
      lx: number;
      lz: number;
      halfW: number;
      halfD: number;
      bottomY: number;
      topY: number;
      allowStepOnTop: boolean;
    }> = [];

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      solidVolumes.push({
        lx: obs.lx,
        lz: obs.lz,
        halfW: obs.halfW,
        halfD: obs.halfD,
        bottomY: obs.bottomY,
        topY: obs.topY,
        allowStepOnTop: false,
      });
    }
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      solidVolumes.push({
        lx: p.lx,
        lz: p.lz,
        halfW: p.halfW,
        halfD: p.halfD,
        bottomY: p.topY - p.height,
        topY: p.topY,
        allowStepOnTop: true,
      });
    }

    for (let i = 0; i < solidVolumes.length; i++) {
      const box = solidVolumes[i];
      const hitX = Math.abs(lx - box.lx) < box.halfW + PARKOUR_OBSTACLE_RADIUS;
      const hitZ = Math.abs(lz - box.lz) < box.halfD + PARKOUR_OBSTACLE_RADIUS;
      if (!hitX || !hitZ) continue;

      const prevHeadY = prevFeetY + PLAYER_HEIGHT;
      const nextHeadY = nextFeetY + PLAYER_HEIGHT;
      if (nextVy > 0 && prevHeadY <= box.bottomY + 0.22 && nextHeadY >= box.bottomY) {
        nextFeetY = box.bottomY - PLAYER_HEIGHT;
        nextVy = -0.8;
        headBonked = true;
        continue;
      }

      // Skip side push-out when landing onto or already standing cleanly on top of a platform
      if (box.allowStepOnTop && prevFeetY >= box.topY - 0.3 && nextVy <= 0.6) {
        continue;
      }

      if (nextFeetY + PLAYER_HEIGHT > box.bottomY + 0.06 && nextFeetY < box.topY - 0.06) {
        const penX = box.halfW + PARKOUR_OBSTACLE_RADIUS - Math.abs(lx - box.lx);
        const penZ = box.halfD + PARKOUR_OBSTACLE_RADIUS - Math.abs(lz - box.lz);
        let pushLx = 0;
        let pushLz = 0;
        if (penX < penZ) {
          pushLx = lx >= box.lx ? penX : -penX;
        } else {
          pushLz = lz >= box.lz ? penZ : -penZ;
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

    // 3. Sweeping Ember Blades & Moving Hazard Beams
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (nextFeetY + 0.14 >= h.topY || nextFeetY + PLAYER_HEIGHT - 0.1 <= h.bottomY) {
        continue;
      }
      const dx = lx - h.lx;
      const dz = lz - h.lz;
      if (h.kind === 'sweep_bar') {
        const c = Math.cos(h.yaw);
        const s = Math.sin(h.yaw);
        const localAlong = dx * c - dz * s;
        const localPerp = dx * s + dz * c;
        if (Math.abs(localAlong) <= h.halfW + 0.2 && Math.abs(localPerp) <= h.halfD + 0.2) {
          hitHazard = true;
          break;
        }
      } else if (Math.abs(dx) <= h.halfW + 0.2 && Math.abs(dz) <= h.halfD + 0.2) {
        hitHazard = true;
        break;
      }
    }
  }

  const fellInAbyss =
    inParkourCourse &&
    (nextFeetY < -0.85 ||
      (!grounded && nextVy < -18.0) ||
      (!grounded && nextVy < -2.0 && (Math.abs(lx) > 10.5 || alongForward > 104.0)));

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
      hitHazard,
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
  inSecretPassage: 'west' | 'east' | 'sanctum' | 'stair_secret' | null;
  inWardrobe: boolean;
  nearWardrobeMirror: boolean;
  nearBench: BenchSpec | null;
  nearSwitch: SecretSwitchSpec | null;
  nearParkourArch: boolean;
  nearFountainGarden: boolean;
  onUpperGallery: boolean;
}

export function detectPlayerZone(
  position: THREE.Vector3,
  layout: WorldLayout
): ZoneProximity {
  let activeRoom: RoomPlacement | null = null;
  let nearbyDoor: RoomPlacement | null = null;
  let nearTeleporter: RoomPlacement | null = null;
  let onTeleporter: RoomPlacement | null = null;
  let activeUpperRoom: UpperRoomPlacement | null = null;
  let inSecretPassage: 'west' | 'east' | 'sanctum' | 'stair_secret' | null = null;
  let nearSwitch: SecretSwitchSpec | null = null;
  let nearBench: BenchSpec | null = null;
  let inWardrobe = false;
  let nearWardrobeMirror = false;

  let bestDoorDist = 4.6;

  for (const room of layout.rooms) {
    const floorDeltaY = position.y - room.floorY;
    if (floorDeltaY < -0.6 || floorDeltaY > 3.2) continue;

    const relX = position.x - room.doorX;
    const relZ = position.z - room.doorZ;
    const alongForward = relX * room.forwardX + relZ * room.forwardZ;
    const alongRight = relX * room.rightX + relZ * room.rightZ;

    const localRight = alongRight - room.shellCenterRightOffset;
    const inRoomBounds =
      room.corridorDepth && room.corridorHalfWidth
        ? alongForward > 0.2 &&
          (alongForward < room.corridorDepth
            ? Math.abs(localRight) < room.corridorHalfWidth + 0.12
            : alongForward < room.roomDepth + 0.25 && Math.abs(localRight) < room.roomWidth / 2)
        : alongForward > 0.2 &&
          alongForward < room.roomDepth + 0.25 &&
          Math.abs(localRight) < room.roomWidth / 2;

    if (floorDeltaY < 3.0 && inRoomBounds) {
      activeRoom = room;
    }

    const doorDist = Math.hypot(relX, relZ);
    if (floorDeltaY < 2.8 && doorDist < bestDoorDist && alongForward < 0.8) {
      bestDoorDist = doorDist;
      nearbyDoor = room;
    }

    const teleDist = Math.hypot(position.x - room.teleporterX, position.z - room.teleporterZ);
    if (floorDeltaY < 2.5 && teleDist < 1.85) {
      onTeleporter = room;
      nearTeleporter = room;
    } else if (floorDeltaY < 2.5 && teleDist < 4.2) {
      nearTeleporter = room;
    }
  }

  if (position.y < 3.6) {
    // Wardrobe room detection (x: +14.2 .. +21.4, z: +11.82 .. +17.82)
    if (
      position.y < 3.4 &&
      position.x >= layout.wardrobe.minX + 0.15 &&
      position.x <= layout.wardrobe.maxX &&
      position.z >= layout.wardrobe.minZ &&
      position.z <= layout.wardrobe.maxZ
    ) {
      inWardrobe = true;
      const distMannequin = Math.hypot(
        position.x - layout.wardrobe.mannequinX,
        position.z - layout.wardrobe.mannequinZ
      );
      if (distMannequin < 3.2) {
        nearWardrobeMirror = true;
      }
    }

    // Behind-Stairs Secret Study detection (x: -8.0..+4.4, z: -17.6..-12.4 when past -14.2)
    if (
      position.y < 3.5 &&
      position.z <= -14.2 &&
      position.z >= -17.6 &&
      position.x >= -8.0 &&
      position.x <= 4.4
    ) {
      inSecretPassage = 'stair_secret';
    } else if (
      position.y < 3.5 &&
      position.z <= -12.45 &&
      position.z >= -14.2 &&
      position.x >= -4.4 &&
      position.x <= 4.4
    ) {
      inSecretPassage = 'stair_secret';
    }

    // Nearby Lobby Fountain Bench
    let bestBenchDist = 1.95;
    for (const bench of layout.benches) {
      const d = Math.hypot(position.x - bench.x, position.z - bench.z);
      if (d < bestBenchDist) {
        bestBenchDist = d;
        nearBench = bench;
      }
    }
  } else if (position.y >= 4.4) {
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
  }

  // Bidirectional Secret Switch check (works on ground floor for stair_secret AND 1st floor for rooms)
  let bestSwitchDist = 2.65;
  for (const sw of layout.secretSwitches) {
    if (Math.abs(position.y + 1.2 - sw.y) > 2.2) continue;
    const dist = Math.hypot(position.x - sw.x, position.z - sw.z);
    if (dist < bestSwitchDist) {
      bestSwitchDist = dist;
      nearSwitch = sw;
    }
  }

  const pRelX = position.x - layout.parkour.doorX;
  const pRelZ = position.z - layout.parkour.doorZ;
  const pForward = pRelX * layout.parkour.forwardX + pRelZ * layout.parkour.forwardZ;
  const nearParkourArch =
    position.y < 2.8 && Math.hypot(pRelX, pRelZ) < 4.5 && pForward < 0.8 && Math.abs(pRelX) < 5.0;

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
    inWardrobe,
    nearWardrobeMirror,
    nearBench,
    nearSwitch,
    nearParkourArch,
    nearFountainGarden,
    onUpperGallery,
  };
}
