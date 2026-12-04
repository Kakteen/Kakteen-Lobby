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
import { buildTwilightCourtyard } from '../world/courtyard';
import {
  buildWorldLayout,
  type ParkourPlacement,
  type RoomPlacement,
} from '../world/layout';
import { buildParkourCourse, type ParkourSurface } from '../world/parkour';
import { buildThemedRooms, createFirstPersonVoxelSwarm } from '../world/rooms';
import { createTextureLibrary } from '../world/textures';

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
  pointerLocked: boolean;
  teleportGame: GameEntry | null;
  teleportProgress: number;
  parkour: ParkourHudState;
}

export interface PortalViewportHandle {
  setRemotePlayers: (players: PlayerSnapshot[]) => void;
  setRemotePlayersVisible: (visible: boolean) => void;
  warpToGame: (gameId: string) => void;
  warpToParkour: () => void;
  restartParkourRun: () => void;
  resetToCourtyard: () => void;
  cancelTeleport: () => void;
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
  onPlayerPositionChange: (x: number, y: number, z: number, yaw: number) => void;
}

interface StoredParkourRecord {
  highscore: number;
  bestTimeMs: number | null;
  clears: number;
}

const STORAGE_KEY = 'twilight_courtyard_parkour_v1';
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
  target: THREE.Vector3;
  targetYaw: number;
  name: string;
  color: number;
  tagTexture: THREE.CanvasTexture;
}

function createRemoteAvatar(player: PlayerSnapshot): RemoteAvatar {
  const group = new THREE.Group();
  group.name = `RemotePlayer:${player.id}`;

  const color = new THREE.Color(player.color);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.12,
    roughness: 0.65,
  });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.82, 4, 8), bodyMaterial);
  body.position.y = 0.92;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd7b5, roughness: 0.82 })
  );
  head.position.y = 1.65;
  head.castShadow = true;
  group.add(head);

  const tagCanvas = document.createElement('canvas');
  tagCanvas.width = 256;
  tagCanvas.height = 64;
  const context = tagCanvas.getContext('2d');
  if (context) {
    context.fillStyle = 'rgba(7, 12, 25, 0.82)';
    context.fillRect(4, 8, 248, 48);
    context.fillStyle = `#${color.getHexString()}`;
    context.fillRect(4, 8, 5, 48);
    context.fillStyle = '#ffffff';
    context.font = '600 28px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(player.name.slice(0, 20), 132, 33, 224);
  }
  const tagTexture = new THREE.CanvasTexture(tagCanvas);
  const tag = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tagTexture, transparent: true, depthWrite: false })
  );
  tag.position.y = 2.23;
  tag.scale.set(1.7, 0.43, 1);
  group.add(tag);

  group.position.set(player.x, player.y, player.z);
  group.rotation.y = player.yaw;
  return {
    group,
    target: new THREE.Vector3(player.x, player.y, player.z),
    targetYaw: player.yaw,
    name: player.name,
    color: player.color,
    tagTexture,
  };
}

function disposeRemoteAvatar(avatar: RemoteAvatar): void {
  avatar.group.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh && !(object as THREE.Sprite).isSprite) return;
    const renderable = object as THREE.Mesh | THREE.Sprite;
    if ('geometry' in renderable) renderable.geometry.dispose();
    const material = renderable.material;
    if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
    else material.dispose();
  });
  avatar.tagTexture.dispose();
}

