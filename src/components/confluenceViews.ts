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
  'view_helix',
  'view_herd',
  'view_pendulum',
  'view_script',
  'view_carousel',
  'view_ripple',
  'view_atom',
  'view_sea',
  'view_bloom',
  'view_cairn',
  'view_wallpaper',
  'view_school',
  'view_burst',
] as const;
export type ConfluenceViewId = (typeof CONFLUENCE_VIEWS)[number];

export function isConfluenceView(id: string): id is ConfluenceViewId {
  return (CONFLUENCE_VIEWS as readonly string[]).includes(id);
}

export const FIXED_VIEWS: ReadonlySet<string> = new Set<ConfluenceViewId>([
  'view_globe',
  'view_stack',
  'view_helix',
  'view_herd',
  'view_pendulum',
  'view_script',
  'view_carousel',
  'view_ripple',
  'view_atom',
  'view_sea',
  'view_bloom',
  'view_cairn',
  'view_wallpaper',
  'view_school',
  'view_burst',
]);

type Pick = (index: number) => BuiltGlyph;
type Depth = { z: number; p: ArchivePlacement };

const backToFront = (parts: Depth[]) => parts.sort((a, b) => a.z - b.z).map((q) => q.p);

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

function frieze(w: number, h: number, pick: Pick, t: number, step: number, speed: number, since = 1): ArchivePlacement[] {
  const rows = w >= h ? 3 : 5;
  const cols = w >= h ? 6 : 3;
  const padX = w * 0.06;
  const padY = h * 0.06;
  const cellW = (w - padX * 2) / cols;
  const cellH = (h - padY * 2) / rows;
  const pulse = 1 + 0.08 * Math.exp(-since * 6);
  const walkBase = Math.max(0, Math.floor(step));
  const out: ArchivePlacement[] = [];
  for (let r = 0; r < rows; r++) {
    const heroRow = r % 2 === 1;
    const rowCols = heroRow ? Math.max(2, cols - 1) : cols;
    const rowCellW = (w - padX * 2) / rowCols;
    const baseSize = Math.min(rowCellW, cellH) * (heroRow ? 0.74 : 0.58);
    const cy = padY + (r + 0.5) * cellH;
    const dir = r % 2 === 0 ? 1 : -1;
    for (let c = 0; c < rowCols; c++) {
      const sway = Math.sin(t * 1.4 * speed + r * 1.3 + c * 0.8) * rowCellW * 0.06 * dir;
      const cx = padX + (c + 0.5) * rowCellW + sway;
      const walkIdx = r * 47 + c * 3 + dir * walkBase;
      out.push(place(r * 100 + c, pick(walkIdx), cx, cy, baseSize * pulse));
    }
  }
  return out;
}

function rain(w: number, h: number, pick: Pick, t: number, step: number, speed: number, since = 1): ArchivePlacement[] {
  const cols = w >= h ? 5 : 3;
  const rows = h > w * 1.2 ? 6 : 4;
  const padX = w * 0.07;
  const padY = h * 0.06;
  const cw = (w - padX * 2) / cols;
  const ch = (h - padY * 2) / rows;
  const pulse = 1 + 0.08 * Math.exp(-since * 6.5);
  const walkBase = Math.max(0, Math.floor(step));
  const out: ArchivePlacement[] = [];
  for (let c = 0; c < cols; c++) {
    const colScale = [0.68, 0.82, 0.72, 0.84, 0.68][c % 5];
    const baseSize = Math.min(cw, ch) * colScale;
    const cx = padX + (c + 0.5) * cw;
    for (let r = 0; r < rows; r++) {
      const stagger = ((c % 2) * 0.16 - 0.08) * ch;
      const bob = Math.sin(t * 1.6 * speed + c * 1.1 + r * 0.9) * ch * 0.06;
      const cy = Math.max(padY + baseSize * 0.52, Math.min(h - padY - baseSize * 0.52, padY + (r + 0.5) * ch + stagger + bob));
      out.push(place(c * 100 + r, pick(c * 61 + r * 2 + walkBase), cx, cy, baseSize * pulse));
    }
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
    const p = place(i, pick(i * 41 - cycle), x, y, size, shade);
    parts.push({ z, p: z > 0.68 ? { ...p, hollow: true, hollowWeight: 0.85 } : p });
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
      const shade = Math.round(255 * Math.max(0.52, 1 - k * 0.055));
      const p = place(1 + k * 100 + j, pick(k * 131 + j + shift), w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, size, shade);
      out.push(k >= 2 && k % 2 === 1 ? { ...p, hollow: true, hollowWeight: 0.88 } : p);
    }
  }
  return out;
}

