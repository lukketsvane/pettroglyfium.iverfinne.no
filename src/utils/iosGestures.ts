export type IosGestureAction =
  | { type: 'upload-playlist' }
  | { type: 'toggle-play' }
  | { type: 'seek-delta'; deltaSec: number }
  | { type: 'toggle-auto-scene' }
  | { type: 'next-track' }
  | { type: 'prev-track' }
  | { type: 'next-composition' }
  | { type: 'prev-composition' }
  | { type: 'scrub-composition'; deltaViews: number }
  | { type: 'reseed-glyphs' }
  | { type: 'toggle-record' }
  | { type: 'pan2-horizontal'; deltaNormX: number }
  | { type: 'pan2-horizontal-end' }
  | { type: 'pan2-vertical'; deltaNormY: number }
  | { type: 'pan3-horizontal'; deltaNormX: number }
  | { type: 'pan3-vertical'; deltaNormY: number };

export interface TouchPointSample {
  id: number;
  x: number;
  y: number;
}

export interface RectBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const IOS_GESTURE_THRESHOLDS = {
  swipeMinPx: 44,
  swipeDirectionRatio: 1.35,
  tapMaxMovePx: 16,
  tapMaxDurationMs: 320,
  doubleTapWindowMs: 260,
  doubleTapMaxDistPx: 42,
  longPressMs: 700,
  pinchMinDeltaRatio: 0.048,
  multiPanStartPx: 10,
  panAxisRatio: 1.1,
  bottomCornerYStart: 0.8,
  bottomCornerXMargin: 0.24,
} as const;

export function adjustSoundSeparation(value:number,deltaNormY:number):number {
  return Math.max(0,Math.min(1,value+deltaNormY*2.6));
}

export function isBottomCornerPoint(
  clientX: number,
  clientY: number,
  rect: RectBounds
): boolean {
  const nx = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  const ny = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
  return (
    ny >= IOS_GESTURE_THRESHOLDS.bottomCornerYStart &&
    (nx <= IOS_GESTURE_THRESHOLDS.bottomCornerXMargin ||
      nx >= 1 - IOS_GESTURE_THRESHOLDS.bottomCornerXMargin)
  );
}

/**
 * Classifies a completed 1-finger swipe gesture into track or visual-composition navigation.
 */
export function classifyOneFingerSwipe(
  dx: number,
  dy: number
): IosGestureAction | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (
    absY >= IOS_GESTURE_THRESHOLDS.swipeMinPx &&
    absY >= absX * IOS_GESTURE_THRESHOLDS.swipeDirectionRatio
  ) {
    return dy < 0 ? { type: 'next-composition' } : { type: 'prev-composition' };
  }
  return null;
}

/**
 * Classifies a 1-finger double-tap by horizontal screen zone:
 * left 30% -> seek -15s, right 30% -> seek +15s, center 40% -> toggle auto-choreography lock.
 */
export function classifyDoubleTapZone(
  clientX: number,
  rect: RectBounds
): IosGestureAction {
  const nx = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  if (nx < 0.3) return { type: 'seek-delta', deltaSec: -15 };
  if (nx > 0.7) return { type: 'seek-delta', deltaSec: 15 };
  return { type: 'toggle-auto-scene' };
}

function computeCentroid(touches: TouchPointSample[]): { x: number; y: number } {
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < touches.length; i++) {
    sx += touches[i].x;
    sy += touches[i].y;
  }
  const n = Math.max(1, touches.length);
  return { x: sx / n, y: sy / n };
}

export interface MultiTouchGestureCallbacks {
  onAction: (action: IosGestureAction) => void;
  /** Invoked synchronously inside touchstart/touchend so iOS Safari unlocks Web Audio */
  onAudioUnlock?: () => void;
  getRect: () => RectBounds;
}

/**
 * Zero-UI iOS / iPhone multi-touch gesture recognizer attached directly to the full-bleed stage:
 *  - Bottom-left/right tap -> upload & replace multi-file looping playlist
 *  - 1-finger tap -> play/pause
 *  - 1-finger double-tap left/right -> seek -15s / +15s; center -> lock/unlock auto choreography
 *  - 1-finger vertical drag -> continuous morphological continuum scrub across all gradual view steps
 *  - 2-finger horizontal pan -> continuous real-time audio timeline scrub
 *  - 2-finger vertical pan -> continuous separation of sonic structures
 *  - 2-finger tap -> re-seed glyphs & reset scale/reactivity
 *  - 2-finger long press -> toggle silent canvas+audio capture
 *  - 3-finger horizontal pan -> continuous rhythm & instrument visual reactivity gain
 *  - 3-finger vertical pan -> continuous master audio volume
 *  - 3-finger tap -> toggle auto-choreography lock
 */
