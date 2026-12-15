import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameEntry } from '../config/games';
import { PortalAudioEngine } from '../engine/audio';
import { FirstPersonInputController } from '../engine/input';
import {
  detectPlayerZone,
  movePlayerWithCollisions,
  nudgePlayerClearOfDoors,
  resolvePlayerCollisions,
  resolveVerticalPhysics,
} from '../engine/physics';
import type { PlayerSnapshot } from '../engine/multiplayer';
import {
  createAvatarRig,
  DEFAULT_APPEARANCE,
  disposeAvatarRig,
  sanitizeBackId,
  sanitizeHatId,
  sanitizeSkinId,
  type AvatarAppearance,
  type AvatarRig,
  type BackId,
  type HatId,
  type SkinId,
} from '../world/avatar';
import { buildLobbyAtrium } from '../world/atrium';
import {
  buildWorldLayout,
  type BenchSpec,
  type ParkourPlacement,
  type RoomPlacement,
  type WardrobePlacement,
} from '../world/layout';
import { buildParkourCourse, type ParkourSurface } from '../world/parkour';
import { buildThemedRooms, createFirstPersonVoxelSwarm } from '../world/rooms';
import { createTextureLibrary } from '../world/textures';
import { buildUpperRooms } from '../world/upperRooms';
import { buildWardrobeRoom, type WardrobeRoomContext } from '../world/wardrobeRoom';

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
  interactKind: 'switch' | 'bench' | 'wardrobe' | 'stand' | 'benchmark' | null;
  sittingBench: boolean;
  inWardrobe: boolean;
  activeDoorCountdownSec: number | null;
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
  setAppearance: (appearance: AvatarAppearance, playEquipSound?: boolean) => void;
  warpToGame: (gameId: string) => void;
  warpToWardrobe: () => void;
  warpToParkour: () => void;
  restartParkourRun: () => void;
  resetParkourRecord: () => void;
  resetToAtrium: () => void;
  cancelTeleport: () => void;
  triggerInteract: () => void;
  resetRelicHunt: () => void;
  setMuted: (muted: boolean) => void;
  setMusicMuted: (muted: boolean) => void;
  requestLock: () => void;
  setTouchMove: (x: number, y: number) => void;
  addTouchLook: (dx: number, dy: number) => void;
  triggerTouchJump: () => void;
  setTouchJump: (pressed: boolean) => void;
}

interface PortalViewportProps {
  games: GameEntry[];
  initialAppearance?: AvatarAppearance;
  initialMusicEnabled?: boolean;
  localBaseColor?: number;
  paused?: boolean;
  onOpenWardrobe?: () => void;
  onOpenBenchmark?: () => void;
  onHudChange: (snapshot: PortalHudSnapshot) => void;
  onTeleportComplete: (game: GameEntry) => void;
  onPlayerPositionChange: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    grounded: boolean,
    aura: boolean,
    sitting: boolean
  ) => void;
}

interface StoredParkourRecord {
  highscore: number;
  bestTimeMs: number | null;
  clears: number;
}

interface StoredRelicState {
  relics: string[];
}

const STORAGE_KEY = 'lobby_atrium_parkour_v2';
const OBSOLETE_STORAGE_KEYS = ['lobby_atrium_parkour_v1', 'twilight_courtyard_parkour_v1'];
const RELIC_STORAGE_KEY = 'lobby_atrium_relics_v1';
const DOOR_AUTO_CLOSE_MS = 15_000;
const EYE_HEIGHT = 1.66;
const BASE_FOV = 72;
const TELEPORT_DURATION = 2.05;
const JUMP_VELOCITY = 9.0;

const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface RemoteAvatar {
  rig: AvatarRig;
  target: THREE.Vector3;
  targetYaw: number;
  speed: number;
  grounded: boolean;
  sitting: boolean;
  walkPhase: number;
  airBlend: number;
  sitBlend: number;
  phaseOffset: number;
  name: string;
  color: number;
  skinId: SkinId;
  hatId: HatId;
  backId: BackId;
}

