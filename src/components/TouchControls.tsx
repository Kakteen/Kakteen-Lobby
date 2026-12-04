import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJumpChange: (pressed: boolean) => void;
}

function findTouch(touches: TouchList, id: number): Touch | null {
  for (let i = 0; i < touches.length; i++) {
    const t = touches.item(i);
    if (t && t.identifier === id) return t;
  }
  return null;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMove,
  onLook,
  onJumpChange,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isSprinting, setIsSprinting] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);

  const stickRef = useRef<HTMLDivElement | null>(null);
  const lookRef = useRef<HTMLDivElement | null>(null);
  const jumpRef = useRef<HTMLButtonElement | null>(null);

  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const onLookRef = useRef(onLook);
  onLookRef.current = onLook;
  const onJumpChangeRef = useRef(onJumpChange);
  onJumpChangeRef.current = onJumpChange;

  const moveTouchId = useRef<number | null>(null);
  const moveOrigin = useRef({ x: 0, y: 0 });
  const lookTouchId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });
  const jumpTouchId = useRef<number | null>(null);

  const mouseStickActive = useRef(false);
  const mouseLookActive = useRef(false);

  const maxRadius = 42;

  useEffect(() => {
    const stickEl = stickRef.current;
    const lookEl = lookRef.current;
    const jumpEl = jumpRef.current;
    if (!stickEl || !lookEl || !jumpEl) return;

    const updateStick = (clientX: number, clientY: number) => {
      let dx = clientX - moveOrigin.current.x;
      let dy = clientY - moveOrigin.current.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      const nx = dx / maxRadius;
      const ny = -dy / maxRadius;
      setKnobOffset({ x: dx, y: dy });
      setIsSprinting(ny > 0.72);
      onMoveRef.current(nx, ny);
    };

    const resetStick = () => {
      moveTouchId.current = null;
      mouseStickActive.current = false;
      setKnobOffset({ x: 0, y: 0 });
      setIsSprinting(false);
      onMoveRef.current(0, 0);
    };

    // --- Native Non-Passive Touch Handlers for Rock-Solid iOS Safari Multi-Touch ---
    const onStickTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (moveTouchId.current !== null || e.changedTouches.length === 0) return;
      const touch = e.changedTouches[0];
      moveTouchId.current = touch.identifier;
      const rect = stickEl.getBoundingClientRect();
      moveOrigin.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      updateStick(touch.clientX, touch.clientY);
    };

    const onLookTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (lookTouchId.current !== null || e.changedTouches.length === 0) return;
      const touch = e.changedTouches[0];
      lookTouchId.current = touch.identifier;
      lastLook.current = { x: touch.clientX, y: touch.clientY };
    };

    const onJumpTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (jumpTouchId.current !== null || e.changedTouches.length === 0) return;
      jumpTouchId.current = e.changedTouches[0].identifier;
      setJumpPressed(true);
      onJumpChangeRef.current(true);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      let handled = false;
      if (moveTouchId.current !== null) {
        const t = findTouch(e.touches, moveTouchId.current);
        if (t) {
          updateStick(t.clientX, t.clientY);
          handled = true;
        }
      }
      if (lookTouchId.current !== null) {
        const t = findTouch(e.touches, lookTouchId.current);
        if (t) {
          const dx = t.clientX - lastLook.current.x;
          const dy = t.clientY - lastLook.current.y;
          lastLook.current = { x: t.clientX, y: t.clientY };
          onLookRef.current(dx, dy);
          handled = true;
        }
      }
      if (handled && e.cancelable) {
        e.preventDefault();
      }
    };

    const onWindowTouchEnd = (e: TouchEvent) => {
      if (moveTouchId.current !== null && !findTouch(e.touches, moveTouchId.current)) {
        resetStick();
      }
      if (lookTouchId.current !== null && !findTouch(e.touches, lookTouchId.current)) {
        lookTouchId.current = null;
      }
      if (jumpTouchId.current !== null && !findTouch(e.touches, jumpTouchId.current)) {
        jumpTouchId.current = null;
        setJumpPressed(false);
        onJumpChangeRef.current(false);
      }
    };

    // --- Desktop Mouse Fallback when Touch UI is toggled manually ---
    const onStickMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      mouseStickActive.current = true;
      const rect = stickEl.getBoundingClientRect();
      moveOrigin.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      updateStick(e.clientX, e.clientY);
    };

    const onLookMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      mouseLookActive.current = true;
      lastLook.current = { x: e.clientX, y: e.clientY };
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (mouseStickActive.current) {
        updateStick(e.clientX, e.clientY);
      }
      if (mouseLookActive.current) {
        const dx = e.clientX - lastLook.current.x;
        const dy = e.clientY - lastLook.current.y;
        lastLook.current = { x: e.clientX, y: e.clientY };
        onLookRef.current(dx, dy);
      }
    };

    const onWindowMouseUp = () => {
      if (mouseStickActive.current) {
        resetStick();
      }
      mouseLookActive.current = false;
    };

    stickEl.addEventListener('touchstart', onStickTouchStart, { passive: false });
    lookEl.addEventListener('touchstart', onLookTouchStart, { passive: false });
    jumpEl.addEventListener('touchstart', onJumpTouchStart, { passive: false });
    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: false });

    stickEl.addEventListener('mousedown', onStickMouseDown);
    lookEl.addEventListener('mousedown', onLookMouseDown);
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);

    return () => {
      stickEl.removeEventListener('touchstart', onStickTouchStart);
      lookEl.removeEventListener('touchstart', onLookTouchStart);
      jumpEl.removeEventListener('touchstart', onJumpTouchStart);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);

      stickEl.removeEventListener('mousedown', onStickMouseDown);
      lookEl.removeEventListener('mousedown', onLookMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);

      onMoveRef.current(0, 0);
      onJumpChangeRef.current(false);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Right-side touch look zone */}
      <div
        ref={lookRef}
        className="pointer-events-auto absolute top-0 right-0 bottom-0 left-[42%] touch-none"
        aria-label="Touch area to look around"
      />

      {/* Bottom-left virtual joystick (push upper rim to auto-sprint) */}
      <div
        ref={stickRef}
        className={`pointer-events-auto absolute bottom-24 left-5 flex h-32 w-32 touch-none items-center justify-center rounded-full border bg-[#0B101D]/78 shadow-lg sm:left-6 ${
          isSprinting ? 'border-cyan-300/70' : 'border-white/25'
        }`}
        aria-label="Virtual movement joystick"
      >
        <div
          className={`h-20 w-20 rounded-full border ${
            isSprinting ? 'border-cyan-300/45' : 'border-white/12'
          }`}
        />
        <span className="pointer-events-none absolute top-2 text-[9px] font-semibold tracking-wider uppercase text-cyan-200/65">
          Sprint
        </span>
        <div
          className={`pointer-events-none absolute h-12 w-12 rounded-full border shadow-md ${
            isSprinting
              ? 'border-cyan-200 bg-cyan-400/35'
              : 'border-amber-300/70 bg-amber-400/28'
          }`}
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Bottom-right Jump button */}
      <button
        ref={jumpRef}
        type="button"
        onMouseDown={(e) => {
          e.stopPropagation();
          setJumpPressed(true);
          onJumpChange(true);
        }}
        onMouseUp={(e) => {
          e.stopPropagation();
          setJumpPressed(false);
          onJumpChange(false);
        }}
        onMouseLeave={() => {
          if (jumpPressed) {
            setJumpPressed(false);
            onJumpChange(false);
          }
        }}
        className={`pointer-events-auto absolute right-5 bottom-28 flex h-18 w-18 touch-none flex-col items-center justify-center rounded-full border shadow-lg transition-transform sm:right-6 ${
          jumpPressed
            ? 'scale-95 border-rose-300 bg-rose-500/35 text-white'
            : 'border-rose-400/55 bg-[#0B101D]/85 text-rose-100'
        }`}
        aria-label="Jump"
      >
        <ArrowUp className="h-6 w-6" />
        <span className="text-[10px] font-semibold">Jump</span>
      </button>
    </div>
  );
};
