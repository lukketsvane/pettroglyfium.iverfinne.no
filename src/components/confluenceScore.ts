import type { ArchiveCollectionId } from '../audio/petroglyphLib';
import type { PetroglyphLookId, PetroglyphSceneComposition } from '../types/mastering';

export const CONFLUENCE_TRACK_ID = 'confluence';
export const CONFLUENCE_DURATION = 550.53;

export const COLLECTION_BLIND_SCENES: ReadonlySet<PetroglyphSceneComposition> = new Set<PetroglyphSceneComposition>([
  'sentinel',
  'outline_river',
  'diagonal_ascent',
  'vertical_twin',
  'cross_rosette',
  'triskelion',
  'cosmogram_swarm',
  'chorus_clash',
  'fractal_spiral',
  'tunnel_mandala',
  'radial_ring',
  'tapestry',
  'quartet',
  'kaleidoscope',
  'lattice',
  'nested',
  'mirror',
  'hero',
  'pentagram',
  'quad',
  'dissolve',
  'chorus',
  'monolith_tree',
]);

export type ConfluenceCamera = 'hold' | 'push' | 'pull' | 'dive' | 'drift' | 'rise' | 'sink' | 'converge';

export interface ConfluenceSplit {
  collection: ArchiveCollectionId;
  composition?: PetroglyphSceneComposition;
  mirror?: boolean;
  solo?: 'left' | 'right';
  merge?: boolean;
}

export interface ConfluenceCue {
  at: number;
  label: string;
  composition: PetroglyphSceneComposition;
  collection: ArchiveCollectionId;
  blackout?: boolean;
  look?: PetroglyphLookId;
  split?: ConfluenceSplit;
  camera?: ConfluenceCamera;
  zoom?: number;
  span?: number;
  energy?: number;
  fade?: number;
  iris?: number;
  hit?: number;
  flash?: number;
  jump?: readonly number[];
  jumpEvery?: number;
  strobe?: boolean;
  spin?: number;
  echo?: number;
  depth?: number;
  montage?: readonly PetroglyphSceneComposition[];
  montageEvery?: number;
  dissolve?: number;
}

export interface ConfluenceShot {
  zoom: number;
  panX: number;
  panY: number;
  black: number;
  flash: number;
  energy: number;
  iris: number;
  irisX: number;
  irisY: number;
  angle: number;
  echo: number;
  depth: number;
  progress: number;
}

type Shot = Omit<ConfluenceCue, 'at' | 'label' | 'composition' | 'collection' | 'blackout'>;

const cue = (
  at: number,
  label: string,
  composition: PetroglyphSceneComposition,
  collection: ArchiveCollectionId,
  shot: Shot = {}
): ConfluenceCue => ({ at, label, composition, collection, ...shot });

const dark = (at: number, label: string, close: { fade?: number; iris?: number } = {}): ConfluenceCue => ({
  at,
  label,
  composition: 'nn_monolith',
  collection: 'all',
  blackout: true,
  ...close,
});

const paper = 'paper' as const;
const twin = (collection: ArchiveCollectionId, extra: Omit<ConfluenceSplit, 'collection'> = {}): ConfluenceSplit => ({
  collection,
  ...extra,
});