function createRemoteAvatar(player: PlayerSnapshot): RemoteAvatar {
  const skinId = sanitizeSkinId(player.skinId);
  const hatId = sanitizeHatId(player.hatId);
  const backId = sanitizeBackId(player.backId);
  const rig = createAvatarRig({
    name: player.name,
    baseColor: player.color,
    appearance: { skinId, hatId, backId },
    aura: Boolean(player.aura),
    showNameplate: true,
  });
  rig.group.name = `RemotePlayer:${player.id}`;
  rig.group.position.set(player.x, player.y, player.z);
  rig.group.rotation.y = player.yaw;

  const phaseOffset =
    ([...player.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 628) / 100;

  return {
    rig,
    target: new THREE.Vector3(player.x, player.y, player.z),
    targetYaw: player.yaw,
    speed: player.speed,
    grounded: player.grounded,
    sitting: Boolean(player.sitting),
    walkPhase: phaseOffset,
    airBlend: player.grounded ? 0 : 1,
    sitBlend: player.sitting ? 1 : 0,
    phaseOffset,
    name: player.name,
    color: player.color,
    skinId,
    hatId,
    backId,
  };
}

function loadRecord(): StoredParkourRecord {
  try {
    for (const oldKey of OBSOLETE_STORAGE_KEYS) {
      localStorage.removeItem(oldKey);
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { highscore: 0, bestTimeMs: null, clears: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredParkourRecord>;
    return {
      highscore: typeof parsed.highscore === 'number' && Number.isFinite(parsed.highscore) ? parsed.highscore : 0,
      bestTimeMs:
        typeof parsed.bestTimeMs === 'number' && Number.isFinite(parsed.bestTimeMs)
          ? parsed.bestTimeMs
          : null,
      clears: typeof parsed.clears === 'number' && Number.isFinite(parsed.clears) ? parsed.clears : 0,
    };
  } catch {
    return { highscore: 0, bestTimeMs: null, clears: 0 };
  }
}

function saveRecord(record: StoredParkourRecord) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

function loadRelicState(): StoredRelicState {
  try {
    const raw = localStorage.getItem(RELIC_STORAGE_KEY);
    if (!raw) return { relics: [] };
    const parsed = JSON.parse(raw) as Partial<StoredRelicState>;
    return {
      relics: Array.isArray(parsed.relics) ? parsed.relics.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return { relics: [] };
  }
}

function saveRelicState(relics: ReadonlySet<string>) {
  try {
    localStorage.setItem(RELIC_STORAGE_KEY, JSON.stringify({ relics: [...relics] }));
  } catch {
    // Ignore storage quota errors
  }
}

export const PortalViewport = React.forwardRef<PortalViewportHandle, PortalViewportProps>(
  (
    {
      games,
      initialAppearance = DEFAULT_APPEARANCE,
      initialMusicEnabled = false,
      localBaseColor = 0x22d3ee,
      paused = false,
      onOpenWardrobe,
      onOpenBenchmark,
      onHudChange,
      onTeleportComplete,
      onPlayerPositionChange,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglLost, setWebglLost] = useState(false);
    const remotePlayersRef = useRef<PlayerSnapshot[]>([]);
    const remotePlayersVisibleRef = useRef(true);
    const appearanceRef = useRef<AvatarAppearance>(initialAppearance);
    const initialMusicEnabledRef = useRef<boolean>(initialMusicEnabled);
    initialMusicEnabledRef.current = initialMusicEnabled;
    const localBaseColorRef = useRef<number>(localBaseColor);
    localBaseColorRef.current = localBaseColor;
    const pausedRef = useRef<boolean>(paused);
    pausedRef.current = paused;
    const resumeLoopRef = useRef<(() => void) | null>(null);

    const onOpenWardrobeRef = useRef(onOpenWardrobe);
    onOpenWardrobeRef.current = onOpenWardrobe;
    const onOpenBenchmarkRef = useRef(onOpenBenchmark);
    onOpenBenchmarkRef.current = onOpenBenchmark;
    const onHudChangeRef = useRef(onHudChange);
    onHudChangeRef.current = onHudChange;
    const onTeleportCompleteRef = useRef(onTeleportComplete);
    onTeleportCompleteRef.current = onTeleportComplete;
    const onPlayerPositionChangeRef = useRef(onPlayerPositionChange);
    onPlayerPositionChangeRef.current = onPlayerPositionChange;

    const controllerRef = useRef<FirstPersonInputController | null>(null);
    const audioRef = useRef<PortalAudioEngine | null>(null);
    const wardrobeCtxRef = useRef<WardrobeRoomContext | null>(null);
    const hasGoldenAuraRef = useRef(false);
    const simRef = useRef<{
      feetPos: THREE.Vector3;
      velocity: THREE.Vector3;
      yaw: number;
      pitch: number;
      grounded: boolean;
      sittingBench: BenchSpec | null;
      coyoteTimer: number;
      teleportGame: GameEntry | null;
      teleportProgress: number;
      teleportCooldown: number;
      redirectTriggered: boolean;
      rooms: RoomPlacement[];
      wardrobe: WardrobePlacement;
      parkour: ParkourPlacement;
      spawnPos: THREE.Vector3;
      resetParkourRun: () => void;
      resetParkourRecord: () => void;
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
      setAppearance: (appearance: AvatarAppearance, playEquipSound = false) => {
        appearanceRef.current = appearance;
        wardrobeCtxRef.current?.setAppearance(appearance, hasGoldenAuraRef.current);
        if (playEquipSound) {
          audioRef.current?.unlock();
          audioRef.current?.playWardrobeEquip();
        }
      },
      warpToGame: (gameId: string) => {
        const sim = simRef.current;
        if (!sim) return;
        const room = sim.rooms.find((r) => r.game.id === gameId);
        if (!room) return;
        sim.sittingBench = null;
        sim.feetPos.set(room.approachX, room.floorY, room.approachZ);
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
      warpToWardrobe: () => {
        const sim = simRef.current;
        if (!sim) return;
        sim.sittingBench = null;
        sim.feetPos.set(sim.wardrobe.approachX, 0, sim.wardrobe.approachZ);
        sim.velocity.set(0, 0, 0);
        sim.yaw = -Math.PI / 2; // Look East into Atelier Wardrobe archway
        sim.pitch = 0.02;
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
        sim.sittingBench = null;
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
      resetParkourRecord: () => {
        simRef.current?.resetParkourRecord();
      },
      resetToAtrium: () => {
        const sim = simRef.current;
        if (!sim) return;
        sim.sittingBench = null;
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
              room.floorY,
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
      setMusicMuted: (muted: boolean) => {
        if (!muted) {
          audioRef.current?.unlock();
        }
        audioRef.current?.setMusicMuted(muted);
      },
      requestLock: () => {
        audioRef.current?.unlock();
        controllerRef.current?.requestPointerLock();
      },
      setTouchMove: (x: number, y: number) => {
        if (!controllerRef.current) return;
        if (pausedRef.current || simRef.current?.teleportGame) {
          controllerRef.current.touch.moveX = 0;
          controllerRef.current.touch.moveY = 0;
          return;
        }
        controllerRef.current.touch.moveX = x;
        controllerRef.current.touch.moveY = y;
      },
      addTouchLook: (dx: number, dy: number) => {
        if (!controllerRef.current || pausedRef.current || simRef.current?.teleportGame) return;
        controllerRef.current.touch.lookDeltaX += dx;
        controllerRef.current.touch.lookDeltaY += dy;
      },
      triggerTouchJump: () => {
        if (pausedRef.current || simRef.current?.teleportGame) return;
        audioRef.current?.unlock();
        controllerRef.current?.triggerJump();
      },
      setTouchJump: (pressed: boolean) => {
        if (pausedRef.current || simRef.current?.teleportGame) {
          controllerRef.current?.setTouchJump(false);
          return;
        }
        if (pressed) audioRef.current?.unlock();
        controllerRef.current?.setTouchJump(pressed);
      },
    }));

    useEffect(() => {
      if (paused) {
        controllerRef.current?.resetMovement();
      } else {
        resumeLoopRef.current?.();
      }
    }, [paused]);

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
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        premultipliedAlpha: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.setPixelRatio(
        isSoftwareGl
          ? 1
          : isMobileDevice
          ? Math.min(window.devicePixelRatio, 1.15)
          : Math.min(window.devicePixelRatio, 1.5)
      );
      // Crisp single-pass shadow map on every device (cached statically on mobile)
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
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
      // Synchronized sky/horizon/sea atmospheric haze
      scene.background = new THREE.Color(0xb8cbe0);
      scene.fog = new THREE.FogExp2(0xb8cbe0, 0.00165);

      const camera = new THREE.PerspectiveCamera(
        BASE_FOV,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.3,
        520
      );

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x6b5846, 0.92);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
      keyLight.position.set(-22, 34, 20);
      keyLight.castShadow = !isSoftwareGl;
      const shadowRes = isMobileDevice ? 768 : 1536;
      keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 96;
      keyLight.shadow.camera.left = -34;
      keyLight.shadow.camera.right = 34;
      keyLight.shadow.camera.top = 34;
      keyLight.shadow.camera.bottom = -34;
      keyLight.shadow.bias = -0.00035;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x9ec5f8, 0.55);
      fillLight.position.set(24, 26, -20);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xe2edfa, 0.45);
      rimLight.position.set(28, 22, -24);
      scene.add(rimLight);

      const atriumWarmLight = new THREE.PointLight(0xffc478, 18, 38, 1.4);
      atriumWarmLight.position.set(0, 5.8, -3.2);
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
      const wardrobeCtx = buildWardrobeRoom(
        scene,
        layout,
        textures,
        localBaseColorRef.current,
        isSoftwareGl || isMobileDevice
      );
      wardrobeCtxRef.current = wardrobeCtx;
      const fpVoxels = createFirstPersonVoxelSwarm(scene);

      // Subtle orbiting Golden Aura sparkles visible around the local camera once all 9 relics are unlocked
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

      // Initialize 3D Highscore Monument & Persistent Relic State + 15s Auto-Closing Door Deadlines
      const record = loadRecord();
      atriumCtx.updateLeaderboard(record.highscore, record.bestTimeMs, record.clears);

      const storedRelicState = loadRelicState();
      const collectedRelics = new Set<string>(storedRelicState.relics);
      hasGoldenAuraRef.current = collectedRelics.size >= layout.relics.length;
      wardrobeCtx.setAppearance(appearanceRef.current, hasGoldenAuraRef.current);

      const doorDeadlines = new Map<string, number>();
      const activeSwitches = new Set<string>();
      const openDoors = new Set<string>();
      const syncSecretState = () => {
        openDoors.clear();
        for (const doorId of doorDeadlines.keys()) {
          openDoors.add(doorId);
        }
        upperRoomsCtx.setDoorAndSwitchState(openDoors, activeSwitches);
        upperRoomsCtx.setCollectedRelics(collectedRelics);
      };
      syncSecretState();

      // Freeze world matrices for purely static Atrium & Exterior architecture
      scene.updateMatrixWorld(true);
      const atriumObj = scene.getObjectByName('LobbyAtrium');
      if (atriumObj) {
        atriumObj.traverse((obj) => {
          obj.matrixAutoUpdate = false;
        });
      }

      if (isMobileDevice && !isSoftwareGl) {
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = true;
      }

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const audio = new PortalAudioEngine();
      audio.setMusicMuted(!initialMusicEnabledRef.current);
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
      let nearbyBenchSpec: BenchSpec | null = null;
      let nearBenchmarkButton = false;
      let inWardrobeZone = false;
      let discoveryBanner: string | null = null;
      let discoveryUntilMs = 0;

      const standUpFromBench = () => {
        const bench = sim.sittingBench;
        if (!bench) return;
        sim.sittingBench = null;
        sim.feetPos.set(bench.exitX, 0, bench.exitZ);
        sim.velocity.set(0, 0, 0);
        sim.grounded = true;
        audio.playStandUp();
      };

      const triggerInteract = () => {
        if (sim.sittingBench) {
          standUpFromBench();
          return;
        }
        if (nearbySwitchSpec) {
          const nowMs = performance.now();
          const anyOpen = nearbySwitchSpec.doorIds.some((d) => doorDeadlines.has(d));
          if (anyOpen) {
            const closingSet = new Set(nearbySwitchSpec.doorIds);
            nudgePlayerClearOfDoors(sim.feetPos, layout.walls, closingSet);
            for (const d of nearbySwitchSpec.doorIds) {
              doorDeadlines.delete(d);
            }
            for (const sw of layout.secretSwitches) {
              if (!sw.doorIds.some((d) => doorDeadlines.has(d))) {
                activeSwitches.delete(sw.id);
              }
            }
            syncSecretState();
            audio.playSecretDoor(false);
            discoveryBanner = nearbySwitchSpec.closeLabel;
            discoveryUntilMs = nowMs + 2400;
          } else {
            for (const d of nearbySwitchSpec.doorIds) {
              doorDeadlines.set(d, nowMs + DOOR_AUTO_CLOSE_MS);
            }
            activeSwitches.add(nearbySwitchSpec.id);
            syncSecretState();
            audio.playSecretDoor(true);
            discoveryBanner = `${nearbySwitchSpec.label} (closes in 15s)`;
            discoveryUntilMs = nowMs + 3400;
          }
          return;
        }
        if (inWardrobeZone) {
          input.exitPointerLock();
          onOpenWardrobeRef.current?.();
          return;
        }
        if (nearBenchmarkButton && sim.feetPos.y < 1.8) {
          input.resetMovement();
          input.exitPointerLock();
          onOpenBenchmarkRef.current?.();
          return;
        }
        if (nearbyBenchSpec && sim.feetPos.y < 1.2) {
          sim.sittingBench = nearbyBenchSpec;
          sim.feetPos.set(nearbyBenchSpec.x, 0, nearbyBenchSpec.z);
          sim.velocity.set(0, 0, 0);
          sim.yaw = nearbyBenchSpec.faceYaw;
          sim.pitch = 0.02;
          sim.grounded = true;
          audio.playSitDown();
        }
      };

      const resetRelicHunt = () => {
        doorDeadlines.clear();
        activeSwitches.clear();
        collectedRelics.clear();
        hasGoldenAuraRef.current = false;
        wardrobeCtx.setAppearance(appearanceRef.current, false);
        syncSecretState();
        saveRelicState(collectedRelics);
        discoveryBanner = 'Easter Egg & Relic Hunt reset';
        discoveryUntilMs = performance.now() + 2600;
      };

      const resetParkourRecord = () => {
        record.highscore = 0;
        record.bestTimeMs = null;
        record.clears = 0;
        parkourRun.lastScore = 0;
        parkourRun.banner = null;
        try {
          localStorage.removeItem(STORAGE_KEY);
          for (const oldKey of OBSOLETE_STORAGE_KEYS) {
            localStorage.removeItem(oldKey);
          }
        } catch {
          // Ignore storage access errors
        }
        atriumCtx.updateLeaderboard(0, null, 0);
        discoveryBanner = 'Skyline Gauntlet records reset';
        discoveryUntilMs = performance.now() + 2600;
      };

      const sim = {
        feetPos: sessionSpawnPos.clone(),
        velocity: new THREE.Vector3(),
        yaw: layout.spawnYaw,
        pitch: 0.02,
        grounded: true,
        groundSurface: 'normal' as ParkourSurface,
        sittingBench: null as BenchSpec | null,
        coyoteTimer: 0,
        teleportGame: null as GameEntry | null,
        teleportProgress: 0,
        teleportCooldown: 0,
        redirectTriggered: false,
        rooms: layout.rooms,
        wardrobe: layout.wardrobe,
        parkour: layout.parkour,
        spawnPos: sessionSpawnPos.clone(),
        resetParkourRun,
        resetParkourRecord,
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
              room.floorY,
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
      let eyeHeightBlend = EYE_HEIGHT;

      const lastHud: PortalHudSnapshot = {
        currentZoneTitle: 'Lobby Atrium',
        currentZoneSubtitle: `${games.length} Arcade Portals · Conservatory Garden & 1st Floor`,
        activeGame: null,
        nearbyPrompt: null,
        nearbyInteractLabel: null,
        interactKind: null,
        sittingBench: false,
        inWardrobe: false,
        activeDoorCountdownSec: null,
        pointerLocked: false,
        teleportGame: null,
        teleportProgress: 0,
        relicsCollected: collectedRelics.size,
        totalRelics: layout.relics.length,
        goldenAura: hasGoldenAuraRef.current,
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

      let lastMobileShadowRefreshMs = 0;
      let loopSuspended = false;

      const tick = (timestamp?: number) => {
        if (disposed) return;
        if (pausedRef.current) {
          loopSuspended = true;
          return;
        }
        loopSuspended = false;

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

        // 1. Auto-close expired Secret Doors (15s timer) with safe threshold nudge
        if (doorDeadlines.size > 0) {
          const expiredDoors = new Set<string>();
          for (const [doorId, deadline] of doorDeadlines) {
            if (nowMs >= deadline) {
              expiredDoors.add(doorId);
            }
          }
          if (expiredDoors.size > 0) {
            nudgePlayerClearOfDoors(sim.feetPos, layout.walls, expiredDoors);
            for (const doorId of expiredDoors) {
              doorDeadlines.delete(doorId);
            }
            for (const sw of layout.secretSwitches) {
              if (!sw.doorIds.some((d) => doorDeadlines.has(d))) {
                activeSwitches.delete(sw.id);
              }
            }
            syncSecretState();
            audio.playSecretDoor(false);
            discoveryBanner = 'Secret passage sealed shut';
            discoveryUntilMs = nowMs + 2400;
          }
        }

        // 2. Camera Look Update
        const look = input.consumeLookDeltas();
        sim.yaw += look.yaw;
        sim.pitch = THREE.MathUtils.clamp(sim.pitch + look.pitch, -1.28, 1.28);

        // 3. Power-up timers & Horizontal Movement (or Seated Bench Handling)
        if (parkourRun.speedBoostTimer > 0) {
          parkourRun.speedBoostTimer = Math.max(0, parkourRun.speedBoostTimer - dt);
        }
        if (parkourRun.lowGravTimer > 0) {
          parkourRun.lowGravTimer = Math.max(0, parkourRun.lowGravTimer - dt);
        }

        const axes = input.getMovementAxes();

        // Stand up automatically if player moves or jumps while seated on a Marble Bench
        if (sim.sittingBench) {
          const wantsExit =
            input.jumpBufferTimer > 0 ||
            input.jumpHeld ||
            Math.hypot(axes.forward, axes.right) > 0.35;
          if (wantsExit) {
            input.jumpBufferTimer = 0;
            standUpFromBench();
          }
        }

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
        } else if (sim.sittingBench) {
          sim.velocity.set(0, 0, 0);
          sim.feetPos.set(sim.sittingBench.x, 0, sim.sittingBench.z);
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

          movePlayerWithCollisions(
            sim.feetPos,
            sim.velocity.x * dt,
            sim.velocity.z * dt,
            layout.walls,
            allPillars,
            openDoors,
            layout.solidVolumes
          );
        }

        // 4. Jump Buffer & Vertical Physics
        if (input.jumpBufferTimer > 0) {
          input.jumpBufferTimer = Math.max(0, input.jumpBufferTimer - dt);
        }
        if (sim.grounded) {
          sim.coyoteTimer = 0.07;
        } else {
          sim.coyoteTimer = Math.max(0, sim.coyoteTimer - dt);
        }

        const wantsGroundJump =
          !sim.sittingBench &&
          (input.jumpBufferTimer > 0 || (input.jumpHeld && sim.grounded)) &&
          sim.coyoteTimer > 0 &&
          !sim.teleportGame;

        if (wantsGroundJump) {
          sim.velocity.y = JUMP_VELOCITY;
          sim.grounded = false;
          sim.coyoteTimer = 0;
          input.jumpBufferTimer = 0;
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
        } else if (
          !sim.sittingBench &&
          input.jumpBufferTimer > 0 &&
          !sim.teleportGame &&
          parkourRun.airJumps > 0
        ) {
          sim.velocity.y = JUMP_VELOCITY * 0.96;
          parkourRun.airJumps -= 1;
          input.jumpBufferTimer = 0;
          audio.playPowerUp();
        }

        if (sim.sittingBench) {
          sim.feetPos.y = 0;
          sim.velocity.y = 0;
          sim.grounded = true;
          sim.groundSurface = 'normal';
        } else {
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
            gravScale,
            layout.solidVolumes,
            parkourCtx.hazards
          );
          sim.feetPos.y = vert.nextFeetY;
          sim.velocity.y = vert.nextVy;
          sim.grounded = vert.result.grounded;
          sim.groundSurface = vert.result.surface;
          if (!vert.result.inParkourCourse) {
            resolvePlayerCollisions(sim.feetPos, layout.walls, allPillars, openDoors, layout.solidVolumes);
          }
          if (vert.result.bounced) {
            audio.playPowerUp();
          }

          parkourRun.inCourse = vert.result.inParkourCourse;
          if (parkourRun.inCourse) {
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

            if (vert.result.fellInAbyss || vert.result.hitHazard) {
              audio.playFall();
              const partialScore = parkourRun.maxStage * 100 + parkourRun.bonusPoints;
              if (partialScore > 0) {
                commitHighscore(partialScore, null);
              }
              resetParkourRun();
              if (vert.result.hitHazard) {
                parkourRun.pickupBanner = 'Struck by Ember Hazard!';
                parkourRun.pickupUntilMs = nowMs + 2200;
              }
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
        }

        // 5. 3D Relic Proximity Pickup (1st Floor + Behind-Stairs Study), Zone & Teleporter Detection
        for (const relic of layout.relics) {
          if (collectedRelics.has(relic.id)) continue;
          const dist3D = Math.hypot(
            sim.feetPos.x - relic.x,
            sim.feetPos.y + 0.9 - relic.y,
            sim.feetPos.z - relic.z
          );
          if (dist3D < 1.55) {
            collectedRelics.add(relic.id);
            upperRoomsCtx.setCollectedRelics(collectedRelics);
            saveRelicState(collectedRelics);
            const unlockedAura = collectedRelics.size >= layout.relics.length;
            hasGoldenAuraRef.current = unlockedAura;
            wardrobeCtx.setAppearance(appearanceRef.current, unlockedAura);
            if (unlockedAura) {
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

        const zone = detectPlayerZone(sim.feetPos, layout);
        nearBenchmarkButton =
          !parkourRun.inCourse &&
          sim.feetPos.y < 1.8 &&
          Math.hypot(sim.feetPos.x, sim.feetPos.z - 5.5) < 2.25;
        nearbySwitchSpec = zone.nearSwitch;
        nearbyBenchSpec = zone.nearBench;
        inWardrobeZone = zone.inWardrobe;

        // Spatial water fountain ambient audio
        const fountainDist = Math.hypot(
          sim.feetPos.x - layout.fountainCenter.x,
          sim.feetPos.z - layout.fountainCenter.y
        );
        const canHearFountain =
          sim.feetPos.y < 3.6 &&
          !parkourRun.inCourse &&
          !zone.activeRoom &&
          !zone.inWardrobe &&
          zone.inSecretPassage !== 'stair_secret';
        audio.updateFountainProximity(fountainDist, canHearFountain);

        const currentRoomId =
          zone.activeRoom?.game.id ??
          zone.activeUpperRoom?.id ??
          (zone.inWardrobe ? 'wardrobe' : zone.inSecretPassage === 'stair_secret' ? 'stair_secret' : null);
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

        // 6. Camera Transform, Seated Eye Height, Surface-Aware Footsteps & Voxelization FOV
        const horizSpeed = Math.hypot(sim.velocity.x, sim.velocity.z);
        if (!sim.sittingBench && sim.grounded && horizSpeed > 0.4 && !prefersReducedMotion) {
          walkPhase += dt * horizSpeed * 1.45;
          const stepCycle = Math.floor(walkPhase / Math.PI);
          if (stepCycle !== lastStepCycle) {
            lastStepCycle = stepCycle;
            const stepMat =
              sim.groundSurface === 'ice'
                ? 'ice'
                : parkourRun.inCourse
                ? 'gauntlet'
                : zone.activeRoom
                ? 'arcade'
                : zone.inWardrobe ||
                  zone.activeUpperRoom?.id === 'library' ||
                  zone.inSecretPassage === 'stair_secret'
                ? 'wood'
                : zone.inSecretPassage === 'west' ||
                  zone.inSecretPassage === 'east' ||
                  zone.inSecretPassage === 'sanctum'
                ? 'stone'
                : 'marble';
            audio.playFootstep(stepMat);
          }
        }
        const targetEyeHeight = sim.sittingBench ? sim.sittingBench.seatY + 0.88 : EYE_HEIGHT;
        eyeHeightBlend = THREE.MathUtils.damp(eyeHeightBlend, targetEyeHeight, 11, dt);
        const bobOffset =
          !sim.sittingBench && !prefersReducedMotion && sim.grounded && horizSpeed > 0.4
            ? Math.sin(walkPhase * 2) * 0.038 * Math.min(1, horizSpeed / 5)
            : 0;

        camera.position.set(sim.feetPos.x, sim.feetPos.y + eyeHeightBlend + bobOffset, sim.feetPos.z);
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
          sim.feetPos.y,
          sim.feetPos.z
        );
        upperRoomsCtx.update(elapsed, dt, sim.feetPos);
        wardrobeCtx.update(elapsed, sim.feetPos);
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
            hasGoldenAura,
            sim.sittingBench !== null
          );
        }

        const remoteIds = new Set<string>();
        const interpolation = 1 - Math.exp(-16 * dt);
        const airInterp = 1 - Math.exp(-14 * dt);
        for (const player of remotePlayersRef.current) {
          remoteIds.add(player.id);
          const nextSkin = sanitizeSkinId(player.skinId);
          const nextHat = sanitizeHatId(player.hatId);
          const nextBack = sanitizeBackId(player.backId);
          let avatar = remoteAvatars.get(player.id);
          if (
            !avatar ||
            avatar.name !== player.name ||
            avatar.color !== player.color ||
            avatar.skinId !== nextSkin ||
            avatar.hatId !== nextHat ||
            avatar.backId !== nextBack
          ) {
            if (avatar) {
              scene.remove(avatar.rig.group);
              disposeAvatarRig(avatar.rig);
            }
            avatar = createRemoteAvatar(player);
            remoteAvatars.set(player.id, avatar);
            scene.add(avatar.rig.group);
          }
          avatar.target.set(player.x, player.y, player.z);
          avatar.targetYaw = player.yaw;
          avatar.speed = player.speed;
          avatar.grounded = player.grounded;
          avatar.sitting = Boolean(player.sitting);
          avatar.rig.auraGroup.visible = Boolean(player.aura);
          if (avatar.rig.auraGroup.visible) {
            avatar.rig.auraGroup.rotation.y = elapsed * 1.45 + avatar.phaseOffset;
          }
          avatar.rig.group.visible = remotePlayersVisibleRef.current;

          avatar.rig.group.position.lerp(avatar.target, interpolation);
          const yawDelta = Math.atan2(
            Math.sin(avatar.targetYaw - avatar.rig.group.rotation.y),
            Math.cos(avatar.targetYaw - avatar.rig.group.rotation.y)
          );
          avatar.rig.group.rotation.y += yawDelta * interpolation;

          // Animate seated bench pose, blocky walking, or airborne jump pose
          avatar.sitBlend += ((avatar.sitting ? 1 : 0) - avatar.sitBlend) * airInterp;
          avatar.airBlend += ((!avatar.sitting && !avatar.grounded ? 1 : 0) - avatar.airBlend) * airInterp;
          const walkBlend = !avatar.sitting && avatar.grounded ? Math.min(1, avatar.speed / 4.2) : 0;
          if (!avatar.sitting && avatar.grounded && avatar.speed > 0.25) {
            avatar.walkPhase += dt * (4.2 + avatar.speed * 1.3);
          }

          const stride = Math.min(0.88, 0.35 + avatar.speed * 0.075) * walkBlend;
          const walkLegL = Math.sin(avatar.walkPhase) * stride;
          const walkLegR = -walkLegL;
          const walkArmL = -Math.sin(avatar.walkPhase) * stride * 0.85;
          const walkArmR = -walkArmL;
          const idleSway = (1 - walkBlend) * Math.sin(elapsed * 1.9 + avatar.phaseOffset) * 0.035;

          const baseLegL = THREE.MathUtils.lerp(walkLegL, 0.58, avatar.airBlend);
          const baseLegR = THREE.MathUtils.lerp(walkLegR, -0.46, avatar.airBlend);
          const baseArmL = THREE.MathUtils.lerp(walkArmL + idleSway, -0.95, avatar.airBlend);
          const baseArmR = THREE.MathUtils.lerp(walkArmR - idleSway, -0.68, avatar.airBlend);

          avatar.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(baseLegL, 1.42, avatar.sitBlend);
          avatar.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(baseLegR, 1.42, avatar.sitBlend);
          avatar.rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(baseArmL, 0.32, avatar.sitBlend);
          avatar.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(baseArmR, 0.32, avatar.sitBlend);
          avatar.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(-0.04, -0.25, avatar.airBlend);
          avatar.rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(0.04, 0.25, avatar.airBlend);

          const walkBob = Math.abs(Math.cos(avatar.walkPhase)) * 0.045 * walkBlend * (1 - avatar.airBlend);
          avatar.rig.bodyRoot.position.y = THREE.MathUtils.lerp(walkBob, -0.22, avatar.sitBlend);
          avatar.rig.bodyRoot.rotation.x = THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(walkBlend * 0.04, 0.08, avatar.airBlend),
            -0.06,
            avatar.sitBlend
          );

          const shadowScale = 1 - avatar.airBlend * 0.42;
          avatar.rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);
          avatar.rig.shadowMat.opacity = 0.42 * (1 - avatar.airBlend * 0.68);
        }
        for (const [id, avatar] of remoteAvatars) {
          if (!remoteIds.has(id)) {
            scene.remove(avatar.rig.group);
            disposeAvatarRig(avatar.rig);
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
          : zone.inWardrobe
          ? 'Atelier Wardrobe'
          : zone.inSecretPassage === 'stair_secret'
          ? "Architect's Secret Study"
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
          ? `Extreme Jump & Run · Stage ${parkourRun.currentStage}/${parkourCtx.totalStages}`
          : zone.activeRoom
          ? `${zone.activeRoom.game.wingCode} · ${zone.activeRoom.floorY > 0 ? '1st Floor · ' : ''}${zone.activeRoom.game.subtitle}`
          : zone.inWardrobe
          ? 'Customization Salon · Skins, Hats & Back Gear'
          : zone.inSecretPassage === 'stair_secret'
          ? 'Hidden Room Behind the Grand Staircase'
          : zone.inSecretPassage === 'sanctum'
          ? 'Hidden Vault Strongroom · Crown Sanctuary'
          : zone.inSecretPassage === 'west'
          ? 'Secret Corridor · Library to Art Gallery'
          : zone.inSecretPassage === 'east'
          ? 'Secret Corridor · Observatory to Treasury Vault'
          : zone.activeUpperRoom
          ? zone.activeUpperRoom.subtitle
          : zone.onUpperGallery
          ? 'Grand Library, Art Gallery, Observatory, Treasury Vault & 1st-Floor Game Portals'
          : zone.nearFountainGarden
          ? 'Three-Tier Marble Fountain, Benches & Parterre Beds'
          : `${games.length} Arcade Portals · Wardrobe, Garden & 1st Floor`;

        // Nearest open door countdown timer
        let activeDoorCountdownSec: number | null = null;
        let interactKind: PortalHudSnapshot['interactKind'] = null;
        let nearbyInteractLabel: string | null = null;

        if (!sim.teleportGame) {
          if (sim.sittingBench) {
            interactKind = 'stand';
            nearbyInteractLabel = 'Stand Up';
          } else if (zone.nearSwitch) {
            interactKind = 'switch';
            const openDeadline = zone.nearSwitch.doorIds
              .map((d) => doorDeadlines.get(d))
              .find((val): val is number => val !== undefined);
            if (openDeadline !== undefined) {
              activeDoorCountdownSec = Math.max(1, Math.ceil((openDeadline - nowMs) / 1000));
              nearbyInteractLabel = `${zone.nearSwitch.closeLabel} (${activeDoorCountdownSec}s)`;
            } else {
              nearbyInteractLabel = zone.nearSwitch.label;
            }
          } else if (zone.inWardrobe) {
            interactKind = 'wardrobe';
            nearbyInteractLabel = 'Customize Skin & Accessories';
          } else if (nearBenchmarkButton && sim.feetPos.y < 1.8) {
            interactKind = 'benchmark';
            nearbyInteractLabel = 'Lustiger Knopf (Benchmark)';
          } else if (zone.nearBench && sim.feetPos.y < 1.2) {
            interactKind = 'bench';
            nearbyInteractLabel = zone.nearBench.label;
          }
        }

        const nextPrompt = sim.teleportGame
          ? null
          : sim.sittingBench
          ? 'Seated on Marble Bench · Look around · Press E, Space, or Move to Stand Up'
          : nearbyInteractLabel
          ? interactKind === 'benchmark'
            ? 'Drücke E für Lustiger Knopf (GPU-Benchmark)'
            : `Press E to ${nearbyInteractLabel}`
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
          lastHud.interactKind !== interactKind ||
          lastHud.sittingBench !== (sim.sittingBench !== null) ||
          lastHud.inWardrobe !== zone.inWardrobe ||
          lastHud.activeDoorCountdownSec !== activeDoorCountdownSec ||
          lastHud.pointerLocked !== input.isPointerLocked ||
          lastHud.teleportGame?.id !== sim.teleportGame?.id ||
          lastHud.relicsCollected !== collectedRelics.size ||
          lastHud.discoveryBanner !== activeDiscoveryBanner ||
          lastHud.parkour.inParkour !== parkourRun.inCourse ||
          lastHud.parkour.runActive !== parkourRun.active ||
          lastHud.parkour.runFinished !== parkourRun.finished ||
          lastHud.parkour.currentStage !== parkourRun.currentStage ||
          lastHud.parkour.highscore !== record.highscore ||
          lastHud.parkour.bestTimeMs !== record.bestTimeMs ||
          lastHud.parkour.clears !== record.clears ||
          lastHud.parkour.newRecordBanner !== activeBanner ||
          lastHud.parkour.airJumps !== parkourRun.airJumps ||
          lastHud.parkour.powerUpBanner !== activePickup;

        if (
          changedDiscrete ||
          ((sim.teleportGame || parkourRun.active || hasActivePowerUp) &&
            nowMs - lastHudPush > (isMobileDevice ? 90 : 45))
        ) {
          lastHudPush = nowMs;
          lastHud.currentZoneTitle = nextTitle;
          lastHud.currentZoneSubtitle = nextSubtitle;
          lastHud.activeGame = zone.activeRoom?.game ?? null;
          lastHud.nearbyPrompt = nextPrompt;
          lastHud.nearbyInteractLabel = nearbyInteractLabel;
          lastHud.interactKind = interactKind;
          lastHud.sittingBench = sim.sittingBench !== null;
          lastHud.inWardrobe = zone.inWardrobe;
          lastHud.activeDoorCountdownSec = activeDoorCountdownSec;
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

        if (
          isMobileDevice &&
          !isSoftwareGl &&
          remoteAvatars.size > 0 &&
          remotePlayersVisibleRef.current &&
          nowMs - lastMobileShadowRefreshMs > 250
        ) {
          lastMobileShadowRefreshMs = nowMs;
          renderer.shadowMap.needsUpdate = true;
        }

        renderer.render(scene, camera);
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      resumeLoopRef.current = () => {
        if (disposed || pausedRef.current || !loopSuspended) return;
        loopSuspended = false;
        timer.update();
        if (isSoftwareGl) {
          tick();
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (!pausedRef.current) {
        if (isSoftwareGl) {
          tick();
        } else {
          frameId = requestAnimationFrame(tick);
        }
      } else {
        loopSuspended = true;
      }

      return () => {
        disposed = true;
        resumeLoopRef.current = null;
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
        wardrobeCtx.dispose();
        wardrobeCtxRef.current = null;
        fpVoxels.dispose();
        textures.dispose();
        envRT.dispose();
        for (const avatar of remoteAvatars.values()) {
          scene.remove(avatar.rig.group);
          disposeAvatarRig(avatar.rig);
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
