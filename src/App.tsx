import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  ExternalLink,
  Flag,
  Gamepad2,
  HelpCircle,
  KeyRound,
  Music,
  RefreshCw,
  RotateCcw,
  Settings,
  Shirt,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GAMES, type GameEntry } from './config/games';
import {
  PortalViewport,
  type PortalHudSnapshot,
  type PortalViewportHandle,
} from './components/PortalViewport';
import { TouchControls, type TouchLayout } from './components/TouchControls';
import { VoxelizerOverlay } from './components/VoxelizerOverlay';
import { VolumeShaderBenchmark } from './components/VolumeShaderBenchmark';
import {
  loadSavedPlayerName,
  PublicLobbyController,
  savePlayerName,
  type LobbyStatus,
  type PlayerSnapshot,
} from './engine/multiplayer';
import {
  BACK_PRESETS,
  HAT_PRESETS,
  SKIN_PRESETS,
  loadSavedAppearance,
  saveAppearance,
  type AvatarAppearance,
} from './world/avatar';
import { formatTimeMs } from './world/textures';

const RELIC_CHECKLIST = [
  { id: 'relic_lexicon', name: 'Gilded Lexicon', room: 'Grand Library' },
  { id: 'relic_quill', name: 'Emerald Quill', room: 'Grand Library' },
  { id: 'relic_blueprint', name: 'Atrium Medallion', room: 'West Passage' },
  { id: 'relic_palette', name: 'Royal Brush', room: 'Art Gallery' },
  { id: 'relic_astrolabe', name: 'Star Astrolabe', room: 'Observatory' },
  { id: 'relic_comet', name: 'Astral Prism', room: 'East Passage' },
  { id: 'relic_chalice', name: 'Sovereign Goblet', room: 'Treasury Vault' },
  { id: 'relic_crown', name: 'Crown of Sol', room: 'Inner Sanctum' },
  { id: 'relic_architect', name: "Architect's Compass", room: 'Behind Stairs' },
] as const;

const SETTINGS_STORAGE_KEY = 'lobby_atrium_settings_v1';
const TOUCH_STORAGE_KEY = 'lobby_atrium_touch_v1';

function loadSavedMusicEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { musicEnabled?: unknown };
    return parsed.musicEnabled === true;
  } catch {
    return false;
  }
}

function loadSavedTouchLayout(): TouchLayout {
  try {
    const raw = localStorage.getItem(TOUCH_STORAGE_KEY);
    if (!raw) return 'left';
    const parsed = JSON.parse(raw) as { layout?: TouchLayout };
    const layout = parsed.layout;
    return layout === 'left' || layout === 'right' || layout === 'custom' ? layout : 'left';
  } catch {
    return 'left';
  }
}

