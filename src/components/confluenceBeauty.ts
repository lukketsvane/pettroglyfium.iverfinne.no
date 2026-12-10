import type {
  ArchiveEdgeOverlay,
  ArchiveNodeBadge,
  ArchivePlacement,
  ArchiveSceneOverlay,
} from './archiveViewMorph';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Generates museum-grade astronomical, botanical, and cartographic hairline overlays
 * for Confluence's signature views. Edges reference placement `key`s and are automatically
 * trimmed outside each carving's stone boundary by `projectSceneOverlays`.
 */
export function buildConfluenceViewOverlay(
  viewId: string,
  forms: readonly ArchivePlacement[],
  w: number,
  h: number,
  beat = 0,
  sincePulse = 1
): ArchiveSceneOverlay {
  if (forms.length < 2 || w <= 0 || h <= 0) {
    return { edges: [], badges: [] };
  }

  const minDim = Math.min(w, h);
  const pulse = Math.exp(-Math.max(0, sincePulse) / 0.22);
  const edges: ArchiveEdgeOverlay[] = [];
  const badges: ArchiveNodeBadge[] = [];

  if (viewId === 'view_globe') {
    // Astrolabe celestial sphere: link front-hemisphere carvings into a crisp geodesic constellation
    const front = forms.filter((f) => f.shade >= 150 && f.size > 4);
    const minDist = minDim * 0.165;
    const maxDist = minDim * 0.45;
    const seen = new Set<string>();

    for (let i = 0; i < front.length; i++) {
      const a = front[i];
      const minClearDist = Math.max(minDist, (a.size + minDim * 0.08) * 0.58);
      let best1: { node: ArchivePlacement; d: number } | null = null;
      let best2: { node: ArchivePlacement; d: number } | null = null;

      for (let j = 0; j < front.length; j++) {
        if (i === j) continue;
        const b = front[j];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const pairNeed = (a.size + b.size) * 0.54 + 22;
        if (d > maxDist || d < Math.max(minClearDist, pairNeed)) continue;
        if (!best1 || d < best1.d) {
          best2 = best1;
          best1 = { node: b, d };
        } else if (!best2 || d < best2.d) {
          best2 = { node: b, d };
        }
      }

      const candidates = [best1, best2];
      for (let c = 0; c < candidates.length; c++) {
        const hit = candidates[c];
        if (!hit) continue;
        const lo = Math.min(a.key, hit.node.key);
        const hi = Math.max(a.key, hit.node.key);
        const id = `${lo}:${hi}`;
        if (seen.has(id)) continue;
        seen.add(id);

        const depthFactor = clamp(((a.shade + hit.node.shade) * 0.5 - 145) / 105, 0.25, 1);
        const isPrimary = c === 0 && depthFactor > 0.55;
        const deg = Math.round((hit.d / Math.max(1, minDim * 0.42)) * 57.3);
        edges.push({
          fromKey: a.key,
          toKey: hit.node.key,
          rgb: isPrimary ? '238,244,252' : '188,204,226',
          alpha: clamp((isPrimary ? 0.4 : 0.25) * depthFactor + pulse * 0.08, 0.14, 0.5),
          width: isPrimary ? 1.05 : 0.85,
          dashed: !isPrimary,
          ...(isPrimary && edges.length % 3 === 0 && deg >= 14 && deg <= 89
            ? { label: `${deg}°` }
            : {}),
        });
      }
    }
    return { edges, badges };
  }

  if (viewId === 'view_helix') {
    // Double-helix stereo rungs + strand backbone threads
    const byKey = new Map<number, ArchivePlacement>();
    let minPair = Infinity;
    let maxPair = -Infinity;
    for (const f of forms) {
      byKey.set(f.key, f);
      const pIdx = Math.floor(f.key / 2);
      if (pIdx < minPair) minPair = pIdx;
      if (pIdx > maxPair) maxPair = pIdx;
    }

    if (Number.isFinite(minPair) && Number.isFinite(maxPair)) {
      for (let i = minPair; i <= maxPair; i++) {
        const a = byKey.get(i * 2);
        const b = byKey.get(i * 2 + 1);
        if (a && b && Math.min(a.shade, b.shade) >= 105) {
          const vis = clamp((a.shade + b.shade) / 510, 0.2, 1);
          edges.push({
            fromKey: a.key,
            toKey: b.key,
            rgb: '226,234,246',
            alpha: clamp(0.14 + vis * 0.22 + pulse * 0.07, 0.1, 0.44),
            width: 0.9,
            dashed: vis < 0.58,
          });
        }
        for (let s = 0; s < 2; s++) {
          const curr = byKey.get(i * 2 + s);
          const next = byKey.get((i + 1) * 2 + s);
          if (curr && next && Math.min(curr.shade, next.shade) >= 145) {
            edges.push({
              fromKey: curr.key,
              toKey: next.key,
              rgb: s === 0 ? '236,214,192' : '188,214,242',
              alpha: clamp(0.2 + pulse * 0.06, 0.12, 0.36),
              width: 0.85,
            });
          }
        }
      }
    }
    return { edges, badges };
  }

  if (viewId === 'view_atom') {
    // Three tilted orbital trajectories + radial nucleus sightings
    const orbitalColors = ['236,212,186', '192,224,246', '218,204,238'] as const;
    for (let o = 0; o < 3; o++) {
      const rgb = orbitalColors[o];
      for (let j = 0; j < 6; j++) {
        const k1 = 1 + o * 10 + j;
        const k2 = 1 + o * 10 + ((j + 1) % 6);
        edges.push({
          fromKey: k1,
          toKey: k2,
          rgb,
          alpha: clamp(0.22 + pulse * 0.08, 0.12, 0.38),
          width: 0.85,
          dashed: true,
        });
      }
    }
    for (const f of forms) {
      if (f.key > 0 && f.shade >= 212) {
        edges.push({
          fromKey: 0,
          toKey: f.key,
          rgb: '238,242,248',
          alpha: clamp(0.18 + pulse * 0.1, 0.1, 0.34),
          width: 0.8,
        });
      }
    }
    return { edges, badges };
  }

  if (viewId === 'view_bloom') {
    // Fibonacci phyllotaxis parastichy spirals (5-arm & 8-arm botanical golden spirals)
    const sorted = [...forms].sort((a, b) => a.key - b.key);
    const keys = sorted.map((f) => f.key);
    const keySet = new Set(keys);
    for (const f of sorted) {
      if (f.shade < 85) continue;
      const fade = clamp(f.shade / 255, 0.2, 1);
      if (keySet.has(f.key + 5)) {
        edges.push({
          fromKey: f.key,
          toKey: f.key + 5,
          rgb: '232,236,242',
          alpha: clamp(0.24 * fade + pulse * 0.06, 0.08, 0.36),
          width: 0.85,
        });
      }
      if (keySet.has(f.key + 8)) {
        edges.push({
          fromKey: f.key,
          toKey: f.key + 8,
          rgb: '196,208,224',
          alpha: clamp(0.15 * fade, 0.06, 0.26),
          width: 0.7,
          dashed: true,
        });
      }
    }
    return { edges, badges };
  }

  if (viewId === 'view_pendulum') {
    // Harmonic standing-wave phase thread linking adjacent swinging pendulums
    for (let i = 0; i < forms.length - 1; i++) {
      edges.push({
        fromKey: forms[i].key,
        toKey: forms[i + 1].key,
        rgb: '232,238,246',
        alpha: clamp(0.26 + pulse * 0.09, 0.14, 0.4),
        width: 0.95,
      });
    }
    return { edges, badges };
  }

  if (viewId === 'view_rings') {
    // Inner compass ring chords & cardinal sightings from central emblem
    const ring0 = forms.filter((f) => f.key >= 1 && f.key < 100);
    for (let i = 0; i < ring0.length; i++) {
      const a = ring0[i];
      const b = ring0[(i + 1) % ring0.length];
      edges.push({
        fromKey: a.key,
        toKey: b.key,
        rgb: '226,232,240',
        alpha: clamp(0.22 + pulse * 0.07, 0.12, 0.36),
        width: 0.85,
      });
      if (i % 2 === 0) {
        edges.push({
          fromKey: 0,
          toKey: a.key,
          rgb: '194,206,222',
          alpha: 0.18,
          width: 0.75,
          dashed: true,
        });
      }
    }
    return { edges, badges };
  }

  if (viewId === 'view_carousel' || viewId === 'view_stack') {
    // Lineage sightings connecting receding temporal echoes into the foreground carving
    const sorted = [...forms].sort((a, b) => a.key - b.key);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      const vis = clamp(Math.min(a.shade, b.shade) / 255, 0.15, 1);
      edges.push({
        fromKey: a.key,
        toKey: b.key,
        rgb: '224,230,240',
        alpha: clamp(0.22 * vis + pulse * 0.05, 0.08, 0.34),
        width: 0.85,
        dashed: i < sorted.length - 2,
      });
    }
    return { edges, badges };
  }

  if (viewId === 'view_grid') {
    // Museum specimen grid: subtle survey links along rows & active beat index badge
    const n = forms.length;
    const cols = 3;
    const activeIdx = ((Math.floor(Math.max(0, beat)) % n) + n) % n;
    for (let i = 0; i < n; i++) {
      if (i % cols < cols - 1 && i + 1 < n) {
        edges.push({
          fromKey: forms[i].key,
          toKey: forms[i + 1].key,
          rgb: '216,224,234',
          alpha: 0.16,
          width: 0.75,
          dashed: true,
        });
      }
      if (i + cols < n) {
        edges.push({
          fromKey: forms[i].key,
          toKey: forms[i + cols].key,
          rgb: '216,224,234',
          alpha: 0.14,
          width: 0.75,
          dashed: true,
        });
      }
    }
    const activeForm = forms[activeIdx];
    if (activeForm) {
      badges.push({
        key: activeForm.key,
        text: String(activeIdx + 1).padStart(2, '0'),
      });
    }
    return { edges, badges };
  }

  return { edges: [], badges: [] };
}