export const CONFLUENCE_CUES: readonly ConfluenceCue[] = [
  cue(0, 'I · Kjelde', 'nn_monolith', 'entire_corpus_highlight', { camera: 'hold', energy: 0.65, iris: 3.2 }),
  dark(12.31, 'I · Stille', { fade: 1.8 }),
  cue(18.62, 'I · Andre kjelde', 'idea_chamber_solo', 'humans', { camera: 'hold', energy: 0.7 }),
  dark(24.8, 'I · Stille', { fade: 0.6 }),
  cue(30.86, 'I · Glimt', 'idea_poetic_relics', 'ships', { camera: 'hold', energy: 0.65, fade: 2.4 }),

  cue(35.53, 'II · Første straum', 'adaptive_ensemble', 'all', { camera: 'hold', energy: 0.85, dissolve: 1 }),
  cue(44.95, 'II · To elvar', 'view_sea', 'ships', { camera: 'hold', energy: 0.88, dissolve: 0.9 }),
  cue(53.2, 'II · Fossar', 'view_rain', 'ships', { camera: 'hold', energy: 0.92, dissolve: 0.9 }),
  cue(61.21, 'II · Straumdrag', 'idea_three_registers', 'humans', { camera: 'hold', energy: 0.95, dissolve: 0.8 }),
  dark(66.39, 'II · Pust'),

  cue(67.43, 'III · Samløp', 'nn_cross_corpus', 'cross_corpus_matches', { camera: 'hold', energy: 1.0 }),
  cue(73.4, 'III · Krusning', 'view_grid', 'all', { camera: 'hold', energy: 1.0 }),
  cue(77.46, 'III · Tunnel', 'idea_heraldic_totem', 'ships', { camera: 'hold', energy: 1.02 }),
  cue(81.71, 'III · Skjold', 'idea_oculus_ring_dance', 'humans', { camera: 'hold', energy: 0.95, dissolve: 0.7 }),
  cue(83.82, 'III · Stilla', 'idea_poetic_relics', 'ships', { camera: 'hold', energy: 0.72 }),

  cue(86.01, 'IV · Hovudstraumen', 'adaptive_ensemble', 'all', { camera: 'hold', energy: 1.08 }),
  cue(94.2, 'IV · Rutenett', 'view_grid', 'world', { camera: 'hold', energy: 1.05 }),
  cue(102.24, 'IV · Vev', 'view_frieze', 'world', { camera: 'hold', energy: 1.05, dissolve: 0.8 }),
  cue(110.39, 'IV · Flokk', 'view_herd', 'animals', { camera: 'hold', energy: 1.08 }),
  cue(118.58, 'IV · Frise', 'idea_fjord_armada', 'ships', { camera: 'hold', energy: 1.08 }),
  cue(126.48, 'IV · Klode', 'view_column', 'world', { camera: 'hold', energy: 1.08, dissolve: 0.8 }),
  cue(134.33, 'IV · Tunnel', 'nn_monolith', 'all', { camera: 'hold', energy: 1.1 }),
  cue(142.45, 'IV · Kvervel', 'idea_ship_medallion', 'all', { camera: 'hold', energy: 1.1 }),
  cue(150.33, 'IV · Slektsky', 'view_carousel', 'animals', { camera: 'hold', energy: 1.08, dissolve: 0.8 }),
  cue(154.34, 'IV · Skjold', 'nn_totem_pillar', 'humans', { camera: 'hold', energy: 1.1 }),
  cue(158.57, 'IV · Fall', 'idea_chamber_solo', 'ships', { camera: 'hold', energy: 1.05 }),
  dark(160.06, 'IV · Brot'),
  cue(161.98, 'IV · Attkome', 'nn_monolith', 'entire_corpus_highlight', { camera: 'hold', energy: 1.1 }),
  cue(166.35, 'IV · Fase', 'view_pendulum', 'all', { camera: 'hold', energy: 1.08 }),
  cue(174.75, 'IV · Kaleidoskop', 'idea_heraldic_totem', 'world', { camera: 'hold', energy: 1.08, dissolve: 0.8 }),
  cue(182.79, 'IV · Oppstiging', 'view_column', 'humans', { camera: 'hold', energy: 1.05 }),
  cue(188.78, 'IV · Stjernekart', 'idea_poetic_relics', 'world', { camera: 'hold', energy: 0.9, dissolve: 0.8 }),
  dark(195.51, 'IV · Pust'),
  cue(196.05, 'IV · Krasj', 'idea_ship_medallion', 'symbols', { camera: 'hold', energy: 0.92 }),

  cue(199.55, 'V · Delta', 'idea_chamber_solo', 'humans', { look: paper, camera: 'hold', energy: 0.8, iris: 1.5 }),
  cue(214.9, 'V · Skrift', 'idea_spoken_dialogue', 'symbols', { look: paper, camera: 'hold', energy: 0.72, dissolve: 0.9 }),
  cue(223.1, 'V · Kart', 'idea_three_registers', 'world', { look: paper, camera: 'hold', energy: 0.72, dissolve: 0.9 }),
  cue(231.34, 'V · Oppslag', 'nn_cross_corpus', 'humans', { look: paper, camera: 'hold', energy: 0.76, dissolve: 0.9 }),
  cue(239.51, 'V · Mønster', 'view_grid', 'symbols', { look: paper, camera: 'hold', energy: 0.76, dissolve: 0.9 }),
  cue(247.48, 'V · Veggmåleri', 'idea_heraldic_totem', 'all', { look: paper, camera: 'hold', energy: 0.8, dissolve: 0.9 }),
  cue(255.54, 'V · Tre', 'idea_poetic_relics', 'world', { look: paper, camera: 'hold', energy: 0.76, dissolve: 0.9 }),
  cue(263.94, 'V · Blom', 'view_bloom', 'world', { look: paper, camera: 'hold', energy: 0.8, dissolve: 0.9 }),
  cue(272.21, 'V · Rosett', 'idea_oculus_ring_dance', 'symbols', { look: paper, camera: 'hold', energy: 0.8, dissolve: 0.9 }),
  cue(280.75, 'V · Venting', 'nn_monolith', 'symbols', { look: paper, camera: 'hold', energy: 0.72, dissolve: 1 }),

  cue(285.35, 'VI · Stigande vatn', 'view_sea', 'ships', { camera: 'hold', energy: 0.9 }),
  cue(297.01, 'VI · Stim', 'view_herd', 'animals', { look: 'water', camera: 'hold', energy: 0.95, dissolve: 1.0 }),
  cue(304.88, 'VI · To elvar', 'adaptive_ensemble', 'humans', { look: 'water', camera: 'hold', energy: 0.98, dissolve: 0.9 }),
  cue(312.75, 'VI · Bane', 'idea_ship_medallion', 'all', { camera: 'hold', energy: 1.0, dissolve: 1.0 }),
  cue(320.62, 'VI · Interferens', 'view_pendulum', 'world', { camera: 'hold', energy: 1.0 }),
  cue(328.56, 'VI · Varde', 'nn_totem_pillar', 'humans', { camera: 'hold', energy: 1.02 }),
  cue(336.76, 'VI · Prosesjon', 'idea_fjord_armada', 'ships', { camera: 'hold', energy: 1.04 }),
  cue(345.02, 'VI · Trefot', 'idea_three_registers', 'humans', { camera: 'hold', energy: 1.05 }),
  cue(353.06, 'VI · Frise', 'view_frieze', 'world', { camera: 'hold', energy: 1.06 }),
  cue(361.19, 'VI · Ringar', 'idea_oculus_ring_dance', 'animals', { camera: 'hold', energy: 1.08 }),
  cue(369.45, 'VI · Mosaikk', 'view_grid', 'all', { camera: 'hold', energy: 1.08 }),
  cue(377.35, 'VI · Slekt', 'view_column', 'humans', { camera: 'hold', energy: 1.08 }),
  cue(385.52, 'VI · Vev', 'idea_heraldic_totem', 'all', { camera: 'hold', energy: 1.1 }),
  cue(393.44, 'VI · Kjerne', 'view_carousel', 'symbols', { camera: 'hold', energy: 1.1 }),
  cue(397.48, 'VI · Spiral', 'nn_monolith', 'animals', { camera: 'hold', energy: 1.12 }),
  cue(401.47, 'VI · Kor', 'adaptive_ensemble', 'humans', { camera: 'hold', energy: 1.12 }),
  cue(405.4, 'VI · Djupn', 'idea_ship_medallion', 'ships', { camera: 'hold', energy: 1.12 }),
  cue(409.53, 'VI · Flod', 'view_sea', 'ships', { camera: 'hold', energy: 1.15 }),
  cue(413.66, 'VI · Kverv', 'view_bloom', 'all', { camera: 'hold', energy: 1.15 }),
  cue(417.82, 'VI · Skjold', 'idea_heraldic_totem', 'humans', { camera: 'hold', energy: 1.15 }),
  cue(421.77, 'VI · Djupfart', 'view_column', 'all', { camera: 'hold', energy: 1.15 }),
  cue(425.85, 'VI · Smell', 'nn_monolith', 'all', { camera: 'hold', energy: 1.15 }),
  cue(429.82, 'VI · Fase', 'view_pendulum', 'all', { camera: 'hold', energy: 1.12 }),
  cue(433.87, 'VI · Blink', 'nn_cross_corpus', 'ships', { camera: 'hold', energy: 1.1 }),

  cue(434.98, 'VII · Tvillingar', 'nn_cross_corpus', 'cross_corpus_matches', { look: 'plum', camera: 'hold', energy: 0.95, dissolve: 0.9 }),
  cue(438.07, 'VII · Spegel', 'vertical_twin', 'cross_corpus_matches', { look: 'plum', camera: 'hold', energy: 0.98, dissolve: 0.8 }),
  cue(442.01, 'VII · Par', 'idea_chamber_solo', 'cross_corpus_matches', { look: 'ochre', camera: 'hold', energy: 0.98, dissolve: 0.9 }),
  cue(446.1, 'VII · Møte', 'idea_spoken_dialogue', 'cross_corpus_matches', { look: 'ochre', camera: 'hold', energy: 1.0, dissolve: 0.9 }),

  cue(450.17, 'VIII · Samløpet', 'adaptive_ensemble', 'all', { look: 'ember', camera: 'hold', energy: 1.15, dissolve: 0.7 }),
  cue(454.16, 'VIII · Spegling', 'idea_heraldic_totem', 'ships', { look: 'ember', camera: 'hold', energy: 1.15 }),
  cue(458.25, 'VIII · Spiral', 'idea_ship_medallion', 'all', { look: 'ember', camera: 'hold', energy: 1.15, dissolve: 0.7 }),
  cue(462.31, 'VIII · Klode', 'view_herd', 'animals', { look: 'ember', camera: 'hold', energy: 1.15 }),
  cue(466.42, 'VIII · Topp', 'nn_monolith', 'entire_corpus_highlight', { look: paper, camera: 'hold', energy: 1.18 }),
  cue(470.41, 'VIII · Djupfart', 'view_column', 'all', { camera: 'hold', energy: 1.18, dissolve: 0.7 }),
  cue(474.57, 'VIII · Sol', 'idea_oculus_ring_dance', 'world', { camera: 'hold', energy: 1.18 }),
  cue(478.63, 'VIII · Montasje', 'view_grid', 'all', { camera: 'hold', energy: 1.18 }),
  cue(482.74, 'VIII · Blink', 'nn_totem_pillar', 'all', { camera: 'hold', energy: 1.15 }),
  cue(484.83, 'VIII · Lyft', 'view_carousel', 'humans', { camera: 'hold', energy: 1.12 }),
  cue(490.82, 'VIII · Bane', 'view_pendulum', 'all', { camera: 'hold', energy: 1.12 }),
  cue(494.84, 'VIII · Siste flaum', 'idea_fjord_armada', 'all', { camera: 'hold', energy: 1.12 }),

  cue(498.86, 'Koda · Utløp', 'view_frieze', 'ships', { camera: 'hold', energy: 0.92, dissolve: 0.9 }),
  cue(507.8, 'Koda · Fossar', 'view_rain', 'ships', { camera: 'hold', energy: 0.8, dissolve: 1 }),
  cue(516.55, 'Koda · Figur', 'idea_poetic_relics', 'world', { look: 'ochre', camera: 'hold', energy: 0.7, dissolve: 1.2 }),
  dark(520.82, 'Koda · Stille', { fade: 1 }),
  cue(522.43, 'Koda · Teikn', 'idea_chamber_solo', 'symbols', { camera: 'hold', energy: 0.6, fade: 1.6 }),
  cue(524.84, 'Koda · Siste ferd', 'view_sea', 'ships', { look: 'water', camera: 'hold', energy: 0.7, dissolve: 1.2 }),
  dark(534.55, 'Koda · Stille', { iris: 3.6 }),
  cue(536.03, 'Koda · Ekko', 'idea_poetic_relics', 'ships', { camera: 'hold', energy: 0.58 }),
  cue(540.58, 'Koda · Kjelde', 'nn_monolith', 'ships', { camera: 'hold', energy: 0.55 }),
  dark(547.41, 'Koda · Mørke', { iris: 5 }),
];

