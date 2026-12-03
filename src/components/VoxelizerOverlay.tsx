import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { GameEntry } from '../config/games';

interface VoxelizerOverlayProps {
  game: GameEntry | null;
  progress: number; // 0..1
  onCancel: () => void;
}

export const VoxelizerOverlay: React.FC<VoxelizerOverlayProps> = ({
  game,
  progress,
  onCancel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !game || progress <= 0.01) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const cellSize = Math.max(24, Math.floor(Math.min(width, height) / 22));
    const cols = Math.ceil(width / cellSize);
    const rows = Math.ceil(height / cellSize);
    const cx = cols / 2;
    const cy = rows / 2;
    const maxDist = Math.hypot(cx, cy);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Radial inward voxel dissolve + deterministic per-cell jitter
        const distNorm = Math.hypot(c + 0.5 - cx, r + 0.5 - cy) / maxDist;
        const hash = Math.abs(Math.sin(c * 12.9898 + r * 78.233) * 43758.5453) % 1;
        const threshold = (1 - distNorm) * 0.72 + hash * 0.28;

        if (progress >= threshold) {
          const localAlpha = Math.min(1, (progress - threshold) * 4.5);
          ctx.fillStyle =
            hash > 0.84
              ? game.accentColor
              : hash > 0.7
              ? game.secondaryColor
              : '#070B14';
          ctx.globalAlpha = localAlpha * (hash > 0.7 ? 0.88 : 0.94);
          const inset = hash > 0.75 ? 2 : 0;
          ctx.fillRect(
            c * cellSize + inset,
            r * cellSize + inset,
            cellSize - inset * 2,
            cellSize - inset * 2
          );
        }
      }
    }
    ctx.globalAlpha = 1;
  }, [game, progress]);

  if (!game || progress <= 0.01) {
    return null;
  }

  const percent = Math.min(100, Math.round(progress * 100));

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center">
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <div className="relative z-10 mx-4 w-full max-w-md rounded-xl border border-white/15 bg-[#0B101D]/92 p-6 text-center shadow-2xl">
        <div
          className="mx-auto mb-3 h-1 w-16 rounded-full"
          style={{ backgroundColor: game.accentColor }}
        />
        <p className="font-mono text-xs tracking-wider text-slate-400">
          {game.wingCode} · TELEPORTER ENGAGED
        </p>
        <h2
          className="mt-1.5 text-2xl font-bold tracking-tight text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Voxelizing into {game.title}
        </h2>
        <p className="mt-1 text-sm text-slate-300">{game.subtitle}</p>

        <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full transition-transform duration-75"
            style={{
              width: '100%',
              transform: `scaleX(${Math.max(0.02, progress)})`,
              transformOrigin: 'left center',
              backgroundColor: game.accentColor,
            }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
          <span className="truncate max-w-[240px]">{game.playUrl}</span>
          <span className="font-mono tabular-nums text-slate-200">{percent}%</span>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="mt-5 inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <X className="h-4 w-4" />
          Cancel Teleport (Esc)
        </button>
      </div>
    </div>
  );
};