export interface ConfluenceHaloInput {
  isDense: boolean;
  echo: number;
  sincePulse: number;
  energy: number;
  subEnergy: number;
  midEnergy: number;
}

/**
 * Computes an audio-breathing silver-halide optical halo strength (0..0.92) for Obsidian Void.
 * Calm and crystalline during quiet intros, blooming physically on real kick & vocal swells.
 */
export function computeConfluenceHaloStrength(input: ConfluenceHaloInput): number {
  const base = input.isDense ? 0.24 : 0.48;
  const attack = Math.exp(-Math.max(0, input.sincePulse) / 0.19);
  const energyScale = clamp(input.energy, 0.45, 1.55);
  const spectralLift = clamp(input.subEnergy * 0.12 + input.midEnergy * 0.1, 0, 0.18);
  const raw = (base + attack * 0.24 * energyScale + spectralLift) * clamp(1 - input.echo, 0.15, 1);
  return Number(clamp(raw, 0, 0.92).toFixed(4));
}

export interface ObsidianMistInput {
  playing: boolean;
  trackTime: number;
  sincePulse: number;
  energy: number;
  lowEnergy: number;
  midEnergy: number;
  blackout: boolean;
}

/**
 * Subtle deep-obsidian projection backlight alpha (0..0.075) keeping outer screen pure #000000
 * while lending 3D carvings cinema-grade spatial depth.
 */