export class IosStageGestureController {
  private readonly callbacks: MultiTouchGestureCallbacks;
  private maxTouchCount = 0;
  private startTimeMs = 0;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private moved = false;
  private oneFingerScrub = false;
  private longPressFired = false;
  private longPressTimer: number | null = null;

  // Multi-finger pan state (pinch-zoom disabled; stage auto-fills viewport)
  private prevMidX = 0;
  private prevMidY = 0;
  private startDist = 0;
  private multiMode: 'none' | 'pan-h' | 'pan-v' = 'none';

  // Double-tap disambiguation
  private pendingSingleTapTimer: number | null = null;
  private lastTapTimeMs = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  // Guard against synthetic mouse clicks immediately after touch gestures
  public lastTouchEndMs = 0;

  constructor(callbacks: MultiTouchGestureCallbacks) {
    this.callbacks = callbacks;
  }

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private clearPendingSingleTap(): void {
    if (this.pendingSingleTapTimer !== null) {
      window.clearTimeout(this.pendingSingleTapTimer);
      this.pendingSingleTapTimer = null;
    }
  }

  public handleTouchStart(touches: TouchPointSample[], nowMs = performance.now()): void {
    this.callbacks.onAudioUnlock?.();
    const count = touches.length;
    if (count === 0) return;

    if (count >= 3 && this.maxTouchCount === 2 && this.multiMode === 'pan-h') {
      this.callbacks.onAction({ type: 'pan2-horizontal-end' });
    }
    if (count > this.maxTouchCount) {
      this.maxTouchCount = count;
    }

    if (count === 1 && this.maxTouchCount === 1) {
      this.startTimeMs = nowMs;
      this.startX = touches[0].x;
      this.startY = touches[0].y;
      this.lastX = touches[0].x;
      this.lastY = touches[0].y;
      this.moved = false;
      this.oneFingerScrub = false;
      this.longPressFired = false;
      this.multiMode = 'none';
      this.clearLongPress();
    } else if (count === 2 && this.maxTouchCount <= 2) {
      this.clearPendingSingleTap();
      this.clearLongPress();
      this.startTimeMs = nowMs;
      this.moved = false;
      this.oneFingerScrub = false;
      this.longPressFired = false;
      this.multiMode = 'none';
      const mid = computeCentroid(touches);
      this.prevMidX = mid.x;
      this.prevMidY = mid.y;
      this.startX = mid.x;
      this.startY = mid.y;
      this.startDist = Math.hypot(
        touches[1].x - touches[0].x,
        touches[1].y - touches[0].y
      );

      this.longPressTimer = window.setTimeout(() => {
        if (!this.moved && this.maxTouchCount === 2) {
          this.longPressFired = true;
          this.callbacks.onAction({ type: 'toggle-record' });
        }
      }, IOS_GESTURE_THRESHOLDS.longPressMs);
    } else if (count >= 3) {
      this.clearPendingSingleTap();
      this.clearLongPress();
      this.startTimeMs = nowMs;
      this.moved = false;
      this.oneFingerScrub = false;
      this.longPressFired = false;
      this.multiMode = 'none';
      const mid = computeCentroid(touches);
      this.prevMidX = mid.x;
      this.prevMidY = mid.y;
      this.startX = mid.x;
      this.startY = mid.y;
    }
  }

