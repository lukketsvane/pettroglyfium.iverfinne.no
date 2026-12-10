import { clamp } from '../audio/dspMath';
import type { ArchivePlacement } from './archiveViewMorph';
import type { FrameFit } from './confluenceViews';
import type { PetroglyphSceneComposition } from '../types/mastering';

export interface StabilizedPose {
  x: number;
  y: number;
  size: number;
  rot: number;
}

export interface StabilizerMemory {
  scope: string;
  poses: Map<number, StabilizedPose>;
}

export function createStabilizerMemory(): StabilizerMemory {
  return { scope: '', poses: new Map() };
}

function wrapAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Pure, zero-deadband critically smoothed motion stabilizer.
 *
 * Eliminates:
 * 1. Deadband freeze-then-jump judder (continuous exponential damping all the way to sub-pixel rest).
 * 2. Key-shift teleporting when conditional layers enter/exit (spatial-nearest matching fallback when
 *    a key is missing or jumps farther than `snapDist`).
 */
export function stabilizeStagePlacements(
  memory: StabilizerMemory,
  forms: readonly ArchivePlacement[],
  dt: number,
  w: number,
  h: number,
  scope: string,
  playing: boolean
): ArchivePlacement[] {
  if (forms.length === 0) {
    memory.scope = scope;
    memory.poses.clear();
    return [];
  }

  if (memory.scope !== scope || !playing || memory.poses.size === 0) {
    memory.scope = scope;
    memory.poses.clear();
    for (let i = 0; i < forms.length; i++) {
      const n = forms[i];
      memory.poses.set(n.key, { x: n.x, y: n.y, size: n.size, rot: n.rot });
    }
    return forms as ArchivePlacement[];
  }

  const safeDt = clamp(dt, 0.004, 0.08);
  const minDim = Math.max(1, Math.min(w, h));
  const snapDist = minDim * 0.22;
  const spatialMatchRadius = minDim * 0.14;
  // Smooth continuous exponential damping with ZERO deadband
  const posAlpha = 1 - Math.exp(-safeDt * 10.5);
  const sizeAlpha = 1 - Math.exp(-safeDt * 9.5);
  const rotAlpha = 1 - Math.exp(-safeDt * 10.0);

  const prevEntries: Array<{ key: number; pose: StabilizedPose; used: boolean }> = [];
  memory.poses.forEach((pose, key) => {
    prevEntries.push({ key, pose, used: false });
  });
  const prevByKey = new Map<number, { key: number; pose: StabilizedPose; used: boolean }>();
  for (let i = 0; i < prevEntries.length; i++) {
    prevByKey.set(prevEntries[i].key, prevEntries[i]);
  }

  // First pass: claim exact-key matches that stayed within snapDist
  const matchedPrev: Array<StabilizedPose | null> = new Array(forms.length).fill(null);
  for (let i = 0; i < forms.length; i++) {
    const n = forms[i];
    const entry = prevByKey.get(n.key);
    if (entry && !entry.used) {
      const dist = Math.hypot(n.x - entry.pose.x, n.y - entry.pose.y);
      if (dist < snapDist) {
        entry.used = true;
        matchedPrev[i] = entry.pose;
      }
    }
  }

  // Second pass: for unmatched slots (e.g., emission-key shift), find nearest unused previous spatial slot
  for (let i = 0; i < forms.length; i++) {
    if (matchedPrev[i]) continue;
    const n = forms[i];
    let bestIdx = -1;
    let bestDist = spatialMatchRadius;
    for (let j = 0; j < prevEntries.length; j++) {
      const cand = prevEntries[j];
      if (cand.used) continue;
      const d = Math.hypot(n.x - cand.pose.x, n.y - cand.pose.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) {
      prevEntries[bestIdx].used = true;
      matchedPrev[i] = prevEntries[bestIdx].pose;
    }
  }

  const nextPoses = new Map<number, StabilizedPose>();
  const out = new Array<ArchivePlacement>(forms.length);

  for (let i = 0; i < forms.length; i++) {
    const n = forms[i];
    const prev = matchedPrev[i];
    if (!prev) {
      nextPoses.set(n.key, { x: n.x, y: n.y, size: n.size, rot: n.rot });
      out[i] = n;
      continue;
    }

    const dx = n.x - prev.x;
    const dy = n.y - prev.y;
    const dist = Math.hypot(dx, dy);
    const x = dist < 0.015 ? n.x : prev.x + dx * posAlpha;
    const y = dist < 0.015 ? n.y : prev.y + dy * posAlpha;

    const dSize = n.size - prev.size;
    const size = Math.abs(dSize) < 0.015 ? n.size : prev.size + dSize * sizeAlpha;

    const dRot = wrapAngleDelta(n.rot - prev.rot);
    const rot = Math.abs(dRot) < 0.0004 ? n.rot : prev.rot + dRot * rotAlpha;

    nextPoses.set(n.key, { x, y, size, rot });
    out[i] = { ...n, x, y, size, rot };
  }

  memory.poses = nextPoses;
  return out;
}

export interface SmoothFrameState extends FrameFit {
  comp: string;
  fw: number;
  fh: number;
}

/**
 * Pure, zero-deadband camera frame smoother.
 * Smoothly converges toward `rawTarget` with continuous exponential damping so framing never freezes and lurches.
 */
export function smoothFrameFit(
  prev: SmoothFrameState | undefined,
  rawTarget: FrameFit,
  dt: number,
  comp: string,
  fw: number,
  fh: number
): SmoothFrameState {
  const sameViewport = Boolean(prev && prev.fw === fw && prev.fh === fh && prev.comp === comp);
  if (!sameViewport || !prev) {
    return { s: rawTarget.s, cx: rawTarget.cx, cy: rawTarget.cy, comp, fw, fh };
  }
  const safeDt = clamp(dt, 0.004, 0.08);
  const k = 1 - Math.exp(-safeDt / 1.8);
  return {
    s: prev.s + (rawTarget.s - prev.s) * k,
    cx: prev.cx + (rawTarget.cx - prev.cx) * k,
    cy: prev.cy + (rawTarget.cy - prev.cy) * k,
    comp,
    fw,
    fh,
  };
}

export interface SmoothSceneTransitionState {
  fromView: PetroglyphSceneComposition;
  toView: PetroglyphSceneComposition | null;
  /** Smoothstep-eased 0..1 blend progress */
  blend: number;
}

/**
 * Smooth, continuous time-eased scene transition tracker.
 * Replaces choppy 4-step beat-quantized jumps with a silky smoothstep glide across `durationSec`
 * whenever auto-programme swaps to a new composition.
 */
export class SmoothSceneTransitionTracker {
  private current: PetroglyphSceneComposition | null = null;
  private target: PetroglyphSceneComposition | null = null;
  private elapsedSec = 0;
  private durationSec = 1.35;

  public reset(view: PetroglyphSceneComposition): void {
    this.current = view;
    this.target = null;
    this.elapsedSec = 0;
  }

  public update(
    desired: PetroglyphSceneComposition,
    dt: number,
    playing: boolean,
    hardCut = false,
    durationSec = 1.35
  ): SmoothSceneTransitionState {
    if (!this.current || hardCut) {
      this.current = desired;
      this.target = null;
      this.elapsedSec = 0;
      return { fromView: desired, toView: null, blend: 0 };
    }

    if (desired !== this.current && desired !== this.target) {
      // If we were already past halfway into a previous transition, promote it cleanly before gliding onward
      if (this.target && this.elapsedSec >= this.durationSec * 0.5) {
        this.current = this.target;
      }
      this.target = desired;
      this.elapsedSec = 0;
      this.durationSec = Math.max(0.4, durationSec);
    }

    if (!this.target) {
      return { fromView: this.current, toView: null, blend: 0 };
    }

    if (playing) {
      this.elapsedSec += clamp(dt, 0.004, 0.08);
    }

    const u = clamp(this.elapsedSec / this.durationSec, 0, 1);
    if (u >= 1) {
      this.current = this.target;
      this.target = null;
      this.elapsedSec = 0;
      return { fromView: this.current, toView: null, blend: 0 };
    }

    // Quintic smootherstep for imperceptible start & landing acceleration (zero start/stop jerk)
    const blend = u * u * u * (u * (u * 6 - 15) + 10);
    return {
      fromView: this.current,
      toView: this.target,
      blend,
    };
  }
}
