import React, { useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJump: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ onMove, onLook, onJump }) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const movePointerId = useRef<number | null>(null);
  const moveOrigin = useRef({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });

  const maxRadius = 42;

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (movePointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    movePointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    moveOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateStick(e.clientX, e.clientY);
  };

  const updateStick = (clientX: number, clientY: number) => {
    let dx = clientX - moveOrigin.current.x;
    let dy = clientY - moveOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onMove(dx / maxRadius, -dy / maxRadius);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    movePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lastLook.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLook.current.x;
    const dy = e.clientY - lastLook.current.y;
    lastLook.current = { x: e.clientX, y: e.clientY };
    onLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* Right-half touch look zone */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="pointer-events-auto absolute top-0 right-0 bottom-24 left-1/2 touch-none"
        aria-label="Touch area to look around"
      />

      {/* Bottom-left virtual joystick */}
      <div
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto absolute bottom-24 left-6 flex h-32 w-32 touch-none items-center justify-center rounded-full border border-white/20 bg-[#0B101D]/75 shadow-lg"
        aria-label="Virtual movement joystick"
      >
        <div className="h-20 w-20 rounded-full border border-white/10" />
        <div
          className="absolute h-12 w-12 rounded-full border border-amber-300/60 bg-amber-400/25 shadow-md"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Bottom-right Jump button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onJump();
        }}
        className="pointer-events-auto absolute right-6 bottom-28 flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border border-rose-400/50 bg-[#0B101D]/82 text-rose-200 shadow-lg active:scale-95"
        aria-label="Jump"
      >
        <ArrowUp className="h-5 w-5" />
        <span className="text-[10px] font-semibold">Jump</span>
      </button>
    </div>
  );
};
