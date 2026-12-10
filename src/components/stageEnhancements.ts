import type {
  ArchivePlacement,
  ArchiveSceneOverlay,
} from './archiveViewMorph';

export interface ProjectedOverlayEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ux: number;
  uy: number;
  length: number;
  rgb: string;
  alpha: number;
  width: number;
  dashed: boolean;
  label?: string;
  labelX?: number;
  labelY?: number;
}

export interface ProjectedOverlayBadge {
  x: number;
  y: number;
  text: string;
  rgb: string;
  alpha: number;
}

export interface ProjectedSceneOverlay {
  edges: ProjectedOverlayEdge[];
  badges: ProjectedOverlayBadge[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Maps legacy etched glyph alpha + ghost flag to a crisp 0..255 archival shade.
 * Preserves strict 255 pure white when alpha >= 0.995 and !isGhost, while restoring
 * multi-tier 3D perspective depth for receding echo planes.
 */
export function computeEtchedPlacementShade(alpha: number, isGhost = false): number {
  if (!Number.isFinite(alpha) || alpha <= 0) return 0;
  if (!isGhost && alpha >= 0.995) return 255;
  const ceiling = isGhost ? 196 : 254;
  const curved = Math.pow(clamp(alpha, 0.12, 1), 0.88);
  return Math.round(clamp(curved * ceiling, 36, ceiling));
}

/**
 * Adapts an RGB triplet string ("r,g,b") generated for dark obsidian void so it remains
 * razor-sharp and museum-grade when projected onto #FAFAFA Archival Paper.
 */
export function adaptOverlayInkForPaper(rgb: string, isLightPaper: boolean): string {
  if (!isLightPaper) return rgb;
  const parts = rgb.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return '28,30,34';
  }
  const [r, g, b] = parts;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  // Achromatic white / silver filaments invert cleanly to charcoal-graphite ink on paper
  if (chroma < 26 && lum > 175) {
    return '28,30,36';
  }
  // Chromatic stratum filaments (rose, emerald, fjord blue, crimson) deepen for high paper contrast
  const darken = lum > 150 ? 0.56 : 0.74;
  return `${Math.round(r * darken)},${Math.round(g * darken)},${Math.round(b * darken)}`;
}

/**
 * Projects logical scene edges and hub badges onto final camera-framed glyph coordinates,
 * trimming filaments cleanly at each carving's outer boundary so lines never scribble over stone forms.
 */
export function projectSceneOverlays(
  forms: readonly ArchivePlacement[],
  overlay: ArchiveSceneOverlay | null | undefined,
  w: number,
  h: number,
  isLightPaper = false
): ProjectedSceneOverlay {
  if (!overlay || (overlay.edges.length === 0 && (!overlay.badges || overlay.badges.length === 0))) {
    return { edges: [], badges: [] };
  }

  const byKey = new Map<number, ArchivePlacement>();
  for (let i = 0; i < forms.length; i++) {
    const f = forms[i];
    if (f.size > 0.5 && Number.isFinite(f.x) && Number.isFinite(f.y)) {
      byKey.set(f.key, f);
    }
  }

  const edges: ProjectedOverlayEdge[] = [];
  for (let i = 0; i < overlay.edges.length; i++) {
    const e = overlay.edges[i];
    const a = byKey.get(e.fromKey);
    const b = byKey.get(e.toKey);
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (!Number.isFinite(dist) || dist < 6) continue;

    const ux = dx / dist;
    const uy = dy / dist;
    const padA = Math.min(dist * 0.34, Math.max(5, a.size * 0.52));
    const padB = Math.min(dist * 0.34, Math.max(5, b.size * 0.52));
    const netLen = dist - padA - padB;
    if (netLen < 3) continue;

    const x1 = a.x + ux * padA;
    const y1 = a.y + uy * padA;
    const x2 = b.x - ux * padB;
    const y2 = b.y - uy * padB;

    // Cull completely off-screen filaments
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    if (maxX < -32 || minX > w + 32 || maxY < -32 || minY > h + 32) continue;

    const rgb = adaptOverlayInkForPaper(e.rgb, isLightPaper);
    const alpha = clamp(e.alpha * (isLightPaper ? 0.92 : 1), 0.05, 1);
    const hasLabel = Boolean(e.label && netLen >= 22);

    edges.push({
      x1,
      y1,
      x2,
      y2,
      ux,
      uy,
      length: netLen,
      rgb,
      alpha,
      width: clamp(e.width, 0.5, 3.5),
      dashed: Boolean(e.dashed),
      ...(hasLabel
        ? {
            label: e.label,
            labelX: (x1 + x2) * 0.5,
            labelY: (y1 + y2) * 0.5,
          }
        : {}),
    });
  }

  const badges: ProjectedOverlayBadge[] = [];
  if (overlay.badges) {
    const badgeRgb = isLightPaper ? '28,30,36' : '220,226,236';
    for (let i = 0; i < overlay.badges.length; i++) {
      const b = overlay.badges[i];
      const node = byKey.get(b.key);
      if (!node || !b.text) continue;
      const bx = node.x + (b.dxFrac ?? 0.56) * node.size;
      const by = node.y + (b.dyFrac ?? -0.46) * node.size;
      if (bx < 4 || bx > w - 4 || by < 4 || by > h - 4) continue;
      badges.push({
        x: bx,
        y: by,
        text: b.text,
        rgb: badgeRgb,
        alpha: isLightPaper ? 0.78 : 0.82,
      });
    }
  }

  return { edges, badges };
}

/**
 * Renders projected archival filaments, terminal survey ticks, negative-space distance numerals,
 * and hub count annotations with zero UI chrome or pill containers.
 */
export function drawProjectedOverlays(
  ctx: CanvasRenderingContext2D,
  projected: ProjectedSceneOverlay
): void {
  if (projected.edges.length === 0 && projected.badges.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < projected.edges.length; i++) {
    const e = projected.edges[i];
    ctx.strokeStyle = `rgba(${e.rgb}, ${e.alpha.toFixed(3)})`;
    ctx.lineWidth = e.width;

    if (e.dashed) {
      ctx.setLineDash([4.5, 4.5]);
    } else {
      ctx.setLineDash([]);
    }

    if (e.label && e.labelX !== undefined && e.labelY !== undefined && e.length >= 28) {
      // Leave a clean typographic gap around the midpoint numeral so no line strikes through digits
      const gapHalf = Math.min(11, e.length * 0.24);
      const gx1 = e.labelX - e.ux * gapHalf;
      const gy1 = e.labelY - e.uy * gapHalf;
      const gx2 = e.labelX + e.ux * gapHalf;
      const gy2 = e.labelY + e.uy * gapHalf;

      ctx.beginPath();
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(gx1, gy1);
      ctx.moveTo(gx2, gy2);
      ctx.lineTo(e.x2, e.y2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(e.x2, e.y2);
      ctx.stroke();
    }

    // Subtle perpendicular survey anchor ticks on solid architectural/MST filaments
    if (!e.dashed && e.length >= 16) {
      const tick = Math.min(2.6, 1.2 + e.width * 0.55);
      const nx = -e.uy * tick;
      const ny = e.ux * tick;
      ctx.setLineDash([]);
      ctx.lineWidth = Math.max(0.75, e.width * 0.8);
      ctx.beginPath();
      ctx.moveTo(e.x1 - nx, e.y1 - ny);
      ctx.lineTo(e.x1 + nx, e.y1 + ny);
      ctx.moveTo(e.x2 - nx, e.y2 - ny);
      ctx.lineTo(e.x2 + nx, e.y2 + ny);
      ctx.stroke();
    }
  }

  ctx.setLineDash([]);
  ctx.font = '500 9.5px "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < projected.edges.length; i++) {
    const e = projected.edges[i];
    if (!e.label || e.labelX === undefined || e.labelY === undefined) continue;
    ctx.fillStyle = `rgba(${e.rgb}, ${clamp(e.alpha + 0.08, 0.2, 0.96).toFixed(3)})`;
    ctx.fillText(e.label, e.labelX, e.labelY);
  }

  if (projected.badges.length > 0) {
    ctx.font = '600 9px "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let i = 0; i < projected.badges.length; i++) {
      const b = projected.badges[i];
      ctx.fillStyle = `rgba(${b.rgb}, ${b.alpha.toFixed(3)})`;
      ctx.fillText(b.text, b.x, b.y);
    }
  }

  ctx.restore();
}

export interface MorphDecisionInput {
  isManualComp: boolean;
  isIdleGallery: boolean;
  isSplit: boolean;
  isSilence: boolean;
  isCounterweight: boolean;
  isFraktal: boolean;
  isKammer: boolean;
  hasHardImpact: boolean;
  targetCount: number;
}

/**
 * Determines whether scene changes should glide via silhouette-matched `ArchiveViewMorph`
 * or snap via razor-sharp editorial hard cut.
 */
export function shouldMorphSceneTransition(input: MorphDecisionInput): boolean {
  if (input.isSilence || input.isSplit) return false;
  if (input.isCounterweight || input.isFraktal || input.isKammer) return false;
  if (input.targetCount <= 0 || input.targetCount > 180) return false;
  if (input.isManualComp || input.isIdleGallery) return true;
  if (input.hasHardImpact) return false;
  return true;
}
