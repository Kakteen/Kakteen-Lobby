import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameEntry } from '../config/games';
import { PortalAudioEngine } from '../engine/audio';
import { FirstPersonInputController } from '../engine/input';
import {
  detectPlayerZone,
  resolvePlayerCollisions,
  resolveVerticalPhysics,
} from '../engine/physics';
import type { PlayerSnapshot } from '../engine/multiplayer';
import { buildLobbyAtrium } from '../world/atrium';
import {
  buildWorldLayout,
  type ParkourPlacement,
  type RoomPlacement,
} from '../world/layout';
import { buildParkourCourse, type ParkourSurface } from '../world/parkour';
import { buildThemedRooms, createFirstPersonVoxelSwarm } from '../world/rooms';
import { createTextureLibrary } from '../world/textures';
import { buildUpperRooms } from '../world/upperRooms';

export interface ParkourHudState {
  inParkour: boolean;
  runActive: boolean;
  runFinished: boolean;
  runTimeMs: number;
  currentStage: number;
  totalStages: number;
  lastScore: number;
  highscore: number;
  bestTimeMs: number | null;
  clears: number;
  newRecordBanner: string | null;
  speedBoostSec: number;
  lowGravSec: number;
  airJumps: number;
  powerUpBanner: string | null;
}

export interface PortalHudSnapshot {
  currentZoneTitle: string;
  currentZoneSubtitle: string;
  activeGame: GameEntry | null;
  nearbyPrompt: string | null;
  nearbyInteractLabel: string | null;
  pointerLocked: boolean;
  teleportGame: GameEntry | null;
  teleportProgress: number;
  relicsCollected: number;
  totalRelics: number;
  goldenAura: boolean;
  collectedRelicIds: string[];
  discoveryBanner: string | null;
  parkour: ParkourHudState;
}

export interface PortalViewportHandle {
  setRemotePlayers: (players: PlayerSnapshot[]) => void;
  setRemotePlayersVisible: (visible: boolean) => void;
  warpToGame: (gameId: string) => void;
  warpToParkour: () => void;
  restartParkourRun: () => void;
  resetToAtrium: () => void;
  cancelTeleport: () => void;
  triggerInteract: () => void;
  resetRelicHunt: () => void;
  setMuted: (muted: boolean) => void;
  requestLock: () => void;
  setTouchMove: (x: number, y: number) => void;
  addTouchLook: (dx: number, dy: number) => void;
  triggerTouchJump: () => void;
  setTouchJump: (pressed: boolean) => void;
}

interface PortalViewportProps {
  games: GameEntry[];
  onHudChange: (snapshot: PortalHudSnapshot) => void;
  onTeleportComplete: (game: GameEntry) => void;
  onPlayerPositionChange: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    grounded: boolean,
    aura: boolean
  ) => void;
}

interface StoredParkourRecord {
  highscore: number;
  bestTimeMs: number | null;
  clears: number;
}

interface StoredRelicState {
  switches: string[];
  relics: string[];
}

const STORAGE_KEY = 'lobby_atrium_parkour_v1';
const LEGACY_STORAGE_KEY = 'twilight_courtyard_parkour_v1';
const RELIC_STORAGE_KEY = 'lobby_atrium_relics_v1';
const EYE_HEIGHT = 1.66;
const BASE_FOV = 72;
const TELEPORT_DURATION = 2.05;
const JUMP_VELOCITY = 9.0;

const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface RemoteAvatar {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  auraGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  target: THREE.Vector3;
  targetYaw: number;
  speed: number;
  grounded: boolean;
  walkPhase: number;
  airBlend: number;
  phaseOffset: number;
  name: string;
  color: number;
  tagTexture: THREE.CanvasTexture;
}

function createRemoteAvatar(player: PlayerSnapshot): RemoteAvatar {
  const group = new THREE.Group();
  group.name = `RemotePlayer:${player.id}`;

  const color = new THREE.Color(player.color);
  const tunicMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.14,
    roughness: 0.62,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffd7b5,
    roughness: 0.8,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1222,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  // Dynamic ground contact shadow (mobile-safe replacement for dynamic shadow maps)
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x050812,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  group.add(shadowMesh);

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  // Articulated legs (pivoted at hip y = 0.68)
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.68, 0);
    const trousers = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.22), slateMat);
    trousers.position.set(0, -0.23, 0);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.22, 0.25), bootMat);
    boot.position.set(0, -0.57, -0.015);
    pivot.add(trousers, boot);
    bodyRoot.add(pivot);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.12);
  const rightLegPivot = makeLeg(0.12);

  // Blocky tunic torso + belt + explorer pack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.26), tunicMat);
  torso.position.set(0, 1.0, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.275), bootMat);
  belt.position.set(0, 0.74, 0);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.12), slateMat);
  pack.position.set(0, 1.02, 0.18);
  bodyRoot.add(torso, belt, pack);

  // Articulated arms (pivoted at shoulder y = 1.26)
  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.26, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 0.18), tunicMat);
    sleeve.position.set(0, -0.14, 0);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.24, 0.165), skinMat);
    hand.position.set(0, -0.42, 0);
    pivot.add(sleeve, hand);
    bodyRoot.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.33);
  const rightArmPivot = makeArm(0.33);

  // Blocky head + cap + directional visor/eyes facing -Z
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.set(0, 1.52, 0);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.12, 0.41), slateMat);
  crown.position.set(0, 1.68, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.04), visorMat);
  visor.position.set(0, 1.54, -0.19);
  const eyeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), eyeMat);
  eyeLeft.position.set(-0.08, 1.54, -0.205);
  const eyeRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), eyeMat);
  eyeRight.position.set(0.08, 1.54, -0.205);
  bodyRoot.add(head, crown, visor, eyeLeft, eyeRight);

  // Floating nameplate sprite
  const tagCanvas = document.createElement('canvas');
  tagCanvas.width = 256;
  tagCanvas.height = 64;
  const context = tagCanvas.getContext('2d');
  if (context) {
    context.fillStyle = 'rgba(7, 12, 25, 0.84)';
    context.fillRect(4, 8, 248, 48);
    context.fillStyle = `#${color.getHexString()}`;
    context.fillRect(4, 8, 6, 48);
    context.fillStyle = '#ffffff';
    context.font = '600 26px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(player.name.slice(0, 20), 132, 33, 222);
  }
  const tagTexture = new THREE.CanvasTexture(tagCanvas);
  const tag = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tagTexture, transparent: true, depthWrite: false })
  );
  tag.position.y = 2.08;
  tag.scale.set(1.65, 0.41, 1);
  group.add(tag);

  // Golden Aura Crown Halo & Orbiting Sparkles (unlocked when all 8 relics are found)
  const auraGroup = new THREE.Group();
  auraGroup.position.y = 1.88;
  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.025, 6, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.88 })
  );
  auraRing.rotation.x = Math.PI / 2;
  auraGroup.add(auraRing);
  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2;
    const spark = new THREE.Mesh(sparkGeo, sparkMat);
    spark.position.set(Math.cos(a) * 0.48, -0.35 + (s % 2) * 0.25, Math.sin(a) * 0.48);
    auraGroup.add(spark);
  }
  auraGroup.visible = Boolean(player.aura);
  group.add(auraGroup);

  group.position.set(player.x, player.y, player.z);
  group.rotation.y = player.yaw;

  const phaseOffset =
    ([...player.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 628) / 100;

  return {
    group,
    bodyRoot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    auraGroup,
    shadowMesh,
    shadowMat,
    target: new THREE.Vector3(player.x, player.y, player.z),
    targetYaw: player.yaw,
    speed: player.speed,
    grounded: player.grounded,
    walkPhase: phaseOffset,
    airBlend: player.grounded ? 0 : 1,
    phaseOffset,
    name: player.name,
    color: player.color,
    tagTexture,
  };
}