function loadSavedTouchStickPos(): { x: number; y: number } | null {
  try {
    const raw = localStorage.getItem(TOUCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { stickPos?: { x: number; y: number } };
    return parsed.stickPos && typeof parsed.stickPos.x === 'number' && typeof parsed.stickPos.y === 'number'
      ? parsed.stickPos
      : null;
  } catch {
    return null;
  }
}

function loadSavedTouchJumpPos(): { x: number; y: number } | null {
  try {
    const raw = localStorage.getItem(TOUCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { jumpPos?: { x: number; y: number } };
    return parsed.jumpPos && typeof parsed.jumpPos.x === 'number' && typeof parsed.jumpPos.y === 'number'
      ? parsed.jumpPos
      : null;
  } catch {
    return null;
  }
}

function saveTouchSettings(next: {
  layout?: TouchLayout;
  stickPos?: { x: number; y: number } | null;
  jumpPos?: { x: number; y: number } | null;
}) {
  try {
    const raw = localStorage.getItem(TOUCH_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const merged = { ...prev, ...next };
    localStorage.setItem(TOUCH_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const viewportRef = useRef<PortalViewportHandle | null>(null);

  const [hud, setHud] = useState<PortalHudSnapshot>({
    currentZoneTitle: 'Lobby Atrium',
    currentZoneSubtitle: `${GAMES.length} Arcade Portals · Wardrobe, Garden & 1st Floor`,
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
    relicsCollected: 0,
    totalRelics: RELIC_CHECKLIST.length,
    goldenAura: false,
    collectedRelicIds: [],
    discoveryBanner: null,
    parkour: {
      inParkour: false,
      runActive: false,
      runFinished: false,
      runTimeMs: 0,
      currentStage: 0,
      totalStages: 22,
      lastScore: 0,
      highscore: 0,
      bestTimeMs: null,
      clears: 0,
      newRecordBanner: null,
      speedBoostSec: 0,
      lowGravSec: 0,
      airJumps: 0,
      powerUpBanner: null,
    },
  });

  const [touchMode, setTouchMode] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return (
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(pointer: fine)').matches
    );
  });
  const [touchLayout, setTouchLayout] = useState<TouchLayout>(() => loadSavedTouchLayout());
  const [touchStickPos, setTouchStickPos] = useState<{ x: number; y: number } | null>(() => loadSavedTouchStickPos());
  const [touchJumpPos, setTouchJumpPos] = useState<{ x: number; y: number } | null>(() => loadSavedTouchJumpPos());
  const [editingTouchLayout, setEditingTouchLayout] = useState(false);
  const editingTouchLayoutRef = useRef(false);
  editingTouchLayoutRef.current = editingTouchLayout;
  const [muted, setMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => loadSavedMusicEnabled());
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showVolumeBenchmark, setShowVolumeBenchmark] = useState(false);
  const [appearance, setAppearance] = useState<AvatarAppearance>(() => loadSavedAppearance());
  const [enteredOnce, setEnteredOnce] = useState(false);
  const [playerName, setPlayerName] = useState<string>(() => loadSavedPlayerName());
  const [lobbyStatus, setLobbyStatus] = useState<LobbyStatus>({
    state: 'connecting',
    playerCount: 1,
    brokerLabel: 'Atrium WebSocket Server',
  });
  const [remotePlayers, setRemotePlayers] = useState<PlayerSnapshot[]>([]);
  const [localColorHex, setLocalColorHex] = useState('#22d3ee');
  const [localBaseColor, setLocalBaseColor] = useState(0x22d3ee);
  const [playersVisible, setPlayersVisible] = useState(true);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const lobbyRef = useRef<PublicLobbyController | null>(null);

  useEffect(() => {
    const controller = new PublicLobbyController(
      (players) => {
        viewportRef.current?.setRemotePlayers(players);
        setRemotePlayers(players);
      },
      (status) => {
        setLobbyStatus((previous) =>
          previous.state === status.state &&
          previous.playerCount === status.playerCount &&
          previous.brokerLabel === status.brokerLabel
            ? previous
            : status
        );
      },
      loadSavedPlayerName()
    );
    lobbyRef.current = controller;
    const baseColor = controller.getLocalPlayer().color;
    setLocalBaseColor(baseColor);
    setLocalColorHex(`#${baseColor.toString(16).padStart(6, '0')}`);
    controller.connect();

    return () => {
      controller.close();
      lobbyRef.current = null;
    };
  }, []);

  useEffect(() => {
    saveTouchSettings({ layout: touchLayout });
  }, [touchLayout]);

  useEffect(() => {
    saveTouchSettings({ stickPos: touchStickPos });
  }, [touchStickPos]);

  useEffect(() => {
    saveTouchSettings({ jumpPos: touchJumpPos });
  }, [touchJumpPos]);

  const handleTeleportComplete = useCallback((game: GameEntry) => {
    window.location.assign(game.playUrl);
  }, []);

  const openWardrobePanel = useCallback(() => {
    setShowMultiplayer(false);
    setShowHelp(false);
    setShowSettings(false);
    setShowWardrobe(true);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    viewportRef.current?.setMuted(next);
  };

  const toggleMusicSetting = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    viewportRef.current?.setMusicMuted(!next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ musicEnabled: next }));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleAppearanceChange = (next: AvatarAppearance) => {
    const saved = saveAppearance(next);
    setAppearance(saved);
    viewportRef.current?.setAppearance(saved, true);
    lobbyRef.current?.setAppearance(saved);
  };

  useEffect(() => {
    let lastTouchAt = 0;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        setTouchMode(false);
      }
    };

    const onTouchStart = () => {
      lastTouchAt = performance.now();
      setTouchMode(true);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && performance.now() - lastTouchAt > 750) {
        if (!editingTouchLayoutRef.current) {
          setTouchMode(false);
        }
      } else if (e.pointerType === 'touch') {
        lastTouchAt = performance.now();
        setTouchMode(true);
      }
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, []);

  const handleWarp = (gameId: string) => {
    setEnteredOnce(true);
    viewportRef.current?.warpToGame(gameId);
  };

  const handleGauntletWarp = () => {
    setEnteredOnce(true);
    viewportRef.current?.warpToParkour();
  };

  const handleWardrobeWarp = () => {
    setEnteredOnce(true);
    setShowWardrobe(false);
    viewportRef.current?.warpToWardrobe();
  };

  const handleAtriumReset = () => {
    setEnteredOnce(true);
    viewportRef.current?.resetToAtrium();
  };

  const handleStartExploring = () => {
    setEnteredOnce(true);
    if (!touchMode) {
      viewportRef.current?.requestLock();
    }
  };

  const handleToggleLobbyConnection = () => {
    const controller = lobbyRef.current;
    if (!controller) return;
    if (lobbyStatus.state === 'offline') {
      controller.connect();
    } else {
      controller.goOffline();
    }
  };

  const handlePlayerVisibility = () => {
    const nextVisible = !playersVisible;
    setPlayersVisible(nextVisible);
    viewportRef.current?.setRemotePlayersVisible(nextVisible);
  };

  const zoneAccent = hud.parkour.inParkour
    ? '#FB7185'
    : hud.inWardrobe
    ? '#F59E0B'
    : hud.activeGame?.accentColor ?? '#F59E0B';

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0B101D] text-slate-100 select-none">
      {/* Isolated Full-Viewport 3D Scene */}
      <PortalViewport
        ref={viewportRef}
        games={GAMES}
        initialAppearance={appearance}
        initialMusicEnabled={musicEnabled}
        localBaseColor={localBaseColor}
        paused={showVolumeBenchmark}
        onOpenWardrobe={openWardrobePanel}
        onOpenBenchmark={() => {
          setShowWardrobe(false);
          setShowSettings(false);
          setShowHelp(false);
          setShowMultiplayer(false);
          setShowVolumeBenchmark(true);
        }}
        onHudChange={setHud}
        onTeleportComplete={handleTeleportComplete}
        onPlayerPositionChange={(x, y, z, yaw, speed, grounded, aura, sitting) =>
          lobbyRef.current?.updateLocalState(x, y, z, yaw, speed, grounded, aura, sitting)
        }
      />

      {/* Top-Left Minimal Zone, Gauntlet & Relic Counter */}
      <header className="pointer-events-none fixed top-4 left-4 z-20 flex max-w-[88vw] flex-col gap-1 rounded-xl border border-white/12 bg-[#0B101D]/84 px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: zoneAccent }}
            aria-hidden="true"
          />
          <h1
            className="truncate text-base font-semibold tracking-tight text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.currentZoneTitle}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="truncate">{hud.currentZoneSubtitle}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-amber-300">
            Relics {hud.relicsCollected}/{hud.totalRelics}
          </span>
          {hud.goldenAura && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-yellow-300">Golden Aura</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-300">
            Gauntlet {hud.parkour.highscore} pts
          </span>
          {!touchMode && !hud.pointerLocked && enteredOnce && (
            <>
              <span aria-hidden="true">·</span>
              <span className="hidden text-slate-400 sm:inline">
                Space jump · E interact · Click to lock cursor
              </span>
            </>
          )}
        </div>
      </header>

      {/* Top-Right Compact Parkour Timer & Stage HUD (Active when inside the Jump & Run Wing) */}
      {hud.parkour.inParkour && (
        <aside className="pointer-events-auto fixed top-4 right-4 z-20 flex flex-col gap-1.5 rounded-xl border border-rose-400/25 bg-[#0B101D]/88 px-4 py-3 shadow-xl">
          <div className="flex items-center justify-between gap-5">
            <span className="text-xs font-medium text-rose-200">
              Stage {hud.parkour.currentStage} / {hud.parkour.totalStages}
            </span>
            <span className="font-mono text-base font-semibold tabular-nums text-white">
              {formatTimeMs(hud.parkour.runTimeMs)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-1.5 text-xs text-slate-300">
            <span className="font-mono tabular-nums">
              Best: {hud.parkour.bestTimeMs !== null ? formatTimeMs(hud.parkour.bestTimeMs) : '--:--.--'}
            </span>
            <button
              type="button"
              onClick={() => viewportRef.current?.restartParkourRun()}
              className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-xs font-medium text-slate-200 hover:bg-white/15"
              title="Restart Jump & Run (R)"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Restart (R)</span>
            </button>
          </div>

          {(hud.parkour.speedBoostSec > 0 ||
            hud.parkour.lowGravSec > 0 ||
            hud.parkour.airJumps > 0) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-1.5 text-xs">
              {hud.parkour.speedBoostSec > 0 && (
                <span className="font-mono tabular-nums text-amber-300">
                  Speed {hud.parkour.speedBoostSec.toFixed(1)}s
                </span>
              )}
              {hud.parkour.airJumps > 0 && (
                <span className="font-mono tabular-nums text-cyan-300">
                  Air Jump ×{hud.parkour.airJumps}
                </span>
              )}
              {hud.parkour.lowGravSec > 0 && (
                <span className="font-mono tabular-nums text-violet-300">
                  Float {hud.parkour.lowGravSec.toFixed(1)}s
                </span>
              )}
            </div>
          )}

          {hud.parkour.runFinished && (
            <div className="mt-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
              Summit Cleared! Score: {hud.parkour.lastScore} pts
            </div>
          )}
        </aside>
      )}

      {showMultiplayer && (
        <section
          aria-label="Public Lobby Atrium"
          className={`fixed right-4 z-30 max-h-[72dvh] w-[min(380px,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-cyan-300/25 bg-[#0B101D]/95 p-4 shadow-2xl ${
            hud.parkour.inParkour ? 'top-36' : 'top-20'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                className="flex items-center gap-2 text-sm font-semibold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <Users className="h-4 w-4 text-cyan-300" />
                Public Lobby Atrium
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                <span
                  className={`h-2 w-2 shrink-0 rounded-xs ${
                    lobbyStatus.state === 'connected'
                      ? 'bg-emerald-400'
                      : lobbyStatus.state === 'offline'
                      ? 'bg-slate-500'
                      : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {lobbyStatus.state === 'connected'
                    ? `Live · ${lobbyStatus.playerCount} ${
                        lobbyStatus.playerCount === 1 ? 'explorer' : 'explorers'
                      } in lobby`
                    : lobbyStatus.state === 'offline'
                    ? 'Offline · other players disconnected'
                    : lobbyStatus.state === 'reconnecting'
                    ? 'Reconnecting to public lobby…'
                    : 'Joining public lobby…'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMultiplayer(false)}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10"
              aria-label="Close multiplayer panel"
            >
              Close
            </button>
          </div>

          <label className="mt-4 block text-xs font-medium text-slate-300">
            Your display name
            <input
              value={playerName}
              maxLength={24}
              onChange={(event) => {
                const raw = event.target.value;
                setPlayerName(raw);
                const saved = savePlayerName(raw);
                lobbyRef.current?.setPlayerName(saved);
              }}
              onBlur={() => {
                const cleaned = savePlayerName(playerName);
                setPlayerName(cleaned);
                lobbyRef.current?.setPlayerName(cleaned);
              }}
              placeholder="Wanderer"
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-cyan-300/60"
            />
          </label>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Explorers Nearby</span>
              <span className="font-mono tabular-nums text-slate-300">
                {lobbyStatus.playerCount}
              </span>
            </div>

            <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto pr-1">
              <li className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
                <span className="flex min-w-0 items-center gap-2 font-medium text-white">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-xs"
                    style={{ backgroundColor: localColorHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{playerName.trim() || 'Wanderer'}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-cyan-300">You</span>
              </li>

              {remotePlayers.map((player) => {
                const hex = `#${player.color.toString(16).padStart(6, '0')}`;
                const motionLabel = player.sitting
                  ? 'Seated'
                  : !player.grounded
                  ? 'Jumping'
                  : player.speed > 5.8
                  ? 'Sprinting'
                  : player.speed > 0.35
                  ? 'Walking'
                  : 'Idle';
                return (
                  <li
                    key={player.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-slate-200">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{player.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
                      {motionLabel}
                    </span>
                  </li>
                );
              })}

              {lobbyStatus.state === 'connected' && remotePlayers.length === 0 && (
                <li className="rounded-lg border border-dashed border-white/10 px-3 py-2.5 text-center text-xs text-slate-400">
                  No other players in the Lobby Atrium right now. Open another tab or device to test live!
                </li>
              )}
            </ul>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handlePlayerVisibility}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/12"
            >
              {playersVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{playersVisible ? 'Hide Avatars' : 'Show Avatars'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleLobbyConnection}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                lobbyStatus.state === 'offline'
                  ? 'border-cyan-400/35 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25'
                  : 'border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
              }`}
            >
              {lobbyStatus.state === 'offline' ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Join Lobby</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Go Offline</span>
                </>
              )}
            </button>
          </div>

          <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-slate-400">
            Shared public lobby synced via {lobbyStatus.brokerLabel}. Only your display name,
            appearance, and Lobby Atrium coordinates are shared.
          </p>
        </section>
      )}

      {showWardrobe && (
        <section
          aria-label="Atelier Wardrobe"
          className={`fixed right-4 z-30 max-h-[72dvh] w-[min(410px,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-amber-400/30 bg-[#0B101D]/95 p-4 shadow-2xl ${
            hud.parkour.inParkour ? 'top-36' : 'top-20'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                className="flex items-center gap-2 text-sm font-semibold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <Shirt className="h-4 w-4 text-amber-300" />
                Atelier Wardrobe
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                {hud.inWardrobe
                  ? 'Standing before the 3D Atelier Mirror · Live mannequin updated'
                  : 'Customize your explorer look and sync it live with all lobby players'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWardrobe(false)}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10"
              aria-label="Close wardrobe panel"
            >
              Close
            </button>
          </div>

          {!hud.inWardrobe && (
            <button
              type="button"
              onClick={handleWardrobeWarp}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
            >
              <Compass className="h-3.5 w-3.5 text-amber-300" />
              <span>Walk to 3D Dressing Room (East Wing)</span>
            </button>
          )}

          <div className="mt-4">
            <div className="text-xs font-medium text-slate-300">Skin & Attire</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {SKIN_PRESETS.map((skin) => {
                const selected = appearance.skinId === skin.id;
                const swatchColor = skin.id === 'classic' ? localColorHex : skin.swatch;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => handleAppearanceChange({ ...appearance, skinId: skin.id })}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-amber-400/70 bg-amber-500/18 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-xs border border-white/25"
                        style={{ backgroundColor: swatchColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium">{skin.label}</span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4">
            <div className="text-xs font-medium text-slate-300">Headwear</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {HAT_PRESETS.map((hat) => {
                const selected = appearance.hatId === hat.id;
                return (
                  <button
                    key={hat.id}
                    type="button"
                    onClick={() => handleAppearanceChange({ ...appearance, hatId: hat.id })}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-amber-400/70 bg-amber-500/18 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate font-medium">{hat.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4">
            <div className="text-xs font-medium text-slate-300">Back Accessory</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {BACK_PRESETS.map((back) => {
                const selected = appearance.backId === back.id;
                return (
                  <button
                    key={back.id}
                    type="button"
                    onClick={() => handleAppearanceChange({ ...appearance, backId: back.id })}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-amber-400/70 bg-amber-500/18 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate font-medium">{back.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-slate-400">
            Saved locally and visible in real time on the 3D Atelier mannequin and across multiplayer.
          </p>
        </section>
      )}

      {/* New Highscore, Power-Up, or Secret Relic Banner Toast */}
      {(hud.discoveryBanner || hud.parkour.newRecordBanner || hud.parkour.powerUpBanner) && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4">
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-[#0B101D]/92 px-4 py-2 text-sm font-semibold text-amber-200 shadow-xl">
            {hud.discoveryBanner ? (
              <Sparkles className="h-4 w-4 text-yellow-300" />
            ) : (
              <Trophy className="h-4 w-4 text-amber-400" />
            )}
            <span>
              {hud.discoveryBanner ?? hud.parkour.newRecordBanner ?? hud.parkour.powerUpBanner}
            </span>
          </div>
        </div>
      )}

      {/* Center Static Crosshair */}
      {!hud.teleportGame && (
        <div
          className="pointer-events-none fixed top-1/2 left-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70"
          aria-hidden="true"
        />
      )}

      {/* Discreet First-Visit Click-to-Explore Prompt */}
      {!enteredOnce &&
        !hud.pointerLocked &&
        !hud.discoveryBanner &&
        !hud.parkour.newRecordBanner && (
          <div className="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4">
            <button
              type="button"
              onClick={handleStartExploring}
              className="pointer-events-auto inline-flex min-h-[42px] items-center gap-2.5 rounded-xl border border-amber-400/35 bg-[#0B101D]/88 px-5 py-2.5 text-sm font-medium text-white shadow-xl transition-colors hover:border-amber-400/70 hover:bg-[#131B2E] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Gamepad2 className="h-4 w-4 text-amber-400" />
              <span>
                {touchMode
                  ? 'Use touch controls to explore the Atrium, Garden & 1st Floor'
                  : 'Click here or the Lobby Atrium to walk (WASD), jump (Space), and explore'}
              </span>
            </button>
          </div>
        )}

      {/* Contextual Proximity Prompt + Touch Interact Button */}
      {hud.nearbyPrompt && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-4">
          {touchMode && hud.nearbyInteractLabel ? (
            <button
              type="button"
              onClick={() => viewportRef.current?.triggerInteract()}
              className="pointer-events-auto inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-amber-400/50 bg-[#0B101D]/92 px-4 py-2 text-sm font-semibold text-amber-200 shadow-lg hover:bg-[#162038]"
            >
              <KeyRound className="h-4 w-4 text-amber-400" />
              <span>
                {hud.interactKind === 'benchmark'
                  ? 'Tippen: Lustiger Knopf (Benchmark)'
                  : `Tap to ${hud.nearbyInteractLabel}`}
              </span>
            </button>
          ) : (
            <div className="rounded-lg border border-white/15 bg-[#0B101D]/88 px-4 py-2 text-sm font-medium text-slate-100 shadow-lg">
              {hud.nearbyPrompt}
            </div>
          )}
        </div>
      )}

      {/* Touch Controls Overlay (kept mounted while disabled on teleporters so Safari touch targets never orphan) */}
      {touchMode && (
        <TouchControls
          disabled={Boolean(hud.teleportGame) || showVolumeBenchmark}
          layout={touchLayout}
          editingLayout={editingTouchLayout}
          stickPos={touchStickPos}
          jumpPos={touchJumpPos}
          onMove={(x, y) => viewportRef.current?.setTouchMove(x, y)}
          onLook={(dx, dy) => viewportRef.current?.addTouchLook(dx, dy)}
          onJumpChange={(pressed) => viewportRef.current?.setTouchJump(pressed)}
          onStickPosChange={(pos) => setTouchStickPos(pos)}
          onJumpPosChange={(pos) => setTouchJumpPos(pos)}
        />
      )}

      {touchMode && editingTouchLayout && touchLayout === 'custom' && (
        <div className="fixed inset-x-0 top-20 z-40 flex justify-center px-4">
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-[#0B101D]/95 px-4 py-2.5 text-xs text-slate-200 shadow-2xl">
            <span className="font-medium text-amber-200">
              Joystick & Sprungtaste frei verschieben
            </span>
            <button
              type="button"
              onClick={() => {
                setTouchStickPos(null);
                setTouchJumpPos(null);
              }}
              className="rounded-md border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setEditingTouchLayout(false)}
              className="rounded-md border border-amber-400/60 bg-amber-500/25 px-3 py-1 font-semibold text-amber-100 hover:bg-amber-500/35"
            >
              Fertig
            </button>
          </div>
        </div>
      )}

      {/* Controls Reference & Relic Tracker Modal */}
      {showHelp && (
        <div className="fixed bottom-24 left-1/2 z-20 max-h-[72dvh] w-[min(520px,92vw)] -translate-x-1/2 overflow-y-auto rounded-xl border border-white/15 bg-[#0B101D]/94 p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <h2
              className="text-base font-semibold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Portal Controls, Directory & Secret Relics
            </h2>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10"
            >
              Close
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-300">
            <div className="rounded-lg border border-white/10 bg-white/5 p-3">
              <div className="font-semibold text-white">Desktop</div>
              <p className="mt-1 leading-relaxed text-slate-300">
                WASD walk · Space jump · Shift sprint · E sit, wardrobe & secret doors · R restart Gauntlet
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-3">
              <div className="font-semibold text-white">Mobile / Touch</div>
              <p className="mt-1 leading-relaxed text-slate-300">
                Left thumbstick walk · Right screen look · Jump button · Tap Interact prompt near switches, benches & wardrobe
              </p>
            </div>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-300 tabular-nums">
                Atrium & 1st-Floor Relic Hunt ({hud.relicsCollected}/{hud.totalRelics})
              </span>
              <button
                type="button"
                onClick={() => viewportRef.current?.resetRelicHunt()}
                className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/12 hover:text-white"
              >
                Reset Hunt
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
              {RELIC_CHECKLIST.map((item, idx) => {
                const found = hud.collectedRelicIds.includes(item.id);
                const spanFull = idx === RELIC_CHECKLIST.length - 1 && RELIC_CHECKLIST.length % 2 === 1;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 ${
                      spanFull ? 'col-span-2 ' : ''
                    }${
                      found
                        ? 'border-amber-400/40 bg-amber-500/12 text-amber-100'
                        : 'border-white/8 bg-white/[0.03] text-slate-400'
                    }`}
                  >
                    <span className="truncate font-medium">{item.name}</span>
                    {found ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    ) : (
                      <span className="shrink-0 text-[10px] text-slate-500">{item.room}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
            {GAMES.map((game) => (
              <div
                key={game.id}
                className="flex items-center justify-between gap-2 text-xs text-slate-300"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-xs"
                    style={{ backgroundColor: game.accentColor }}
                  />
                  <span className="truncate font-medium text-white">{game.title}</span>
                  <span className="truncate text-slate-400">· {game.subtitle}</span>
                </div>
                <a
                  href={game.playUrl}
                  className="inline-flex shrink-0 items-center gap-1 text-amber-300 hover:underline"
                >
                  <span>Direct</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
            <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-300">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-xs bg-rose-400" />
                <span className="truncate font-medium text-white">Skyline Gauntlet</span>
                <span className="truncate text-slate-400">· Back of Lobby</span>
              </div>
              <span className="font-mono tabular-nums text-amber-300">
                Highscore: {hud.parkour.highscore} pts
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Atrium Settings Modal (Ambient Music off by default, Sound Effects, Explorers) */}
      {showSettings && (
        <section
          aria-label="Atrium Settings"
          className={`fixed right-4 z-30 max-h-[72dvh] w-[min(360px,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-white/15 bg-[#0B101D]/95 p-4 shadow-2xl ${
            hud.parkour.inParkour ? 'top-36' : 'top-20'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                className="flex items-center gap-2 text-sm font-semibold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <Settings className="h-4 w-4 text-amber-300" />
                Settings
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Audio & Lobby Atrium preferences
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10"
              aria-label="Close settings panel"
            >
              Close
            </button>
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Music className="h-3.5 w-3.5 text-amber-300" />
                  <span>Ambient Music</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Soft atrium celesta & chord pads (off by default)
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={musicEnabled}
                onClick={toggleMusicSetting}
                className={`shrink-0 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  musicEnabled
                    ? 'border-amber-400/60 bg-amber-500/22 text-amber-100 hover:bg-amber-500/30'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/12'
                }`}
              >
                {musicEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  {muted ? (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
                  )}
                  <span>Sound Effects & Fountain</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Footsteps, water fountain & secret door latches
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!muted}
                onClick={toggleMute}
                className={`shrink-0 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  !muted
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/12'
                }`}
              >
                {!muted ? 'On' : 'Muted'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  {playersVisible ? (
                    <Eye className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>Other Explorers</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Render live avatars of other players in the lobby
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={playersVisible}
                onClick={handlePlayerVisibility}
                className={`shrink-0 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  playersVisible
                    ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-100 hover:bg-emerald-500/25'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/12'
                }`}
              >
                {playersVisible ? 'Shown' : 'Hidden'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Trophy className="h-3.5 w-3.5 text-rose-400" />
                  <span>Gauntlet Records</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Best: {hud.parkour.highscore} pts · Clears: {hud.parkour.clears}
                </p>
              </div>
              <button
                type="button"
                onClick={() => viewportRef.current?.resetParkourRecord()}
                className="shrink-0 rounded-md border border-rose-400/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/22"
              >
                Reset
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Gamepad2 className="h-3.5 w-3.5 text-amber-300" />
                  <span>Touch-Steuerung</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Position des virtuellen Joysticks und der Sprungtaste
                </p>
              </div>
              <div className="flex gap-1">
                {(['left', 'right', 'custom'] as const).map((value) => {
                  const label = value === 'left' ? 'Links' : value === 'right' ? 'Rechts' : 'Frei';
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setTouchLayout(value);
                        if (value !== 'custom') {
                          setEditingTouchLayout(false);
                        }
                      }}
                      className={`shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        touchLayout === value
                          ? 'border-amber-400/60 bg-amber-500/22 text-amber-100 hover:bg-amber-500/30'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {touchLayout === 'custom' && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <RefreshCw className="h-3.5 w-3.5 text-amber-300" />
                    <span>Positionen anpassen</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Joystick & Sprungtaste frei auf dem Bildschirm platzieren
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTouchMode(true);
                      setShowSettings(false);
                      setEditingTouchLayout(true);
                    }}
                    className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/30"
                  >
                    Anpassen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTouchStickPos(null);
                      setTouchJumpPos(null);
                    }}
                    className="rounded-md border border-rose-400/35 bg-rose-500/12 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/22"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Collapsible Bottom Control Dock */}
      <nav
        aria-label="Portal Navigation Dock"
        className={`fixed bottom-4 left-1/2 z-20 flex w-max max-w-[95vw] -translate-x-1/2 flex-col items-center transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-22px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="mb-1 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 bg-[#0B101D]/88 px-3 py-1 text-xs font-medium text-slate-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        <div className="flex max-w-[94vw] flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-white/12 bg-[#0B101D]/88 px-2.5 py-2 shadow-2xl">
          <button
            type="button"
            onClick={handleAtriumReset}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Compass className="h-3.5 w-3.5 text-amber-400" />
            <span>Lobby Atrium</span>
          </button>

          <span className="h-4 w-px bg-white/12" aria-hidden="true" />

          {GAMES.map((game) => {
            const isActive = hud.activeGame?.id === game.id;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => handleWarp(game.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-xs"
                  style={{ backgroundColor: game.accentColor }}
                  aria-hidden="true"
                />
                <span>{game.title}</span>
                {game.floorLabel ? (
                  <span className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px] leading-none text-amber-300">
                    {game.floorLabel}
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleGauntletWarp}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              hud.parkour.inParkour
                ? 'bg-rose-500/25 text-rose-100'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5 text-rose-400" />
            <span>Gauntlet</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (showWardrobe) {
                setShowWardrobe(false);
              } else {
                openWardrobePanel();
              }
            }}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              showWardrobe || hud.inWardrobe
                ? 'bg-amber-500/22 text-amber-100'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
            aria-label="Open Atelier Wardrobe skin and accessory customization"
            title="Atelier Wardrobe"
          >
            <Shirt className="h-3.5 w-3.5 text-amber-300" />
            <span>Wardrobe</span>
          </button>

          <span className="h-4 w-px bg-white/12" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              setShowWardrobe(false);
              setShowSettings(false);
              setShowHelp(false);
              setShowMultiplayer((visible) => !visible);
            }}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-cyan-300 ${
              lobbyStatus.state === 'connected'
                ? 'bg-cyan-400/20 text-cyan-100'
                : lobbyStatus.state === 'offline'
                ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                : 'bg-amber-400/15 text-amber-200'
            }`}
            aria-label={`Open public Lobby Atrium panel (${lobbyStatus.playerCount} online)`}
            title="Public Lobby Atrium"
          >
            {lobbyStatus.state === 'offline' ? (
              <WifiOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            <span className="font-mono tabular-nums">
              {lobbyStatus.state === 'connected'
                ? `${lobbyStatus.playerCount} Online`
                : lobbyStatus.state === 'offline'
                ? 'Offline'
                : lobbyStatus.state === 'reconnecting'
                ? 'Syncing…'
                : 'Connecting…'}
            </span>
          </button>

          <button
            type="button"
            onClick={handlePlayerVisibility}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-cyan-300 ${
              playersVisible ? 'text-slate-300 hover:bg-white/10' : 'bg-white/10 text-cyan-100'
            }`}
            aria-pressed={playersVisible}
            aria-label={`${playersVisible ? 'Hide' : 'Show'} other players`}
            title={`${playersVisible ? 'Hide' : 'Show'} other players`}
          >
            {playersVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>Players {playersVisible ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
            aria-label={muted ? 'Unmute all audio' : 'Mute all audio'}
            title={muted ? 'Unmute all audio' : 'Mute all audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowWardrobe(false);
              setShowMultiplayer(false);
              setShowHelp(false);
              setShowSettings((prev) => !prev);
            }}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              showSettings
                ? 'bg-amber-500/22 text-amber-100'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
            aria-label="Open Atrium Settings"
            title="Settings (Ambient Music, Audio & Display)"
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowWardrobe(false);
              setShowSettings(false);
              setShowMultiplayer(false);
              setShowHelp((prev) => !prev);
            }}
            className={`inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg px-2.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              showHelp ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
            aria-label="Toggle controls help"
            title="Controls & Game URLs"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </nav>

      {showVolumeBenchmark && (
        <VolumeShaderBenchmark onClose={() => setShowVolumeBenchmark(false)} />
      )}

      {/* Voxelization Screen Dissolve & Redirect Overlay */}
      <VoxelizerOverlay
        game={hud.teleportGame}
        progress={hud.teleportProgress}
        onCancel={() => viewportRef.current?.cancelTeleport()}
      />
    </main>
  );
}