  public handleTouchMove(touches: TouchPointSample[]): void {
    const count = touches.length;
    if (count === 0) return;

    const rect = this.callbacks.getRect();
    const width = Math.max(240, rect.width);
    const height = Math.max(240, rect.height);

    if (count === 1 && this.maxTouchCount === 1) {
      const nextX = touches[0].x;
      const nextY = touches[0].y;
      const stepDy = nextY - this.lastY;
      const totalDx = nextX - this.startX;
      const totalDy = nextY - this.startY;
      const wasUnlocked = !this.oneFingerScrub;

      this.lastX = nextX;
      this.lastY = nextY;

      if (!this.oneFingerScrub) {
        if (
          Math.abs(totalDy) > IOS_GESTURE_THRESHOLDS.tapMaxMovePx &&
          Math.abs(totalDy) >= Math.abs(totalDx) * IOS_GESTURE_THRESHOLDS.swipeDirectionRatio
        ) {
          this.oneFingerScrub = true;
          this.moved = true;
          this.clearPendingSingleTap();
          this.clearLongPress();
        } else if (Math.hypot(totalDx, totalDy) > IOS_GESTURE_THRESHOLDS.tapMaxMovePx) {
          this.moved = true;
          this.clearLongPress();
        }
      }

      if (this.oneFingerScrub) {
        // Dragging up (negative dy) advances smoothly forward through morphological steps
        const effectiveDy = wasUnlocked ? totalDy : stepDy;
        const deltaViews = -effectiveDy / (height * 0.42);
        if (deltaViews !== 0) {
          this.callbacks.onAction({ type: 'scrub-composition', deltaViews });
        }
      }
      return;
    }

    if (count === 2 && this.maxTouchCount === 2) {
      const dist = Math.hypot(touches[1].x - touches[0].x, touches[1].y - touches[0].y);
      const mid = computeCentroid(touches);
      const totalDx = mid.x - this.startX;
      const totalDy = mid.y - this.startY;
      const stepDx = mid.x - this.prevMidX;
      const stepDy = mid.y - this.prevMidY;
      const wasUnlocked = this.multiMode === 'none';

      if (this.multiMode === 'none') {
        const absTotalX = Math.abs(totalDx);
        const absTotalY = Math.abs(totalDy);
        if (
          absTotalX >= IOS_GESTURE_THRESHOLDS.multiPanStartPx &&
          absTotalX >= absTotalY * IOS_GESTURE_THRESHOLDS.panAxisRatio
        ) {
          this.multiMode = 'pan-h';
        } else if (
          absTotalY >= IOS_GESTURE_THRESHOLDS.multiPanStartPx &&
          absTotalY >= absTotalX * IOS_GESTURE_THRESHOLDS.panAxisRatio
        ) {
          this.multiMode = 'pan-v';
        } else if (
          (dist > 0 && Math.hypot(stepDx, stepDy) > IOS_GESTURE_THRESHOLDS.tapMaxMovePx) ||
          Math.abs(dist - this.startDist) > IOS_GESTURE_THRESHOLDS.tapMaxMovePx
        ) {
          this.moved = true;
          this.clearLongPress();
        }
      }

      if (this.multiMode === 'pan-h') {
        this.moved = true;
        this.clearLongPress();
        const deltaNormX = (wasUnlocked ? totalDx : stepDx) / width;
        if (deltaNormX !== 0) {
          this.callbacks.onAction({ type: 'pan2-horizontal', deltaNormX });
        }
      } else if (this.multiMode === 'pan-v') {
        this.moved = true;
        this.clearLongPress();
        // Dragging up separates the sonic structures
        const deltaNormY = -(wasUnlocked ? totalDy : stepDy) / height;
        if (deltaNormY !== 0) {
          this.callbacks.onAction({ type: 'pan2-vertical', deltaNormY });
        }
      }

      this.prevMidX = mid.x;
      this.prevMidY = mid.y;
      return;
    }

    if (count >= 3) {
      const mid = computeCentroid(touches);
      const totalDx = mid.x - this.startX;
      const totalDy = mid.y - this.startY;
      const stepDx = mid.x - this.prevMidX;
      const stepDy = mid.y - this.prevMidY;

      if (this.multiMode === 'none') {
        const absTotalX = Math.abs(totalDx);
        const absTotalY = Math.abs(totalDy);
        if (
          absTotalX >= IOS_GESTURE_THRESHOLDS.multiPanStartPx &&
          absTotalX >= absTotalY * IOS_GESTURE_THRESHOLDS.panAxisRatio
        ) {
          this.multiMode = 'pan-h';
        } else if (
          absTotalY >= IOS_GESTURE_THRESHOLDS.multiPanStartPx &&
          absTotalY >= absTotalX * IOS_GESTURE_THRESHOLDS.panAxisRatio
        ) {
          this.multiMode = 'pan-v';
        }
      }

      if (this.multiMode === 'pan-h') {
        this.moved = true;
        const deltaNormX = stepDx / width;
        if (Math.abs(deltaNormX) > 0.001) {
          this.callbacks.onAction({ type: 'pan3-horizontal', deltaNormX });
        }
      } else if (this.multiMode === 'pan-v') {
        this.moved = true;
        // Dragging up gives positive deltaNormY -> louder master volume
        const deltaNormY = -stepDy / height;
        if (Math.abs(deltaNormY) > 0.001) {
          this.callbacks.onAction({ type: 'pan3-vertical', deltaNormY });
        }
      }

      this.prevMidX = mid.x;
      this.prevMidY = mid.y;
    }
  }