function column(w: number, h: number, pick: Pick, t: number, step: number, speed: number, since = 1): ArchivePlacement[] {
  const rows = h > w * 1.2 ? 5 : 4;
  const padY = h * 0.07;
  const ch = (h - padY * 2) / rows;
  const big = Math.min(w * 0.34, ch * 0.78);
  const small = Math.min(w * 0.16, ch * 0.52);
  const sideX = Math.min(w * 0.33, big * 0.86 + small * 0.75);
  const pulse = 1 + 0.08 * Math.exp(-since * 6);
  const walkBase = Math.max(0, Math.floor(step));
  const out: ArchivePlacement[] = [];
  for (let r = 0; r < rows; r++) {
    const cy = padY + (r + 0.5) * ch;
    const breath = Math.sin(t * 1.2 * speed + r * 0.9) * ch * 0.04;
    out.push(place(r, pick(17 + r * 3 + walkBase), w / 2, cy - breath, big * pulse));
    out.push(place(200 + r, pick(113 + r * 2 + walkBase), w / 2 - sideX, cy + breath, small * pulse));
    out.push(place(400 + r, pick(227 + r * 2 + walkBase), w / 2 + sideX, cy + breath, small * pulse));
  }
  return out;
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
  const parts: Depth[] = [];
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
  return backToFront(parts);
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

function helix(w: number, h: number, pick: Pick, t: number, speed: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const tall = h >= w;
  const span = tall ? h : w;
  const radius = (tall ? w : h) * 0.3;
  const gap = m * 0.1;
  const scroll = t * m * 0.1 * speed;
  const spin = t * 0.5 * speed;
  const base = Math.floor(scroll / gap);
  const parts: Depth[] = [];
  for (let i = base - 1; i <= base + Math.ceil(span / gap) + 1; i++) {
    const along = i * gap - scroll;
    for (let s = 0; s < 2; s++) {
      const a = (i / 10) * Math.PI * 2 + spin + s * Math.PI;
      const z = Math.cos(a);
      const k = 3 / (3 - z * 0.9);
      const across = Math.sin(a) * radius * k;
      const near = (z + 1) / 2;
      const shade = Math.round(255 * (0.28 + 0.72 * near * near));
      const p = place(i * 2 + s, pick(i * 2 + s), tall ? w / 2 + across : along, tall ? along : h / 2 + across, m * 0.1 * k, shade);
      parts.push({ z, p: z < 0 ? { ...p, flip: true } : p });
    }
  }
  return backToFront(parts);
}

function herd(w: number, h: number, pick: Pick, t: number, step: number, speed: number, since: number): ArchivePlacement[] {
  const lanes = h > w * 1.25 ? 6 : 4;
  const baseCols = w >= h ? 5 : 3;
  const padX = w * 0.075;
  const padY = h * 0.065;
  const usableW = Math.max(1, w - padX * 2);
  const usableH = Math.max(1, h - padY * 2);
  const laneH = usableH / lanes;
  const hop = Math.exp(-since * 6.5);
  const walkStep = Math.max(0, Math.floor(step));
  const out: ArchivePlacement[] = [];

  for (let l = 0; l < lanes; l++) {
    const d = lanes <= 1 ? 0.5 : l / (lanes - 1);
    const depth = 0.76 + 0.24 * d;
    const cols = l % 2 === 1 && baseCols >= 4 ? baseCols - 1 : baseCols;
    const colW = usableW / cols;
    const baseSize = Math.min(colW * 0.68, laneH * 0.74) * depth;
    const yBase = padY + (l + 0.5) * laneH;
    const staggerX = cols === baseCols ? ((l % 2) - 0.5) * colW * 0.16 : 0;

    for (let c = 0; c < cols; c++) {
      const id = l * 31 + c;
      const swayX = Math.sin(t * 1.35 * speed + l * 1.4 + c * 1.1) * colW * 0.055;
      const hopLift = baseSize * 0.14 * hop * (0.65 + 0.35 * hash(id * 7 + 3));
      const sizePulse = 1 + 0.08 * hop * (0.6 + 0.4 * hash(id * 5 + 1));
      const size = baseSize * (0.94 + 0.12 * hash(id * 11)) * sizePulse;
      const minX = size * 0.56 + 6;
      const minY = size * 0.56 + 6;
      const x = Math.max(minX, Math.min(w - minX, padX + (c + 0.5) * colW + staggerX + swayX));
      const y = Math.max(minY, Math.min(h - minY, yBase - hopLift));
      // Step sequentially along the similarity-matched animal walk on musical pulses!
      const glyphIdx = l * 29 + c * 4 + walkStep;
      out.push(place(l * 100 + c, pick(glyphIdx), x, y, size, 255));
    }
  }
  return out;
}

function pendulum(w: number, h: number, pick: Pick, t: number, step: number, speed: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const tall = h >= w;
  const n = h > w * 1.3 ? 11 : 7;
  const span = tall ? h : w;
  const amp = (tall ? w : h) * 0.34;
  const gap = (span * 0.86) / (n - 1);
  const size = Math.min(gap * 0.95, m * 0.2);
  const out: ArchivePlacement[] = [];
  for (let i = 0; i < n; i++) {
    const swing = Math.sin((2 * Math.PI * (18 + i) * t * speed) / 30);
    const along = span * 0.07 + i * gap;
    const p = place(i, pick(i * 13 + Math.floor((step + i * 0.5) / 4)), tall ? w / 2 + amp * swing : along, tall ? along : h / 2 + amp * swing, size);
    out.push({ ...p, rot: -0.3 * swing });
  }
  return out;
}

function script(w: number, h: number, pick: Pick, beat: number): ArchivePlacement[] {
  const cols = w > h * 1.2 ? 7 : w >= h * 0.8 ? 5 : 4;
  const rows = Math.max(3, Math.round((cols * h) / w));
  const cell = Math.min(w / (cols + 0.6), h / (rows + 0.6));
  const x0 = (w - cell * cols) / 2;
  const y0 = (h - cell * rows) / 2;
  const per = cols * rows;
  const done = Math.floor(beat);
  const grow = beat - done;
  const page = Math.floor(done / per);
  const at = done - page * per;
  const out: ArchivePlacement[] = [];
  for (let c = 0; c < per; c++) {
    const x = x0 + ((c % cols) + 0.5) * cell;
    const y = y0 + (Math.floor(c / cols) + 0.5) * cell;
    const carve = (g: number, size: number, shade: number) => {
      const p = place(g, pick(g * 11 + 5), x + cell * 0.08 * (hash(g * 3) - 0.5), y + cell * 0.08 * (hash(g * 5) - 0.5), size, shade);
      out.push({ ...p, rot: 0.16 * (hash(g * 7) - 0.5) });
    };
    if (c <= at) {
      carve(page * per + c, cell * 0.64, c === at ? 255 : 215);
    } else {
      const fading = c === at + 1 ? 1 - grow : 1;
      if (fading > 0) carve((page - 1) * per + c, cell * 0.64, Math.round(70 * fading));
      if (c === at + 1 && grow > 0) carve(page * per + c, cell * 0.64 * grow, 255);
    }
  }
  return out;
}

function carousel(w: number, h: number, pick: Pick, beat: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const tall = h >= w;
  const big = m * 0.55;
  const parts: Depth[] = [];
  const mid = Math.round(beat);
  for (let j = mid - 4; j <= mid + 4; j++) {
    const d = j - beat;
    const along = big * (0.62 * d + 0.25 * Math.tanh(2 * d));
    const size = big * (0.42 + 0.58 * Math.exp(-d * d));
    const shade = Math.round(255 * (0.35 + 0.65 * Math.exp(-d * d * 0.7)));
    parts.push({ z: -Math.abs(d), p: place(j, pick(j * 5 + 1), tall ? w / 2 : w / 2 + along, tall ? h / 2 + along : h / 2, size, shade) });
  }
  return backToFront(parts);
}

function ripple(w: number, h: number, pick: Pick, t: number, beat: number, since: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const cell = m * 0.19;
  const cols = Math.ceil(w / cell) + 1;
  const rows = Math.ceil(h / (cell * 0.87)) + 1;
  const front = (since / 1.1) * (Math.hypot(w, h) / 2);
  const fade = Math.exp(-since * 1.1);
  const kicks = Math.ceil(beat - 1e-6);
  const out: ArchivePlacement[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = w / 2 + (c - (cols - 1) / 2 + (r % 2 ? 0.25 : -0.25)) * cell;
      const y = h / 2 + (r - (rows - 1) / 2) * cell * 0.87;
      const dist = Math.hypot(x - w / 2, y - h / 2);
      const crest = Math.exp(-(((dist - front) / (m * 0.13)) ** 2)) * fade;
      const id = r * 97 + c;
      const size = cell * 0.5 * (1 + 1.1 * crest) * (1 + 0.04 * Math.sin(t * 2 + dist * 0.02));
      out.push(place(id, pick(id * 7 + (dist < front ? kicks : kicks - 1) * 31), x, y, size, Math.round(110 + 145 * crest)));
    }
  }
  return out;
}

