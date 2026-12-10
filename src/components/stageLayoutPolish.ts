import { clamp } from '../audio/dspMath';
import type { ArchivePlacement } from './archiveViewMorph';

/** Views that intentionally project infinitely to the viewport edges (starfields, seamless tilings) */
export const EDGE_BLEED_SCENES: ReadonlySet<string> = new Set([
  'view_warp',
  'fractal_spiral',
  'vj_mirror',
  'vj_phase_field',
  'vj_density_interference',
  'vj_traveling_bands',
  'vj_hex_weave',
  'vj_cellular_tiling',
]);

/** Views whose 3D depth projection or layered architecture intentionally overlaps foreground & background motifs */
export const LAYERED_OVERLAP_SCENES: ReadonlySet<string> = new Set([
  ...EDGE_BLEED_SCENES,
  'tunnel_mandala',
  'view_globe',
  'view_stack',
  'view_helix',
  'view_atom',
  'view_carousel',
  'view_cairn',
  'view_wallpaper',
  'view_burst',
  'view_bloom',
  'nn_twin_vortex',
  'nn_sacred_clusters',
  'idea_twin_gyres',
  'idea_butterfly_portal',
  'idea_oculus_ring_dance',
  'idea_solar_wall',
  'idea_quad_tree_tapestry',
  'idea_chevron_pyramid',
  'idea_hourglass_monolith',
  'idea_void_chasm',
  'idea_shadow_zig_zag',
  'idea_twin_migration',
  'idea_ship_medallion',
  'inspo_sanctuary_mural',
  'inspo_hollow_rosette',
  'inspo_geodesic_map',
  'inspo_lineage_spire',
  'inspo_phylogeny_cloud',
  'inspo_solar_river',
]);

export interface StagePolishOptions {
  /** Safe margin fraction on each edge (default 0.032 = 3.2% breathing room) */
  marginFrac?: number;
  /** Minimum legible carving size in CSS pixels before culling dust specks */
  minLegiblePx?: number;
  /** Allow edge-bleeding depth scenes to pass through without shrinking inward */
  allowEdgeBleed?: boolean;
  /** Allow intentional overlapping 3D/dense scenes to skip pairwise repulsion */
  allowOverlap?: boolean;
}

/**
 * Guarantees every carving on stage is legible (no microscopic dust specks) and
 * cleanly contained within the viewport safe frame without slicing motifs across
 * portrait or desktop edges.
 */
export function containPlacementsInViewport(
  list: readonly ArchivePlacement[],
  w: number,
  h: number,
  opts: StagePolishOptions = {}
): ArchivePlacement[] {
  if (list.length === 0 || w <= 0 || h <= 0) return [];

  const minDim = Math.min(w, h);
  const allowEdgeBleed = Boolean(opts.allowEdgeBleed);
  const minLegiblePx = opts.minLegiblePx ?? (allowEdgeBleed ? 4 : Math.max(12, minDim * 0.024));

  // 1. Cull microscopic dust-speck fragments that degrade pure black-and-white clarity
  const filtered: ArchivePlacement[] = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.size)) continue;
    if (p.size < minLegiblePx) continue;
    if ((p.shade ?? 255) <= 0) continue;
    filtered.push({ ...p, shade: 255 });
  }
  if (filtered.length === 0) return [];

  if (allowEdgeBleed) return filtered;

  // 2. Measure true visual bounds of all carvings on stage
  const marginX = Math.max(8, w * (opts.marginFrac ?? 0.032));
  const marginY = Math.max(8, h * (opts.marginFrac ?? 0.032));
  const safeW = Math.max(16, w - marginX * 2);
  const safeH = Math.max(16, h - marginY * 2);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < filtered.length; i++) {
    const p = filtered[i];
    const half = p.size * 0.48;
    if (p.x - half < minX) minX = p.x - half;
    if (p.x + half > maxX) maxX = p.x + half;
    if (p.y - half < minY) minY = p.y - half;
    if (p.y + half > maxY) maxY = p.y + half;
  }

  const exceedsEdge =
    minX < marginX || maxX > w - marginX || minY < marginY || maxY > h - marginY;
  if (!exceedsEdge) return filtered;

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const needScale = Math.min(1, safeW / spanX, safeH / spanY);
  const scale = clamp(needScale, 0.56, 1);

  const boxCx = (minX + maxX) * 0.5;
  const boxCy = (minY + maxY) * 0.5;

  // Compute target center: shift only as much as needed to keep inside [margin, dim - margin]
  const scaledHalfW = spanX * scale * 0.5;
  const scaledHalfH = spanY * scale * 0.5;
  const targetCx =
    scaledHalfW * 2 >= safeW
      ? w * 0.5
      : clamp(boxCx, marginX + scaledHalfW, w - marginX - scaledHalfW);
  const targetCy =
    scaledHalfH * 2 >= safeH
      ? h * 0.5
      : clamp(boxCy, marginY + scaledHalfH, h - marginY - scaledHalfH);

  return filtered.map((p) => {
    const nextSize = p.size * scale;
    const half = nextSize * 0.48;
    const nx = targetCx + (p.x - boxCx) * scale;
    const ny = targetCy + (p.y - boxCy) * scale;
    return {
      ...p,
      x: clamp(nx, marginX + half, Math.max(marginX + half, w - marginX - half)),
      y: clamp(ny, marginY + half, Math.max(marginY + half, h - marginY - half)),
      size: nextSize,
    };
  });
}

