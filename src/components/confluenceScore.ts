import type { ArchiveCollectionId } from '../audio/petroglyphLib';
import type { PetroglyphSceneComposition } from '../types/mastering';

export const CONFLUENCE_TRACK_ID = 'confluence';
export const CONFLUENCE_DURATION = 550.53;

export type ConfluenceCamera = 'hold' | 'push' | 'pull' | 'dive' | 'drift' | 'rise' | 'sink';

export interface ConfluenceCue {
  at: number;
  label: string;
  composition: PetroglyphSceneComposition;
  collection: ArchiveCollectionId;
  blackout?: boolean;
  camera?: ConfluenceCamera;
  zoom?: number;
  span?: number;
  energy?: number;
  fade?: number;
  hit?: number;
  flash?: number;
}

export interface ConfluenceShot {
  zoom: number;
  panX: number;
  panY: number;
  black: number;
  flash: number;
  energy: number;
}

type Shot = Omit<ConfluenceCue, 'at' | 'label' | 'composition' | 'collection' | 'blackout'>;

const cue = (
  at: number,
  label: string,
  composition: PetroglyphSceneComposition,
  collection: ArchiveCollectionId,
  shot: Shot = {}
): ConfluenceCue => ({ at, label, composition, collection, ...shot });

const dark = (at: number, label: string, fade = 0): ConfluenceCue => ({
  at,
  label,
  composition: 'nn_monolith',
  collection: 'all',
  blackout: true,
  fade,
});

