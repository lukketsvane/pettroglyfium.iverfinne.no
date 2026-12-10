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

export function adjustSoundSeparation(value: number, deltaNormY: number): number {
  return Math.max(0, Math.min(1, value + deltaNormY * 2.6));
}

export interface ThreeFingerHorizontalState {
  lineagePan: number;
  reactivityScale: number;
  stereoWidth: number;
}

export interface ThreeFingerVerticalState {
  carvingScale: number;
  sonicTilt: number;
  masterVolume: number;
}

/**
 * Maps a continuous 3-finger horizontal pan increment (`deltaNormX`, fraction of stage width)
 * to simultaneous sculptural archive-lineage morphing, visual reactivity gain, and M/S stereo width.
 */
export function adjustThreeFingerHorizontal(
  state: ThreeFingerHorizontalState,
  deltaNormX: number
): ThreeFingerHorizontalState {
  if (!Number.isFinite(deltaNormX) || deltaNormX === 0) return state;
  const lineagePan = Math.max(-16, Math.min(16, state.lineagePan + deltaNormX * 14));
  const reactivityScale = Math.max(0.45, Math.min(2.4, state.reactivityScale + deltaNormX * 1.9));
  const stereoWidth = Math.max(60, Math.min(165, state.stereoWidth + deltaNormX * 95));
  return { lineagePan, reactivityScale, stereoWidth };
}

/**
 * Maps a continuous 3-finger vertical pan increment (`deltaNormY`, positive = drag up)
 * to simultaneous sculptural carving calibre/relief, harmonic tilt warmth, and master volume.
 */
export function adjustThreeFingerVertical(
  state: ThreeFingerVerticalState,
  deltaNormY: number
): ThreeFingerVerticalState {
  if (!Number.isFinite(deltaNormY) || deltaNormY === 0) return state;
  const carvingScale = Math.max(0.68, Math.min(1.38, state.carvingScale + deltaNormY * 0.92));
  const sonicTilt = Math.max(-1, Math.min(1, state.sonicTilt + deltaNormY * 2.1));
  const masterVolume = Math.max(0.18, Math.min(1, state.masterVolume + deltaNormY * 1.15));
  return { carvingScale, sonicTilt, masterVolume };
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
 *  - 2-finger tap -> re-seed glyphs & reset sculptural axes
 *  - 2-finger long press -> toggle silent canvas+audio capture
 *  - 3-finger horizontal pan -> continuous archive carving lineage morph + M/S stereo width + reactivity
 *  - 3-finger vertical pan -> continuous carving calibre/relief + harmonic warmth tilt + master volume
 *  - 3-finger tap -> toggle ON/OFF auto-composite / programme choreography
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
  private accum3Dx = 0;
  private accum3Dy = 0;
  private prevTouches = new Map<number, { x: number; y: number }>();
  private multiMode: 'none' | 'pan-h' | 'pan-v' | 'pan-xy' = 'none';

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

  private snapshotTouchMap(touches: TouchPointSample[]): void {
    this.prevTouches.clear();
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      this.prevTouches.set(t.id, { x: t.x, y: t.y });
    }
  }

  private computeMatchedStepDelta(touches: TouchPointSample[], fallbackMid: { x: number; y: number }): {
    stepDx: number;
    stepDy: number;
  } {
    let sumDx = 0;
    let sumDy = 0;
    let matched = 0;
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      const prev = this.prevTouches.get(t.id);
      if (prev) {
        sumDx += t.x - prev.x;
        sumDy += t.y - prev.y;
        matched++;
      }
    }
    this.snapshotTouchMap(touches);
    if (matched > 0) {
      return { stepDx: sumDx / matched, stepDy: sumDy / matched };
    }
    return {
      stepDx: fallbackMid.x - this.prevMidX,
      stepDy: fallbackMid.y - this.prevMidY,
    };
  }

  public handleTouchStart(touches: TouchPointSample[], nowMs = performance.now()): void {
    this.callbacks.onAudioUnlock?.();
    const count = touches.length;
    if (count === 0) return;

    const prevPeak = this.maxTouchCount;
    if (count >= 3 && prevPeak === 2 && this.multiMode === 'pan-h') {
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
      this.snapshotTouchMap(touches);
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
      this.snapshotTouchMap(touches);

      this.longPressTimer = window.setTimeout(() => {
        if (!this.moved && this.maxTouchCount === 2) {
          this.longPressFired = true;
          this.callbacks.onAction({ type: 'toggle-record' });
        }
      }, IOS_GESTURE_THRESHOLDS.longPressMs);
    } else if (count >= 3) {
      this.clearPendingSingleTap();
      this.clearLongPress();
      const mid = computeCentroid(touches);
      if (prevPeak < 3) {
        // Fresh escalation to 3-finger control surface
        this.startTimeMs = nowMs;
        this.moved = false;
        this.oneFingerScrub = false;
        this.longPressFired = false;
        this.multiMode = 'none';
        this.accum3Dx = 0;
        this.accum3Dy = 0;
        this.startX = mid.x;
        this.startY = mid.y;
      }
      this.lastX = mid.x;
      this.lastY = mid.y;
      this.prevMidX = mid.x;
      this.prevMidY = mid.y;
      this.snapshotTouchMap(touches);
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
      this.snapshotTouchMap(touches);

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
      this.snapshotTouchMap(touches);
      return;
    }

    // 3-finger horizontal & vertical pan controls (remains smooth even if 1 of 3 fingers grazes off screen edge)
    if (count >= 3 || (this.maxTouchCount >= 3 && count >= 2)) {
      const mid = computeCentroid(touches);
      const { stepDx, stepDy } = this.computeMatchedStepDelta(touches, mid);
      this.accum3Dx += stepDx;
      this.accum3Dy += stepDy;
      const wasUnlocked = this.multiMode === 'none';

      if (this.multiMode === 'none') {
        const absTotalX = Math.abs(this.accum3Dx);
        const absTotalY = Math.abs(this.accum3Dy);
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
          Math.hypot(this.accum3Dx, this.accum3Dy) >= IOS_GESTURE_THRESHOLDS.multiPanStartPx * 1.45
        ) {
          // Deliberate ~45-degree 3-finger diagonal drag drives both horizontal & vertical controls smoothly
          this.multiMode = 'pan-xy';
        }
      }

      if (this.multiMode === 'pan-h' || this.multiMode === 'pan-xy') {
        this.moved = true;
        const rawDx = wasUnlocked ? this.accum3Dx : stepDx;
        const deltaNormX = rawDx / width;
        if (deltaNormX !== 0) {
          this.callbacks.onAction({ type: 'pan3-horizontal', deltaNormX });
        }
      }

      if (this.multiMode === 'pan-v' || this.multiMode === 'pan-xy') {
        this.moved = true;
        // Dragging up gives positive deltaNormY -> bolder carving relief + warmer harmonic bloom & gain
        const rawDy = wasUnlocked ? this.accum3Dy : stepDy;
        const deltaNormY = -rawDy / height;
        if (deltaNormY !== 0) {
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
      // Keep prevTouches intact so remaining fingers match by touch.id on the next move frame with zero centroid jump
      return;
    }

    this.clearLongPress();
    this.prevTouches.clear();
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
    this.accum3Dx = 0;
    this.accum3Dy = 0;
    this.multiMode = 'none';

    if (wasLongPress) return;

    if (peakFingers >= 3) {
      if (!wasMoved && durationMs <= IOS_GESTURE_THRESHOLDS.tapMaxDurationMs + 220) {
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
    this.prevTouches.clear();
  }
}
