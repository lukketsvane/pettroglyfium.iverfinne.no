import type { ArchiveCollectionId, BuiltGlyph, PetroglyphArchive } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';

export const CONFLUENCE_VIEWS = [
  'view_grid',
  'view_frieze',
  'view_rain',
  'view_warp',
  'view_rings',
  'view_column',
  'view_mosaic',
  'view_globe',
  'view_stack',
] as const;
export type ConfluenceViewId = (typeof CONFLUENCE_VIEWS)[number];

export function isConfluenceView(id: string): id is ConfluenceViewId {
  return (CONFLUENCE_VIEWS as readonly string[]).includes(id);
}

type Pick = (index: number) => BuiltGlyph;

const frac = (v: number) => v - Math.floor(v);
const hash = (i: number) => frac(Math.sin(i * 127.1 + 311.7) * 43758.5453);

function place(key: number, glyph: BuiltGlyph, x: number, y: number, size: number, shade = 255): ArchivePlacement {
  return { key, glyph, x, y, size, rot: 0, flip: false, shade };
}

function grid(w: number, h: number, pick: Pick, step: number): ArchivePlacement[] {
  const cols = 3;
  const rows = Math.max(2, Math.round((cols * h) / w));
  const cell = Math.min(w / cols, h / rows);
  const x0 = (w - cell * cols) / 2;
  const y0 = (h - cell * rows) / 2;
  const n = cols * rows;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => hash(a + 7) - hash(b + 7));
  const out: ArchivePlacement[] = [];
  const kicks = Math.max(0, Math.floor(step));
  for (let i = 0; i < n; i++) {
    const at = order.indexOf(i);
    const turns = kicks >= at ? Math.floor((kicks - at) / n) + 1 : 0;
    const x = x0 + ((i % cols) + 0.5) * cell;
    const y = y0 + (Math.floor(i / cols) + 0.5) * cell;
    out.push(place(i, pick(i * 53 + turns), x, y, cell * 0.6));
  }
  return out;
}

function stream(
  length: number,
  across: number,
  size: number,
  speed: number,
  t: number,
  seed: number,
  pick: Pick,
  key: number,
  horizontal: boolean
): ArchivePlacement[] {
  const spacing = size * 1.55;
  const u = (t * speed) / spacing;
  const base = Math.floor(u);
  const f = u - base;
  const out: ArchivePlacement[] = [];
  const n = Math.ceil(length / spacing) + 2;
  for (let j = 0; j <= n; j++) {
    const along = (j + f - 1) * spacing;
    const g = pick(seed + j - base);
    out.push(place(key + j, g, horizontal ? along : across, horizontal ? across : along, size));
  }
  return out;
}

function frieze(w: number, h: number, pick: Pick, t: number, speed: number): ArchivePlacement[] {
  const pattern = w >= h ? [0.55, 1, 0.55] : [0.55, 1, 0.55, 1, 0.55];
  const big = Math.min(h / (pattern.reduce((a, b) => a + b, 0) * 1.6), w * 0.32);
  const total = pattern.reduce((a, b) => a + b * big * 1.6, 0);
  let y = (h - total) / 2;
  const out: ArchivePlacement[] = [];
  pattern.forEach((p, r) => {
    const size = big * p;
    const cy = y + size * 0.8;
    y += size * 1.6;
    const dir = r % 2 === 0 ? 1 : -1;
    out.push(...stream(w, cy, size, dir * size * 0.55 * speed, t, r * 211, pick, r * 100, true));
  });
  return out;
}

function rain(w: number, h: number, pick: Pick, t: number, speed: number): ArchivePlacement[] {
  const cols = w >= h ? 5 : 3;
  const cw = w / cols;
  const scale = [0.52, 0.78, 0.6, 0.86, 0.56];
  const out: ArchivePlacement[] = [];
  for (let c = 0; c < cols; c++) {
    const size = cw * scale[c % scale.length];
    const v = size * (0.45 + 0.35 * hash(c + 3)) * speed;
    out.push(...stream(h, (c + 0.5) * cw, size, v, t, c * 307, pick, c * 100, false));
  }
  return out;
}

function warp(w: number, h: number, pick: Pick, t: number, speed: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const parts: Array<{ z: number; p: ArchivePlacement }> = [];
  for (let i = 0; i < 90; i++) {
    const a = hash(i) * Math.PI * 2;
    const r = 0.18 + 0.82 * Math.sqrt(hash(i + 91));
    const travel = hash(i + 37) - t * 0.11 * speed;
    const z = 0.06 + 0.94 * frac(travel);
    const cycle = Math.floor(travel);
    const x = w / 2 + ((Math.cos(a) * r) / z) * m * 0.34;
    const y = h / 2 + ((Math.sin(a) * r) / z) * m * 0.34;
    const size = (m * 0.05) / z;
    if (size > m * 0.75 || x < -size || x > w + size || y < -size || y > h + size) continue;
    const shade = Math.round(255 * Math.min(1, Math.max(0.15, 1.25 - z)));
    parts.push({ z, p: place(i, pick(i * 41 - cycle), x, y, size, shade) });
  }
  return parts.sort((a, b) => b.z - a.z).map((q) => q.p);
}

