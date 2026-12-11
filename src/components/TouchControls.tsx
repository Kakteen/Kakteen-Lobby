import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export type TouchLayout = 'left' | 'right' | 'custom';

interface TouchControlsProps {
  disabled?: boolean;
  layout: TouchLayout;
  stickPos: { x: number; y: number } | null;
  jumpPos: { x: number; y: number } | null;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJumpChange: (pressed: boolean) => void;
  onStickPosChange: (pos: { x: number; y: number }) => void;
  onJumpPosChange: (pos: { x: number; y: number }) => void;
}

function findTouch(touches: TouchList, id: number): Touch | null {
  for (let i = 0; i < touches.length; i++) {
    const t = touches.item(i);
    if (t && t.identifier === id) return t;
  }
  return null;
}

const STICK_SIZE = 110;
const STICK_BASE_SIZE = 84;
const STICK_KNOB_SIZE = 50;
const JUMP_SIZE = 86;
const MAX_RADIUS = 40;
const REPOSITION_THRESHOLD = 14;

export const TouchControls: React.FC<TouchControlsProps> = ({
  disabled = false,
  layout = 'left',
  stickPos: initialStickPos,
  jumpPos: initialJumpPos,
  onMove,
  onLook,
  onJumpChange,
  onStickPosChange,
  onJumpPosChange,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isSprinting, setIsSprinting] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const stickRef = useRef<HTMLDivElement | null>(null);
  const lookRef = useRef<HTMLDivElement | null>(null);
  const jumpRef = useRef<HTMLButtonElement | null>(null);

  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const onLookRef = useRef(onLook);
  onLookRef.current = onLook;
  const onJumpChangeRef = useRef(onJumpChange);
  onJumpChangeRef.current = onJumpChange;
  const onStickPosChangeRef = useRef(onStickPosChange);
  onStickPosChangeRef.current = onStickPosChange;
  const onJumpPosChangeRef = useRef(onJumpPosChange);
  onJumpPosChangeRef.current = onJumpPosChange;

  const moveTouchId = useRef<number | null>(null);
  const moveOrigin = useRef({ x: 0, y: 0 });
  const lookTouchId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });
  const jumpTouchId = useRef<number | null>(null);

  const mouseStickActive = useRef(false);
  const mouseLookActive = useRef(false);
  const resetAllTouchesRef = useRef<() => void>(() => {});

  // Reposition drag state (custom layout only)
  const repositioningStick = useRef(false);
  const repositioningJump = useRef(false);
  const stickAnchor = useRef({ x: 0, y: 0 });
  const jumpAnchor = useRef({ x: 0, y: 0 });
  const stickTouchStart = useRef({ x: 0, y: 0 });
  const jumpTouchStart = useRef({ x: 0, y: 0 });
  const stickPosRef = useRef<{ x: number; y: number } | null>(initialStickPos ?? null);
  const jumpPosRef = useRef<{ x: number; y: number } | null>(initialJumpPos ?? null);

  // Keep refs in sync with initial props (e.g. restored from localStorage on mount)
  useEffect(() => {
    stickPosRef.current = initialStickPos ?? null;
    jumpPosRef.current = initialJumpPos ?? null;
  }, [initialStickPos, initialJumpPos]);

  const resolveStickPos = useCallback((): { left: number; bottom: number } => {
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const pos = layout === 'custom' ? stickPosRef.current : null;
    if (pos) {
      return { left: pos.x, bottom: winH - pos.y - STICK_SIZE };
    }
    const left = layout === 'right' ? winW - STICK_SIZE - 16 : 16;
    return { left, bottom: 130 };
  }, [layout]);

  const resolveJumpPos = useCallback((): { left: number; bottom: number } => {
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const pos = layout === 'custom' ? jumpPosRef.current : null;
    if (pos) {
      return { left: pos.x, bottom: winH - pos.y - JUMP_SIZE };
    }
    const left = layout === 'right' ? 16 : winW - JUMP_SIZE - 16;
    return { left, bottom: 150 };
  }, [layout]);

  const stickOnLeft =
    layout === 'left' ||
    (layout === 'custom' ? (stickPosRef.current?.x ?? 0) < window.innerWidth / 2 : false);

  useEffect(() => {
    const stickEl = stickRef.current;
    const lookEl = lookRef.current;
    const jumpEl = jumpRef.current;
    if (!stickEl || !lookEl || !jumpEl) return;

    const computeStickAnchor = () => {
      const rect = stickEl.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };

    const updateStick = (clientX: number, clientY: number) => {
      const origin = moveOrigin.current;
      let dx = clientX - origin.x;
      let dy = clientY - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_RADIUS) {
        dx = (dx / dist) * MAX_RADIUS;
        dy = (dy / dist) * MAX_RADIUS;
      }
      const nx = dx / MAX_RADIUS;
      const ny = -dy / MAX_RADIUS;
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

    const repositionStickTo = (clientX: number, clientY: number) => {
      const el = stickRef.current;
      if (!el) return;
      const dx = clientX - stickTouchStart.current.x;
      const dy = clientY - stickTouchStart.current.y;
      const next = { x: stickAnchor.current.x + dx, y: stickAnchor.current.y + dy };
      stickPosRef.current = next;
      // Immediate visual feedback via inline style (React render will confirm on next pass)
      el.style.left = `${next.x}px`;
      el.style.bottom = `calc(100vh - ${next.y}px - ${STICK_SIZE}px)`;
    };

    const repositionJumpTo = (clientX: number, clientY: number) => {
      const el = jumpRef.current;
      if (!el) return;
      const dx = clientX - jumpTouchStart.current.x;
      const dy = clientY - jumpTouchStart.current.y;
      const next = { x: jumpAnchor.current.x + dx, y: jumpAnchor.current.y + dy };
      jumpPosRef.current = next;
      el.style.left = `${next.x}px`;
      el.style.bottom = `calc(100vh - ${next.y}px - ${JUMP_SIZE}px)`;
    };

    const persistStick = () => {
      if (stickPosRef.current) {
        onStickPosChangeRef.current(stickPosRef.current);
      }
    };
    const persistJump = () => {
      if (jumpPosRef.current) {
        onJumpPosChangeRef.current(jumpPosRef.current);
      }
    };

    // --- Native Non-Passive Touch Handlers ---
    const onStickTouchStart = (e: TouchEvent) => {
      if (disabledRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (moveTouchId.current !== null || e.changedTouches.length === 0) return;
      const touch = e.changedTouches[0];
      moveTouchId.current = touch.identifier;
      const rect = stickEl.getBoundingClientRect();
      moveOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      stickTouchStart.current = { x: touch.clientX, y: touch.clientY };
      stickAnchor.current = stickPosRef.current
        ? { x: stickPosRef.current.x, y: stickPosRef.current.y }
        : { x: rect.left, y: window.innerHeight - rect.bottom };
      updateStick(touch.clientX, touch.clientY);
    };

    const onLookTouchStart = (e: TouchEvent) => {
      if (disabledRef.current) return;
      e.preventDefault();
      if (lookTouchId.current !== null || e.changedTouches.length === 0) return;
      const touch = e.changedTouches[0];
      lookTouchId.current = touch.identifier;
      lastLook.current = { x: touch.clientX, y: touch.clientY };
    };

    const onJumpTouchStart = (e: TouchEvent) => {
      if (disabledRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (jumpTouchId.current !== null || e.changedTouches.length === 0) return;
      jumpTouchId.current = e.changedTouches[0].identifier;
      jumpTouchStart.current = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
      jumpAnchor.current = jumpPosRef.current
        ? { x: jumpPosRef.current.x, y: jumpPosRef.current.y }
        : { x: e.changedTouches[0].clientX, y: window.innerHeight - e.changedTouches[0].clientY };
      setJumpPressed(true);
      onJumpChangeRef.current(true);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      if (disabledRef.current) return;
      let handled = false;

      if (moveTouchId.current !== null) {
        const t = findTouch(e.touches, moveTouchId.current);
        if (t) {
          const moved = Math.hypot(
            t.clientX - stickTouchStart.current.x,
            t.clientY - stickTouchStart.current.y
          );
          if (layout === 'custom' && moved > REPOSITION_THRESHOLD && !repositioningStick.current) {
            repositioningStick.current = true;
          }
          if (repositioningStick.current) {
            repositionStickTo(t.clientX, t.clientY);
          } else {
            updateStick(t.clientX, t.clientY);
          }
          handled = true;
        }
      }

      if (jumpTouchId.current !== null) {
        const t = findTouch(e.touches, jumpTouchId.current);
        if (t) {
          const moved = Math.hypot(
            t.clientX - jumpTouchStart.current.x,
            t.clientY - jumpTouchStart.current.y
          );
          if (layout === 'custom' && moved > REPOSITION_THRESHOLD && !repositioningJump.current) {
            repositioningJump.current = true;
            setJumpPressed(false);
            onJumpChangeRef.current(false);
          }
          if (repositioningJump.current) {
            repositionJumpTo(t.clientX, t.clientY);
          } else if (lookTouchId.current === null) {
            // Jump button not a look zone; only handle look via lookRef
          }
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
        if (repositioningStick.current) {
          repositioningStick.current = false;
          persistStick();
        } else {
          resetStick();
        }
        moveTouchId.current = null;
      }
      if (lookTouchId.current !== null && !findTouch(e.touches, lookTouchId.current)) {
        lookTouchId.current = null;
      }
      if (jumpTouchId.current !== null && !findTouch(e.touches, jumpTouchId.current)) {
        if (repositioningJump.current) {
          repositioningJump.current = false;
          persistJump();
        } else {
          jumpTouchId.current = null;
          setJumpPressed(false);
          onJumpChangeRef.current(false);
        }
      }
    };

    // --- Desktop Mouse Fallback ---
    const onStickMouseDown = (e: MouseEvent) => {
      if (disabledRef.current || e.button !== 0) return;
      e.stopPropagation();
      mouseStickActive.current = true;
      const rect = stickEl.getBoundingClientRect();
      moveOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      stickTouchStart.current = { x: e.clientX, y: e.clientY };
      stickAnchor.current = stickPosRef.current
        ? { x: stickPosRef.current.x, y: stickPosRef.current.y }
        : { x: rect.left, y: window.innerHeight - rect.bottom };
      updateStick(e.clientX, e.clientY);
    };

    const onLookMouseDown = (e: MouseEvent) => {
      if (disabledRef.current || e.button !== 0) return;
      mouseLookActive.current = true;
      lastLook.current = { x: e.clientX, y: e.clientY };
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (disabledRef.current) return;
      if (repositioningStick.current && mouseStickActive.current) {
        repositionStickTo(e.clientX, e.clientY);
      } else if (mouseStickActive.current) {
        updateStick(e.clientX, e.clientY);
      }
      if (mouseLookActive.current) {
        const dx = e.clientX - lastLook.current.x;
        const dy = e.clientY - lastLook.current.y;
        lastLook.current = { x: e.clientX, y: e.clientY };
        onLookRef.current(dx, dy);
      }
    };

    const onWindowMouseUp = (e: MouseEvent) => {
      if (mouseStickActive.current) {
        if (repositioningStick.current) {
          repositioningStick.current = false;
          persistStick();
        } else {
          resetStick();
        }
        mouseStickActive.current = false;
      }
      if (repositioningJump.current) {
        repositioningJump.current = false;
        persistJump();
      }
      mouseLookActive.current = false;
      if (jumpPressed) {
        setJumpPressed(false);
        onJumpChangeRef.current(false);
      }
    };

    const resetAllTouches = () => {
      resetStick();
      lookTouchId.current = null;
      mouseLookActive.current = false;
      jumpTouchId.current = null;
      repositioningStick.current = false;
      repositioningJump.current = false;
      setJumpPressed(false);
      onJumpChangeRef.current(false);
    };
    resetAllTouchesRef.current = resetAllTouches;

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') resetAllTouches();
    };

    stickEl.addEventListener('touchstart', onStickTouchStart, { passive: false });
    lookEl.addEventListener('touchstart', onLookTouchStart, { passive: false });
    jumpEl.addEventListener('touchstart', onJumpTouchStart, { passive: false });
    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: false });
    window.addEventListener('blur', resetAllTouches);
    document.addEventListener('visibilitychange', onVisibilityChange);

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
      window.removeEventListener('blur', resetAllTouches);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stickEl.removeEventListener('mousedown', onStickMouseDown);
      lookEl.removeEventListener('mousedown', onLookMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      onMoveRef.current(0, 0);
      onJumpChangeRef.current(false);
    };
  }, []);

  useEffect(() => {
    if (disabled) {
      resetAllTouchesRef.current();
    }
  }, [disabled]);

  const { left: stickLeft, bottom: stickBottom } = resolveStickPos();
  const { left: jumpLeft, bottom: jumpBottom } = resolveJumpPos();

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 select-none ${disabled ? 'invisible opacity-0' : ''}`}
      aria-hidden={disabled}
    >
      {/* Touch look zone (opposite side of the joystick) */}
      <div
        ref={lookRef}
        className={`absolute top-0 bottom-0 ${
          stickOnLeft ? 'left-[48%] right-0' : 'left-0 right-[48%]'
        } touch-none ${disabled ? 'pointer-events-none' : 'pointer-events-auto'} `}
        aria-label="Touch area to look around"
      >
        {!disabled && layout === 'custom' && (
          <div className="absolute inset-0 bg-gradient-to-transparent from-white/5 to-transparent pointer-events-none" />
        )}
      </div>

      {/* Virtual movement joystick */}
      <div
        ref={stickRef}
        className={[
          'absolute z-20 flex touch-none items-center justify-center rounded-full border bg-[#0B101D]/82 shadow-xl backdrop-blur-sm',
          `h-[${STICK_SIZE}px] w-[${STICK_SIZE}px]`,
          disabled ? 'pointer-events-none sm:pointer-events-none' : 'pointer-events-auto sm:pointer-events-auto',
          isSprinting
            ? 'border-cyan-400/70 ring-1 ring-cyan-400/40'
            : 'border-white/20 ring-1 ring-white/10',
        ].join(' ')}
        style={{ left: stickLeft, bottom: stickBottom }}
        aria-label="Virtual movement joystick"
      >
        <div
          className={[
            `h-[${STICK_BASE_SIZE}px] w-[${STICK_BASE_SIZE}px] rounded-full border bg-white/4`,
            isSprinting ? 'border-cyan-400/35' : 'border-white/12',
          ].join(' ')}
        />
        <span
          className={`pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 text-[9px] font-semibold tracking-wider uppercase ${isSprinting ? 'text-cyan-300' : 'text-cyan-200/60'}`}
        >
          Sprint
        </span>
        <div
          className={[
            `pointer-events-none absolute h-[${STICK_KNOB_SIZE}px] w-[${STICK_KNOB_SIZE}px] rounded-full border shadow-xl`,
            isSprinting
              ? 'border-cyan-300 bg-cyan-400/45 ring-1 ring-cyan-300/50'
              : 'border-amber-300/70 bg-amber-400/30 ring-1 ring-amber-400/20',
          ].join(' ')}
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
        {layout === 'custom' && (
          <div className="absolute inset-0 rounded-full border border-dashed border-white/20 pointer-events-none opacity-40" />
        )}
      </div>

      {/* Jump button */}
      <button
        ref={jumpRef}
        type="button"
        onMouseDown={(e) => {
          if (disabledRef.current) return;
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
        className={[
          'absolute z-20 touch-none flex-col items-center justify-center rounded-full border shadow-xl backdrop-blur-sm',
          `h-[${JUMP_SIZE}px] w-[${JUMP_SIZE}px]`,
          disabled ? 'pointer-events-none' : 'pointer-events-auto',
          jumpPressed
            ? 'scale-95 border-rose-400 bg-rose-500/40 text-white transition-transform'
            : 'border-rose-400/55 bg-[#0B101D]/88 text-rose-100 ring-1 ring-rose-400/20 transition-transform',
        ].join(' ')}
        style={{ left: jumpLeft, bottom: jumpBottom }}
        aria-label="Jump"
      >
        <ArrowUp className={`h-6 w-6 ${jumpPressed ? 'text-white' : 'text-rose-200'}`} />
        <span className={`text-[10px] font-semibold ${jumpPressed ? 'text-white' : 'text-rose-100/90'}`}>
          Jump
        </span>
        {layout === 'custom' && (
          <div className="absolute inset-0 rounded-full border border-dashed border-rose-400/40 pointer-events-none opacity-50" />
        )}
      </button>
    </div>
  );
};
