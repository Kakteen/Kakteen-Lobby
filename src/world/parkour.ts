import * as THREE from 'three';
import type { ParkourPlacement } from './layout';
import type { TextureLibrary } from './textures';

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
  /** Movement delta since previous frame in parkour-local space (used to carry player). */
  deltaLx: number;
  deltaY: number;
  deltaLz: number;
  isGoal: boolean;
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

export function buildParkourCourse(
  scene: THREE.Scene,
  placement: ParkourPlacement,
  textures: TextureLibrary
): ParkourCourseContext {
  const group = new THREE.Group();
  group.name = 'ParkourGauntlet';
  group.position.set(placement.doorX, 0, placement.doorZ);
  group.rotation.y = -placement.angle;

  // 1. Open-Sky Twilight Chasm Enclosure (dark volcanic cliffs flanking the gauntlet)
  const abyssFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 64),
    new THREE.MeshBasicMaterial({
      color: 0x09050d,
    })
  );
  abyssFloor.rotation.x = -Math.PI / 2;
  abyssFloor.position.set(0, -3.5, -30);
  group.add(abyssFloor);

  // Glowing danger grid floor in the abyss below
  const abyssGrid = new THREE.GridHelper(60, 30, 0xfb7185, 0x3b132a);
  abyssGrid.position.set(0, -3.45, -30);
  group.add(abyssGrid);

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.courtyardWall,
    color: 0x4b5563,
    roughness: 0.9,
    metalness: 0.08,
  });

  // Launch Deck Stone Platform (lx: -3.2..+3.2, lz: 0..-4.5)
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.courtyardStone,
    roughness: 0.82,
    metalness: 0.06,
  });
  const launchDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 4.7), deckMat);
  launchDeck.position.set(0, -0.58, -2.25);
  launchDeck.receiveShadow = true;
  group.add(launchDeck);

  // Side Guard Walls on Launch Deck
  const guardL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 4.6), wallMat);
  guardL.position.set(-3.15, 0.75, -2.25);
  group.add(guardL);

  const guardR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 4.6), wallMat);
  guardR.position.set(3.15, 0.75, -2.25);
  group.add(guardR);

  // Glowing Start Timer Strip at lz = -3.9
  const startStrip = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.05, 0.35),
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xfb7185,
      emissiveIntensity: 1.6,
    })
  );
  startStrip.position.set(0, 0.03, -3.9);
  group.add(startStrip);

  // Materials for obstacle stages
  const pillarStoneMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.78,
    metalness: 0.14,
    flatShading: true,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    color: 0xe2e8f0,
    roughness: 0.65,
    metalness: 0.15,
  });
  const shuttleMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.3,
    metalness: 0.82,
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

  const specs: DynamicPlatformSpec[] = [];
  const boxes: ParkourPlatformBox[] = [];

  // Stage 0: Launch Deck itself
  boxes.push({
    id: 0,
    stage: 0,
    lx: 0,
    lz: -2.25,
    halfW: 3.2,
    halfD: 2.35,
    topY: 0.02,
    deltaLx: 0,
    deltaY: 0,
    deltaLz: 0,
    isGoal: false,
  });

  const addPlatform = (
    stage: number,
    lx: number,
    topY: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    kind: 'pillar' | 'beam' | 'shuttle' | 'precision' | 'lift' | 'goal',
    moveAxis: 'none' | 'x' | 'y' = 'none',
    amplitude = 0,
    speed = 0,
    phase = 0
  ) => {
    const platGroup = new THREE.Group();
    platGroup.position.set(lx, topY, lz);

    if (kind === 'pillar') {
      const col = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pillarStoneMat);
      col.position.y = -h / 2;
      col.castShadow = true;
      col.receiveShadow = true;
      platGroup.add(col);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.1, d + 0.08), accentAmberMat);
      trim.position.y = -0.04;
      platGroup.add(trim);
    } else if (kind === 'beam') {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), beamMat);
      beam.position.y = -0.175;
      beam.castShadow = true;
      beam.receiveShadow = true;
      platGroup.add(beam);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, d - 0.2), accentRoseMat);
      strip.position.y = -0.01;
      platGroup.add(strip);
    } else if (kind === 'shuttle' || kind === 'lift') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), shuttleMat);
      pad.position.y = -0.17;
      pad.castShadow = true;
      platGroup.add(pad);

      const rimMat = kind === 'lift' ? accentCyanMat : accentAmberMat;
      const rimHeight = 0.08;
      const rimOffset = 0.04;
      const rimY = -0.02;
      const frontBackRim = new THREE.BoxGeometry(w + rimOffset * 2, rimHeight, rimOffset * 2);
      const sideRim = new THREE.BoxGeometry(rimOffset * 2, rimHeight, d);
      for (const zSign of [-1, 1]) {
        const rim = new THREE.Mesh(frontBackRim, rimMat);
        rim.position.set(0, rimY, zSign * (d / 2 + rimOffset));
        platGroup.add(rim);
      }
      for (const xSign of [-1, 1]) {
        const rim = new THREE.Mesh(sideRim, rimMat);
        rim.position.set(xSign * (w / 2 + rimOffset), rimY, 0);
        platGroup.add(rim);
      }
    } else if (kind === 'precision') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), shuttleMat);
      pad.position.y = -0.15;
      pad.castShadow = true;
      platGroup.add(pad);

      const core = new THREE.Mesh(new THREE.BoxGeometry(w - 0.22, 0.06, d - 0.22), accentCyanMat);
      core.position.y = -0.01;
      platGroup.add(core);
    } else if (kind === 'goal') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), pillarStoneMat);
      base.position.y = -0.7;
      base.receiveShadow = true;
      platGroup.add(base);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.16, d + 0.16), accentAmberMat);
      crown.position.y = -0.06;
      platGroup.add(crown);

      const goalDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.25, 0.08, 16),
        accentAmberMat
      );
      goalDisc.position.y = 0.06;
      platGroup.add(goalDisc);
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

    boxes.push({
      id,
      stage,
      lx,
      lz,
      halfW: w / 2,
      halfD: d / 2,
      topY,
      deltaLx: 0,
      deltaY: 0,
      deltaLz: 0,
      isGoal: kind === 'goal',
    });
  };

  // 15-Stage Competitive Hard Jump & Run Layout
  addPlatform(1, -1.65, 0.45, -7.1, 1.5, 4.0, 1.5, 'pillar');
  addPlatform(2, 1.65, 0.95, -10.2, 1.35, 4.5, 1.35, 'pillar');
  addPlatform(3, 0.15, 1.35, -13.6, 0.68, 0.35, 3.3, 'beam');
  addPlatform(4, -1.4, 1.75, -17.9, 0.62, 0.35, 2.9, 'beam');
  addPlatform(5, 0, 2.05, -22.1, 1.5, 0.34, 1.5, 'shuttle', 'x', 2.6, 1.55, 0);
  addPlatform(6, 0, 2.45, -25.7, 1.35, 0.34, 1.35, 'shuttle', 'x', 2.7, 1.85, Math.PI);
  addPlatform(7, -2.1, 2.95, -29.2, 1.05, 0.3, 1.05, 'precision');
  addPlatform(8, 1.55, 3.55, -32.1, 1.0, 0.3, 1.0, 'precision');
  addPlatform(9, 0, 4.15, -35.2, 1.4, 0.34, 1.4, 'lift', 'y', 0.72, 1.7, 0);
  addPlatform(10, -1.85, 4.95, -38.8, 0.58, 0.35, 2.8, 'beam');
  addPlatform(11, 0, 5.45, -42.5, 1.25, 0.34, 1.25, 'shuttle', 'x', 2.2, 2.05, 1.2);
  addPlatform(12, -1.55, 5.9, -46.1, 1.1, 0.3, 1.1, 'precision');
  addPlatform(13, 1.55, 6.3, -49.2, 1.1, 0.34, 1.1, 'shuttle', 'x', 1.8, 1.45);
  addPlatform(14, -1.25, 6.75, -52.2, 1.35, 0.34, 1.35, 'lift', 'y', 0.45, 1.25, Math.PI / 2);
  addPlatform(15, 0, 7.1, -55.5, 3.8, 1.4, 3.8, 'goal');

  // Collectible Power-Ups placed along the Gauntlet
  const powerUps: PowerUpNode[] = [];
  const powerUpSpecs: Array<{
    type: PowerUpType;
    label: string;
    lx: number;
    y: number;
    lz: number;
    color: number;
  }> = [
    { type: 'speed', label: 'Speed Surge', lx: -1.65, y: 1.45, lz: -7.1, color: 0xf59e0b },
    { type: 'double_jump', label: 'Double Jump', lx: 1.65, y: 1.95, lz: -10.2, color: 0x22d3ee },
    { type: 'low_gravity', label: 'Feather Float', lx: -1.4, y: 2.75, lz: -17.9, color: 0xa78bfa },
    { type: 'speed', label: 'Speed Surge', lx: -2.1, y: 3.95, lz: -29.2, color: 0xf59e0b },
    { type: 'double_jump', label: 'Double Jump', lx: 1.55, y: 4.55, lz: -32.1, color: 0x22d3ee },
    { type: 'low_gravity', label: 'Feather Float', lx: -1.85, y: 5.95, lz: -38.8, color: 0xa78bfa },
    { type: 'double_jump', label: 'Double Jump', lx: -1.25, y: 8.05, lz: -52.2, color: 0x22d3ee },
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

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.035, 6, 18),
      orbMat
    );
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
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.4,
      flatShading: true,
    })
  );
  trophy.position.set(0, 8.9, -55.5);
  group.add(trophy);

  const summitLight = new THREE.PointLight(0xf59e0b, 3.8, 18, 1.6);
  summitLight.position.set(0, 9.5, -55.5);
  group.add(summitLight);

  const courseLight = new THREE.PointLight(0xfb7185, 3.0, 26, 1.6);
  courseLight.position.set(0, 5.5, -22);
  group.add(courseLight);

  scene.add(group);

  return {
    totalStages: 15,
    platforms: boxes,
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
      trophy.rotation.y = elapsed * 1.4;
      trophy.position.y = 8.9 + Math.sin(elapsed * 2.2) * 0.22;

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
