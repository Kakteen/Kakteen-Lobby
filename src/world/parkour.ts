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

export interface ParkourHazardBox {
  kind: 'box' | 'sweep_bar';
  lx: number;
  lz: number;
  halfW: number;
  halfD: number;
  bottomY: number;
  topY: number;
  /** Yaw in XZ plane (radians) used when kind === 'sweep_bar'. */
  yaw: number;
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
  hazards: ParkourHazardBox[];
  powerUps: PowerUpNode[];
  resetPowerUps: () => void;
  collectPowerUp: (id: number) => void;
  update: (elapsed: number) => void;
}

type MovePattern = 'none' | 'x' | 'y' | 'z' | 'orbit' | 'piston' | 'diag';

interface DynamicPlatformSpec {
  id: number;
  stage: number;
  mesh: THREE.Object3D;
  baseLx: number;
  baseTopY: number;
  baseLz: number;
  halfW: number;
  halfD: number;
  moveAxis: MovePattern;
  amplitude: number;
  amplitudeY: number;
  speed: number;
  phase: number;
  isGoal: boolean;
}

interface DynamicObstacleSpec {
  index: number;
  mesh: THREE.Object3D;
  baseLx: number;
  baseLz: number;
  baseCenterY: number;
  amplitudeX: number;
  speed: number;
  phase: number;
}