export function computeConfluenceObsidianMistAlpha(input: ObsidianMistInput): number {
  if (input.blackout) return 0;
  if (!input.playing && input.trackTime <= 0.2) return 0.028;
  const attack = Math.exp(-Math.max(0, input.sincePulse) / 0.26);
  const body = clamp(input.lowEnergy * 0.45 + input.midEnergy * 0.55, 0, 1);
  const alpha = (0.018 + body * 0.028 + attack * 0.02) * clamp(input.energy, 0.5, 1.45);
  return Number(clamp(alpha, 0, 0.075).toFixed(4));
}

/**
 * Renders a whisper-thin curatorial diptych hairline & survey ticks along split-screen seams.
 */
export function drawConfluenceSplitSeam(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stacked: boolean,
  mergeProgress: number,
  isLightPaper: boolean,
  alphaScale = 1
): void {
  const fade = clamp((1 - mergeProgress * 1.35) * alphaScale, 0, 1);
  if (fade <= 0.02) return;

  const rgb = isLightPaper ? '34,32,28' : '226,232,240';
  const lineAlpha = (isLightPaper ? 0.22 : 0.24) * fade;
  const tickAlpha = (isLightPaper ? 0.36 : 0.4) * fade;

  ctx.save();
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = `rgba(${rgb}, ${lineAlpha.toFixed(3)})`;
  ctx.beginPath();
  if (stacked) {
    const y = h * 0.5;
    const inset = w * 0.06;
    ctx.moveTo(inset, y);
    ctx.lineTo(w - inset, y);
  } else {
    const x = w * 0.5;
    const inset = h * 0.06;
    ctx.moveTo(x, inset);
    ctx.lineTo(x, h - inset);
  }
  ctx.stroke();

  ctx.strokeStyle = `rgba(${rgb}, ${tickAlpha.toFixed(3)})`;
  ctx.beginPath();
  for (const frac of [0.25, 0.5, 0.75]) {
    const tick = frac === 0.5 ? 5 : 3;
    if (stacked) {
      const tx = w * frac;
      const ty = h * 0.5;
      ctx.moveTo(tx, ty - tick);
      ctx.lineTo(tx, ty + tick);
    } else {
      const tx = w * 0.5;
      const ty = h * frac;
      ctx.moveTo(tx - tick, ty);
      ctx.lineTo(tx + tick, ty);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders an authentic museum copperplate intaglio plate-mark deboss inset around warm Archival Paper.
 */
export function drawArchivalPlateMark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha = 1
): void {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.02 || w < 120 || h < 120) return;

  const pad = Math.round(clamp(Math.min(w, h) * 0.028, 14, 32));
  const rw = w - pad * 2;
  const rh = h - pad * 2;
  if (rw <= 20 || rh <= 20) return;

  ctx.save();
  ctx.lineWidth = 1;
  // Upper-left debossed stone shadow
  ctx.strokeStyle = `rgba(116, 106, 94, ${(0.22 * a).toFixed(3)})`;
  ctx.strokeRect(pad + 0.5, pad + 0.5, rw, rh);

  // Lower-right crisp cotton-rag highlight bevel
  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.78 * a).toFixed(3)})`;
  ctx.strokeRect(pad + 1.5, pad + 1.5, rw, rh);

  // Subtle corner printmaker registration hairlines
  const mark = 7;
  ctx.strokeStyle = `rgba(88, 80, 70, ${(0.28 * a).toFixed(3)})`;
  ctx.beginPath();
  const corners: ReadonlyArray<[number, number, number, number]> = [
    [pad, pad, 1, 1],
    [w - pad, pad, -1, 1],
    [pad, h - pad, 1, -1],
    [w - pad, h - pad, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.moveTo(cx + sx * 4, cy + sy * (4 + mark));
    ctx.lineTo(cx + sx * 4, cy + sy * 4);
    ctx.lineTo(cx + sx * (4 + mark), cy + sy * 4);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Projects a razor-thin expanding acoustic survey wave on major Confluence drops and climaxes.
 */
export function drawConfluenceAcousticWave(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sinceCue: number,
  hitStrength: number,
  sincePulse: number,
  energy: number,
  isLightPaper: boolean
): void {
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rgb = isLightPaper ? '28,26,24' : '232,238,246';

  ctx.save();
  // 1. Major chapter drop shockwave (when cue.hit > 0)
  if (hitStrength > 0 && sinceCue >= 0 && sinceCue < 0.85) {
    const p = sinceCue / 0.85;
    const easeOut = 1 - Math.pow(1 - p, 2.4);
    const radius = minDim * (0.08 + 0.56 * easeOut);
    const alpha = clamp((1 - p) * hitStrength * 1.6, 0, 0.34);
    if (alpha > 0.015) {
      ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 2. High-energy rhythmic pulse ring during peak acts (energy >= 1.28)
  if (energy >= 1.28 && sincePulse >= 0 && sincePulse < 0.44) {
    const p = sincePulse / 0.44;
    const easeOut = 1 - Math.pow(1 - p, 2.1);
    const radius = minDim * (0.14 + 0.34 * easeOut);
    const alpha = clamp((1 - p) * 0.16 * ((energy - 1.15) / 0.35), 0, 0.22);
    if (alpha > 0.012) {
      ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