export const CONFLUENCE_CUES: readonly ConfluenceCue[] = [
  cue(0, 'I · Kjelde', 'nn_monolith', 'entire_corpus_highlight', { camera: 'push', zoom: 1.15, span: 0.25, energy: 0.6, fade: 3.9 }),
  dark(12.31, 'I · Stille', 1.8),
  cue(18.62, 'I · Andre kjelde', 'nn_monolith', 'symbols', { camera: 'pull', zoom: 1.2, span: 0.3, energy: 0.65 }),
  dark(24.8, 'I · Stille', 0.6),
  cue(30.86, 'I · Glimt', 'nn_echo_trail', 'ships', { camera: 'drift', zoom: 1.5, energy: 0.5, fade: 4.6 }),

  cue(35.53, 'II · Første straum', 'nn_echo_trail', 'ships', { camera: 'push', span: 0.18, energy: 0.85, hit: 0.06 }),
  cue(44.95, 'II · Ferd', 'vj_spiral', 'ships', { camera: 'pull', span: 0.2, energy: 0.85 }),
  cue(53.2, 'II · Elveløp', 'inspo_solar_river', 'ships', { camera: 'drift', zoom: 1.05, energy: 0.95 }),
  cue(61.21, 'II · Straumdrag', 'outline_river', 'ships', { camera: 'dive', span: 0.45, energy: 1.05 }),
  dark(66.39, 'II · Pust'),

  cue(67.43, 'III · Samløp', 'nn_twin_vortex', 'all', { camera: 'pull', span: 0.35, energy: 1.1, hit: 0.18, flash: 0.32 }),
  cue(77.46, 'III · Spegling', 'vj_mirror', 'ships', { camera: 'push', span: 0.2, energy: 1.1 }),
  cue(83.82, 'III · Stilla', 'nn_monolith', 'ships', { camera: 'dive', zoom: 1.3, span: 0.75, energy: 0.7 }),

  cue(86.01, 'IV · Hovudstraumen', 'fractal_spiral', 'all', { camera: 'pull', span: 0.3, energy: 1.2, hit: 0.2, flash: 0.4 }),
  cue(94.2, 'IV · Rutenett', 'vj_cellular_tiling', 'all', { camera: 'drift', zoom: 1.25, energy: 1.2 }),
  cue(102.24, 'IV · Vev', 'nn_ceremonial_tapestry', 'humans', { camera: 'rise', zoom: 1.1, energy: 1.2 }),
  cue(110.39, 'IV · Flokk', 'chorus_clash', 'animals', { camera: 'hold', energy: 1.25 }),
  cue(118.58, 'IV · Band', 'vj_traveling_bands', 'ships', { camera: 'push', zoom: 1.1, span: 0.25, energy: 1.25 }),
  cue(126.48, 'IV · Vaktar', 'sentinel', 'all', { camera: 'pull', span: 0.22, energy: 1.25 }),
  cue(134.33, 'IV · Tunnel', 'tunnel_mandala', 'all', { camera: 'push', span: 0.35, energy: 1.35, hit: 0.1 }),
  cue(142.45, 'IV · Kvervel', 'vj_hex_weave', 'all', { camera: 'drift', zoom: 1.2, energy: 1.35 }),
  cue(150.33, 'IV · Røyk', 'inspo_vortex_plume', 'animals', { camera: 'push', span: 0.2, energy: 1.35 }),
  cue(154.34, 'IV · Skjold', 'cross_rosette', 'humans', { camera: 'hold', zoom: 1.05, energy: 1.4, hit: 0.08 }),
  cue(158.57, 'IV · Fall', 'vj_mirror', 'ships', { camera: 'dive', span: 0.6, energy: 1.4 }),
  dark(160.06, 'IV · Brot'),
  cue(161.98, 'IV · Attkome', 'tunnel_mandala', 'entire_corpus_highlight', { camera: 'pull', span: 0.6, energy: 1.3, hit: 0.18, flash: 0.45 }),
  cue(166.35, 'IV · Fase', 'vj_phase_field', 'all', { camera: 'drift', zoom: 1.25, energy: 1.3 }),
  cue(174.75, 'IV · Tvillingvirvel', 'nn_twin_vortex', 'all', { camera: 'push', span: 0.25, energy: 1.3 }),
  cue(182.79, 'IV · Oppstiging', 'diagonal_ascent', 'humans', { camera: 'rise', energy: 1.25 }),
  cue(188.78, 'IV · Søyle', 'nn_totem_pillar', 'animals', { camera: 'rise', zoom: 1.05, energy: 0.95 }),
  dark(195.51, 'IV · Pust'),
  cue(196.05, 'IV · Krasj', 'radial_ring', 'symbols', { camera: 'pull', span: 0.5, energy: 0.9, hit: 0.2, flash: 0.55 }),

  cue(199.55, 'V · Delta', 'inspo_phylogeny_cloud', 'all', { camera: 'pull', zoom: 0.95, span: 0.25, energy: 0.85 }),
  cue(214.9, 'V · Horisont', 'vj_tree', 'ships', { camera: 'drift', zoom: 1.05, energy: 0.7 }),
  cue(231.34, 'V · Kontaktark', 'nn_contact_sheet', 'humans', { camera: 'hold', energy: 0.75 }),
  cue(239.51, 'V · Rosett', 'inspo_hollow_rosette', 'symbols', { camera: 'push', span: 0.2, energy: 0.7 }),
  cue(247.48, 'V · Ætt', 'inspo_lineage_spire', 'humans', { camera: 'rise', zoom: 1.05, energy: 0.75 }),
  cue(255.54, 'V · Tre', 'triskelion', 'humans', { camera: 'drift', zoom: 1.1, energy: 0.75 }),
  cue(263.94, 'V · Kart', 'inspo_geodesic_map', 'symbols', { camera: 'drift', energy: 0.8 }),
  cue(272.21, 'V · Kaleidoskop', 'nn_kaleidoscope', 'symbols', { camera: 'push', span: 0.25, energy: 0.8 }),
  cue(280.75, 'V · Venting', 'nn_monolith', 'symbols', { camera: 'dive', zoom: 1.2, span: 0.7, energy: 0.7 }),

  cue(285.35, 'VI · Stigande vatn', 'nn_quad_families', 'all', { camera: 'pull', span: 0.25, energy: 0.9, hit: 0.1, flash: 0.18 }),
  cue(297.01, 'VI · Band', 'vj_traveling_bands', 'ships', { camera: 'rise', zoom: 1.1, energy: 0.95 }),
  cue(312.75, 'VI · Elv', 'outline_river', 'humans', { camera: 'drift', energy: 1 }),
  cue(320.62, 'VI · Interferens', 'vj_density_interference', 'all', { camera: 'push', zoom: 1.1, span: 0.2, energy: 1 }),
  cue(328.56, 'VI · Oppstiging', 'diagonal_ascent', 'humans', { camera: 'rise', energy: 1.05 }),
  cue(336.76, 'VI · Nettverk', 'vj_network', 'all', { camera: 'pull', zoom: 1.05, span: 0.2, energy: 1.05 }),
  cue(345.02, 'VI · Trefot', 'vj_triskelion', 'humans', { camera: 'drift', zoom: 1.05, energy: 1.1 }),
  cue(349.04, 'VI · Sverm', 'cosmogram_swarm', 'ships', { camera: 'push', span: 0.2, energy: 1.1 }),
  cue(361.19, 'VI · Ring', 'radial_ring', 'animals', { camera: 'pull', span: 0.25, energy: 1.15 }),
  cue(369.45, 'VI · Celler', 'vj_cellular_tiling', 'all', { camera: 'rise', zoom: 1.2, energy: 1.2 }),
  cue(377.35, 'VI · Vaktar', 'sentinel', 'humans', { camera: 'push', span: 0.2, energy: 1.2 }),
  cue(385.52, 'VI · Vev', 'vj_hex_weave', 'all', { camera: 'drift', zoom: 1.25, energy: 1.25 }),
  cue(393.44, 'VI · Flaum', 'inspo_solar_river', 'all', { camera: 'rise', zoom: 1.05, energy: 1.25 }),
  cue(397.48, 'VI · Spiral', 'fractal_spiral', 'animals', { camera: 'push', span: 0.2, energy: 1.3 }),
  cue(401.47, 'VI · Kor', 'chorus_clash', 'humans', { camera: 'hold', zoom: 1.05, energy: 1.3, hit: 0.06 }),
  cue(405.4, 'VI · Djupn', 'tunnel_mandala', 'ships', { camera: 'dive', span: 0.6, energy: 1.35 }),
  cue(409.53, 'VI · Flod', 'vj_mirror', 'ships', { camera: 'pull', span: 0.3, energy: 1.4, hit: 0.18, flash: 0.35 }),
  cue(413.66, 'VI · Virvlar', 'nn_twin_vortex', 'all', { camera: 'push', zoom: 1.05, span: 0.15, energy: 1.4 }),
  cue(417.82, 'VI · Skjold', 'cross_rosette', 'humans', { camera: 'hold', zoom: 1.05, energy: 1.4, hit: 0.06 }),
  cue(421.77, 'VI · Vev', 'vj_hex_weave', 'all', { camera: 'drift', zoom: 1.3, energy: 1.4 }),
  cue(425.85, 'VI · Kjempe', 'sentinel', 'all', { camera: 'push', span: 0.2, energy: 1.4 }),
  cue(429.82, 'VI · Fase', 'vj_phase_field', 'all', { camera: 'rise', zoom: 1.2, energy: 1.4 }),

  cue(434.98, 'VII · Tvillingar', 'nn_cross_corpus', 'cross_corpus_matches', { camera: 'hold', energy: 1 }),
  cue(442.01, 'VII · Par', 'vertical_twin', 'cross_corpus_matches', { camera: 'push', span: 0.3, energy: 1.05 }),
  cue(446.1, 'VII · Spegel', 'vj_mirror', 'cross_corpus_matches', { camera: 'dive', span: 0.55, energy: 1.15 }),

  cue(450.17, 'VIII · Samløpet', 'inspo_sanctuary_mural', 'all', { camera: 'pull', span: 0.35, energy: 1.45, hit: 0.2, flash: 0.45 }),
  cue(454.16, 'VIII · Spegling', 'vj_mirror', 'ships', { camera: 'push', span: 0.15, energy: 1.45 }),
  cue(458.25, 'VIII · Spiral', 'fractal_spiral', 'all', { camera: 'push', span: 0.2, energy: 1.45 }),
  cue(462.31, 'VIII · Flokk', 'chorus_clash', 'animals', { camera: 'hold', energy: 1.45 }),
  cue(466.42, 'VIII · Topp', 'tunnel_mandala', 'entire_corpus_highlight', { camera: 'push', span: 0.3, energy: 1.5, hit: 0.12, flash: 0.22 }),
  cue(470.41, 'VIII · Band', 'vj_traveling_bands', 'ships', { camera: 'rise', zoom: 1.15, energy: 1.5 }),
  cue(474.57, 'VIII · Tre', 'nn_sacred_clusters', 'all', { camera: 'pull', span: 0.2, energy: 1.5 }),
  cue(478.63, 'VIII · Vev', 'vj_hex_weave', 'all', { camera: 'drift', zoom: 1.3, energy: 1.5 }),
  cue(482.74, 'VIII · Sverm', 'cosmogram_swarm', 'all', { camera: 'push', zoom: 1.05, span: 0.15, energy: 1.5 }),
  cue(484.83, 'VIII · Lyft', 'diagonal_ascent', 'humans', { camera: 'rise', energy: 1.35 }),
  cue(490.82, 'VIII · Bane', 'vj_orbit', 'all', { camera: 'pull', span: 0.25, energy: 1.4 }),
  cue(494.84, 'VIII · Siste flaum', 'inspo_vortex_plume', 'all', { camera: 'push', span: 0.3, energy: 1.45, hit: 0.08 }),

  cue(498.86, 'Koda · Utløp', 'vj_spiral', 'ships', { camera: 'pull', zoom: 1.05, span: 0.25, energy: 1 }),
  cue(507.8, 'Koda · Horisont', 'vj_tree', 'ships', { camera: 'sink', energy: 0.8 }),
  cue(516.55, 'Koda · Figur', 'nn_monolith', 'humans', { camera: 'hold', zoom: 1.3, energy: 0.65, hit: 0.06 }),
  dark(520.82, 'Koda · Stille', 1),
  cue(522.43, 'Koda · Teikn', 'nn_monolith', 'symbols', { camera: 'push', zoom: 1.2, span: 0.2, energy: 0.5, fade: 1.6 }),
  cue(524.84, 'Koda · Siste ferd', 'nn_echo_trail', 'ships', { camera: 'sink', energy: 0.7 }),
  dark(534.55, 'Koda · Stille', 3.6),
  cue(536.03, 'Koda · Ekko', 'nn_monolith', 'ships', { camera: 'hold', zoom: 1.25, energy: 0.55, hit: 0.05 }),
  cue(540.58, 'Koda · Kjelde', 'nn_monolith', 'entire_corpus_highlight', { camera: 'pull', zoom: 1.1, span: 0.3, energy: 0.5 }),
  dark(547.41, 'Koda · Mørke', 5),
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

export function getConfluenceShot(t: number): ConfluenceShot {
  const i = cueIndex(t);
  const c = CONFLUENCE_CUES[i];
  const next = CONFLUENCE_CUES[i + 1];
  if (c.blackout) return { zoom: 1, panX: 0, panY: 0, black: 1, flash: 0, energy: c.energy ?? 1 };
  const since = Math.max(0, t - c.at);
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
  }
  if (c.hit) zoom *= 1 + c.hit * Math.exp(-since / 0.22);
  const fadeIn = c.fade ? 1 - smooth(clamp01(since / c.fade)) : 0;
  const fadeOut = next?.blackout && next.fade ? smooth(clamp01(1 - (next.at - t) / next.fade)) : 0;
  return {
    zoom,
    panX,
    panY,
    black: Math.max(fadeIn, fadeOut),
    flash: c.flash ? c.flash * Math.exp(-since / 0.11) : 0,
    energy: c.energy ?? 1,
  };
}
