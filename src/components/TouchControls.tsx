import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export type TouchLayout = 'left' | 'right' | 'custom';

export interface TouchControlPoint {
  x: number;
  y: number;
}

interface TouchControlsProps {
  disabled?: boolean;
  layout: TouchLayout;
  editingLayout?: boolean;
  stickPos: TouchControlPoint | null;
  jumpPos: TouchControlPoint | null;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJumpChange: (pressed: boolean) => void;
  onStickPosChange: (pos: TouchControlPoint) => void;
  onJumpPosChange: (pos: TouchControlPoint) => void;
}

function findTouch(touches: TouchList, id: number): Touch | null {
  for (let i = 0; i < touches.length; i++) {
    const t = touches.item(i);
    if (t && t.identifier === id) return t;
  }
  return null;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

const STICK_SIZE = 112;
const STICK_BASE_SIZE = 86;
const STICK_KNOB_SIZE = 50;
const JUMP_SIZE = 88;
const MAX_RADIUS = 42;
const EDGE_PADDING = 10;

export const TouchControls: React.FC<TouchControlsProps> = ({
  disabled = false,
  layout = 'left',
  editingLayout = false,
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
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 800,
    h: typeof window !== 'undefined' ? window.innerHeight : 600,
  }));

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const editingRef = useRef(editingLayout);
  editingRef.current = editingLayout;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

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
  const mouseJumpActive = useRef(false);
  const resetAllTouchesRef = useRef<() => void>(() => {});

  // Explicit layout drag state (only active when editingLayout === true)
  const dragPointerStart = useRef({ x: 0, y: 0 });
  const stickDragStartPos = useRef({ x: 0, y: 0 });
  const jumpDragStartPos = useRef({ x: 0, y: 0 });
  const stickPosRef = useRef<TouchControlPoint | null>(initialStickPos ?? null);
  const jumpPosRef = useRef<TouchControlPoint | null>(initialJumpPos ?? null);

  useEffect(() => {
    stickPosRef.current = initialStickPos ?? null;
    jumpPosRef.current = initialJumpPos ?? null;
  }, [initialStickPos, initialJumpPos]);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const clampPos = useCallback(
    (x: number, y: number, size: number): TouchControlPoint => ({
      x: clamp(x, EDGE_PADDING, Math.max(EDGE_PADDING, viewport.w - size - EDGE_PADDING)),
      y: clamp(y, EDGE_PADDING, Math.max(EDGE_PADDING, viewport.h - size - EDGE_PADDING)),
    }),
    [viewport.h, viewport.w]
  );

  const resolveStickPos = useCallback((): TouchControlPoint => {
    const defaultLeft = layout === 'right' ? viewport.w - STICK_SIZE - 18 : 18;
    const defaultTop = viewport.h - 132 - STICK_SIZE;
    if (layout === 'custom' && initialStickPos) {
      return clampPos(initialStickPos.x, initialStickPos.y, STICK_SIZE);
    }
    return clampPos(defaultLeft, defaultTop, STICK_SIZE);
  }, [clampPos, initialStickPos, layout, viewport.h, viewport.w]);

  const resolveJumpPos = useCallback((): TouchControlPoint => {
    const defaultLeft = layout === 'right' ? 18 : viewport.w - JUMP_SIZE - 18;
    const defaultTop = viewport.h - 150 - JUMP_SIZE;
    if (layout === 'custom' && initialJumpPos) {
      return clampPos(initialJumpPos.x, initialJumpPos.y, JUMP_SIZE);
    }
    return clampPos(defaultLeft, defaultTop, JUMP_SIZE);
  }, [clampPos, initialJumpPos, layout, viewport.h, viewport.w]);

  const resolveStickPosRef = useRef(resolveStickPos);
  resolveStickPosRef.current = resolveStickPos;
  const resolveJumpPosRef = useRef(resolveJumpPos);
  resolveJumpPosRef.current = resolveJumpPos;

  useEffect(() => {
    const stickEl = stickRef.current;
    const lookEl = lookRef.current;
    const jumpEl = jumpRef.current;
    if (!stickEl || !lookEl || !jumpEl) return;

    const clampToViewport = (x: number, y: number, size: number): TouchControlPoint => {
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      return {
        x: clamp(x, EDGE_PADDING, Math.max(EDGE_PADDING, winW - size - EDGE_PADDING)),
        y: clamp(y, EDGE_PADDING, Math.max(EDGE_PADDING, winH - size - EDGE_PADDING)),
      };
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

    const resetJump = () => {
      jumpTouchId.current = null;
      mouseJumpActive.current = false;
      setJumpPressed(false);
      onJumpChangeRef.current(false);
    };

    const dragStickTo = (clientX: number, clientY: number) => {
      const dx = clientX - dragPointerStart.current.x;
      const dy = clientY - dragPointerStart.current.y;
      const next = clampToViewport(
        stickDragStartPos.current.x + dx,
        stickDragStartPos.current.y + dy,
        STICK_SIZE
      );
      stickPosRef.current = next;
      stickEl.style.left = `${next.x}px`;
      stickEl.style.top = `${next.y}px`;
    };

    const dragJumpTo = (clientX: number, clientY: number) => {
      const dx = clientX - dragPointerStart.current.x;
      const dy = clientY - dragPointerStart.current.y;
      const next = clampToViewport(
        jumpDragStartPos.current.x + dx,
        jumpDragStartPos.current.y + dy,
        JUMP_SIZE
      );
      jumpPosRef.current = next;
      jumpEl.style.left = `${next.x}px`;
      jumpEl.style.top = `${next.y}px`;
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
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (moveTouchId.current !== null && findTouch(e.touches, moveTouchId.current)) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      moveTouchId.current = touch.identifier;

      if (editingRef.current && layoutRef.current === 'custom') {
        const cur = stickPosRef.current ?? resolveStickPosRef.current();
        stickDragStartPos.current = { x: cur.x, y: cur.y };
        dragPointerStart.current = { x: touch.clientX, y: touch.clientY };
        return;
      }

      const rect = stickEl.getBoundingClientRect();
      moveOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateStick(touch.clientX, touch.clientY);
    };

    const onLookTouchStart = (e: TouchEvent) => {
      if (disabledRef.current || editingRef.current) return;
      if (e.cancelable) e.preventDefault();
      if (lookTouchId.current !== null && findTouch(e.touches, lookTouchId.current)) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      lookTouchId.current = touch.identifier;
      lastLook.current = { x: touch.clientX, y: touch.clientY };
    };

    const onJumpTouchStart = (e: TouchEvent) => {
      if (disabledRef.current) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (jumpTouchId.current !== null && findTouch(e.touches, jumpTouchId.current)) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      jumpTouchId.current = touch.identifier;

      if (editingRef.current && layoutRef.current === 'custom') {
        const cur = jumpPosRef.current ?? resolveJumpPosRef.current();
        jumpDragStartPos.current = { x: cur.x, y: cur.y };
        dragPointerStart.current = { x: touch.clientX, y: touch.clientY };
        return;
      }

      setJumpPressed(true);
      onJumpChangeRef.current(true);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      if (disabledRef.current) return;
      let handled = false;

      if (moveTouchId.current !== null) {
        const t = findTouch(e.touches, moveTouchId.current);
        if (t) {
          if (editingRef.current && layoutRef.current === 'custom') {
            dragStickTo(t.clientX, t.clientY);
          } else {
            updateStick(t.clientX, t.clientY);
          }
          handled = true;
        }
      }

      if (jumpTouchId.current !== null) {
        const t = findTouch(e.touches, jumpTouchId.current);
        if (t) {
          if (editingRef.current && layoutRef.current === 'custom') {
            dragJumpTo(t.clientX, t.clientY);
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
        if (editingRef.current && layoutRef.current === 'custom') {
          moveTouchId.current = null;
          persistStick();
        } else {
          resetStick();
        }
      }
      if (lookTouchId.current !== null && !findTouch(e.touches, lookTouchId.current)) {
        lookTouchId.current = null;
      }
      if (jumpTouchId.current !== null && !findTouch(e.touches, jumpTouchId.current)) {
        if (editingRef.current && layoutRef.current === 'custom') {
          jumpTouchId.current = null;
          persistJump();
        } else {
          resetJump();
        }
      }
    };

    // --- Mouse Fallback (supports desktop testing & drag-editing custom positions) ---
    const onStickMouseDown = (e: MouseEvent) => {
      if (disabledRef.current || e.button !== 0) return;
      e.stopPropagation();
      mouseStickActive.current = true;
      if (editingRef.current && layoutRef.current === 'custom') {
        const cur = stickPosRef.current ?? resolveStickPosRef.current();
        stickDragStartPos.current = { x: cur.x, y: cur.y };
        dragPointerStart.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const rect = stickEl.getBoundingClientRect();
      moveOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateStick(e.clientX, e.clientY);
    };

    const onLookMouseDown = (e: MouseEvent) => {
      if (disabledRef.current || editingRef.current || e.button !== 0) return;
      mouseLookActive.current = true;
      lastLook.current = { x: e.clientX, y: e.clientY };
    };

    const onJumpMouseDown = (e: MouseEvent) => {
      if (disabledRef.current || e.button !== 0) return;
      e.stopPropagation();
      mouseJumpActive.current = true;
      if (editingRef.current && layoutRef.current === 'custom') {
        const cur = jumpPosRef.current ?? resolveJumpPosRef.current();
        jumpDragStartPos.current = { x: cur.x, y: cur.y };
        dragPointerStart.current = { x: e.clientX, y: e.clientY };
        return;
      }
      setJumpPressed(true);
      onJumpChangeRef.current(true);
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (disabledRef.current) return;
      if (mouseStickActive.current) {
        if (editingRef.current && layoutRef.current === 'custom') {
          dragStickTo(e.clientX, e.clientY);
        } else {
          updateStick(e.clientX, e.clientY);
        }
      }
      if (mouseJumpActive.current && editingRef.current && layoutRef.current === 'custom') {
        dragJumpTo(e.clientX, e.clientY);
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
        if (editingRef.current && layoutRef.current === 'custom') {
          mouseStickActive.current = false;
          persistStick();
        } else {
          resetStick();
        }
      }
      if (mouseJumpActive.current) {
        if (editingRef.current && layoutRef.current === 'custom') {
          mouseJumpActive.current = false;
          persistJump();
        } else {
          resetJump();
        }
      }
      mouseLookActive.current = false;
    };

    const resetAllTouches = () => {
      resetStick();
      resetJump();
      lookTouchId.current = null;
      mouseLookActive.current = false;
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
    jumpEl.addEventListener('mousedown', onJumpMouseDown);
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
      jumpEl.removeEventListener('mousedown', onJumpMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      onMoveRef.current(0, 0);
      onJumpChangeRef.current(false);
    };
  }, []);

  useEffect(() => {
    if (disabled || editingLayout) {
      resetAllTouchesRef.current();
    }
  }, [disabled, editingLayout]);

  const stickCoords = resolveStickPos();
  const jumpCoords = resolveJumpPos();
  const isEditingCustom = editingLayout && layout === 'custom';

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 select-none ${disabled ? 'invisible opacity-0' : ''}`}
      aria-hidden={disabled}
    >
      {/* Full-viewport touch look zone behind stick & jump buttons */}
      <div
        ref={lookRef}
        className={`absolute inset-0 touch-none ${
          disabled || isEditingCustom ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
        aria-label="Touch area to look around"
      />

      {/* Virtual movement joystick */}
      <div
        ref={stickRef}
        className={[
          'absolute z-20 flex touch-none items-center justify-center rounded-full border bg-[#0B101D]/86 shadow-xl',
          disabled ? 'pointer-events-none' : 'pointer-events-auto',
          isEditingCustom
            ? 'cursor-grab border-amber-400 ring-2 ring-amber-400/50'
            : isSprinting
            ? 'border-cyan-400/80 ring-1 ring-cyan-400/45'
            : 'border-white/25 ring-1 ring-white/10',
        ].join(' ')}
        style={{
          left: stickCoords.x,
          top: stickCoords.y,
          width: STICK_SIZE,
          height: STICK_SIZE,
        }}
        aria-label="Virtual movement joystick"
      >
        <div
          className={[
            'rounded-full border bg-white/[0.04]',
            isSprinting ? 'border-cyan-400/40' : 'border-white/15',
          ].join(' ')}
          style={{
            width: STICK_BASE_SIZE,
            height: STICK_BASE_SIZE,
          }}
        />
        <span
          className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold tracking-wider uppercase ${
            isEditingCustom
              ? 'text-amber-300'
              : isSprinting
              ? 'text-cyan-300'
              : 'text-cyan-200/70'
          }`}
        >
          {isEditingCustom ? 'Ziehen' : 'Sprint'}
        </span>
        <div
          className={[
            'pointer-events-none absolute rounded-full border shadow-xl',
            isSprinting
              ? 'border-cyan-300 bg-cyan-400/50 ring-1 ring-cyan-300/50'
              : 'border-amber-300/80 bg-amber-400/35 ring-1 ring-amber-400/25',
          ].join(' ')}
          style={{
            width: STICK_KNOB_SIZE,
            height: STICK_KNOB_SIZE,
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
        {isEditingCustom && (
          <div className="pointer-events-none absolute inset-1 rounded-full border border-dashed border-amber-300/70" />
        )}
      </div>

      {/* Jump button */}
      <button
        ref={jumpRef}
        type="button"
        className={[
          'absolute z-20 flex touch-none flex-col items-center justify-center rounded-full border shadow-xl transition-transform',
          disabled ? 'pointer-events-none' : 'pointer-events-auto',
          isEditingCustom
            ? 'cursor-grab border-amber-400 bg-[#0B101D]/90 text-amber-100 ring-2 ring-amber-400/50'
            : jumpPressed
            ? 'scale-95 border-rose-400 bg-rose-500/45 text-white'
            : 'border-rose-400/65 bg-[#0B101D]/88 text-rose-100 ring-1 ring-rose-400/25',
        ].join(' ')}
        style={{
          left: jumpCoords.x,
          top: jumpCoords.y,
          width: JUMP_SIZE,
          height: JUMP_SIZE,
        }}
        aria-label="Jump"
      >
        <ArrowUp
          className={`h-6 w-6 ${
            isEditingCustom ? 'text-amber-300' : jumpPressed ? 'text-white' : 'text-rose-200'
          }`}
        />
        <span
          className={`text-[10px] font-semibold ${
            isEditingCustom ? 'text-amber-200' : jumpPressed ? 'text-white' : 'text-rose-100/90'
          }`}
        >
          {isEditingCustom ? 'Ziehen' : 'Jump'}
        </span>
        {isEditingCustom && (
          <div className="pointer-events-none absolute inset-1 rounded-full border border-dashed border-amber-300/70" />
        )}
      </button>
    </div>
  );
};
