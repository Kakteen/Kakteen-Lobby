import * as THREE from 'three';
import type { ParkourPlacement } from './layout';
import type { TextureLibrary } from './textures';
import { buildAncientGreeceVista } from './greeceVista';

export type ParkourSurface = 'normal' | 'ice' | 'bounce';

export interface ParkourPlatformBox {
  id: number;
  stage: number;
  /** Local X center relative to parkour bay doorway. */
  lx: number;
  /** Local Z center relative to parkour bay doorway (negative = outward into chasm). */
  lz: number;
  halfW: number;
  halfD: number;
  topY: number;
  height: number;
  surface: ParkourSurface;
  /** Movement delta since previous frame in parkour-local space (used to carry player). */
  deltaLx: number;
  deltaY: number;
  deltaLz: number;
  isGoal: boolean;
}

export interface ParkourObstacleBox {
  /** Local X center relative to parkour bay doorway. */
  lx: number;
  /** Local Z center relative to parkour bay doorway. */
  lz: number;
  halfW: number;
  halfD: number;
  bottomY: number;
  topY: number;
}

export type PowerUpType = 'speed' | 'double_jump' | 'low_gravity';

export interface PowerUpNode {
  id: number;
  type: PowerUpType;
  label: string;
  lx: number;
  y: number;
  lz: number;
  collected: boolean;
  mesh: THREE.Group;
}

export interface ParkourCourseContext {
  totalStages: number;
  platforms: ParkourPlatformBox[];
  obstacles: ParkourObstacleBox[];
  powerUps: PowerUpNode[];
  resetPowerUps: () => void;
  collectPowerUp: (id: number) => void;
  update: (elapsed: number) => void;
}

interface DynamicPlatformSpec {
  id: number;
  stage: number;
  mesh: THREE.Object3D;
  baseLx: number;
  baseTopY: number;
  baseLz: number;
  halfW: number;
  halfD: number;
  moveAxis: 'none' | 'x' | 'y';
  amplitude: number;
  speed: number;
  phase: number;
  isGoal: boolean;
}

type PlatformKind =
  | 'pillar'
  | 'beam'
  | 'shuttle'
  | 'precision'
  | 'lift'
  | 'ice'
  | 'bounce'
  | 'post'
  | 'goal';