function loadRecord(): StoredParkourRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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
        audioRef.current?.unlock();
      },
      restartParkourRun: () => {
        simRef.current?.resetParkourRun();
      },
      resetToCourtyard: () => {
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
        sim.teleportGame = null;
        sim.teleportProgress = 0;
        sim.teleportCooldown = 1.1;
        sim.redirectTriggered = false;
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
        controllerRef.current.touch.moveX = x;
        controllerRef.current.touch.moveY = y;
      },
      addTouchLook: (dx: number, dy: number) => {
        if (!controllerRef.current) return;
        controllerRef.current.touch.lookDeltaX += dx;
        controllerRef.current.touch.lookDeltaY += dy;
      },
      triggerTouchJump: () => {
        audioRef.current?.unlock();
        controllerRef.current?.triggerJump();
      },
      setTouchJump: (pressed: boolean) => {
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
      renderer.toneMappingExposure = 1.12;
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
      scene.background = new THREE.Color(0x0b101d);
      scene.fog = new THREE.FogExp2(0x131628, 0.0115);

      const camera = new THREE.PerspectiveCamera(
        BASE_FOV,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.22,
        280
      );

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.68;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const hemi = new THREE.HemisphereLight(0x7c8cf8, 0x3b2d26, 0.95);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffcfa3, 1.35);
      keyLight.position.set(-18, 28, -22);
      keyLight.castShadow = !isSoftwareGl && !isMobileDevice;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.camera.left = -32;
      keyLight.shadow.camera.right = 32;
      keyLight.shadow.camera.top = 32;
      keyLight.shadow.camera.bottom = -32;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x818cf8, 0.55);
      rimLight.position.set(22, 16, 20);
      scene.add(rimLight);

      const layout = buildWorldLayout(games);
      const maxAniso = Math.min(
        renderer.capabilities.getMaxAnisotropy(),
        isMobileDevice ? 2 : 8
      );
      const textures = createTextureLibrary(maxAniso);
      const courtyardCtx = buildTwilightCourtyard(scene, layout, textures);
      const roomsCtx = buildThemedRooms(
        scene,
        layout,
        textures,
        isSoftwareGl || isMobileDevice
      );
      const parkourCtx = buildParkourCourse(scene, layout.parkour, textures);
      const fpVoxels = createFirstPersonVoxelSwarm(scene);
      const remoteAvatars = new Map<string, RemoteAvatar>();

      const allPillars = [...layout.pillars, ...roomsCtx.propColliders];

      // Initialize 3D Highscore Monument from saved localStorage record
      const record = loadRecord();
      courtyardCtx.updateLeaderboard(record.highscore, record.bestTimeMs, record.clears);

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

      const sim = {
        feetPos: new THREE.Vector3(layout.spawnPosition.x, 0, layout.spawnPosition.z),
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
        spawnPos: layout.spawnPosition.clone(),
        resetParkourRun,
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
        }
      );
      controllerRef.current = input;

      const onCanvasClick = () => {
        audio.unlock();
        if (!('ontouchstart' in window) && navigator.maxTouchPoints === 0) {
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
          sim.teleportGame = null;
          sim.teleportProgress = 0;
          sim.teleportCooldown = 1.1;
          sim.redirectTriggered = false;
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

      const clock = new THREE.Clock();
      let frameId = 0;
      let disposed = false;
      let walkPhase = 0;
      let lastStepCycle = 0;
      let lastRoomId: string | null = null;
      let lastHudPush = 0;
      let lastPlayerSync = 0;

      const lastHud: PortalHudSnapshot = {
        currentZoneTitle: 'Twilight Courtyard',
        currentZoneSubtitle: `${games.length} Game Portals · Gauntlet Behind You`,
        activeGame: null,
        nearbyPrompt: null,
        pointerLocked: false,
        teleportGame: null,
        teleportProgress: 0,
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
          courtyardCtx.updateLeaderboard(record.highscore, record.bestTimeMs, record.clears);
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

      const tick = () => {
        if (disposed) return;

        const dt = Math.min(clock.getDelta(), 0.06);
        const elapsed = clock.elapsedTime;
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

        const speedScale = sim.teleportGame ? 0.55 : 1.0;
        // Slippery momentum on Packed Ice, snappy stop/go on stone, crisp strafe in air
        const accelLambda = sim.grounded
          ? sim.groundSurface === 'ice'
            ? 2.0
            : 18.0
          : hasMoveInput
          ? 6.2
          : 1.6;
        sim.velocity.x = THREE.MathUtils.damp(sim.velocity.x, _moveVec.x * speedScale, accelLambda, dt);
        sim.velocity.z = THREE.MathUtils.damp(sim.velocity.z, _moveVec.z * speedScale, accelLambda, dt);

        sim.feetPos.x += sim.velocity.x * dt;
        sim.feetPos.z += sim.velocity.z * dt;

        resolvePlayerCollisions(sim.feetPos, layout.walls, allPillars);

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

        // 5. Zone & Teleporter Detection
        const zone = detectPlayerZone(sim.feetPos, layout);
        const currentRoomId = zone.activeRoom?.game.id ?? null;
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
            sim.teleportProgress = 0.02;
            sim.redirectTriggered = false;
          } else {
            sim.teleportProgress = Math.min(1, sim.teleportProgress + dt / TELEPORT_DURATION);
            audio.playTeleportPulse(sim.teleportProgress);
            if (sim.teleportProgress >= 1 && !sim.redirectTriggered) {
              sim.redirectTriggered = true;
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
        courtyardCtx.update(elapsed);
        roomsCtx.update(
          elapsed,
          sim.teleportGame?.id ?? null,
          sim.teleportProgress,
          sim.feetPos.x,
          sim.feetPos.z
        );
        fpVoxels.update(
          camera,
          sim.teleportProgress,
          sim.teleportGame?.accentColor ?? '#22D3EE',
          elapsed
        );

        if (nowMs - lastPlayerSync >= 100) {
          lastPlayerSync = nowMs;
          onPlayerPositionChangeRef.current(
            sim.feetPos.x,
            sim.feetPos.y,
            sim.feetPos.z,
            sim.yaw
          );
        }

        const remoteIds = new Set<string>();
        const interpolation = 1 - Math.exp(-14 * dt);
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
          avatar.group.visible = remotePlayersVisibleRef.current;
          avatar.group.position.lerp(avatar.target, interpolation);
          const yawDelta = Math.atan2(
            Math.sin(avatar.targetYaw - avatar.group.rotation.y),
            Math.cos(avatar.targetYaw - avatar.group.rotation.y)
          );
          avatar.group.rotation.y += yawDelta * interpolation;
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

        const nextTitle = parkourRun.inCourse
          ? 'Skyline Gauntlet'
          : zone.activeRoom
          ? zone.activeRoom.game.title
          : 'Twilight Courtyard';
        const nextSubtitle = parkourRun.inCourse
          ? `Hard Jump & Run · Stage ${parkourRun.currentStage}/${parkourCtx.totalStages}`
          : zone.activeRoom
          ? `${zone.activeRoom.game.wingCode} · ${zone.activeRoom.game.subtitle}`
          : `${games.length} Game Portals · Gauntlet Behind You`;

        const nextPrompt = sim.teleportGame
          ? null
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
          lastHud.pointerLocked !== input.isPointerLocked ||
          lastHud.teleportGame?.id !== sim.teleportGame?.id ||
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
          lastHud.pointerLocked = input.isPointerLocked;
          lastHud.teleportGame = sim.teleportGame;
          lastHud.teleportProgress = sim.teleportProgress;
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
        renderer.domElement.removeEventListener('click', onCanvasClick);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        input.dispose();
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
