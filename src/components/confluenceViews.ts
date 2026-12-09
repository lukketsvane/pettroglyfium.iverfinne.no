import type { ArchiveCollectionId, BuiltGlyph, PetroglyphArchive } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';

export const CONFLUENCE_VIEWS = ['view_grid', 'view_frieze', 'view_rain', 'view_warp'] as const;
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

export function buildConfluenceView(
  id: ConfluenceViewId,
  w: number,
  h: number,
  archive: PetroglyphArchive,
  t: number,
  step: number,
  collection: ArchiveCollectionId,
  speed = 1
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