function rings(w: number, h: number, pick: Pick, t: number, step: number, speed: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const out: ArchivePlacement[] = [place(0, pick(Math.floor(step / 4)), w / 2, h / 2, m * 0.2)];
  const reach = Math.hypot(w, h) / 2;
  const shift = Math.floor(step / 2);
  for (let k = 0; k < 9; k++) {
    const r = m * (0.24 + 0.15 * k);
    if (r > reach + m * 0.1) break;
    const size = m * (0.075 + 0.012 * k);
    const n = Math.max(6, Math.floor((Math.PI * 2 * r) / (size * 1.55)));
    const spin = (k % 2 === 0 ? 1 : -1) * (0.22 - 0.015 * k) * speed * t;
    for (let j = 0; j < n; j++) {
      const a = spin + (j / n) * Math.PI * 2;
      out.push(place(1 + k * 100 + j, pick(k * 131 + j + shift), w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, size));
    }
  }
  return out;
}

function column(w: number, h: number, pick: Pick, t: number, speed: number): ArchivePlacement[] {
  const big = Math.min(w * 0.5, h * 0.22);
  const small = big * 0.38;
  return [
    ...stream(h, w / 2, big, -big * 0.32 * speed, t, 17, pick, 0, false),
    ...stream(h, w / 2 - big * 0.95, small, small * 0.6 * speed, t, 503, pick, 200, false),
    ...stream(h, w / 2 + big * 0.95, small, small * 0.6 * speed, t, 907, pick, 400, false),
  ];
}

const mosaicCache = new Map<string, Array<{ x: number; y: number; r: number }>>();

function mosaicLayout(w: number, h: number) {
  const id = `${Math.round(w)}x${Math.round(h)}`;
  const hit = mosaicCache.get(id);
  if (hit) return hit;
  const m = Math.min(w, h);
  const discs: Array<{ x: number; y: number; r: number }> = [{ x: w / 2, y: h / 2, r: m * 0.2 }];
  let seed = 1;
  for (const r of [0.12, 0.095, 0.075, 0.06, 0.048, 0.038]) {
    for (let tries = 0; tries < 900; tries++) {
      const rr = r * m;
      const x = rr + hash(seed++) * (w - 2 * rr);
      const y = rr + hash(seed++) * (h - 2 * rr);
      if (discs.every((d) => Math.hypot(d.x - x, d.y - y) > d.r + rr + m * 0.025)) discs.push({ x, y, r: rr });
    }
  }
  mosaicCache.set(id, discs);
  return discs;
}

function mosaic(w: number, h: number, pick: Pick, step: number): ArchivePlacement[] {
  return mosaicLayout(w, h).map((d, i) =>
    place(i, pick(i * 37 + Math.floor((step + Math.floor(hash(i + 5) * 8)) / 8)), d.x, d.y, d.r * 1.7)
  );
}

function globe(w: number, h: number, pick: Pick, t: number, step: number, speed: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const radius = m * 0.4;
  const n = 72;
  const yaw = t * 0.32 * speed;
  const tilt = 0.38 + 0.12 * Math.sin(t * 0.13);
  const ct = Math.cos(tilt);
  const stl = Math.sin(tilt);
  const parts: Array<{ z: number; p: ArchivePlacement }> = [];
  for (let i = 0; i < n; i++) {
    const y0 = 1 - (2 * (i + 0.5)) / n;
    const r0 = Math.sqrt(1 - y0 * y0);
    const a = i * 2.399963 + yaw;
    const x0 = Math.cos(a) * r0;
    const z0 = Math.sin(a) * r0;
    const y1 = y0 * ct - z0 * stl;
    const z1 = y0 * stl + z0 * ct;
    const k = 3 / (3 - z1);
    const near = (z1 + 1) / 2;
    const glyph = pick(i * 29 + Math.floor((step + Math.floor(hash(i + 11) * 6)) / 6));
    const p = place(i, glyph, w / 2 + x0 * radius * k, h / 2 + y1 * radius * k, radius * 0.34 * k, Math.round(255 * (0.3 + 0.7 * near * near)));
    parts.push({ z: z1, p: z1 < 0 ? { ...p, flip: true } : p });
  }
  return parts.sort((a, b) => a.z - b.z).map((q) => q.p);
}

function stack(w: number, h: number, pick: Pick, t: number, beat: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const size = m * 0.5;
  const cx = w / 2;
  const cy = h / 2 + h * 0.08;
  const dx = w * 0.22 * Math.sin(t * 0.21);
  const dy = -h * 0.42 * (0.9 + 0.1 * Math.cos(t * 0.17));
  const top = Math.floor(beat) + 1;
  const out: ArchivePlacement[] = [];
  for (let j = top - 9; j <= top; j++) {
    const z = beat - j;
    if (z <= -1) continue;
    const k = Math.pow(0.74, z);
    const u = 1 - k;
    const side = (j % 2 === 0 ? 1 : -1) * m * 0.5 * k * u;
    const shade = z < 0 ? 255 : Math.round(255 * Math.pow(0.8, z));
    out.push(place(j, pick(j * 7 + 3), cx + dx * u + side, cy + dy * u, size * k, shade));
  }
  return out;
}

