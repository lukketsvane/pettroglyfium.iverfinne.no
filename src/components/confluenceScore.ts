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
  cue(0, 'I · Kjelde', 'inspo_hollow_rosette', 'entire_corpus_highlight', { split: twin('world', { solo: 'left' }), camera: 'push', zoom: 1.1, span: 0.25, energy: 0.6, iris: 3.9 }),
  dark(12.31, 'I · Stille', { fade: 1.8 }),
  cue(18.62, 'I · Andre kjelde', 'inspo_sanctuary_mural', 'entire_corpus_highlight', { split: twin('world', { solo: 'right' }), camera: 'pull', zoom: 1.15, span: 0.3, energy: 0.65 }),
  dark(24.8, 'I · Stille', { fade: 0.6 }),
  cue(30.86, 'I · Glimt', 'view_bloom', 'ships', { split: twin('world'), camera: 'drift', zoom: 1.25, energy: 0.55, fade: 4.6, echo: 0.3 }),

  cue(35.53, 'II · Første straum', 'nn_twin_vortex', 'ships', { split: twin('world'), camera: 'converge', energy: 0.85, hit: 0.06, dissolve: 1 }),
  cue(44.95, 'II · To elvar', 'inspo_solar_river', 'ships', { split: twin('world'), camera: 'rise', energy: 0.9, depth: 0.7, dissolve: 0.8 }),
  cue(53.2, 'II · Fossar', 'view_rain', 'ships', { split: twin('world'), camera: 'hold', energy: 0.95, dissolve: 0.8 }),
  cue(61.21, 'II · Straumdrag', 'outline_river', 'humans', { split: twin('world', { merge: true }), camera: 'push', span: 0.2, energy: 1.05, dissolve: 0.6 }),
  dark(66.39, 'II · Pust'),

  cue(67.43, 'III · Samløp', 'vj_mirror', 'all', { camera: 'pull', span: 0.35, energy: 1.1, hit: 0.18, flash: 0.4, spin: 0.05 }),
  cue(73.4, 'III · Krusning', 'view_ripple', 'all', { camera: 'push', span: 0.2, energy: 1.1, spin: 0.08 }),
  cue(77.46, 'III · Tunnel', 'tunnel_mandala', 'ships', { camera: 'push', span: 0.25, energy: 1.1, spin: 0.25, jump: [1, 1.25], jumpEvery: 4 }),
  cue(81.71, 'III · Skjold', 'idea_oculus_ring_dance', 'humans', { camera: 'hold', energy: 1, dissolve: 0.5 }),
  cue(83.82, 'III · Stilla', 'idea_poetic_relics', 'ships', { camera: 'dive', zoom: 1.0, span: 0.65, energy: 0.7 }),

  cue(86.01, 'IV · Hovudstraumen', 'idea_twin_gyres', 'all', { camera: 'pull', span: 0.3, energy: 1.2, hit: 0.2, flash: 0.45, spin: 0.12 }),
  cue(94.2, 'IV · Rutenett', 'view_grid', 'world', { camera: 'hold', energy: 1.2, jump: [1, 1.35], jumpEvery: 4 }),
  cue(102.24, 'IV · Vev', 'idea_twin_migration', 'world', { camera: 'rise', zoom: 1.0, energy: 1.2, dissolve: 0.7 }),
  cue(110.39, 'IV · Flokk', 'view_herd', 'animals', { camera: 'hold', energy: 1.25, jump: [1, 1.2], jumpEvery: 4 }),
  cue(118.58, 'IV · Frise', 'idea_brick_ship_frieze', 'ships', { camera: 'push', span: 0.12, energy: 1.25 }),
  cue(126.48, 'IV · Klode', 'view_globe', 'world', { camera: 'push', span: 0.15, energy: 1.25, dissolve: 0.6 }),
  cue(134.33, 'IV · Tunnel', 'tunnel_mandala', 'all', { camera: 'push', span: 0.35, energy: 1.35, hit: 0.1, flash: 0.15, spin: 0.3, echo: 0.4 }),
  cue(142.45, 'IV · Kvervel', 'idea_hourglass_monolith', 'all', { camera: 'drift', zoom: 1.02, energy: 1.35, jump: [1, 1.2] }),
  cue(150.33, 'IV · Slektsky', 'idea_butterfly_portal', 'animals', { camera: 'push', span: 0.15, energy: 1.35, dissolve: 0.6 }),
  cue(154.34, 'IV · Skjold', 'cross_rosette', 'humans', { camera: 'hold', zoom: 1.05, energy: 1.4, hit: 0.08, jump: [1, 1.25, 1.5] }),
  cue(158.57, 'IV · Fall', 'vj_mirror', 'ships', { camera: 'dive', span: 0.6, energy: 1.4, strobe: true }),
  dark(160.06, 'IV · Brot'),
  cue(161.98, 'IV · Attkome', 'view_warp', 'entire_corpus_highlight', { camera: 'hold', energy: 1.3, hit: 0.18, flash: 0.5 }),
  cue(166.35, 'IV · Fase', 'vj_phase_field', 'all', { camera: 'drift', zoom: 1.2, energy: 1.3, jump: [1, 1.4], jumpEvery: 4 }),
  cue(174.75, 'IV · Kaleidoskop', 'nn_sacred_clusters', 'world', { camera: 'push', span: 0.25, energy: 1.3, spin: 0.1, dissolve: 0.6 }),
  cue(182.79, 'IV · Oppstiging', 'view_helix', 'humans', { camera: 'rise', energy: 1.25 }),
  cue(188.78, 'IV · Stjernekart', 'inspo_geodesic_map', 'world', { camera: 'hold', energy: 0.95, dissolve: 0.7 }),
  dark(195.51, 'IV · Pust'),
  cue(196.05, 'IV · Krasj', 'radial_ring', 'symbols', { camera: 'pull', span: 0.5, energy: 0.9, hit: 0.22, flash: 0.75, spin: 0.2 }),

  cue(199.55, 'V · Delta', 'inspo_lineage_spire', 'humans', { look: paper, camera: 'rise', zoom: 1.05, energy: 0.85, iris: 1.5 }),
  cue(214.9, 'V · Skrift', 'view_script', 'symbols', { look: paper, camera: 'hold', energy: 0.7, dissolve: 0.8 }),
  cue(223.1, 'V · Kart', 'idea_shadow_zig_zag', 'world', { look: paper, camera: 'push', span: 0.1, energy: 0.7, dissolve: 0.9 }),
  cue(231.34, 'V · Oppslag', 'nn_contact_sheet', 'humans', { look: paper, split: twin('world'), camera: 'hold', energy: 0.75, dissolve: 0.8 }),
  cue(239.51, 'V · Mønster', 'idea_void_chasm', 'symbols', { look: paper, camera: 'drift', energy: 0.75, dissolve: 0.8 }),
  cue(247.48, 'V · Veggmåleri', 'idea_chevron_pyramid', 'all', { look: paper, camera: 'drift', energy: 0.8, dissolve: 0.9 }),
  cue(255.54, 'V · Tre', 'inspo_phylogeny_cloud', 'world', { look: paper, camera: 'hold', zoom: 1.06, energy: 0.75, spin: 0.05, dissolve: 0.9 }),
  cue(263.94, 'V · Blom', 'view_bloom', 'world', { look: paper, camera: 'hold', zoom: 1.05, energy: 0.8, dissolve: 0.8 }),
  cue(272.21, 'V · Rosett', 'inspo_hollow_rosette', 'symbols', { look: paper, camera: 'push', span: 0.22, energy: 0.8, spin: 0.08, dissolve: 0.8 }),
  cue(280.75, 'V · Venting', 'nn_monolith', 'symbols', { look: paper, camera: 'dive', zoom: 1.2, span: 0.9, energy: 0.7, dissolve: 1 }),

  cue(285.35, 'VI · Stigande vatn', 'view_sea', 'ships', { camera: 'rise', energy: 0.9, hit: 0.12, flash: 0.3 }),
  cue(297.01, 'VI · Stim', 'view_school', 'animals', { look: 'water', camera: 'drift', energy: 0.95, dissolve: 1.1 }),
  cue(304.88, 'VI · To elvar', 'outline_river', 'humans', { look: 'water', split: twin('world'), camera: 'rise', energy: 1, depth: 0.7, dissolve: 0.8 }),
  cue(312.75, 'VI · Bane', 'view_atom', 'all', { camera: 'pull', span: 0.15, energy: 1, dissolve: 1.0 }),
  cue(320.62, 'VI · Interferens', 'view_pendulum', 'world', { camera: 'hold', energy: 1 }),
  cue(328.56, 'VI · Varde', 'idea_shadow_zig_zag', 'humans', { camera: 'hold', energy: 1.05 }),
  cue(336.76, 'VI · Prosesjon', 'vj_spiral', 'ships', { split: twin('world'), camera: 'converge', energy: 1.05 }),
  cue(345.02, 'VI · Trefot', 'idea_quad_tree_tapestry', 'humans', { camera: 'drift', zoom: 1.0, energy: 1.1, spin: 0.08 }),
  cue(353.06, 'VI · Frise', 'idea_brick_ship_frieze', 'world', { camera: 'hold', energy: 1.1 }),
  cue(361.19, 'VI · Ringar', 'view_rings', 'animals', { camera: 'pull', span: 0.2, energy: 1.15 }),
  cue(369.45, 'VI · Mosaikk', 'view_mosaic', 'all', { camera: 'drift', energy: 1.2, jump: [1, 1.3] }),
  cue(377.35, 'VI · Slekt', 'view_stack', 'humans', { camera: 'hold', energy: 1.2 }),
  cue(385.52, 'VI · Vev', 'vj_hex_weave', 'all', { camera: 'drift', zoom: 1.25, energy: 1.25, jump: [1, 1.5] }),
  cue(393.44, 'VI · Kjerne', 'view_carousel', 'symbols', { camera: 'hold', energy: 1.25 }),
  cue(397.48, 'VI · Spiral', 'fractal_spiral', 'animals', { camera: 'push', span: 0.2, energy: 1.3, spin: 0.15 }),
  cue(401.47, 'VI · Kor', 'chorus_clash', 'humans', { camera: 'hold', zoom: 1.05, energy: 1.3, montage: ['chorus_clash', 'view_ripple', 'quartet', 'view_atom', 'view_burst'], montageEvery: 2 }),
  cue(405.4, 'VI · Djupn', 'tunnel_mandala', 'ships', { camera: 'dive', span: 0.6, energy: 1.35, strobe: true, spin: 0.4, echo: 0.35 }),
  cue(409.53, 'VI · Flod', 'vj_mirror', 'ships', { camera: 'pull', span: 0.3, energy: 1.4, hit: 0.2, flash: 0.45, spin: 0.05, jump: [1, 1.3], jumpEvery: 4 }),
  cue(413.66, 'VI · Kverv', 'view_bloom', 'all', { camera: 'push', zoom: 1.05, span: 0.15, energy: 1.4, spin: 0.15, echo: 0.3 }),
  cue(417.82, 'VI · Skjold', 'cross_rosette', 'humans', { camera: 'hold', zoom: 1.05, energy: 1.4, jump: [1, 1.25, 1.5] }),
  cue(421.77, 'VI · Djupfart', 'view_warp', 'all', { camera: 'hold', energy: 1.4 }),
  cue(425.85, 'VI · Smell', 'view_burst', 'all', { camera: 'push', span: 0.2, energy: 1.4, hit: 0.1 }),
  cue(429.82, 'VI · Fase', 'vj_phase_field', 'all', { camera: 'hold', zoom: 1.15, energy: 1.4, montage: ['vj_phase_field', 'view_pendulum', 'vj_hex_weave', 'view_grid'], montageEvery: 2 }),
  cue(433.87, 'VI · Blink', 'vj_mirror', 'ships', { camera: 'push', span: 0.2, energy: 1.4, strobe: true }),

  cue(434.98, 'VII · Tvillingar', 'nn_cross_corpus', 'cross_corpus_matches', { look: 'plum', camera: 'hold', energy: 1, dissolve: 0.9 }),
  cue(438.07, 'VII · Spegel', 'vertical_twin', 'cross_corpus_matches', { look: 'plum', split: twin('cross_corpus_matches', { mirror: true }), camera: 'hold', energy: 1.05, dissolve: 0.7 }),
  cue(442.01, 'VII · Par', 'inspo_hollow_rosette', 'cross_corpus_matches', { look: 'ochre', split: twin('cross_corpus_matches', { mirror: true }), camera: 'push', span: 0.3, energy: 1.05, dissolve: 0.9 }),
  cue(446.1, 'VII · Møte', 'inspo_sanctuary_mural', 'cross_corpus_matches', { look: 'ochre', split: twin('cross_corpus_matches', { mirror: true, merge: true }), camera: 'push', span: 0.25, energy: 1.15, dissolve: 0.8 }),

  cue(450.17, 'VIII · Samløpet', 'idea_chevron_pyramid', 'all', { look: 'ember', camera: 'pull', span: 0.2, energy: 1.45, hit: 0.2, flash: 0.5, dissolve: 0.5 }),
  cue(454.16, 'VIII · Spegling', 'vj_mirror', 'ships', { look: 'ember', camera: 'push', span: 0.15, energy: 1.45, spin: 0.06, jump: [1, 1.35] }),
  cue(458.25, 'VIII · Spiral', 'idea_twin_gyres', 'all', { look: 'ember', camera: 'push', span: 0.12, energy: 1.45, spin: 0.08, dissolve: 0.6 }),
  cue(462.31, 'VIII · Klode', 'view_globe', 'animals', { look: 'ember', camera: 'hold', energy: 1.45, jump: [1, 1.2, 1.4] }),
  cue(466.42, 'VIII · Topp', 'tunnel_mandala', 'entire_corpus_highlight', { look: paper, camera: 'push', span: 0.3, energy: 1.5, hit: 0.14, flash: 0.35, spin: 0.3 }),
  cue(470.41, 'VIII · Djupfart', 'view_warp', 'all', { camera: 'hold', energy: 1.5, dissolve: 0.5 }),
  cue(474.57, 'VIII · Sol', 'idea_solar_wall', 'world', { camera: 'pull', span: 0.2, energy: 1.5, spin: 0.08 }),
  cue(478.63, 'VIII · Montasje', 'vj_hex_weave', 'all', { camera: 'hold', zoom: 1.02, energy: 1.5, montage: ['vj_hex_weave', 'vj_mirror', 'idea_twin_gyres', 'idea_butterfly_portal', 'idea_chevron_pyramid', 'idea_quad_tree_tapestry', 'idea_oculus_ring_dance', 'idea_hourglass_monolith', 'idea_solar_wall', 'idea_ship_medallion', 'view_globe', 'chorus_clash'], montageEvery: 1 }),
  cue(482.74, 'VIII · Blink', 'vj_mirror', 'all', { camera: 'push', span: 0.2, energy: 1.5, strobe: true }),
  cue(484.83, 'VIII · Lyft', 'view_carousel', 'humans', { camera: 'hold', energy: 1.35 }),
  cue(490.82, 'VIII · Bane', 'vj_orbit', 'all', { camera: 'pull', span: 0.25, energy: 1.4, spin: 0.25, echo: 0.4 }),
  cue(494.84, 'VIII · Siste flaum', 'idea_butterfly_portal', 'all', { camera: 'push', span: 0.18, energy: 1.45, hit: 0.08, echo: 0.4 }),

  cue(498.86, 'Koda · Utløp', 'view_frieze', 'ships', { split: twin('world'), camera: 'sink', energy: 1, echo: 0.3, dissolve: 0.9 }),
  cue(507.8, 'Koda · Fossar', 'view_rain', 'ships', { split: twin('world'), camera: 'hold', energy: 0.8, echo: 0.4, dissolve: 1 }),
  cue(516.55, 'Koda · Figur', 'idea_poetic_relics', 'world', { look: 'ochre', camera: 'hold', zoom: 1.0, energy: 0.65, hit: 0.06, dissolve: 1.2 }),
  dark(520.82, 'Koda · Stille', { fade: 1 }),
  cue(522.43, 'Koda · Teikn', 'view_script', 'symbols', { camera: 'push', zoom: 1.05, span: 0.1, energy: 0.5, fade: 1.6 }),
  cue(524.84, 'Koda · Siste ferd', 'view_sea', 'ships', { look: 'water', camera: 'hold', energy: 0.7, echo: 0.3, dissolve: 1.2 }),
  dark(534.55, 'Koda · Stille', { iris: 3.6 }),
  cue(536.03, 'Koda · Ekko', 'inspo_hollow_rosette', 'ships', { split: twin('world', { solo: 'left' }), camera: 'hold', zoom: 1.15, energy: 0.55, hit: 0.05 }),
  cue(540.58, 'Koda · Kjelde', 'inspo_sanctuary_mural', 'ships', { split: twin('world', { solo: 'right' }), camera: 'pull', zoom: 1.1, span: 0.3, energy: 0.5 }),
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