function atom(w: number, h: number, pick: Pick, t: number, step: number, beat: number, speed: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const radius = m * 0.3;
  const stretch = 1 + 0.5 * Math.max(0, h / w - 1);
  const parts: Depth[] = [{ z: 0, p: place(0, pick(Math.ceil(beat - 1e-6) * 3), w / 2, h / 2, m * 0.26) }];
  const tilt = 1.2;
  for (let o = 0; o < 3; o++) {
    const turn = (o * Math.PI) / 3 + t * 0.07 * speed;
    const ct = Math.cos(turn);
    const sn = Math.sin(turn);
    for (let j = 0; j < 6; j++) {
      const a = t * (0.55 + 0.12 * o) * speed + (j * Math.PI) / 3 + o;
      const x0 = Math.cos(a);
      const y0 = Math.sin(a) * Math.cos(tilt);
      const z = Math.sin(a) * Math.sin(tilt);
      const k = 3 / (3 - z);
      const near = (z + 1) / 2;
      const x = w / 2 + (x0 * ct - y0 * sn) * radius * k;
      const y = h / 2 + (x0 * sn + y0 * ct) * radius * k * stretch;
      parts.push({ z, p: place(1 + o * 10 + j, pick(o * 101 + j * 7 + Math.floor(step / 4)), x, y, m * 0.12 * k, Math.round(255 * (0.3 + 0.7 * near))) });
    }
  }
  return backToFront(parts);
}