/**
 * Deterministic pairwise separation for open/moderate scenes so white petroglyph
 * silhouettes never collide into unreadable white blobs on narrow portrait screens.
 */
export function relaxStageOverlaps(
  list: readonly ArchivePlacement[],
  w: number,
  h: number,
  opts: StagePolishOptions = {}
): ArchivePlacement[] {
  const n = list.length;
  if (n <= 1 || n > 68 || opts.allowOverlap || opts.allowEdgeBleed) {
    return list as ArchivePlacement[];
  }

  const marginX = Math.max(8, w * (opts.marginFrac ?? 0.032));
  const marginY = Math.max(8, h * (opts.marginFrac ?? 0.032));
  const out = list.map((p) => ({ ...p }));
  const dxBuf = new Float32Array(n);
  const dyBuf = new Float32Array(n);

  for (let iter = 0; iter < 4; iter++) {
    dxBuf.fill(0);
    dyBuf.fill(0);
    let moved = false;

    for (let i = 0; i < n; i++) {
      const a = out[i];
      for (let j = i + 1; j < n; j++) {
        const b = out[j];
        const minDist = (a.size + b.size) * 0.46 + 4;
        const dx = b.x - a.x;
        if (Math.abs(dx) >= minDist) continue;
        const dy = b.y - a.y;
        if (Math.abs(dy) >= minDist) continue;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDist) continue;

        moved = true;
        const fallbackAng = ((i * 5 + j * 11) % 16) * ((Math.PI * 2) / 16);
        const ux = dist > 0.05 ? dx / dist : Math.cos(fallbackAng);
        const uy = dist > 0.05 ? dy / dist : Math.sin(fallbackAng);
        const penRatio = clamp((minDist - dist) / Math.max(1, minDist), 0, 1);
        const smoothGain = 0.25 + 0.75 * penRatio;
        const overlap = (minDist - dist) * 0.46 * smoothGain;
        const wi = 1 / Math.max(12, a.size);
        const wj = 1 / Math.max(12, b.size);
        const wSum = wi + wj;

        dxBuf[i] -= ux * overlap * (wi / wSum);
        dyBuf[i] -= uy * overlap * (wi / wSum);
        dxBuf[j] += ux * overlap * (wj / wSum);
        dyBuf[j] += uy * overlap * (wj / wSum);
      }
    }

    if (!moved) break;

    for (let i = 0; i < n; i++) {
      const p = out[i];
      const half = p.size * 0.48;
      p.x = clamp(p.x + dxBuf[i], marginX + half, Math.max(marginX + half, w - marginX - half));
      p.y = clamp(p.y + dyBuf[i], marginY + half, Math.max(marginY + half, h - marginY - half));
    }
  }

  return out;
}

/**
 * Full single-pass visual clarity polish: culls dust specks, enforces pure #FFFFFF shade,
 * contains carvings inside portrait/desktop safe edges, and separates colliding silhouettes.
 */
export function polishStagePlacements(
  list: readonly ArchivePlacement[],
  w: number,
  h: number,
  comp: string
): ArchivePlacement[] {
  const allowEdgeBleed = EDGE_BLEED_SCENES.has(comp);
  const allowOverlap = LAYERED_OVERLAP_SCENES.has(comp);
  const contained = containPlacementsInViewport(list, w, h, {
    allowEdgeBleed,
    allowOverlap,
  });
  return relaxStageOverlaps(contained, w, h, {
    allowEdgeBleed,
    allowOverlap,
  });
}