function disposeRemoteAvatar(avatar: RemoteAvatar): void {
  const materials = new Set<THREE.Material>();
  avatar.group.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh && !(object as THREE.Sprite).isSprite) return;
    const renderable = object as THREE.Mesh | THREE.Sprite;
    if ('geometry' in renderable && renderable.geometry) {
      renderable.geometry.dispose();
    }
    const material = renderable.material;
    if (Array.isArray(material)) {
      material.forEach((entry) => materials.add(entry));
    } else if (material) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    material.dispose();
  }
  avatar.tagTexture.dispose();
}

function loadRecord(): StoredParkourRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { highscore: 0, bestTimeMs: null, clears: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredParkourRecord>;
    return {
      highscore: typeof parsed.highscore === 'number' ? parsed.highscore : 0,
      bestTimeMs: typeof parsed.bestTimeMs === 'number' ? parsed.bestTimeMs : null,
      clears: typeof parsed.clears === 'number' ? parsed.clears : 0,
    };
  } catch {
    return { highscore: 0, bestTimeMs: null, clears: 0 };
  }
}

function saveRecord(rec: StoredParkourRecord) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // Ignore storage quota errors
  }
}

function loadRelicState(): StoredRelicState {
  try {
    const raw = localStorage.getItem(RELIC_STORAGE_KEY);
    if (!raw) return { switches: [], relics: [] };
    const parsed = JSON.parse(raw) as Partial<StoredRelicState>;
    return {
      switches: Array.isArray(parsed.switches) ? parsed.switches.filter((x) => typeof x === 'string') : [],
      relics: Array.isArray(parsed.relics) ? parsed.relics.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return { switches: [], relics: [] };
  }
}

function saveRelicState(switches: ReadonlySet<string>, relics: ReadonlySet<string>) {
  try {
    localStorage.setItem(
      RELIC_STORAGE_KEY,
      JSON.stringify({ switches: [...switches], relics: [...relics] })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export const PortalViewport = React.forwardRef<PortalViewportHandle, PortalViewportProps>(
  ({ games, onHudChange, onTeleportComplete, onPlayerPositionChange }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglLost, setWebglLost] = useState(false);
    const remotePlayersRef = useRef<PlayerSnapshot[]>([]);
    const remotePlayersVisibleRef = useRef(true);

    const onHudChangeRef = useRef(onHudChange);
    onHudChangeRef.current = onHudChange;
    const onTeleportCompleteRef = useRef(onTeleportComplete);
    onTeleportCompleteRef.current = onTeleportComplete;
    const onPlayerPositionChangeRef = useRef(onPlayerPositionChange);
    onPlayerPositionChangeRef.current = onPlayerPositionChange;

    const controllerRef = useRef<FirstPersonInputController | null>(null);
    const audioRef = useRef<PortalAudioEngine | null>(null);
    const simRef = useRef<{
      feetPos: THREE.Vector3;
      velocity: THREE.Vector3;
      yaw: number;
      pitch: number;
      grounded: boolean;
      coyoteTimer: number;
      teleportGame: GameEntry | null;
      teleportProgress: number;
      teleportCooldown: number;
      redirectTriggered: boolean;
      rooms: RoomPlacement[];
      parkour: ParkourPlacement;
      spawnPos: THREE.Vector3;
      resetParkourRun: () => void;
      triggerInteract: () => void;
      resetRelicHunt: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      setRemotePlayers: (players: PlayerSnapshot[]) => {
        remotePlayersRef.current = players;
      },
      setRemotePlayersVisible: (visible: boolean) => {
        remotePlayersVisibleRef.current = visible;
      },
      warpToGame: (gameId: string) => {
        const sim = simRef.current;
        if (!sim) return;
        const room = sim.rooms.find((r) => r.game.id === gameId);
        if (!room) return;
        sim.feetPos.set(room.approachX, 0, room.approachZ);
        sim.velocity.set(0, 0, 0);
        sim.yaw = Math.atan2(-room.forwardX, -room.forwardZ);
        sim.pitch = 0.03;
        sim.grounded = true;
        sim.teleportGame = null;
        sim.teleportProgress = 0;
        sim.redirectTriggered = false;
        controllerRef.current?.resetMovement();
        audioRef.current?.unlock();
      },
      warpToParkour: () => {
        const sim = simRef.current;
        if (!sim) return;
        sim.feetPos.set(sim.parkour.approachX, 0, sim.parkour.approachZ);
        sim.velocity.set(0, 0, 0);
        sim.yaw = Math.atan2(-sim.parkour.forwardX, -sim.parkour.forwardZ);
        sim.pitch = 0.05;
        sim.grounded = true;
        sim.teleportGame = null;
        sim.teleportProgress = 0;
        sim.redirectTriggered = false;
        controllerRef.current?.resetMovement();
        audioRef.current?.unlock();
      },
      restartParkourRun: () => {
        simRef.current?.resetParkourRun();
      },
      resetToAtrium: () => {
        const sim = simRef.current;
        if (!sim) return;
        sim.feetPos.set(sim.spawnPos.x, 0, sim.spawnPos.z);
        sim.velocity.set(0, 0, 0);
        sim.yaw = 0;
        sim.pitch = 0.02;
        sim.grounded = true;
        sim.teleportGame = null;
        sim.teleportProgress = 0;
        sim.redirectTriggered = false;
        controllerRef.current?.resetMovement();
      },
      cancelTeleport: () => {
        const sim = simRef.current;
        if (!sim) return;
        if (sim.teleportGame) {
          const room = sim.rooms.find((r) => r.game.id === sim.teleportGame?.id);
          if (room) {
            sim.feetPos.set(
              room.teleporterX - room.forwardX * 2.8,
              0,
              room.teleporterZ - room.forwardZ * 2.8
            );
          }
        }
        sim.velocity.set(0, 0, 0);
        sim.teleportGame = null;
        sim.teleportProgress = 0;
        sim.teleportCooldown = 1.1;
        sim.redirectTriggered = false;
        controllerRef.current?.resetMovement();
      },
      triggerInteract: () => {
        audioRef.current?.unlock();
        simRef.current?.triggerInteract();
      },
      resetRelicHunt: () => {
        simRef.current?.resetRelicHunt();
      },
      setMuted: (muted: boolean) => {
        audioRef.current?.setMuted(muted);
      },
      requestLock: () => {
        audioRef.current?.unlock();
        controllerRef.current?.requestPointerLock();
      },
      setTouchMove: (x: number, y: number) => {
        if (!controllerRef.current) return;
        if (simRef.current?.teleportGame) {
          controllerRef.current.touch.moveX = 0;
          controllerRef.current.touch.moveY = 0;
          return;
        }
        controllerRef.current.touch.moveX = x;
        controllerRef.current.touch.moveY = y;
      },
      addTouchLook: (dx: number, dy: number) => {
        if (!controllerRef.current || simRef.current?.teleportGame) return;
        controllerRef.current.touch.lookDeltaX += dx;
        controllerRef.current.touch.lookDeltaY += dy;
      },
      triggerTouchJump: () => {
        if (simRef.current?.teleportGame) return;
        audioRef.current?.unlock();
        controllerRef.current?.triggerJump();
      },
      setTouchJump: (pressed: boolean) => {
        if (simRef.current?.teleportGame) {
          controllerRef.current?.setTouchJump(false);
          return;
        }
        if (pressed) audioRef.current?.unlock();
        controllerRef.current?.setTouchJump(pressed);
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const isMobileDevice =
        window.matchMedia?.('(pointer: coarse)').matches ||
        /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobileDevice,
        powerPreference: isMobileDevice ? 'default' : 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.78;
      renderer.setPixelRatio(
        isSoftwareGl
          ? 1
          : isMobileDevice
          ? Math.min(window.devicePixelRatio, 1.25)
          : Math.min(window.devicePixelRatio, 2)
      );
      renderer.shadowMap.enabled = !isSoftwareGl && !isMobileDevice;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglLost(true);
      };
      const handleContextRestored = () => {
        setWebglLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xc4d0de);
      scene.fog = new THREE.FogExp2(0xc4d0de, 0.0034);

      const camera = new THREE.PerspectiveCamera(
        BASE_FOV,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.3,
        420
      );

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.35;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const hemi = new THREE.HemisphereLight(0xd8e4f2, 0x5c4a38, 0.52);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff1dc, 0.72);
      keyLight.position.set(-10, 32, 12);
      keyLight.castShadow = !isSoftwareGl && !isMobileDevice;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.camera.left = -28;
      keyLight.shadow.camera.right = 28;
      keyLight.shadow.camera.top = 28;
      keyLight.shadow.camera.bottom = -28;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xb8cbe6, 0.25);
      rimLight.position.set(18, 22, -16);
      scene.add(rimLight);

      const atriumWarmLight = new THREE.PointLight(0xffbe6b, 1.4, 28, 1.4);
      atriumWarmLight.position.set(0, 5.2, -3.5);
      scene.add(atriumWarmLight);

      const layout = buildWorldLayout(games);
      const maxAniso = Math.min(
        renderer.capabilities.getMaxAnisotropy(),
        isMobileDevice ? 2 : 8
      );
      const textures = createTextureLibrary(maxAniso);
      const atriumCtx = buildLobbyAtrium(scene, layout, textures);
      const roomsCtx = buildThemedRooms(
        scene,
        layout,
        textures,
        isSoftwareGl || isMobileDevice
      );
      const upperRoomsCtx = buildUpperRooms(
        scene,
        layout,
        textures,
        isSoftwareGl || isMobileDevice
      );
      const parkourCtx = buildParkourCourse(scene, layout.parkour, textures);
      const fpVoxels = createFirstPersonVoxelSwarm(scene);

      // Subtle orbiting Golden Aura sparkles visible around the local camera once all 8 relics are unlocked
      const auraSparkCount = 16;
      const auraSparkMesh = new THREE.InstancedMesh(
        new THREE.OctahedronGeometry(0.032, 0),
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
        auraSparkCount
      );
      auraSparkMesh.frustumCulled = false;
      auraSparkMesh.visible = false;
      scene.add(auraSparkMesh);
      const auraDummy = new THREE.Object3D();

      const remoteAvatars = new Map<string, RemoteAvatar>();

      const allPillars = [
        ...layout.pillars,
        ...roomsCtx.propColliders,
        ...upperRoomsCtx.propColliders,
      ];

      // Initialize 3D Highscore Monument & Persistent Easter-Egg State
      const record = loadRecord();
      atriumCtx.updateLeaderboard(record.highscore, record.bestTimeMs, record.clears);

      const storedRelicState = loadRelicState();
      const activatedSwitches = new Set<string>(storedRelicState.switches);
      const collectedRelics = new Set<string>(storedRelicState.relics);
      const openDoors = new Set<string>();
      const syncSecretState = () => {
        openDoors.clear();
        for (const sw of layout.secretSwitches) {
          if (activatedSwitches.has(sw.id)) {
            for (const doorId of sw.doorIds) {
              openDoors.add(doorId);
            }
          }
        }
        upperRoomsCtx.setActivatedSwitches(activatedSwitches);
        upperRoomsCtx.setCollectedRelics(collectedRelics);
      };
      syncSecretState();

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const audio = new PortalAudioEngine();
      audioRef.current = audio;

      // Parkour Run State
      const parkourRun = {
        inCourse: false,
        active: false,
        finished: false,
        startTimeMs: 0,
        elapsedMs: 0,
        currentStage: 0,
        maxStage: 0,
        bonusPoints: 0,
        lastScore: 0,
        speedBoostTimer: 0,
        lowGravTimer: 0,
        airJumps: 0,
        banner: null as string | null,
        bannerUntilMs: 0,
        pickupBanner: null as string | null,
        pickupUntilMs: 0,
      };

      const resetParkourRun = () => {
        sim.feetPos.set(layout.parkour.startX, 0.04, layout.parkour.startZ);
        sim.velocity.set(0, 0, 0);
        sim.yaw = Math.atan2(-layout.parkour.forwardX, -layout.parkour.forwardZ);
        sim.pitch = 0.04;
        sim.grounded = true;
        parkourRun.active = false;
        parkourRun.finished = false;
        parkourRun.elapsedMs = 0;
        parkourRun.currentStage = 0;
        parkourRun.maxStage = 0;
        parkourRun.bonusPoints = 0;
        parkourRun.speedBoostTimer = 0;
        parkourRun.lowGravTimer = 0;
        parkourRun.airJumps = 0;
        parkourRun.pickupBanner = null;
        parkourCtx.resetPowerUps();
      };

      // Slight randomized plaza offset around spawn so stationary multiplayer tabs never spawn inside each other's faces
      const spawnAngle = Math.random() * Math.PI * 2;
      const sessionSpawnPos = new THREE.Vector3(
        layout.spawnPosition.x + Math.cos(spawnAngle) * 1.15,
        0,
        layout.spawnPosition.z + Math.sin(spawnAngle) * 0.55
      );

      let nearbySwitchSpec: (typeof layout.secretSwitches)[number] | null = null;
      let discoveryBanner: string | null = null;
      let discoveryUntilMs = 0;

      const triggerInteract = () => {
        if (!nearbySwitchSpec || activatedSwitches.has(nearbySwitchSpec.id)) return;
        activatedSwitches.add(nearbySwitchSpec.id);
        syncSecretState();
        saveRelicState(activatedSwitches, collectedRelics);
        audio.playSecretDoor();
        discoveryBanner = `Secret Passage Opened · ${nearbySwitchSpec.label}`;
        discoveryUntilMs = performance.now() + 3600;
        nearbySwitchSpec = null;
      };

      const resetRelicHunt = () => {
        activatedSwitches.clear();
        collectedRelics.clear();
        syncSecretState();
        saveRelicState(activatedSwitches, collectedRelics);
        discoveryBanner = 'Easter Egg & Relic Hunt reset';
        discoveryUntilMs = performance.now() + 2600;
      };

      const sim = {
        feetPos: sessionSpawnPos.clone(),
        velocity: new THREE.Vector3(),
        yaw: layout.spawnYaw,
        pitch: 0.02,
        grounded: true,
        groundSurface: 'normal' as ParkourSurface,
        coyoteTimer: 0,
        teleportGame: null as GameEntry | null,
        teleportProgress: 0,
        teleportCooldown: 0,
        redirectTriggered: false,
        rooms: layout.rooms,
        parkour: layout.parkour,
        spawnPos: sessionSpawnPos.clone(),
        resetParkourRun,
        triggerInteract,
        resetRelicHunt,
      };
      simRef.current = sim;

      const input = new FirstPersonInputController(
        renderer.domElement,
        (locked) => {
          onHudChangeRef.current({
            ...lastHud,
            pointerLocked: locked,
          });
        },
        () => {
          audio.unlock();
          triggerInteract();
        }
      );
      controllerRef.current = input;

      let lastCanvasTouchAt = 0;
      const onCanvasTouchStart = () => {
        lastCanvasTouchAt = performance.now();
      };
      renderer.domElement.addEventListener('touchstart', onCanvasTouchStart, { passive: true });

      const onCanvasClick = () => {
        audio.unlock();
        const isTouchOnly =
          window.matchMedia?.('(pointer: coarse)').matches &&
          !window.matchMedia?.('(pointer: fine)').matches;
        if (!isTouchOnly && performance.now() - lastCanvasTouchAt > 750) {
          input.requestPointerLock();
        }
      };
      renderer.domElement.addEventListener('click', onCanvasClick);

      const handleKeyEsc = (e: KeyboardEvent) => {
        if (e.code === 'Escape' && sim.teleportGame) {
          const room = sim.rooms.find((r) => r.game.id === sim.teleportGame?.id);
          if (room) {
            sim.feetPos.set(
              room.teleporterX - room.forwardX * 2.8,
              0,
              room.teleporterZ - room.forwardZ * 2.8
            );
          }
          sim.velocity.set(0, 0, 0);
          sim.teleportGame = null;
          sim.teleportProgress = 0;
          sim.teleportCooldown = 1.1;
          sim.redirectTriggered = false;
          input.resetMovement();
        }
      };
      window.addEventListener('keydown', handleKeyEsc);

      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth;
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      const timer = new THREE.Timer();
      timer.connect(document);
      let frameId = 0;
      let disposed = false;
      let walkPhase = 0;
      let lastStepCycle = 0;
      let lastRoomId: string | null = null;
      let lastHudPush = 0;
      let lastPlayerSync = 0;

      const lastHud: PortalHudSnapshot = {
        currentZoneTitle: 'Lobby Atrium',
        currentZoneSubtitle: `${games.length} Arcade Portals · Conservatory Garden & 1st Floor`,
        activeGame: null,
        nearbyPrompt: null,
        nearbyInteractLabel: null,
        pointerLocked: false,
        teleportGame: null,
        teleportProgress: 0,
        relicsCollected: collectedRelics.size,
        totalRelics: layout.relics.length,
        goldenAura: collectedRelics.size >= layout.relics.length,
        collectedRelicIds: [...collectedRelics],
        discoveryBanner: null,
        parkour: {
          inParkour: false,
          runActive: false,
          runFinished: false,
          runTimeMs: 0,
          currentStage: 0,
          totalStages: parkourCtx.totalStages,
          lastScore: 0,
          highscore: record.highscore,
          bestTimeMs: record.bestTimeMs,
          clears: record.clears,
          newRecordBanner: null,
          speedBoostSec: 0,
          lowGravSec: 0,
          airJumps: 0,
          powerUpBanner: null,
        },
      };

      const commitHighscore = (score: number, clearTimeMs: number | null) => {
        let updated = false;
        let bannerText: string | null = null;

        if (score > record.highscore) {
          record.highscore = score;
          updated = true;
          bannerText = `New Highscore: ${score} PTS`;
        }
        if (clearTimeMs !== null) {
          record.clears += 1;
          updated = true;
          if (record.bestTimeMs === null || clearTimeMs < record.bestTimeMs) {
            record.bestTimeMs = clearTimeMs;
            bannerText = `New Best Time & Highscore: ${score} PTS`;
          }
        }
        if (updated) {
          saveRecord(record);
          atriumCtx.updateLeaderboard(record.highscore, record.bestTimeMs, record.clears);
        }
        if (bannerText) {
          parkourRun.banner = bannerText;
          parkourRun.bannerUntilMs = performance.now() + 4200;
        }
      };

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl.fenceSync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = (timestamp?: number) => {
        if (disposed) return;

        timer.update(timestamp);
        const dt = Math.min(timer.getDelta(), 0.06);
        const elapsed = timer.getElapsed();
        const nowMs = performance.now();

        if (sim.teleportCooldown > 0) {
          sim.teleportCooldown = Math.max(0, sim.teleportCooldown - dt);
        }

        // Update moving platforms FIRST so platform delta is ready for player carry
        parkourCtx.update(elapsed);

        if (input.consumeRestartRequested() && parkourRun.inCourse) {
          resetParkourRun();
        }

        // 1. Camera Look Update
        const look = input.consumeLookDeltas();
        sim.yaw += look.yaw;
        sim.pitch = THREE.MathUtils.clamp(sim.pitch + look.pitch, -1.28, 1.28);

        // 2. Power-up timers & Minecraft Horizontal Movement
        if (parkourRun.speedBoostTimer > 0) {
          parkourRun.speedBoostTimer = Math.max(0, parkourRun.speedBoostTimer - dt);
        }
        if (parkourRun.lowGravTimer > 0) {
          parkourRun.lowGravTimer = Math.max(0, parkourRun.lowGravTimer - dt);
        }

        const axes = input.getMovementAxes();
        const boostMult = parkourRun.speedBoostTimer > 0 ? 1.32 : 1.0;
        const iceBonus = sim.grounded && sim.groundSurface === 'ice' ? 1.12 : 1.0;
        const moveSpeed = (axes.sprint ? 7.4 : 5.0) * boostMult * iceBonus;

        _forwardVec.set(-Math.sin(sim.yaw), 0, -Math.cos(sim.yaw));
        _rightVec.set(Math.cos(sim.yaw), 0, -Math.sin(sim.yaw));
        _moveVec
          .set(0, 0, 0)
          .addScaledVector(_forwardVec, axes.forward)
          .addScaledVector(_rightVec, axes.right);

        const hasMoveInput = _moveVec.lengthSq() > 1e-4;
        if (hasMoveInput) {
          _moveVec.normalize().multiplyScalar(moveSpeed);
        }

        const isTeleporting = sim.teleportGame !== null;
        if (isTeleporting) {
          input.resetMovement();
          sim.velocity.x = 0;
          sim.velocity.z = 0;
        } else {
          // Slippery momentum on Packed Ice, snappy stop/go on stone, crisp strafe in air
          const accelLambda = sim.grounded
            ? sim.groundSurface === 'ice'
              ? 2.0
              : 18.0
            : hasMoveInput
            ? 6.2
            : 1.6;
          sim.velocity.x = THREE.MathUtils.damp(sim.velocity.x, _moveVec.x, accelLambda, dt);
          sim.velocity.z = THREE.MathUtils.damp(sim.velocity.z, _moveVec.z, accelLambda, dt);

          sim.feetPos.x += sim.velocity.x * dt;
          sim.feetPos.z += sim.velocity.z * dt;

          resolvePlayerCollisions(sim.feetPos, layout.walls, allPillars, openDoors);
        }

        // 3. Minecraft Jump Buffer, Auto-Hop (hold Space/Jump), Tight Coyote & Sprint-Jump Burst
        if (input.jumpBufferTimer > 0) {
          input.jumpBufferTimer = Math.max(0, input.jumpBufferTimer - dt);
        }
        if (sim.grounded) {
          sim.coyoteTimer = 0.07;
        } else {
          sim.coyoteTimer = Math.max(0, sim.coyoteTimer - dt);
        }

        const wantsGroundJump =
          (input.jumpBufferTimer > 0 || (input.jumpHeld && sim.grounded)) &&
          sim.coyoteTimer > 0 &&
          !sim.teleportGame;

        if (wantsGroundJump) {
          sim.velocity.y = JUMP_VELOCITY;
          sim.grounded = false;
          sim.coyoteTimer = 0;
          input.jumpBufferTimer = 0;
          // Minecraft Sprint-Jump horizontal impulse
          if (axes.sprint && hasMoveInput) {
            const sprintJumpSpeed = 8.15 * boostMult;
            const curHoriz = Math.hypot(sim.velocity.x, sim.velocity.z);
            if (curHoriz < sprintJumpSpeed) {
              const dirLen = Math.hypot(_moveVec.x, _moveVec.z);
              if (dirLen > 1e-4) {
                sim.velocity.x = (_moveVec.x / dirLen) * sprintJumpSpeed;
                sim.velocity.z = (_moveVec.z / dirLen) * sprintJumpSpeed;
              }
            }
          }
          audio.playJump();
        } else if (input.jumpBufferTimer > 0 && !sim.teleportGame && parkourRun.airJumps > 0) {
          sim.velocity.y = JUMP_VELOCITY * 0.96;
          parkourRun.airJumps -= 1;
          input.jumpBufferTimer = 0;
          audio.playPowerUp();
        }

        const gravScale = parkourRun.lowGravTimer > 0 ? 0.62 : 1.0;
        const prevFeetY = sim.feetPos.y;
        const vert = resolveVerticalPhysics(
          sim.feetPos,
          prevFeetY,
          sim.velocity.y,
          dt,
          layout.parkour,
          layout.walkableSurfaces,
          parkourCtx.platforms,
          parkourCtx.obstacles,
          gravScale
        );
        sim.feetPos.y = vert.nextFeetY;
        sim.velocity.y = vert.nextVy;
        sim.grounded = vert.result.grounded;
        sim.groundSurface = vert.result.surface;
        if (vert.result.bounced) {
          audio.playPowerUp();
        }

        // 4. Parkour Run, Power-Up Pickups & Competitive Scoring Logic
        parkourRun.inCourse = vert.result.inParkourCourse;
        if (parkourRun.inCourse) {
          // Check collectible power-ups
          const pRelX = sim.feetPos.x - layout.parkour.doorX;
          const pRelZ = sim.feetPos.z - layout.parkour.doorZ;
          const localX = pRelX * layout.parkour.rightX + pRelZ * layout.parkour.rightZ;
          const localZ = -(pRelX * layout.parkour.forwardX + pRelZ * layout.parkour.forwardZ);

          for (const pu of parkourCtx.powerUps) {
            if (pu.collected) continue;
            if (
              Math.hypot(localX - pu.lx, localZ - pu.lz) < 1.15 &&
              Math.abs(sim.feetPos.y + 0.9 - pu.y) < 1.5
            ) {
              parkourCtx.collectPowerUp(pu.id);
              audio.playPowerUp();
              parkourRun.bonusPoints += 50;
              if (pu.type === 'speed') {
                parkourRun.speedBoostTimer = 5.0;
                parkourRun.pickupBanner = '+50 PTS · Speed Surge (5s)';
              } else if (pu.type === 'double_jump') {
                parkourRun.airJumps = Math.min(2, parkourRun.airJumps + 1);
                parkourRun.pickupBanner = '+50 PTS · Air Jump Ready';
              } else {
                parkourRun.lowGravTimer = 5.5;
                parkourRun.pickupBanner = '+50 PTS · Feather Float (5.5s)';
              }
              parkourRun.pickupUntilMs = nowMs + 2400;
            }
          }

          if (vert.result.pastStartGate && !parkourRun.active && !parkourRun.finished) {
            parkourRun.active = true;
            parkourRun.startTimeMs = nowMs;
            parkourRun.elapsedMs = 0;
            parkourRun.maxStage = 0;
            parkourRun.currentStage = 0;
            parkourRun.bonusPoints = 0;
          }

          if (parkourRun.active && !parkourRun.finished) {
            parkourRun.elapsedMs = nowMs - parkourRun.startTimeMs;
            if (vert.result.landedStage !== null) {
              parkourRun.currentStage = vert.result.landedStage;
              if (vert.result.landedStage > parkourRun.maxStage) {
                parkourRun.maxStage = vert.result.landedStage;
                parkourRun.lastScore = parkourRun.maxStage * 100 + parkourRun.bonusPoints;
                if (!vert.result.reachedGoal) {
                  audio.playCheckpoint(parkourRun.maxStage);
                }
              }
            }

            if (vert.result.reachedGoal) {
              parkourRun.finished = true;
              parkourRun.active = false;
              const clearSec = Math.max(4, parkourRun.elapsedMs / 1000);
              const speedBonus = Math.round(60000 / clearSec);
              const totalScore =
                parkourCtx.totalStages * 100 + parkourRun.bonusPoints + speedBonus;
              parkourRun.lastScore = totalScore;
              audio.playVictoryFanfare();
              commitHighscore(totalScore, parkourRun.elapsedMs);
            }
          }

          if (vert.result.fellInAbyss) {
            audio.playFall();
            const partialScore = parkourRun.maxStage * 100 + parkourRun.bonusPoints;
            if (partialScore > 0) {
              commitHighscore(partialScore, null);
            }
            resetParkourRun();
          }
        } else {
          const partialScore = parkourRun.maxStage * 100 + parkourRun.bonusPoints;
          if (parkourRun.active && partialScore > 0) {
            commitHighscore(partialScore, null);
          }
          parkourRun.active = false;
          parkourRun.finished = false;
          parkourRun.currentStage = 0;
          parkourRun.speedBoostTimer = 0;
          parkourRun.lowGravTimer = 0;
          parkourRun.airJumps = 0;
        }

        // 5. Relic Proximity Pickup, Zone & Teleporter Detection
        if (sim.feetPos.y >= 4.2) {
          for (const relic of layout.relics) {
            if (collectedRelics.has(relic.id)) continue;
            if (Math.hypot(sim.feetPos.x - relic.x, sim.feetPos.z - relic.z) < 1.38) {
              collectedRelics.add(relic.id);
              upperRoomsCtx.setCollectedRelics(collectedRelics);
              saveRelicState(activatedSwitches, collectedRelics);
              if (collectedRelics.size >= layout.relics.length) {
                audio.playAuraUnlock();
                discoveryBanner = `All ${layout.relics.length} Relics Found · Golden Aura Unlocked!`;
                discoveryUntilMs = nowMs + 5000;
              } else {
                audio.playRelicPickup();
                discoveryBanner = `Found ${relic.name} (${collectedRelics.size}/${layout.relics.length})`;
                discoveryUntilMs = nowMs + 3400;
              }
            }
          }
        }

        const zone = detectPlayerZone(sim.feetPos, layout, activatedSwitches);
        nearbySwitchSpec = zone.nearSwitch;

        const currentRoomId = zone.activeRoom?.game.id ?? zone.activeUpperRoom?.id ?? null;
        if (currentRoomId !== lastRoomId) {
          if (currentRoomId !== null) {
            audio.playRoomChime();
          }
          lastRoomId = currentRoomId;
        }

        if (zone.onTeleporter && sim.teleportCooldown <= 0) {
          const targetGame = zone.onTeleporter.game;
          if (sim.teleportGame?.id !== targetGame.id) {
            sim.teleportGame = targetGame;
            sim.teleportProgress = 0.05;
            sim.redirectTriggered = false;
            sim.velocity.set(0, 0, 0);
            input.resetMovement();
          } else {
            sim.velocity.x = 0;
            sim.velocity.z = 0;
            input.resetMovement();
            sim.teleportProgress = Math.min(1, sim.teleportProgress + dt / TELEPORT_DURATION);
            audio.playTeleportPulse(sim.teleportProgress);
            if (sim.teleportProgress >= 1 && !sim.redirectTriggered) {
              sim.redirectTriggered = true;
              input.resetMovement();
              input.exitPointerLock();
              onTeleportCompleteRef.current(targetGame);
            }
          }
        } else if (sim.teleportGame && !sim.redirectTriggered) {
          sim.teleportProgress = Math.max(0, sim.teleportProgress - dt * 2.8);
          if (sim.teleportProgress <= 0.01) {
            sim.teleportGame = null;
            sim.teleportProgress = 0;
          }
        }

        // 6. Camera Transform, Head Bob & Voxelization FOV Warp
        const horizSpeed = Math.hypot(sim.velocity.x, sim.velocity.z);
        if (sim.grounded && horizSpeed > 0.4 && !prefersReducedMotion) {
          walkPhase += dt * horizSpeed * 1.45;
          const stepCycle = Math.floor(walkPhase / Math.PI);
          if (stepCycle !== lastStepCycle) {
            lastStepCycle = stepCycle;
            audio.playFootstep(currentRoomId !== null || parkourRun.inCourse);
          }
        }
        const bobOffset =
          !prefersReducedMotion && sim.grounded && horizSpeed > 0.4
            ? Math.sin(walkPhase * 2) * 0.038 * Math.min(1, horizSpeed / 5)
            : 0;

        camera.position.set(sim.feetPos.x, sim.feetPos.y + EYE_HEIGHT + bobOffset, sim.feetPos.z);
        _euler.set(sim.pitch, sim.yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(_euler);

        const targetFov =
          sim.teleportGame && !prefersReducedMotion
            ? BASE_FOV + sim.teleportProgress * 22
            : parkourRun.speedBoostTimer > 0 && !prefersReducedMotion
            ? BASE_FOV + 6
            : BASE_FOV;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 8, dt);
          camera.updateProjectionMatrix();
        }

        // 7. Scene Animators
        atriumCtx.update(elapsed);
        roomsCtx.update(
          elapsed,
          sim.teleportGame?.id ?? null,
          sim.teleportProgress,
          sim.feetPos.x,
          sim.feetPos.z
        );
        upperRoomsCtx.update(elapsed, dt, sim.feetPos);
        fpVoxels.update(
          camera,
          sim.teleportProgress,
          sim.teleportGame?.accentColor ?? '#22D3EE',
          elapsed
        );

        const hasGoldenAura = collectedRelics.size >= layout.relics.length;
        auraSparkMesh.visible = hasGoldenAura && !prefersReducedMotion;
        if (auraSparkMesh.visible) {
          for (let i = 0; i < auraSparkCount; i++) {
            const ang = elapsed * 0.85 + (i / auraSparkCount) * Math.PI * 2;
            const r = 1.15 + Math.sin(elapsed * 1.4 + i) * 0.22;
            auraDummy.position.set(
              camera.position.x + Math.cos(ang) * r,
              camera.position.y + 0.12 + Math.sin(elapsed * 2.1 + i * 0.8) * 0.34,
              camera.position.z + Math.sin(ang) * r
            );
            auraDummy.rotation.set(elapsed + i, elapsed * 1.3, i);
            auraDummy.scale.setScalar(0.75 + Math.sin(elapsed * 3.0 + i) * 0.25);
            auraDummy.updateMatrix();
            auraSparkMesh.setMatrixAt(i, auraDummy.matrix);
          }
          auraSparkMesh.instanceMatrix.needsUpdate = true;
        }

        if (nowMs - lastPlayerSync >= 66) {
          lastPlayerSync = nowMs;
          onPlayerPositionChangeRef.current(
            sim.feetPos.x,
            sim.feetPos.y,
            sim.feetPos.z,
            sim.yaw,
            horizSpeed,
            sim.grounded,
            hasGoldenAura
          );
        }

        const remoteIds = new Set<string>();
        const interpolation = 1 - Math.exp(-16 * dt);
        const airInterp = 1 - Math.exp(-14 * dt);
        for (const player of remotePlayersRef.current) {
          remoteIds.add(player.id);
          let avatar = remoteAvatars.get(player.id);
          if (!avatar || avatar.name !== player.name || avatar.color !== player.color) {
            if (avatar) {
              scene.remove(avatar.group);
              disposeRemoteAvatar(avatar);
            }
            avatar = createRemoteAvatar(player);
            remoteAvatars.set(player.id, avatar);
            scene.add(avatar.group);
          }
          avatar.target.set(player.x, player.y, player.z);
          avatar.targetYaw = player.yaw;
          avatar.speed = player.speed;
          avatar.grounded = player.grounded;
          avatar.auraGroup.visible = Boolean(player.aura);
          if (avatar.auraGroup.visible) {
            avatar.auraGroup.rotation.y = elapsed * 1.45 + avatar.phaseOffset;
          }
          avatar.group.visible = remotePlayersVisibleRef.current;

          avatar.group.position.lerp(avatar.target, interpolation);
          const yawDelta = Math.atan2(
            Math.sin(avatar.targetYaw - avatar.group.rotation.y),
            Math.cos(avatar.targetYaw - avatar.group.rotation.y)
          );
          avatar.group.rotation.y += yawDelta * interpolation;

          // Animate blocky walking legs/arms & airborne jump pose
          avatar.airBlend += ((avatar.grounded ? 0 : 1) - avatar.airBlend) * airInterp;
          const walkBlend = avatar.grounded ? Math.min(1, avatar.speed / 4.2) : 0;
          if (avatar.grounded && avatar.speed > 0.25) {
            avatar.walkPhase += dt * (4.2 + avatar.speed * 1.3);
          }

          const stride = Math.min(0.88, 0.35 + avatar.speed * 0.075) * walkBlend;
          const walkLegL = Math.sin(avatar.walkPhase) * stride;
          const walkLegR = -walkLegL;
          const walkArmL = -Math.sin(avatar.walkPhase) * stride * 0.85;
          const walkArmR = -walkArmL;
          const idleSway = (1 - walkBlend) * Math.sin(elapsed * 1.9 + avatar.phaseOffset) * 0.035;

          const jumpLegL = 0.58;
          const jumpLegR = -0.46;
          const jumpArmL = -0.95;
          const jumpArmR = -0.68;

          avatar.leftLegPivot.rotation.x = THREE.MathUtils.lerp(walkLegL, jumpLegL, avatar.airBlend);
          avatar.rightLegPivot.rotation.x = THREE.MathUtils.lerp(walkLegR, jumpLegR, avatar.airBlend);
          avatar.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
            walkArmL + idleSway,
            jumpArmL,
            avatar.airBlend
          );
          avatar.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
            walkArmR - idleSway,
            jumpArmR,
            avatar.airBlend
          );
          avatar.leftArmPivot.rotation.z = THREE.MathUtils.lerp(-0.04, -0.25, avatar.airBlend);
          avatar.rightArmPivot.rotation.z = THREE.MathUtils.lerp(0.04, 0.25, avatar.airBlend);

          avatar.bodyRoot.position.y =
            Math.abs(Math.cos(avatar.walkPhase)) * 0.045 * walkBlend * (1 - avatar.airBlend);
          avatar.bodyRoot.rotation.x = THREE.MathUtils.lerp(
            walkBlend * 0.04,
            0.08,
            avatar.airBlend
          );

          const shadowScale = 1 - avatar.airBlend * 0.42;
          avatar.shadowMesh.scale.set(shadowScale, shadowScale, 1);
          avatar.shadowMat.opacity = 0.42 * (1 - avatar.airBlend * 0.68);
        }
        for (const [id, avatar] of remoteAvatars) {
          if (!remoteIds.has(id)) {
            scene.remove(avatar.group);
            disposeRemoteAvatar(avatar);
            remoteAvatars.delete(id);
          }
        }

        // 8. Throttled HUD Sync
        const activeBanner =
          parkourRun.banner && nowMs < parkourRun.bannerUntilMs ? parkourRun.banner : null;
        const activePickup =
          parkourRun.pickupBanner && nowMs < parkourRun.pickupUntilMs
            ? parkourRun.pickupBanner
            : null;
        const activeDiscoveryBanner =
          discoveryBanner && nowMs < discoveryUntilMs ? discoveryBanner : null;

        const nextTitle = parkourRun.inCourse
          ? 'Skyline Gauntlet'
          : zone.activeRoom
          ? zone.activeRoom.game.title
          : zone.inSecretPassage === 'sanctum'
          ? 'Treasury Inner Sanctum'
          : zone.inSecretPassage === 'west'
          ? 'West Whispering Passage'
          : zone.inSecretPassage === 'east'
          ? 'East Astral Passage'
          : zone.activeUpperRoom
          ? zone.activeUpperRoom.title
          : zone.onUpperGallery
          ? 'Lobby Atrium · 1st Floor'
          : zone.nearFountainGarden
          ? 'Lobby Atrium · Conservatory Garden'
          : 'Lobby Atrium';
        const nextSubtitle = parkourRun.inCourse
          ? `Hard Jump & Run · Stage ${parkourRun.currentStage}/${parkourCtx.totalStages}`
          : zone.activeRoom
          ? `${zone.activeRoom.game.wingCode} · ${zone.activeRoom.game.subtitle}`
          : zone.inSecretPassage === 'sanctum'
          ? 'Hidden Vault Strongroom · Crown Sanctuary'
          : zone.inSecretPassage === 'west'
          ? 'Secret Corridor · Library to Art Gallery'
          : zone.inSecretPassage === 'east'
          ? 'Secret Corridor · Observatory to Treasury Vault'
          : zone.activeUpperRoom
          ? zone.activeUpperRoom.subtitle
          : zone.onUpperGallery
          ? '4 Chambers: Library, Art Gallery, Observatory & Vault'
          : zone.nearFountainGarden
          ? 'Three-Tier Marble Fountain & Parterre Beds'
          : `${games.length} Arcade Portals · Conservatory Garden & 1st Floor`;

        const nearbyInteractLabel =
          !sim.teleportGame && zone.nearSwitch ? zone.nearSwitch.label : null;

        const nextPrompt = sim.teleportGame
          ? null
          : nearbyInteractLabel
          ? `Press E to ${nearbyInteractLabel}`
          : zone.nearTeleporter
          ? `Step onto the center pad to launch ${zone.nearTeleporter.game.title}`
          : zone.nearParkourArch && !parkourRun.inCourse
          ? `Enter Skyline Gauntlet · Space to Jump · Highscore: ${record.highscore} PTS`
          : zone.nearbyDoor && !zone.activeRoom
          ? `Enter ${zone.nearbyDoor.game.title} (${zone.nearbyDoor.game.subtitle})`
          : null;

        const hasActivePowerUp =
          parkourRun.speedBoostTimer > 0 || parkourRun.lowGravTimer > 0;

        const changedDiscrete =
          lastHud.currentZoneTitle !== nextTitle ||
          lastHud.nearbyPrompt !== nextPrompt ||
          lastHud.nearbyInteractLabel !== nearbyInteractLabel ||
          lastHud.pointerLocked !== input.isPointerLocked ||
          lastHud.teleportGame?.id !== sim.teleportGame?.id ||
          lastHud.relicsCollected !== collectedRelics.size ||
          lastHud.discoveryBanner !== activeDiscoveryBanner ||
          lastHud.parkour.inParkour !== parkourRun.inCourse ||
          lastHud.parkour.runActive !== parkourRun.active ||
          lastHud.parkour.runFinished !== parkourRun.finished ||
          lastHud.parkour.currentStage !== parkourRun.currentStage ||
          lastHud.parkour.highscore !== record.highscore ||
          lastHud.parkour.newRecordBanner !== activeBanner ||
          lastHud.parkour.airJumps !== parkourRun.airJumps ||
          lastHud.parkour.powerUpBanner !== activePickup;

        if (
          changedDiscrete ||
          ((sim.teleportGame || parkourRun.active || hasActivePowerUp) && nowMs - lastHudPush > 45)
        ) {
          lastHudPush = nowMs;
          lastHud.currentZoneTitle = nextTitle;
          lastHud.currentZoneSubtitle = nextSubtitle;
          lastHud.activeGame = zone.activeRoom?.game ?? null;
          lastHud.nearbyPrompt = nextPrompt;
          lastHud.nearbyInteractLabel = nearbyInteractLabel;
          lastHud.pointerLocked = input.isPointerLocked;
          lastHud.teleportGame = sim.teleportGame;
          lastHud.teleportProgress = sim.teleportProgress;
          lastHud.relicsCollected = collectedRelics.size;
          lastHud.totalRelics = layout.relics.length;
          lastHud.goldenAura = hasGoldenAura;
          lastHud.collectedRelicIds = [...collectedRelics];
          lastHud.discoveryBanner = activeDiscoveryBanner;
          lastHud.parkour = {
            inParkour: parkourRun.inCourse,
            runActive: parkourRun.active,
            runFinished: parkourRun.finished,
            runTimeMs: parkourRun.elapsedMs,
            currentStage: parkourRun.currentStage,
            totalStages: parkourCtx.totalStages,
            lastScore: parkourRun.lastScore,
            highscore: record.highscore,
            bestTimeMs: record.bestTimeMs,
            clears: record.clears,
            newRecordBanner: activeBanner,
            speedBoostSec: parkourRun.speedBoostTimer,
            lowGravSec: parkourRun.lowGravTimer,
            airJumps: parkourRun.airJumps,
            powerUpBanner: activePickup,
          };
          onHudChangeRef.current({ ...lastHud });
        }

        renderer.render(scene, camera);
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        tick();
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('keydown', handleKeyEsc);
        renderer.domElement.removeEventListener('touchstart', onCanvasTouchStart);
        renderer.domElement.removeEventListener('click', onCanvasClick);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        input.dispose();
        timer.dispose();
        audio.dispose();
        fpVoxels.dispose();
        textures.dispose();
        envRT.dispose();
        for (const avatar of remoteAvatars.values()) {
          scene.remove(avatar.group);
          disposeRemoteAvatar(avatar);
        }
        remoteAvatars.clear();

        scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => mat.dispose());
            } else if (m.material) {
              m.material.dispose();
            }
          }
        });
        renderer.dispose();
      };
    }, [games]);

    return (
      <div className="relative h-full w-full overflow-hidden bg-[#0B101D]">
        <div ref={mountRef} className="absolute inset-0 h-full w-full" />
        {webglLost && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0B101D] p-6 text-center">
            <div className="max-w-sm rounded-xl border border-white/15 bg-[#121829] p-6">
              <h2
                className="text-lg font-semibold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                3D Graphics Paused
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                WebGL context was interrupted. Reload the page or use the room quick-launch bar below.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);

PortalViewport.displayName = 'PortalViewport';