function sea(w: number, h: number, pick: Pick, t: number, step: number, speed: number, since: number): ArchivePlacement[] {
  const rows = h > w * 1.25 ? 5 : 4;
  const baseCols = w >= h ? 5 : 3;
  const padX = w * 0.08;
  const padY = h * 0.075;
  const usableW = Math.max(1, w - padX * 2);
  const usableH = Math.max(1, h - padY * 2);
  const rowH = usableH / rows;
  const swell = 1 + 0.45 * Math.exp(-since * 4.5);
  const walkStep = Math.max(0, Math.floor(step));
  const out: ArchivePlacement[] = [];
  for (let r = 0; r < rows; r++) {
    const d = rows <= 1 ? 0.5 : r / (rows - 1);
    const depth = 0.74 + 0.26 * d;
    const cols = r % 2 === 1 && baseCols >= 4 ? baseCols - 1 : baseCols;
    const colW = usableW / cols;
    const size = Math.min(colW * 0.72, rowH * 0.74) * depth * (1 + 0.07 * Math.exp(-since * 6));
    const amp = Math.min(rowH * 0.16, size * 0.22 * swell);
    for (let c = 0; c < cols; c++) {
      const minX = size * 0.56 + 6;
      const minY = size * 0.56 + 6;
      const x = Math.max(minX, Math.min(w - minX, padX + (c + 0.5) * colW + Math.sin(t * 0.9 * speed + r) * colW * 0.05));
      const ph = (c / Math.max(1, cols)) * Math.PI * 2 - 1.5 * speed * t + r * 1.2;
      const y = Math.max(minY, Math.min(h - minY, padY + (r + 0.5) * rowH + amp * Math.sin(ph)));
      const p = place(r * 100 + c, pick(r * 43 + c * 3 + walkStep), x, y, size, 255);
      out.push({ ...p, rot: Math.atan(0.22 * Math.cos(ph)) * 0.65, flip: r % 2 === 1 });
    }
  }
  return out;
}

