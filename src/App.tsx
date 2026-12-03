import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Flag,
  Gamepad2,
  HelpCircle,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAMES, type GameEntry } from './config/games';
import {
  PortalViewport,
  type PortalHudSnapshot,
  type PortalViewportHandle,
} from './components/PortalViewport';
import { TouchControls } from './components/TouchControls';
import { VoxelizerOverlay } from './components/VoxelizerOverlay';
import { formatTimeMs } from './world/textures';

export default function App() {
  const viewportRef = useRef<PortalViewportHandle | null>(null);

  const [hud, setHud] = useState<PortalHudSnapshot>({
    currentZoneTitle: 'Twilight Courtyard',
    currentZoneSubtitle: `${GAMES.length} Game Portals · Gauntlet Behind You`,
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
      totalStages: 12,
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
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [enteredOnce, setEnteredOnce] = useState(false);

  const handleTeleportComplete = useCallback((game: GameEntry) => {
    window.location.assign(game.playUrl);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    viewportRef.current?.setMuted(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleWarp = (gameId: string) => {
    setEnteredOnce(true);
    viewportRef.current?.warpToGame(gameId);
  };

  const handleGauntletWarp = () => {
    setEnteredOnce(true);
    viewportRef.current?.warpToParkour();
  };

  const handleCourtyardReset = () => {
    setEnteredOnce(true);
    viewportRef.current?.resetToCourtyard();
  };

  const handleStartExploring = () => {
    setEnteredOnce(true);
    if (!touchMode) {
      viewportRef.current?.requestLock();
    }
  };

  const zoneAccent = hud.parkour.inParkour
    ? '#FB7185'
    : hud.activeGame?.accentColor ?? '#F59E0B';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0B101D] text-slate-100">
      {/* Isolated Full-Viewport 3D Scene */}
      <PortalViewport
        ref={viewportRef}
        games={GAMES}
        onHudChange={setHud}
        onTeleportComplete={handleTeleportComplete}
      />

      {/* Top-Left Minimal Zone & Highscore Badge */}
      <header className="pointer-events-none fixed top-4 left-4 z-20 flex max-w-[85vw] flex-col gap-1 rounded-xl border border-white/12 bg-[#0B101D]/84 px-4 py-2.5 shadow-lg">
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
            Gauntlet Highscore: {hud.parkour.highscore} pts
          </span>
          {!touchMode && !hud.pointerLocked && enteredOnce && (
            <>
              <span aria-hidden="true">·</span>
              <span className="hidden text-slate-400 sm:inline">
                Space to jump · Click to lock cursor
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

      {/* New Highscore or Power-Up Banner Toast */}
      {(hud.parkour.newRecordBanner || hud.parkour.powerUpBanner) && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4">
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-[#0B101D]/92 px-4 py-2 text-sm font-semibold text-amber-200 shadow-xl">
            <Trophy className="h-4 w-4 text-amber-400" />
            <span>{hud.parkour.newRecordBanner ?? hud.parkour.powerUpBanner}</span>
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
      {!enteredOnce && !hud.pointerLocked && !hud.parkour.newRecordBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4">
          <button
            type="button"
            onClick={handleStartExploring}
            className="pointer-events-auto inline-flex min-h-[42px] items-center gap-2.5 rounded-xl border border-amber-400/35 bg-[#0B101D]/88 px-5 py-2.5 text-sm font-medium text-white shadow-xl transition-colors hover:border-amber-400/70 hover:bg-[#131B2E] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Gamepad2 className="h-4 w-4 text-amber-400" />
            <span>
              {touchMode
                ? 'Use touch controls to explore and jump'
                : 'Click here or the courtyard to walk (WASD), jump (Space), and explore'}
            </span>
          </button>
        </div>
      )}

      {/* Contextual Proximity Prompt */}
      {hud.nearbyPrompt && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-4">
          <div className="rounded-lg border border-white/15 bg-[#0B101D]/88 px-4 py-2 text-sm font-medium text-slate-100 shadow-lg">
            {hud.nearbyPrompt}
          </div>
        </div>
      )}

      {/* Touch Controls Overlay */}
      {touchMode && !hud.teleportGame && (
        <TouchControls
          onMove={(x, y) => viewportRef.current?.setTouchMove(x, y)}
          onLook={(dx, dy) => viewportRef.current?.addTouchLook(dx, dy)}
          onJump={() => viewportRef.current?.triggerTouchJump()}
        />
      )}

      {/* Controls Reference Popover */}
      {showHelp && (
        <div className="fixed bottom-24 left-1/2 z-20 w-[min(480px,92vw)] -translate-x-1/2 rounded-xl border border-white/15 bg-[#0B101D]/92 p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <h2
              className="text-base font-semibold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Portal Controls & Room Directory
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
                WASD / Arrows walk · Space jump · Shift sprint · R restarts Gauntlet · H toggles dock
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-3">
              <div className="font-semibold text-white">Mobile / Touch</div>
              <p className="mt-1 leading-relaxed text-slate-300">
                Left thumbstick walk · Right screen look · Jump button to leap · Step on pads to teleport
              </p>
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

        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#0B101D]/88 px-2.5 py-2 shadow-2xl">
          <button
            type="button"
            onClick={handleCourtyardReset}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Compass className="h-3.5 w-3.5 text-amber-400" />
            <span>Courtyard</span>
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

          <span className="h-4 w-px bg-white/12" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setTouchMode((prev) => !prev)}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              touchMode ? 'bg-amber-500/20 text-amber-200' : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Toggle on-screen touch joystick"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span>Touch</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowHelp((prev) => !prev)}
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

      {/* Voxelization Screen Dissolve & Redirect Overlay */}
      <VoxelizerOverlay
        game={hud.teleportGame}
        progress={hud.teleportProgress}
        onCancel={() => viewportRef.current?.cancelTeleport()}
      />
    </main>
  );
}