  public handleTouchEnd(remainingCount: number, nowMs = performance.now()): void {
    this.callbacks.onAudioUnlock?.();
    this.lastTouchEndMs = nowMs;

    if (this.maxTouchCount === 2 && this.multiMode === 'pan-h' && remainingCount < 2) {
      this.callbacks.onAction({ type: 'pan2-horizontal-end' });
      this.multiMode = 'none';
    }
    if (remainingCount > 0) {
      return;
    }

    this.clearLongPress();
    const durationMs = nowMs - this.startTimeMs;
    const peakFingers = this.maxTouchCount;
    const wasLongPress = this.longPressFired;
    const wasMoved = this.moved;
    const wasScrubbed = this.oneFingerScrub;
    const dx = this.lastX - this.startX;
    const dy = this.lastY - this.startY;
    const endX = this.lastX;
    const endY = this.lastY;

    // Reset finger tracking immediately
    this.maxTouchCount = 0;
    this.moved = false;
    this.oneFingerScrub = false;
    this.longPressFired = false;
    this.multiMode = 'none';

    if (wasLongPress) return;

    if (peakFingers >= 3) {
      if (!wasMoved && durationMs <= IOS_GESTURE_THRESHOLDS.tapMaxDurationMs + 100) {
        this.callbacks.onAction({ type: 'toggle-auto-scene' });
      }
      return;
    }

    if (peakFingers === 2) {
      if (!wasMoved && durationMs <= IOS_GESTURE_THRESHOLDS.tapMaxDurationMs) {
        this.callbacks.onAction({ type: 'reseed-glyphs' });
      }
      return;
    }

    // 1-finger gestures
    if (peakFingers === 1) {
      if (wasMoved) {
        if (!wasScrubbed) {
          const swipe = classifyOneFingerSwipe(dx, dy);
          if (swipe) {
            this.clearPendingSingleTap();
            this.lastTapTimeMs = 0;
            this.callbacks.onAction(swipe);
          }
        }
        return;
      }

      if (durationMs <= IOS_GESTURE_THRESHOLDS.tapMaxDurationMs) {
        const rect = this.callbacks.getRect();

        // Bottom-left / bottom-right corner tap opens audio upload picker immediately
        if (isBottomCornerPoint(endX, endY, rect)) {
          this.clearPendingSingleTap();
          this.lastTapTimeMs = 0;
          this.callbacks.onAction({ type: 'upload-playlist' });
          return;
        }

        // Check for double-tap
        const sinceLastTap = nowMs - this.lastTapTimeMs;
        const distFromLast = Math.hypot(endX - this.lastTapX, endY - this.lastTapY);
        if (
          sinceLastTap > 0 &&
          sinceLastTap <= IOS_GESTURE_THRESHOLDS.doubleTapWindowMs &&
          distFromLast <= IOS_GESTURE_THRESHOLDS.doubleTapMaxDistPx
        ) {
          this.clearPendingSingleTap();
          this.lastTapTimeMs = 0;
          this.callbacks.onAction(classifyDoubleTapZone(endX, rect));
          return;
        }

        // Queue single-tap play/pause (cancels cleanly if second tap arrives inside 260ms)
        this.lastTapTimeMs = nowMs;
        this.lastTapX = endX;
        this.lastTapY = endY;
        this.clearPendingSingleTap();
        this.pendingSingleTapTimer = window.setTimeout(() => {
          this.pendingSingleTapTimer = null;
          this.callbacks.onAction({ type: 'toggle-play' });
        }, IOS_GESTURE_THRESHOLDS.doubleTapWindowMs);
      }
    }
  }

  public dispose(): void {
    this.clearLongPress();
    this.clearPendingSingleTap();
  }
}
