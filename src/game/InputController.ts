/**
 * Handles responsive Desktop (Keyboard + Mouse Drag) and Mobile (Touch Drag) steering.
 */
export class InputController {
  private leftHeld: boolean = false;
  private rightHeld: boolean = false;

  private pointerDown: boolean = false;
  private activePointerId: number | null = null;
  private anchorX: number = 0;
  private pointerSteer: number = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly onActionKey?: () => void;
  private readonly onPauseKey?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    onActionKey?: () => void,
    onPauseKey?: () => void
  ) {
    this.canvas = canvas;
    this.onActionKey = onActionKey;
    this.onPauseKey = onPauseKey;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('touchmove', this.preventTouchDefault, { passive: false });
    canvas.addEventListener('gesturestart', this.preventTouchDefault, { passive: false });
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private preventTouchDefault = (e: Event): void => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.leftHeld = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.rightHeld = true;
    } else if (e.code === 'Space' || e.code === 'Enter') {
      if (this.onActionKey) {
        e.preventDefault();
        this.onActionKey();
      }
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.onPauseKey) {
        e.preventDefault();
        this.onPauseKey();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.leftHeld = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.rightHeld = false;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.pointerDown = true;
    this.activePointerId = e.pointerId;
    this.anchorX = e.clientX;
    this.pointerSteer = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.activePointerId) return;
    const maxDragPx = Math.max(48, Math.min(110, this.canvas.clientWidth * 0.14));
    const dx = e.clientX - this.anchorX;

    // Slide anchor along so direction reversal is instant with zero dead-zone lag
    if (dx > maxDragPx) {
      this.anchorX = e.clientX - maxDragPx;
    } else if (dx < -maxDragPx) {
      this.anchorX = e.clientX + maxDragPx;
    }

    const clamped = Math.max(-maxDragPx, Math.min(maxDragPx, e.clientX - this.anchorX));
    this.pointerSteer = clamped / maxDragPx;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.activePointerId = null;
    this.pointerSteer = 0;
  };

  /**
   * Returns normalized horizontal steering in [-1, 1].
   */
  public getSteer(): number {
    let keySteer = 0;
    if (this.leftHeld) keySteer -= 1;
    if (this.rightHeld) keySteer += 1;
    if (keySteer !== 0) return keySteer;
    return this.pointerSteer;
  }

  public resetSteering(): void {
    this.leftHeld = false;
    this.rightHeld = false;
    this.pointerDown = false;
    this.activePointerId = null;
    this.pointerSteer = 0;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('touchmove', this.preventTouchDefault);
    this.canvas.removeEventListener('gesturestart', this.preventTouchDefault);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