interface DynamicHazardSpec {
  index: number;
  mesh: THREE.Object3D;
  kind: 'rotator' | 'sweeper_x';
  baseLx: number;
  baseLz: number;
  amplitude: number;
  speed: number;
  phase: number;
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
  const greeceVista = buildAncientGreeceVista(group, 0xb8cbe0);

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.parkourWall,
    bumpMap: textures.stoneBump,
    bumpScale: 0.022,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });

  // Launch Deck Marble Flagstone Terrace (lx: -3.2..+3.2, lz: 0..-4.6)
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.parkourStone,
    bumpMap: textures.stoneBump,
    bumpScale: 0.018,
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

  // Flanking coastal limestone ledges with Mediterranean olive shrubs outside launch parapets
  const coastalShrubMat = new THREE.MeshStandardMaterial({ color: 0x4f7245, roughness: 0.86 });
  for (const sx of [-1, 1]) {
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 3.2), wallMat);
    ledge.position.set(sx * 3.85, -0.75, -2.6);
    const bush1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), coastalShrubMat);
    bush1.scale.set(1.15, 0.85, 1.2);
    bush1.position.set(sx * 3.85, 0.25, -1.9);
    const bush2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), coastalShrubMat);
    bush2.scale.set(1.05, 0.9, 1.1);
    bush2.position.set(sx * 3.82, 0.22, -3.2);
    group.add(ledge, bush1, bush2);
  }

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

  // Materials for Ancient Greek Marble, Obsidian & Bronze Parkour Blocks
  const pillarStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd8cebe,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.62,
    metalness: 0.08,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    bumpMap: textures.woodBump,
    bumpScale: 0.015,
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
    color: 0x5c4d41,
    bumpMap: textures.stoneBump,
    bumpScale: 0.022,
    roughness: 0.64,
    metalness: 0.28,
  });
  const hazardBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x4b2f1c,
    roughness: 0.3,
    metalness: 0.82,
  });
  const hazardEmberMat = new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.3,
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
  const dynamicObstacles: DynamicObstacleSpec[] = [];
  const dynamicHazards: DynamicHazardSpec[] = [];
  const boxes: ParkourPlatformBox[] = [];
  const obstacles: ParkourObstacleBox[] = [];
  const hazards: ParkourHazardBox[] = [];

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
    moveAxis: MovePattern = 'none',
    amplitude = 0,
    speed = 0,
    phase = 0,
    amplitudeY = 0
  ) => {
    const platGroup = new THREE.Group();
    platGroup.position.set(lx, topY, lz);

    let surface: ParkourSurface = 'normal';

    if (kind === 'pillar' || kind === 'post') {
      const col = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pillarStoneMat);
      col.position.y = -h / 2;
      platGroup.add(col);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08),
        kind === 'post' ? shuttleMat : pillarStoneMat
      );
      cap.position.y = -0.07;
      platGroup.add(cap);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.1, d + 0.12),
        kind === 'post' ? accentRoseMat : accentAmberMat
      );
      trim.position.y = -0.18;
      platGroup.add(trim);
    } else if (kind === 'beam') {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), beamMat);
      beam.position.y = -0.175;
      platGroup.add(beam);

      const brace = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, 0.18), shuttleMat);
      brace.position.set(0, -0.32, 0);
      platGroup.add(brace);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(0.12, w * 0.35), 0.05, d - 0.18),
        accentRoseMat
      );
      strip.position.y = 0.01;
      platGroup.add(strip);
    } else if (kind === 'ice') {
      surface = 'ice';
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), iceMat);
      slab.position.y = -0.21;
      platGroup.add(slab);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.1, d + 0.08), accentCyanMat);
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

      const core = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.55, 0.06, d * 0.55),
        kind === 'lift' ? accentCyanMat : accentAmberMat
      );
      core.position.y = 0.01;
      platGroup.add(core);

      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.1, 0.1, d + 0.1),
        kind === 'lift' ? accentCyanMat : accentAmberMat
      );
      rim.position.y = -0.16;
      platGroup.add(rim);
    } else if (kind === 'precision') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), shuttleMat);
      pad.position.y = -0.15;
      platGroup.add(pad);

      const core = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.24, w - 0.22), 0.06, Math.max(0.24, d - 0.22)),
        accentCyanMat
      );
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
      amplitudeY,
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
    trimColorMat: THREE.Material,
    amplitudeX = 0,
    speed = 0,
    phase = 0
  ) => {
    const h = topY - bottomY;
    const centerY = (bottomY + topY) / 2;
    const blockGroup = new THREE.Group();
    blockGroup.position.set(lx, centerY, lz);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), obstacleWallMat);
    blockGroup.add(mesh);

    const bandBottom = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08),
      trimColorMat
    );
    bandBottom.position.y = -h / 2 + 0.16;
    blockGroup.add(bandBottom);

    const bandTop = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08),
      trimColorMat
    );
    bandTop.position.y = h / 2 - 0.14;
    blockGroup.add(bandTop);

    group.add(blockGroup);

    const obsIndex = obstacles.length;
    obstacles.push({
      lx,
      lz,
      halfW: w / 2,
      halfD: d / 2,
      bottomY,
      topY,
    });

    if (amplitudeX > 0 && speed !== 0) {
      dynamicObstacles.push({
        index: obsIndex,
        mesh: blockGroup,
        baseLx: lx,
        baseLz: lz,
        baseCenterY: centerY,
        amplitudeX,
        speed,
        phase,
      });
    }
  };

  const addRotatingBladeHazard = (
    lx: number,
    deckY: number,
    lz: number,
    bladeLen: number,
    speed: number,
    phase = 0
  ) => {
    const bladeBottomY = deckY + 0.15;
    const bladeTopY = deckY + 0.56;
    const bladeCenterY = (bladeBottomY + bladeTopY) / 2;

    const spinner = new THREE.Group();
    spinner.position.set(lx, deckY, lz);

    // Composite bronze pedestal + glowing ember core + twin sweeping blades
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 0.24, 10),
      hazardBronzeMat
    );
    plinth.position.y = 0.12;
    spinner.add(plinth);

    const rotorHub = new THREE.Group();
    rotorHub.position.y = bladeCenterY - deckY;

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      hazardEmberMat
    );
    rotorHub.add(core);

    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(bladeLen, 0.18, 0.16),
      hazardBronzeMat
    );
    rotorHub.add(bar);

    const edgeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(bladeLen + 0.06, 0.09, 0.22),
      hazardEmberMat
    );
    rotorHub.add(edgeGlow);

    for (const endSign of [-1, 1]) {
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.28, 4),
        hazardEmberMat
      );
      tip.rotation.z = endSign * (-Math.PI / 2);
      tip.position.x = endSign * (bladeLen / 2 + 0.12);
      rotorHub.add(tip);
    }

    spinner.add(rotorHub);
    group.add(spinner);

    const hazardIndex = hazards.length;
    hazards.push({
      kind: 'sweep_bar',
      lx,
      lz,
      halfW: bladeLen / 2,
      halfD: 0.12,
      bottomY: bladeBottomY,
      topY: bladeTopY,
      yaw: phase,
    });

    dynamicHazards.push({
      index: hazardIndex,
      mesh: rotorHub,
      kind: 'rotator',
      baseLx: lx,
      baseLz: lz,
      amplitude: 0,
      speed,
      phase,
    });
  };

  const addSweepingBeamHazardX = (
    baseLx: number,
    deckY: number,
    lz: number,
    w: number,
    d: number,
    amplitudeX: number,
    speed: number,
    phase = 0
  ) => {
    const beamBottomY = deckY + 0.14;
    const beamTopY = deckY + 0.64;
    const centerY = (beamBottomY + beamTopY) / 2;

    const beamGroup = new THREE.Group();
    beamGroup.position.set(baseLx, centerY, lz);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), hazardBronzeMat);
    beamGroup.add(frame);

    const emberCore = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, 0.24, d + 0.05),
      hazardEmberMat
    );
    beamGroup.add(emberCore);

    group.add(beamGroup);

    const hazardIndex = hazards.length;
    hazards.push({
      kind: 'box',
      lx: baseLx,
      lz,
      halfW: w / 2,
      halfD: d / 2,
      bottomY: beamBottomY,
      topY: beamTopY,
      yaw: 0,
    });

    dynamicHazards.push({
      index: hazardIndex,
      mesh: beamGroup,
      kind: 'sweeper_x',
      baseLx,
      baseLz: lz,
      amplitude: amplitudeX,
      speed,
      phase,
    });
  };

  // =========================================================================
  // 22-STAGE EXTREME SKYLINE GAUNTLET (Physics-Verified & Brutal)
  // =========================================================================

  // ACT I — Narrow Precision & Slippery Momentum (Stages 1-6)
  addPlatform(1, -2.2, 0.72, -8.2, 0.78, 4.2, 0.78, 'post');
  addPlatform(2, 1.15, 1.25, -11.4, 0.48, 0.35, 2.3, 'beam');
  addPlatform(3, -0.3, 1.6, -15.9, 0.62, 0.42, 3.0, 'ice');
  addPlatform(4, 2.1, 1.85, -20.5, 0.58, 0.42, 2.6, 'ice');
  addPlatform(5, -0.6, 2.15, -25.4, 0.48, 0.35, 2.4, 'beam');

  // Stage 6: Static Neo Wall-Wrap onto compact precision pad
  addPlatform(6, -0.6, 2.55, -29.8, 0.8, 0.3, 0.8, 'precision');
  addObstacleBlock(-0.6, 2.1, 5.3, -28.05, 1.18, 0.65, accentRoseMat);

  // ACT II — Headhitter Vaults, Sweeping Ember Blades & Bounces (Stages 7-13)
  addPlatform(7, -2.4, 2.95, -33.2, 0.62, 5.8, 0.62, 'post');
  addPlatform(8, -2.4, 3.25, -37.2, 0.95, 0.3, 3.2, 'precision'); // Double-Headhitter Runway
  addObstacleBlock(-2.4, 5.29, 6.2, -36.1, 1.35, 0.9, accentCyanMat);
  addObstacleBlock(-2.4, 5.29, 6.2, -38.0, 1.35, 0.9, accentCyanMat);

  addPlatform(9, 0.5, 2.65, -42.5, 1.15, 0.4, 1.15, 'bounce');
  addPlatform(10, 0.5, 5.15, -46.8, 0.7, 7.5, 0.7, 'post');

  // Stage 11: Narrow Bridge Guarded by Twin Counter-Rotating Ember Blades
  addPlatform(11, 0.5, 5.5, -52.2, 0.64, 0.35, 4.6, 'beam');
  addRotatingBladeHazard(0.5, 5.5, -51.4, 3.1, 2.35, 0.2);
  addRotatingBladeHazard(0.5, 5.5, -53.2, 3.1, -2.55, 1.9);

  addPlatform(12, 0.0, 5.95, -57.7, 0.95, 0.34, 0.95, 'shuttle', 'x', 2.85, 2.55, 0);
  addPlatform(13, -1.6, 6.45, -61.8, 0.92, 0.34, 0.92, 'shuttle', 'z', 1.85, 2.35, 0.7);

  // ACT III — Piston Spires, Sweeping Ice Beam & Moving Double-Neo (Stages 14-18)
  addPlatform(14, 1.2, 7.25, -65.9, 0.82, 0.34, 0.82, 'lift', 'piston', 0, 2.4, 0, 1.25);

  // Stage 15: Narrow Ice Strip with Sweeping Ember Gate
  addPlatform(15, 1.2, 7.75, -70.3, 0.64, 0.42, 3.0, 'ice');
  addSweepingBeamHazardX(1.2, 7.75, -70.3, 0.34, 0.44, 1.65, 2.5, 0.5);

  // Stage 16: Moving-Wall Neo-Wrap!
  addPlatform(16, -1.3, 8.2, -75.0, 0.8, 0.3, 0.8, 'precision');
  addObstacleBlock(0.0, 7.75, 11.1, -73.2, 1.25, 0.65, accentRoseMat, 1.45, 2.1, 0.3);

  // Stage 17: Circular Orbiting Sky Disc + Stage 18: Moving Slime Bounce Pad
  addPlatform(17, 0.0, 8.75, -78.8, 0.9, 0.34, 0.9, 'shuttle', 'orbit', 2.05, 2.05, 0);
  addPlatform(18, 0.0, 8.35, -83.4, 1.1, 0.4, 1.1, 'bounce', 'x', 2.1, 2.1, Math.PI);

  // ACT IV — Final Crimson Spire Gauntlet & Rotating Summit Guard (Stages 19-22)
  addPlatform(19, 2.0, 10.65, -87.4, 0.58, 12.5, 0.58, 'post');
  addPlatform(20, -0.6, 11.2, -90.1, 0.52, 13.0, 0.52, 'post');
  addPlatform(21, 0.0, 11.85, -93.4, 0.78, 0.34, 0.78, 'lift', 'diag', 1.95, 2.45, 0.5, 0.55);

  // Final Rotating Ember Blade Floating in the Summit Leap Lane!
  addRotatingBladeHazard(0.0, 11.95, -95.1, 3.8, -2.25, 0.8);

  // Stage 22: Summit Crown Citadel
  addPlatform(22, 0.0, 12.4, -98.0, 3.6, 1.4, 3.6, 'goal');

  // Only 3 High-Risk Optional Power-Ups (rewarding bold deviations, never free crutches)
  const powerUps: PowerUpNode[] = [];
  const powerUpSpecs: Array<{
    type: PowerUpType;
    label: string;
    lx: number;
    y: number;
    lz: number;
    color: number;
  }> = [
    { type: 'speed', label: 'Speed Surge', lx: 1.25, y: 3.35, lz: -28.0, color: 0xf59e0b },
    { type: 'double_jump', label: 'Double Jump', lx: 1.2, y: 9.45, lz: -65.9, color: 0x22d3ee },
    { type: 'low_gravity', label: 'Feather Float', lx: -3.2, y: 10.65, lz: -84.2, color: 0xa78bfa },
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

  // Rotating Summit Trophy Crystal above Stage 22
  const trophy = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.85,
      roughness: 0.15,
      metalness: 0.4,
      flatShading: true,
    })
  );
  trophy.position.set(0, 14.3, -98.0);
  group.add(trophy);

  // Consolidated single PointLight for Summit & upper gauntlet sky tier
  const summitLight = new THREE.PointLight(0xf59e0b, 4.6, 46, 1.35);
  summitLight.position.set(0, 15.0, -95.0);
  group.add(summitLight);

  scene.add(group);

  return {
    totalStages: 22,
    platforms: boxes,
    obstacles,
    hazards,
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
      trophy.position.y = 14.3 + Math.sin(elapsed * 2.2) * 0.22;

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
        const prevLz = box.lz;

        let nextLx = spec.baseLx;
        let nextTopY = spec.baseTopY;
        let nextLz = spec.baseLz;

        const theta = elapsed * spec.speed + spec.phase;
        if (spec.moveAxis === 'x') {
          nextLx = spec.baseLx + Math.sin(theta) * spec.amplitude;
        } else if (spec.moveAxis === 'y') {
          nextTopY = spec.baseTopY + Math.sin(theta) * spec.amplitude;
        } else if (spec.moveAxis === 'z') {
          nextLz = spec.baseLz + Math.sin(theta) * spec.amplitude;
        } else if (spec.moveAxis === 'orbit') {
          nextLx = spec.baseLx + Math.cos(theta) * spec.amplitude;
          nextLz = spec.baseLz + Math.sin(theta) * spec.amplitude;
        } else if (spec.moveAxis === 'piston') {
          const s = Math.sin(theta);
          nextTopY = spec.baseTopY + Math.sign(s) * Math.pow(Math.abs(s), 0.72) * spec.amplitudeY;
        } else if (spec.moveAxis === 'diag') {
          nextLx = spec.baseLx + Math.sin(theta) * spec.amplitude;
          nextTopY = spec.baseTopY + Math.cos(theta) * spec.amplitudeY;
        }

        box.deltaLx = nextLx - prevLx;
        box.deltaY = nextTopY - prevTopY;
        box.deltaLz = nextLz - prevLz;

        box.lx = nextLx;
        box.topY = nextTopY;
        box.lz = nextLz;

        spec.mesh.position.set(nextLx, nextTopY, nextLz);
      }

      for (const dynObs of dynamicObstacles) {
        const obs = obstacles[dynObs.index];
        const nextLx = dynObs.baseLx + Math.sin(elapsed * dynObs.speed + dynObs.phase) * dynObs.amplitudeX;
        obs.lx = nextLx;
        dynObs.mesh.position.set(nextLx, dynObs.baseCenterY, dynObs.baseLz);
      }

      for (const dynHaz of dynamicHazards) {
        const haz = hazards[dynHaz.index];
        if (dynHaz.kind === 'rotator') {
          const yaw = elapsed * dynHaz.speed + dynHaz.phase;
          haz.yaw = yaw;
          dynHaz.mesh.rotation.y = yaw;
        } else {
          const nextLx =
            dynHaz.baseLx + Math.sin(elapsed * dynHaz.speed + dynHaz.phase) * dynHaz.amplitude;
          haz.lx = nextLx;
          dynHaz.mesh.position.x = nextLx;
        }
      }
    },
  };
}