function bloom(w: number, h: number, pick: Pick, t: number, beat: number, since: number): ArchivePlacement[] {
  const n = 48;
  const c = (Math.min(w, h) * 0.42) / Math.sqrt(n);
  const pulse = 1 + 0.08 * Math.exp(-since * 4);
  const spin = t * 0.06;
  const top = Math.floor(beat) + 1;
  const out: ArchivePlacement[] = [];
  for (let j = top - n; j <= top; j++) {
    const q = beat - j;
    const fade = Math.min(1, (n - q) / 6);
    if (q < 0 || fade <= 0) continue;
    const r = c * Math.sqrt(q + 0.35) * pulse;
    const a = j * 2.399963 + spin;
    const size = c * 1.75 * Math.min(1, q * 1.5) * (0.75 + 0.25 * Math.min(1, q / 10));
    out.push(place(j, pick(j * 3 + 7), w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, size, Math.round(255 * fade)));
  }
  return out;
}

function cairn(w: number, h: number, pick: Pick, beat: number, since: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const cols = w > h * 1.2 ? 5 : 3;
  const lane = w / cols;
  const size = Math.min(lane * 0.62, m * 0.24);
  const rise = size * 0.8;
  const cycle = cols * 9;
  const kicks = Math.ceil(beat - 1e-6);
  const stack = (from: number, to: number, drop: number) => {
    const level = new Array<number>(cols).fill(1);
    const out: ArchivePlacement[] = [];
    for (let c = 0; c < cols; c++) {
      const g = Math.floor(from / cycle) * cols + c;
      out.push(place(-1 - g, pick(g * 5 + 3), (c + 0.5) * lane, h - size * 0.62 + drop, size * 1.15));
    }
    for (let k = from; k <= to; k++) {
      const a = Math.floor(hash(k) * cols);
      const b = Math.floor(hash(k + 0.5) * cols);
      const c = level[a] <= level[b] ? a : b;
      const y = h - size * 0.62 - level[c] * rise;
      level[c] += 1;
      const fall = k === to && drop === 0 ? Math.min(1, since / 0.3) : 1;
      const x = (c + 0.5) * lane + size * 0.16 * (hash(k * 3) - 0.5);
      const p = place(k, pick(k * 7 + 2), x, y - (1 - fall * fall) * h * 0.7 + drop, size * (0.85 + 0.25 * hash(k * 5)));
      out.push({ ...p, rot: 0.24 * (hash(k * 9) - 0.5) });
    }
    return out;
  };
  const base = Math.floor(kicks / cycle) * cycle;
  const now = stack(base, kicks, 0);
  if (kicks === base && since < 0.6) return [...stack(base - cycle, base - 1, (since / 0.6) ** 2 * h), ...now];
  return now;
}

function wallpaper(w: number, h: number, pick: Pick, t: number, beat: number, since: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const cell = m * 0.42 * (1 + 0.05 * Math.exp(-since * 4));
  const turn = t * 0.03;
  const ct = Math.cos(turn);
  const sn = Math.sin(turn);
  const motif = pick(Math.floor(beat / 4) * 13 + 1);
  const core = pick(Math.floor((beat + 2) / 4) * 17 + 4);
  const reach = Math.hypot(w, h) / 2 + cell;
  const n = Math.ceil(reach / cell);
  const out: ArchivePlacement[] = [];
  for (let gy = -n; gy <= n; gy++) {
    for (let gx = -n; gx <= n; gx++) {
      const ux = gx * cell + (t * m * 0.02) % cell;
      const uy = gy * cell;
      if (Math.hypot(ux, uy) > reach) continue;
      const cx = w / 2 + ux * ct - uy * sn;
      const cy = h / 2 + ux * sn + uy * ct;
      const id = (gy + n) * 101 + gx + n;
      out.push({ ...place(id * 5, core, cx, cy, cell * 0.3), rot: turn });
      for (let q = 0; q < 4; q++) {
        const a = turn + (q * Math.PI) / 2 + Math.PI / 4;
        const r = cell * 0.35;
        out.push({ ...place(id * 5 + q + 1, motif, cx + Math.cos(a) * r, cy + Math.sin(a) * r, cell * 0.34), rot: turn + (q * Math.PI) / 2, flip: q % 2 === 1 });
      }
    }
  }
  return out;
}

