import type { ArchiveCollectionId } from '../audio/petroglyphLib';
import type { PetroglyphSceneComposition } from '../types/mastering';

export const CONFLUENCE_TRACK_ID = 'confluence';

export interface ConfluenceCue {
  at: number;
  label: string;
  composition: PetroglyphSceneComposition;
  collection: ArchiveCollectionId;
  blackout?: boolean;
}

export const CONFLUENCE_CUES: readonly ConfluenceCue[] = [
  { at: 0, label: 'I · Kjelde', composition: 'nn_monolith', collection: 'entire_corpus_highlight' },
  { at: 10.73, label: 'I · Stille', composition: 'nn_monolith', collection: 'entire_corpus_highlight', blackout: true },
  { at: 18.62, label: 'I · Andre kjelde', composition: 'nn_monolith', collection: 'symbols' },
  { at: 24.29, label: 'I · Stille', composition: 'nn_monolith', collection: 'symbols', blackout: true },
  { at: 35.53, label: 'II · Første straum', composition: 'nn_echo_trail', collection: 'ships' },
  { at: 51.71, label: 'II · Elveløp', composition: 'inspo_solar_river', collection: 'ships' },
  { at: 67.43, label: 'III · Samløp', composition: 'nn_twin_vortex', collection: 'all' },
  { at: 86.01, label: 'IV · Hovudstraumen', composition: 'nn_global_atlas', collection: 'all' },
  { at: 102.24, label: 'IV · Galakse av skip', composition: 'fractal_spiral', collection: 'ships' },
  { at: 118.58, label: 'IV · Folket', composition: 'nn_ceremonial_tapestry', collection: 'humans' },
  { at: 134.84, label: 'IV · Sju klynger', composition: 'nn_sacred_clusters', collection: 'all' },
  { at: 151.32, label: 'IV · Dyrevirvel', composition: 'inspo_vortex_plume', collection: 'animals' },
  { at: 160.57, label: 'IV · Brot', composition: 'inspo_vortex_plume', collection: 'animals', blackout: true },
  { at: 161.54, label: 'IV · Gjennombrot', composition: 'tunnel_mandala', collection: 'all' },
  { at: 178.17, label: 'IV · Flåten', composition: 'cosmogram_swarm', collection: 'ships' },
  { at: 196.05, label: 'IV · Overgang', composition: 'nn_monolith', collection: 'entire_corpus_highlight' },
  { at: 199.55, label: 'V · Delta', composition: 'inspo_hollow_rosette', collection: 'symbols' },
  { at: 215.83, label: 'V · Slektskap', composition: 'inspo_phylogeny_cloud', collection: 'all' },
  { at: 232.41, label: 'V · Vegg av menneske', composition: 'nn_contact_sheet', collection: 'humans' },
  { at: 251.05, label: 'V · Ættetre', composition: 'inspo_lineage_spire', collection: 'humans' },
  { at: 267.08, label: 'V · Teiknkart', composition: 'inspo_geodesic_map', collection: 'symbols' },
  { at: 280.75, label: 'V · Opptakt', composition: 'nn_totem_pillar', collection: 'animals' },
  { at: 285.35, label: 'VI · Stigande vatn', composition: 'nn_quad_families', collection: 'all' },
  { at: 308.29, label: 'VI · Bølgjer', composition: 'vj_traveling_bands', collection: 'ships' },
  { at: 324.5, label: 'VI · Oppstiging', composition: 'diagonal_ascent', collection: 'humans' },
  { at: 349.04, label: 'VI · Mandala', composition: 'nn_kaleidoscope', collection: 'symbols' },
  { at: 365.62, label: 'VI · Kretsløp', composition: 'radial_ring', collection: 'animals' },
  { at: 381.9, label: 'VI · Vev', composition: 'vj_hex_weave', collection: 'all' },
  { at: 408.51, label: 'VI · Kor', composition: 'chorus_clash', collection: 'humans' },
  { at: 421.77, label: 'VI · Rosett', composition: 'cross_rosette', collection: 'ships' },
  { at: 434.98, label: 'VII · Tvillingar', composition: 'nn_cross_corpus', collection: 'cross_corpus_matches' },
  { at: 450.17, label: 'VII · Samløpet', composition: 'inspo_sanctuary_mural', collection: 'all' },
  { at: 466.42, label: 'VII · Alt i eitt', composition: 'fractal_spiral', collection: 'all' },
  { at: 478.12, label: 'VII · Klynger', composition: 'nn_sacred_clusters', collection: 'all' },
  { at: 493.84, label: 'VII · Tunnel', composition: 'tunnel_mandala', collection: 'entire_corpus_highlight' },
  { at: 507.31, label: 'Koda · Utløp', composition: 'nn_echo_trail', collection: 'ships' },
  { at: 521.36, label: 'Koda · Siste figur', composition: 'nn_monolith', collection: 'humans' },
  { at: 524.84, label: 'Koda · Teikn', composition: 'nn_monolith', collection: 'symbols' },
  { at: 542.14, label: 'Koda · Mørke', composition: 'nn_monolith', collection: 'symbols', blackout: true },
];

export function getConfluenceCue(t: number): ConfluenceCue {
  let lo = 0;
  let hi = CONFLUENCE_CUES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (CONFLUENCE_CUES[mid].at <= t) lo = mid;
    else hi = mid - 1;
  }
  return CONFLUENCE_CUES[lo];
}