export function buildConfluenceView(
  id: ConfluenceViewId,
  w: number,
  h: number,
  archive: PetroglyphArchive,
  t: number,
  step: number,
  collection: ArchiveCollectionId,
  speed = 1,
  beat = step
): ArchivePlacement[] {
  const pick: Pick = (index) => archive.getCollectionGlyph(collection, index);
  switch (id) {
    case 'view_grid':
      return grid(w, h, pick, step);
    case 'view_frieze':
      return frieze(w, h, pick, t, speed);
    case 'view_rain':
      return rain(w, h, pick, t, speed);
    case 'view_warp':
      return warp(w, h, pick, t, speed);
    case 'view_rings':
      return rings(w, h, pick, t, step, speed);
    case 'view_column':
      return column(w, h, pick, t, speed);
    case 'view_mosaic':
      return mosaic(w, h, pick, step);
    case 'view_globe':
      return globe(w, h, pick, t, step, speed);
    case 'view_stack':
      return stack(w, h, pick, t, beat);
  }
}

export function spaceOut<T extends { x: number; y: number; size: number }>(list: readonly T[], gap = 0.08): T[] {
  const scale = new Array<number>(list.length).fill(1);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const reach = (a.size + b.size) * (0.42 + gap / 2);
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;
      const d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      const f = d / reach;
      const ratio = Math.max(a.size, b.size) / Math.max(1e-6, Math.min(a.size, b.size));
      if (ratio > 2.2) {
        const small = a.size < b.size ? i : j;
        if (f < scale[small]) scale[small] = f;
      } else {
        const g = Math.max(0.45, f);
        if (g < scale[i]) scale[i] = g;
        if (g < scale[j]) scale[j] = g;
      }
    }
  }
  return list.map((f, i) => (scale[i] < 1 ? { ...f, size: scale[i] < 0.3 ? 0 : f.size * scale[i] } : f));
}

export function inflate<T extends { size: number }>(list: readonly T[], w: number, h: number, minPx = 26, gmax = 2): T[] {
  const m = Math.max(minPx, 0.05 * Math.min(w, h));
  return list.map((f) => (f.size > 0 && f.size < m ? { ...f, size: f.size * Math.min(gmax, Math.pow(m / f.size, 0.8)) } : f));
}

export interface FrameFit {
  s: number;
  cx: number;
  cy: number;
}

export function frameFit<T extends { x: number; y: number; size: number }>(
  list: readonly T[],
  w: number,
  h: number,
  minSize = 0.085,
  margin = 0.06,
  maxScale = 1.8
): FrameFit {
  const live = list.filter((f) => f.size > 0);
  if (live.length < 3) return { s: 1, cx: w / 2, cy: h / 2 };
  const xs = live.map((f) => f.x).sort((a, b) => a - b);
  const ys = live.map((f) => f.y).sort((a, b) => a - b);
  const sizes = live.map((f) => f.size).sort((a, b) => a - b);
  const q = (a: number[], p: number) => a[Math.round(p * (a.length - 1))];
  const pad = q(sizes, 0.5) * 0.55;
  const x0 = q(xs, 0.03) - pad;
  const x1 = q(xs, 0.97) + pad;
  const y0 = q(ys, 0.03) - pad;
  const y1 = q(ys, 0.97) + pad;
  const fit = Math.min((w * (1 - 2 * margin)) / Math.max(1, x1 - x0), (h * (1 - 2 * margin)) / Math.max(1, y1 - y0));
  const typical = q(sizes, 0.75);
  const legible = typical > 0 ? (minSize * Math.min(w, h)) / typical : 1;
  const s = Math.max(Math.min(maxScale, Math.max(1, fit)), Math.min(live.length > 120 ? 2.4 : 1.25, legible));
  const pull = Math.min(1, (Math.min(maxScale, Math.max(1, fit)) - 1) * 4);
  return { s, cx: w / 2 + ((x0 + x1) / 2 - w / 2) * pull, cy: h / 2 + ((y0 + y1) / 2 - h / 2) * pull };
}

export function applyFrame<T extends { x: number; y: number; size: number }>(
  list: readonly T[],
  w: number,
  h: number,
  f: FrameFit
): T[] {
  if (Math.abs(f.s - 1) < 1e-3 && Math.abs(f.cx - w / 2) < 0.5 && Math.abs(f.cy - h / 2) < 0.5) return list as T[];
  return list.map((n) => ({ ...n, x: w / 2 + (n.x - f.cx) * f.s, y: h / 2 + (n.y - f.cy) * f.s, size: n.size * f.s }));
}
