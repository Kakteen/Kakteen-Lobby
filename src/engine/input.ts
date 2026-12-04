export interface TouchInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive = forward)
  lookDeltaX: number;
  lookDeltaY: number;
}

export class FirstPersonInputController {
  public readonly keys = new Set<string>();
  public readonly touch: TouchInputState = {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };

  public yawDelta = 0;
  public pitchDelta = 0;
  public isPointerLocked = false;
  public jumpBufferTimer = 0;
  public jumpHeld = false;
  private touchJumpHeld = false;
  private restartRequested = false;

  private isDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private element: HTMLElement;
  private onLockChange?: (locked: boolean) => void;
  private onInteract?: () => void;

  constructor(
    element: HTMLElement,
    onLockChange?: (locked: boolean) => void,
    onInteract?: () => void
  ) {
    this.element = element;
    this.onLockChange = onLockChange;
    this.onInteract = onInteract;
    this.bind();
  }

  public triggerJump() {
    this.jumpBufferTimer = 0.14;
  }

  public setTouchJump(pressed: boolean) {
    this.touchJumpHeld = pressed;
    this.jumpHeld = pressed || this.keys.has('Space');
    if (pressed) {
      this.jumpBufferTimer = 0.14;
    }
  }

  public resetMovement() {
    this.keys.clear();
    this.touch.moveX = 0;
    this.touch.moveY = 0;
    this.touch.lookDeltaX = 0;
    this.touch.lookDeltaY = 0;
    this.yawDelta = 0;
    this.pitchDelta = 0;
    this.jumpHeld = false;
    this.touchJumpHeld = false;
    this.jumpBufferTimer = 0;
    this.isDragging = false;
  }

  public consumeRestartRequested(): boolean {
    const val = this.restartRequested;
    this.restartRequested = false;
    return val;
  }

  public requestPointerLock() {
    if (document.pointerLockElement !== this.element && this.element.requestPointerLock) {
      try {
        const res = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be blocked in certain sandboxed iframes; drag look fallback stays active
          });
        }
      } catch {
        // Ignore gracefully; drag look fallback works without pointer lock
      }
    }
  }

  public exitPointerLock() {
    if (document.pointerLockElement === this.element && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const isInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
    if (
      !isInput &&
      (e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight')
    ) {
      e.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
    }

    this.keys.add(e.code);
    if (e.code === 'Space') {
      this.jumpHeld = true;
      if (!e.repeat) {
        this.jumpBufferTimer = 0.14;
      }
    }
    if (e.code === 'KeyR' && !e.repeat) {
      this.restartRequested = true;
    }
    if (e.code === 'KeyE' || e.code === 'Enter') {
      this.onInteract?.();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.jumpHeld = this.touchJumpHeld;
    }
  };

  private handleBlur = () => {
    this.resetMovement();
  };

  private handlePointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.element;
    this.onLockChange?.(this.isPointerLocked);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
  };

  private handleMouseUp = () => {
    this.isDragging = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.isPointerLocked) {
      this.yawDelta -= e.movementX * 0.0022;
      this.pitchDelta -= e.movementY * 0.0022;
    } else if (this.isDragging) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yawDelta -= dx * 0.0036;
      this.pitchDelta -= dy * 0.0036;
    }
  };

  private bind() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.element.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
  }

  public consumeLookDeltas(): { yaw: number; pitch: number } {
    const yaw = this.yawDelta - this.touch.lookDeltaX * 0.0048;
    const pitch = this.pitchDelta - this.touch.lookDeltaY * 0.0042;
    this.yawDelta = 0;
    this.pitchDelta = 0;
    this.touch.lookDeltaX = 0;
    this.touch.lookDeltaY = 0;
    return { yaw, pitch };
  }

  public getMovementAxes(): { forward: number; right: number; sprint: boolean } {
    let forward = 0;
    let right = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    forward += this.touch.moveY;
    right += this.touch.moveX;

    const mag = Math.hypot(forward, right);
    if (mag > 1) {
      forward /= mag;
      right /= mag;
    }

    // Auto-sprint on mobile when pushing virtual joystick far forward (>72%)
    const touchSprint = this.touch.moveY > 0.72;
    const sprint =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || touchSprint;
    return { forward, right, sprint };
  }

  public dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.element.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
  }
}