function cueIndex(t: number): number {
  let lo = 0;
  let hi = CONFLUENCE_CUES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (CONFLUENCE_CUES[mid].at <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function getConfluenceCue(t: number): ConfluenceCue {
  return CONFLUENCE_CUES[cueIndex(t)];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => v * v * (3 - 2 * v);
const soloX = (c: ConfluenceCue) => (c.split?.solo === 'left' ? 0.25 : c.split?.solo === 'right' ? 0.75 : 0.5);

export function getConfluenceShot(t: number): ConfluenceShot {
  const i = cueIndex(t);
  const c = CONFLUENCE_CUES[i];
  const next = CONFLUENCE_CUES[i + 1];
  if (c.blackout) {
    return {
      zoom: 1,
      panX: 0,
      panY: 0,
      black: 1,
      flash: 0,
      energy: c.energy ?? 1,
      iris: 0,
      irisX: 0.5,
      irisY: 0.5,
      angle: 0,
      echo: 0,
      depth: 0,
      progress: 0,
    };
  }
  const since = Math.max(0, t - c.at);
  const until = (next?.at ?? CONFLUENCE_DURATION) - t;
  const p = clamp01(since / Math.max(0.001, (next?.at ?? CONFLUENCE_DURATION) - c.at));
  const e = smooth(p);
  const span = c.span ?? 0.2;
  let zoom = c.zoom ?? 1;
  let panX = 0;
  let panY = 0;
  switch (c.camera) {
    case 'push':
      zoom *= 1 + span * e;
      break;
    case 'pull':
      zoom *= 1 + span * (1 - e);
      break;
    case 'dive':
      zoom *= 1 + span * p ** 2.6;
      break;
    case 'drift':
      zoom *= 1 + 0.03 * Math.sin(t * 0.57);
      panX = 0.035 * Math.sin(t * 0.48 + i);
      panY = 0.025 * Math.sin(t * 0.37 + i * 1.7);
      break;
    case 'rise':
      panY = 0.07 - 0.14 * e;
      break;
    case 'sink':
      panY = -0.05 + 0.12 * e;
      break;
    case 'converge':
      zoom *= 1 + 0.1 * e;
      panX = (c.span ?? 0.06) * e;
      break;
  }
  if (c.hit) zoom *= 1 + c.hit * Math.exp(-since / 0.22);
  const fadeIn = c.fade ? 1 - smooth(clamp01(since / c.fade)) : 0;
  const fadeOut = next?.blackout && next.fade ? smooth(clamp01(1 - until / next.fade)) : 0;
  const irisOpen = c.iris ? smooth(clamp01(since / c.iris)) : 1;
  const irisClose = next?.blackout && next.iris ? 1 - smooth(clamp01(1 - until / next.iris)) : 1;
  return {
    zoom,
    panX,
    panY,
    black: Math.max(fadeIn, fadeOut),
    flash: c.flash ? c.flash * Math.exp(-since / 0.11) : 0,
    energy: c.energy ?? 1,
    iris: Math.min(irisOpen, irisClose),
    irisX: soloX(c),
    irisY: 0.5,
    angle: (c.spin ?? 0) * since,
    echo: c.echo ?? 0,
    depth: c.depth ?? 0,
    progress: e,
  };
}

export function confluenceComposition(c: ConfluenceCue, kicks: number): PetroglyphSceneComposition {
  if (!c.montage?.length) return c.composition;
  return c.montage[Math.floor(kicks / (c.montageEvery ?? 1)) % c.montage.length];
}

export interface DirectorMove {
  angle: number;
  depth: number;
  dx: number;
  dy: number;
  offX?: number;
  offY?: number;
}

export function directPlacements<T extends { x: number; y: number; size: number }>(
  list: readonly T[],
  pw: number,
  ph: number,
  move: DirectorMove
): T[] {
  const cx = pw / 2;
  const cy = ph / 2;
  const cos = Math.cos(move.angle);
  const sin = Math.sin(move.angle);
  const sizes = move.depth > 0 ? list.map((f) => f.size).sort((p, q) => p - q) : [];
  const median = sizes.length ? sizes[sizes.length >> 1] || 1 : 1;
  return list.map((f) => {
    const rx = f.x - cx;
    const ry = f.y - cy;
    const k = move.depth > 0 ? 1 + move.depth * (Math.sqrt(f.size / median) - 1) : 1;
    return {
      ...f,
      x: (move.offX ?? 0) + cx + rx * cos - ry * sin + move.dx * k,
      y: (move.offY ?? 0) + cy + rx * sin + ry * cos + move.dy * k,
    };
  });
}