export function buildParkourCourse(
  scene: THREE.Scene,
  placement: ParkourPlacement,
  textures: TextureLibrary
): ParkourCourseContext {
  const group = new THREE.Group();
  group.name = 'ParkourGauntlet';
  group.position.set(placement.doorX, 0, placement.doorZ);
  group.rotation.y = -placement.angle;

  // 1. Endless Ancient Greece Aegean Sea, Acropolis & Peloponnesian Horizon
  const greeceVista = buildAncientGreeceVista(group, 0xc4d0de);

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.parkourWall,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });

  // Launch Deck Marble Flagstone Terrace (lx: -3.2..+3.2, lz: 0..-4.6)
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.parkourStone,
    roughness: 0.7,
    metalness: 0.06,
  });
  const launchDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 4.6), deckMat);
  launchDeck.position.set(0, -0.58, -2.3);
  group.add(launchDeck);

  // Side Guard Parapet Walls on Launch Deck (clear of doorway facade at z = 0)
  const guardL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 4.2), wallMat);
  guardL.position.set(-3.15, 0.75, -2.4);
  group.add(guardL);

  const guardR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 4.2), wallMat);
  guardR.position.set(3.15, 0.75, -2.4);
  group.add(guardR);

  // Glowing Start Timer Strip at lz = -3.9
  const startStrip = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.06, 0.36),
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xfb7185,
      emissiveIntensity: 1.45,
    })
  );
  startStrip.position.set(0, 0.03, -3.9);
  group.add(startStrip);

  // Materials for Ancient Greek Marble & Bronze Parkour Blocks
  const pillarStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd8cebe,
    roughness: 0.62,
    metalness: 0.08,
    flatShading: true,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0xe2d5c2,
    roughness: 0.65,
    metalness: 0.12,
  });
  const shuttleMat = new THREE.MeshStandardMaterial({
    color: 0x3e3226,
    roughness: 0.34,
    metalness: 0.72,
  });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.25,
  });
  const slimeMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x16a34a,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.12,
  });
  const obstacleWallMat = new THREE.MeshStandardMaterial({
    color: 0x6b5a4b,
    roughness: 0.68,
    metalness: 0.22,
    flatShading: true,
  });
  const accentAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.3,
    roughness: 0.25,
  });
  const accentRoseMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xfb7185,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const accentCyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const accentEmeraldMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const specs: DynamicPlatformSpec[] = [];
  const boxes: ParkourPlatformBox[] = [];
  const obstacles: ParkourObstacleBox[] = [];

  // Stage 0: Launch Deck itself + Side Guard Parapet Wall Colliders
  boxes.push({
    id: 0,
    stage: 0,
    lx: 0,
    lz: -2.3,
    halfW: 3.2,
    halfD: 2.3,
    topY: 0.02,
    height: 1.2,
    surface: 'normal',
    deltaLx: 0,
    deltaY: 0,
    deltaLz: 0,
    isGoal: false,
  });
  obstacles.push(
    { lx: -3.15, lz: -2.4, halfW: 0.225, halfD: 2.1, bottomY: 0, topY: 1.5 },
    { lx: 3.15, lz: -2.4, halfW: 0.225, halfD: 2.1, bottomY: 0, topY: 1.5 }
  );

  const addPlatform = (
    stage: number,
    lx: number,
    topY: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    kind: PlatformKind,
    moveAxis: 'none' | 'x' | 'y' = 'none',
    amplitude = 0,
    speed = 0,
    phase = 0
  ) => {
    const platGroup = new THREE.Group();
    platGroup.position.set(lx, topY, lz);

    let surface: ParkourSurface = 'normal';

    if (kind === 'pillar' || kind === 'post') {
      const col = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pillarStoneMat);
      col.position.y = -h / 2;
      platGroup.add(col);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.12, d + 0.12),
        kind === 'post' ? accentRoseMat : accentAmberMat
      );
      trim.position.y = -0.14;
      platGroup.add(trim);
    } else if (kind === 'beam') {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), beamMat);
      beam.position.y = -0.175;
      platGroup.add(beam);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, d - 0.22), accentRoseMat);
      strip.position.y = 0.01;
      platGroup.add(strip);
    } else if (kind === 'ice') {
      surface = 'ice';
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), iceMat);
      slab.position.y = -0.21;
      platGroup.add(slab);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), accentCyanMat);
      frame.position.y = -0.28;
      platGroup.add(frame);
    } else if (kind === 'bounce') {
      surface = 'bounce';
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), shuttleMat);
      base.position.y = -0.28;
      platGroup.add(base);

      const gel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.2, d - 0.12), slimeMat);
      gel.position.y = -0.1;
      platGroup.add(gel);

      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.1, d + 0.12),
        accentEmeraldMat
      );
      rim.position.y = -0.22;
      platGroup.add(rim);
    } else if (kind === 'shuttle' || kind === 'lift') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), shuttleMat);
      pad.position.y = -0.17;
      platGroup.add(pad);

      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.12, d + 0.12),
        kind === 'lift' ? accentCyanMat : accentAmberMat
      );
      rim.position.y = -0.14;
      platGroup.add(rim);
    } else if (kind === 'precision') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), shuttleMat);
      pad.position.y = -0.15;
      platGroup.add(pad);

      const core = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.06, d - 0.24), accentCyanMat);
      core.position.y = 0.01;
      platGroup.add(core);
    } else if (kind === 'goal') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), pillarStoneMat);
      base.position.y = -0.7;
      platGroup.add(base);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.18, d + 0.18), accentAmberMat);
      crown.position.y = -0.16;
      platGroup.add(crown);

      const goalDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.25, 0.1, 16),
        accentAmberMat
      );
      goalDisc.position.y = 0.03;
      platGroup.add(goalDisc);

      // Four miniature classical Doric corner pillars framing the Summit Altar
      for (const cx of [-1.42, 1.42]) {
        for (const cz of [-1.42, 1.42]) {
          const miniCol = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.18, 1.75, 10),
            pillarStoneMat
          );
          miniCol.position.set(cx, 0.88, cz);
          platGroup.add(miniCol);

          const miniCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), accentAmberMat);
          miniCap.position.set(cx, 1.82, cz);
          platGroup.add(miniCap);
        }
      }
    }

    group.add(platGroup);

    const id = boxes.length;
    specs.push({
      id,
      stage,
      mesh: platGroup,
      baseLx: lx,
      baseTopY: topY,
      baseLz: lz,
      halfW: w / 2,
      halfD: d / 2,
      moveAxis,
      amplitude,
      speed,
      phase,
      isGoal: kind === 'goal',
    });

    const actualHeight =
      kind === 'pillar' || kind === 'post'
        ? h
        : kind === 'beam'
        ? 0.35
        : kind === 'ice'
        ? 0.42
        : kind === 'bounce'
        ? 0.4
        : kind === 'shuttle' || kind === 'lift'
        ? 0.34
        : kind === 'precision'
        ? 0.3
        : 1.4;

    boxes.push({
      id,
      stage,
      lx,
      lz,
      halfW: w / 2,
      halfD: d / 2,
      topY,
      height: actualHeight,
      surface,
      deltaLx: 0,
      deltaY: 0,
      deltaLz: 0,
      isGoal: kind === 'goal',
    });
  };

  const addObstacleBlock = (
    lx: number,
    bottomY: number,
    topY: number,
    lz: number,
    w: number,
    d: number,
    trimColorMat: THREE.Material
  ) => {
    const h = topY - bottomY;
    const blockGroup = new THREE.Group();
    blockGroup.position.set(lx, (bottomY + topY) / 2, lz);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), obstacleWallMat);
    blockGroup.add(mesh);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08),
      trimColorMat
    );
    band.position.y = -h / 2 + 0.16;
    blockGroup.add(band);

    group.add(blockGroup);

    obstacles.push({
      lx,
      lz,
      halfW: w / 2,
      halfD: d / 2,
      bottomY,
      topY,
    });
  };

  // 15-Stage Competitive Hard Minecraft-Style Jump & Run
  addPlatform(1, -1.6, 0.55, -7.5, 1.3, 4.1, 1.3, 'pillar');
  addPlatform(2, 1.3, 1.0, -10.9, 1.2, 4.5, 1.2, 'pillar'); // 3m+ sprint jump
  addPlatform(3, 0.0, 1.25, -15.2, 1.25, 0.42, 3.4, 'ice'); // Slippery Packed Ice Runway
  addPlatform(4, 0.0, 1.5, -20.8, 1.05, 5.0, 1.05, 'pillar'); // 3.4m Ice-Momentum Leap
  addPlatform(5, -1.7, 1.9, -24.3, 0.56, 0.35, 2.7, 'beam'); // Narrow timber beam
  addPlatform(6, -1.7, 2.25, -28.6, 1.05, 0.3, 1.05, 'precision'); // Around-the-wall Neo jump!
  addObstacleBlock(-1.7, 1.85, 4.65, -26.85, 1.05, 0.72, accentRoseMat); // Neo Wall Pillar

  addPlatform(7, 0.35, 2.0, -31.8, 1.5, 0.4, 1.5, 'bounce'); // Slime Bounce Launchpad
  addPlatform(8, 0.35, 4.15, -35.0, 1.4, 7.6, 1.4, 'pillar'); // Upper Sky Perch (+2.15m)
  addPlatform(9, 0.0, 4.5, -38.3, 1.25, 0.34, 1.25, 'shuttle', 'x', 2.4, 1.75, 0);
  addPlatform(10, 0.0, 4.95, -41.5, 1.15, 0.34, 1.15, 'shuttle', 'x', 2.5, 2.0, Math.PI);

  addPlatform(11, -1.7, 5.25, -44.8, 1.15, 0.3, 1.8, 'precision'); // Headhitter Deck
  addObstacleBlock(-1.7, 7.42, 8.15, -44.2, 1.45, 1.1, accentCyanMat); // Low Headhitter Ceiling

  addPlatform(12, 0.95, 5.7, -47.9, 0.72, 9.2, 0.72, 'post'); // Tiny 0.72m Fence Post
  addPlatform(13, 0.0, 6.45, -50.8, 1.25, 0.34, 1.25, 'lift', 'y', 0.8, 1.9, 0);
  addPlatform(14, 0.0, 7.35, -53.8, 1.05, 0.34, 1.05, 'shuttle', 'x', 2.1, 2.2, 1.1);
  addPlatform(15, 0.0, 7.8, -57.3, 3.6, 1.4, 3.6, 'goal'); // Summit Crown Citadel

  // 8 Collectible Power-Ups placed across the 15 stages
  const powerUps: PowerUpNode[] = [];
  const powerUpSpecs: Array<{
    type: PowerUpType;
    label: string;
    lx: number;
    y: number;
    lz: number;
    color: number;
  }> = [
    { type: 'speed', label: 'Speed Surge', lx: 1.3, y: 2.0, lz: -10.9, color: 0xf59e0b },
    { type: 'speed', label: 'Speed Surge', lx: 0.0, y: 2.25, lz: -15.4, color: 0xf59e0b },
    { type: 'double_jump', label: 'Double Jump', lx: -1.7, y: 2.95, lz: -24.6, color: 0x22d3ee },
    { type: 'low_gravity', label: 'Feather Float', lx: 0.35, y: 5.2, lz: -35.0, color: 0xa78bfa },
    { type: 'speed', label: 'Speed Surge', lx: -1.7, y: 6.25, lz: -44.8, color: 0xf59e0b },
    { type: 'double_jump', label: 'Double Jump', lx: 0.95, y: 6.75, lz: -47.9, color: 0x22d3ee },
    { type: 'low_gravity', label: 'Feather Float', lx: 0.0, y: 7.9, lz: -50.8, color: 0xa78bfa },
  ];

  powerUpSpecs.forEach((spec, id) => {
    const pickup = new THREE.Group();
    pickup.position.set(spec.lx, spec.y, spec.lz);

    const orbMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.35,
      flatShading: true,
    });
    const core = new THREE.Mesh(
      spec.type === 'speed'
        ? new THREE.OctahedronGeometry(0.28, 0)
        : spec.type === 'double_jump'
        ? new THREE.ConeGeometry(0.24, 0.52, 5)
        : new THREE.IcosahedronGeometry(0.26, 0),
      orbMat
    );
    pickup.add(core);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 18), orbMat);
    ring.rotation.x = Math.PI / 2;
    pickup.add(ring);

    group.add(pickup);
    powerUps.push({
      id,
      type: spec.type,
      label: spec.label,
      lx: spec.lx,
      y: spec.y,
      lz: spec.lz,
      collected: false,
      mesh: pickup,
    });
  });

  // Rotating Summit Trophy Crystal above Stage 15
  const trophy = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.58, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.85,
      roughness: 0.15,
      metalness: 0.4,
      flatShading: true,
    })
  );
  trophy.position.set(0, 9.65, -57.3);
  group.add(trophy);

  // Consolidated single PointLight for Summit & upper gauntlet sky tier
  const summitLight = new THREE.PointLight(0xf59e0b, 4.2, 34, 1.45);
  summitLight.position.set(0, 10.2, -55.0);
  group.add(summitLight);

  scene.add(group);

  return {
    totalStages: 15,
    platforms: boxes,
    obstacles,
    powerUps,
    resetPowerUps: () => {
      for (const pu of powerUps) {
        pu.collected = false;
        pu.mesh.visible = true;
      }
    },
    collectPowerUp: (id: number) => {
      const pu = powerUps[id];
      if (pu) {
        pu.collected = true;
        pu.mesh.visible = false;
      }
    },
    update: (elapsed: number) => {
      greeceVista.update(elapsed);
      trophy.rotation.y = elapsed * 1.4;
      trophy.position.y = 9.65 + Math.sin(elapsed * 2.2) * 0.22;

      for (const pu of powerUps) {
        if (!pu.collected) {
          pu.mesh.rotation.y = elapsed * 2.2 + pu.id;
          pu.mesh.position.y = pu.y + Math.sin(elapsed * 3.0 + pu.id) * 0.14;
        }
      }

      for (const spec of specs) {
        const box = boxes[spec.id];
        const prevLx = box.lx;
        const prevTopY = box.topY;

        let nextLx = spec.baseLx;
        let nextTopY = spec.baseTopY;

        if (spec.moveAxis === 'x') {
          nextLx = spec.baseLx + Math.sin(elapsed * spec.speed + spec.phase) * spec.amplitude;
        } else if (spec.moveAxis === 'y') {
          nextTopY = spec.baseTopY + Math.sin(elapsed * spec.speed + spec.phase) * spec.amplitude;
        }

        box.deltaLx = nextLx - prevLx;
        box.deltaY = nextTopY - prevTopY;
        box.deltaLz = 0;

        box.lx = nextLx;
        box.topY = nextTopY;

        spec.mesh.position.set(nextLx, nextTopY, spec.baseLz);
      }
    },
  };
}