function school(w: number, h: number, pick: Pick, t: number, speed: number, since: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const n = 34;
  const scare = 1 + 0.5 * Math.exp(-since * 4);
  const out: ArchivePlacement[] = [];
  const centre = (s: number) => [w / 2 + w * 0.22 * Math.sin(s * 0.23), h / 2 + h * 0.22 * Math.sin(s * 0.31 + 1)];
  for (let i = 0; i < n; i++) {
    const lag = hash(i + 3) * 6;
    const s = t * speed - lag;
    const [x0, y0] = centre(s);
    const [x1, y1] = centre(s + 0.05);
    const head = Math.atan2(y1 - y0, x1 - x0);
    const side = (hash(i + 7) - 0.5) * m * 0.62 * scare;
    const wob = Math.sin(t * 3 + i) * m * 0.015;
    const x = x0 - Math.sin(head) * side + Math.cos(head) * wob;
    const y = y0 + Math.cos(head) * side + Math.sin(head) * wob;
    const p = place(i, pick(i * 23 + 9), x, y, m * (0.085 + 0.04 * hash(i + 11)));
    out.push({ ...p, flip: Math.cos(head) < 0, rot: Math.atan(Math.tan(head)) * 0.4 });
  }
  return out;
}

function burst(w: number, h: number, pick: Pick, beat: number, since: number): ArchivePlacement[] {
  const m = Math.min(w, h);
  const kicks = Math.ceil(beat - 1e-6);
  const out: ArchivePlacement[] = [];
  for (let j = 3; j >= 0; j--) {
    const age = since + j * 0.5;
    const fade = 1 - age / 1.8;
    if (fade <= 0) continue;
    const reach = m * (0.1 + 0.62 * (1 - Math.exp(-age * 2.6)));
    const k = kicks - j;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + k * 2.399963;
      const stretch = h > w * 1.3 ? 1.5 : 1;
      const p = place(k * 20 + i, pick(k * 17 + i), w / 2 + Math.cos(a) * reach, h / 2 + Math.sin(a) * reach * stretch, m * 0.1 * (0.6 + 0.5 * fade), Math.round(255 * fade));
      out.push(j >= 2 ? { ...p, hollow: true, hollowWeight: 0.86 } : p);
    }
  }
  out.push(place(-1, pick(kicks * 3 + 1), w / 2, h / 2, m * 0.24 * (1 + 0.15 * Math.exp(-since * 6))));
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
  beat = step,
  since = 1
): ArchivePlacement[] {
  const pick: Pick = (index) => archive.getCollectionGlyph(collection, index);
  switch (id) {
    case 'view_grid':
      return grid(w, h, pick, step);
    case 'view_frieze':
      return frieze(w, h, pick, t, step, speed, since);
    case 'view_rain':
      return rain(w, h, pick, t, step, speed, since);
    case 'view_warp':
      return warp(w, h, pick, t, speed);
    case 'view_rings':
      return rings(w, h, pick, t, step, speed);
    case 'view_column':
      return column(w, h, pick, t, step, speed, since);
    case 'view_mosaic':
      return mosaic(w, h, pick, step);
    case 'view_globe':
      return globe(w, h, pick, t, step, speed);
    case 'view_stack':
      return stack(w, h, pick, t, beat);
    case 'view_helix':
      return helix(w, h, pick, t, speed);
    case 'view_herd':
      return herd(w, h, pick, t, step, speed, since);
    case 'view_pendulum':
      return pendulum(w, h, pick, t, step, speed);
    case 'view_script':
      return script(w, h, pick, beat);
    case 'view_carousel':
      return carousel(w, h, pick, beat);
    case 'view_ripple':
      return ripple(w, h, pick, t, beat, since);
    case 'view_atom':
      return atom(w, h, pick, t, step, beat, speed);
    case 'view_sea':
      return sea(w, h, pick, t, step, speed, since);
    case 'view_bloom':
      return bloom(w, h, pick, t, beat, since);
    case 'view_cairn':
      return cairn(w, h, pick, beat, since);
    case 'view_wallpaper':
      return wallpaper(w, h, pick, t, beat, since);
    case 'view_school':
      return school(w, h, pick, t, speed, since);
    case 'view_burst':
      return burst(w, h, pick, beat, since);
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
  const s = Math.max(Math.min(maxScale, Math.max(1, fit)), Math.min(live.length > 120 ? 2.4 : 1.5, legible));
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
