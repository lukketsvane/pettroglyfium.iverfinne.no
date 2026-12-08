import { VJ_SCENES } from '../components/vjScenes';
import type {
  MasteringParams,
  MasteringPresetId,
  PetroglyphComposition,
  PetroglyphLookId,
  TrackDefinition,
} from '../types/mastering';

export interface PetroglyphLookSpec {
  id: PetroglyphLookId;
  label: string;
  /** Optional 3-stop horizontal atmosphere bands [outer, mid, horizonCore] in RGB */
  bands?: [[number, number, number], [number, number, number], [number, number, number]];
  /** Optional top-to-bottom vertical sky/water gradient stops [top, upperMid, lowerMid, bottom] */
  verticalStops?: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number]
  ];
  /** Solid background when not banded (e.g. Void Black or Archival Paper) */
  bg?: string;
  /** Primary carving ink RGB string */
  ink: string;
  /** Secondary echo / ghost RGB string */
  ghost: string;
  /** Fine mineral fracture / hair RGB string */
  fleck: string;
  /** Fine luminous highlight shards RGB string */
  shard: string;
  /** Warm amber/sepia accent for mural & hearth looks */
  warmAccent?: string;
  /** Whether this look uses radiant white bloom glow vs dark ink on paper */
  isLightPaper?: boolean;
  /** Kick ripple rings enabled */
  rings?: boolean;
  /** Diagonal light caustic streaks enabled (Electric Cobalt tapestry) */
  caustics?: boolean;
  /** Film/stone grain texture opacity */
  tex: number;
  /** Subtle radial center mist tint for void/ember looks */
  voidMist?: string;
}

export const PETROGLYPH_LOOKS: Record<PetroglyphLookId, PetroglyphLookSpec> = {
  ember: {
    id: 'ember',
    label: 'Ember Hearth',
    bands: [
      [11, 10, 12],
      [116, 38, 30],
      [202, 148, 92],
    ],
    ink: '255,253,248',
    ghost: '234,196,158',
    fleck: '24,14,12',
    shard: '255,244,228',
    warmAccent: '242,196,138',
    rings: false,
    tex: 0.08,
    voidMist: 'rgba(255, 232, 196, 0.42)',
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson Hearth',
    bands: [
      [8, 6, 8],
      [94, 22, 22],
      [158, 42, 34],
    ],
    ink: '255,254,252',
    ghost: '236,162,150',
    fleck: '34,10,10',
    shard: '255,232,224',
    warmAccent: '220,76,58',
    rings: false,
    tex: 0.06,
  },
  void: {
    id: 'void',
    label: 'Obsidian Chalk',
    bg: '#000000',
    ink: '255,255,255',
    ghost: '126,130,134',
    fleck: '126,130,134',
    shard: '255,255,255',
    rings: false,
    tex: 0,
  },
  cobalt: {
    id: 'cobalt',
    label: 'Electric Cobalt',
    bands: [
      [0, 38, 174],
      [0, 102, 224],
      [24, 192, 255],
    ],
    ink: '234,250,255',
    ghost: '158,224,255',
    fleck: '8,28,96',
    shard: '198,244,255',
    caustics: true,
    rings: false,
    tex: 0.04,
  },
  ochre: {
    id: 'ochre',
    label: 'Dusk Ochre',
    bands: [
      [18, 18, 22],
      [152, 90, 38],
      [204, 166, 118],
    ],
    ink: '255,252,244',
    ghost: '226,164,98',
    fleck: '24,18,14',
    shard: '255,246,228',
    warmAccent: '218,136,68',
    rings: false,
    tex: 0.08,
  },
  plum: {
    id: 'plum',
    label: 'Twilight Plum',
    bands: [
      [18, 18, 32],
      [78, 48, 76],
      [158, 142, 180],
    ],
    ink: '255,255,255',
    ghost: '226,216,240',
    fleck: '20,16,28',
    shard: '245,240,255',
    rings: true,
    tex: 0.07,
  },
  paper: {
    id: 'paper',
    label: 'Archival Paper',
    bg: '#FAFAFA',
    ink: '18,18,20',
    ghost: '116,120,126',
    fleck: '95,98,104',
    shard: '150,154,160',
    isLightPaper: true,
    rings: false,
    tex: 0.04,
  },
  water: {
    id: 'water',
    label: 'Nordic Water',
    bands: [
      [33, 66, 172],
      [111, 159, 211],
      [183, 227, 235],
    ],
    ink: '214,244,250',
    ghost: '190,232,244',
    fleck: '12,24,64',
    shard: '228,248,255',
    rings: true,
    tex: 0.08,
  },
};

export const LOOK_LIST: PetroglyphLookSpec[] = [
  PETROGLYPH_LOOKS.ember,
  PETROGLYPH_LOOKS.crimson,
  PETROGLYPH_LOOKS.void,
  PETROGLYPH_LOOKS.cobalt,
  PETROGLYPH_LOOKS.ochre,
  PETROGLYPH_LOOKS.plum,
  PETROGLYPH_LOOKS.paper,
  PETROGLYPH_LOOKS.water,
];

export const COMPOSITION_MODES: Array<{ id: PetroglyphComposition; label: string }> = [
  { id: 'auto', label: 'Adaptive Source Choreography' },
  { id: 'adaptive_ensemble', label: 'Living Instrument Chorus (Adaptive)' },
  ...VJ_SCENES,
  { id: 'nn_monolith', label: 'NN-Walk Monolith' },
  { id: 'nn_kaleidoscope', label: 'NN-Walk Sacred Mandala' },
  { id: 'nn_echo_trail', label: 'NN-Walk Serpent Ribbon' },
  { id: 'nn_contact_sheet', label: 'NN-Walk Specimen Wall' },
  { id: 'nn_totem_pillar', label: 'NN-Walk Totem Column' },
  { id: 'nn_quad_families', label: 'NN-Walk 4-Family Quartet' },
  { id: 'nn_mosaic_body', label: 'NN-Walk Macro Mosaic (v4)' },
  { id: 'nn_sacred_clusters', label: 'NN-Walk 7-Cluster Rosettes (v4)' },
  { id: 'nn_twin_vortex', label: 'NN-Walk Twin Vortex Frieze (v4)' },
  { id: 'nn_ceremonial_tapestry', label: 'NN-Walk Ceremonial Tapestry (v4)' },
  { id: 'nn_cross_corpus', label: 'NN-Walk Cross-Corpus Twins (v4)' },
  { id: 'nn_global_atlas', label: 'NN-Walk Global v4 Atlas' },
  { id: 'fractal_spiral', label: 'Fractal Spiral Galaxy' },
  { id: 'tunnel_mandala', label: 'Sacred Tunnel Mandala' },
  { id: 'radial_ring', label: 'Celestial NN Orbit' },
  { id: 'sentinel', label: 'Chalk Sentinel' },
  { id: 'diagonal_ascent', label: 'Diagonal Chalk Ascent' },
  { id: 'vertical_twin', label: 'Totemic Vertical Twin' },
  { id: 'chorus_clash', label: 'Monumental Chalk Chorus' },
  { id: 'cross_rosette', label: '4-Fold Chalk Rosette' },
  { id: 'outline_river', label: 'Hollow Outline Procession' },
  { id: 'triskelion', label: '3-Fold Sacred Triskelion' },
  { id: 'cosmogram_swarm', label: 'Tapered Archival Swarm' },

];

const TRANSPARENT_MASTER_PARAMS: MasteringParams = {
  inputTrimDb: 0,
  eqSubDb: 0,
  eqLowMidDb: 0,
  eqPresenceDb: 0,
  eqAirDb: 0,
  tapeDrive: 0,
  stereoWidth: 100,
  compThresholdDb: -10,
  compRatio: 1.3,
  compAttackMs: 28,
  limiterCeilingDb: -0.3,
  outputGainDb: 0,
};

const SUITE_SCENES: TrackDefinition['scenes'] = [
  { look: 'void', composition: 'adaptive_ensemble' },
  { look: 'void', composition: 'nn_mosaic_body' },
  { look: 'void', composition: 'nn_sacred_clusters' },
  { look: 'void', composition: 'nn_twin_vortex' },
  { look: 'void', composition: 'nn_ceremonial_tapestry' },
  { look: 'void', composition: 'nn_cross_corpus' },
  { look: 'void', composition: 'nn_global_atlas' },
  ...VJ_SCENES.map(({ id }) => ({ look: 'void' as const, composition: id })),
  { look: 'void', composition: 'nn_monolith' },
  { look: 'void', composition: 'nn_kaleidoscope' },
  { look: 'void', composition: 'nn_echo_trail' },
  { look: 'void', composition: 'nn_contact_sheet' },
  { look: 'void', composition: 'nn_totem_pillar' },
  { look: 'void', composition: 'nn_quad_families' },
  { look: 'void', composition: 'fractal_spiral' },
  { look: 'void', composition: 'sentinel' },
  { look: 'void', composition: 'tunnel_mandala' },
  { look: 'void', composition: 'diagonal_ascent' },
  { look: 'void', composition: 'radial_ring' },
  { look: 'void', composition: 'chorus_clash' },
  { look: 'void', composition: 'cross_rosette' },
  { look: 'void', composition: 'triskelion' },
  { look: 'void', composition: 'cosmogram_swarm' },
  { look: 'void', composition: 'vertical_twin' },
  { look: 'void', composition: 'outline_river' },
];

export const PRELOADED_TRACKS: TrackDefinition[] = [
  {
    id: 'mosseveien-counterweight',
    indexLabel: '01',
    title: 'Mosseveien — Counterweight',
    subtitle: 'Preloaded suite playlist (1 / 7)',
    genre: 'Electro-Acoustic Suite',
    bpm: 100,
    musicalKey: 'D Minor',
    durationSec: 268.042449,
    bars: 112,
    audioUrl: '/assets/aistudio/Mosseveien_Counterweight_5edfa584.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'adaptive_ensemble',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.21,
    cutEveryBeats: 4,
    complexityTarget: 0.7,
    lookTitle: 'Living Instrument Chorus · Adaptive Multi-Stem Morphology',
    masteringNotes:
      'Transparent unity pass preserving acoustic piano dynamics, expressive solo horn/voice contours, hand percussion, and deep low-end weight.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
  {
    id: 'sprakmaskina-kammerkonsert',
    indexLabel: '02',
    title: 'Det som ber oss — Kammerkonsert',
    subtitle: 'Preloaded suite playlist (2 / 7)',
    genre: 'Suite',
    bpm: 0,
    musicalKey: 'Unknown',
    durationSec: 368.039184,
    bars: 0,
    audioUrl: '/assets/aistudio/Sprakmaskina_05_Kammerkonsert.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'nn_monolith',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.752,
    cutEveryBeats: 4,
    complexityTarget: 0.68,
    lookTitle: 'Archival morphology',
    masteringNotes:
      'Transparent unity pass by default so native stereo imaging stays pristine. Engage EQ, 4x tape saturation, M/S width, or bus compression here whenever sculpting.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
  {
    id: 'sprakmaskina-fraktal',
    indexLabel: '03',
    title: 'Språkmaskina — Fraktal',
    subtitle: 'Preloaded suite playlist (3 / 7)',
    genre: 'Electronic Suite',
    bpm: 120,
    musicalKey: 'C Minor',
    durationSec: 438.05,
    bars: 219,
    audioUrl: '/assets/aistudio/Sprakmaskina_Fraktal_f0f07fdb.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'vj_orbit',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.752,
    cutEveryBeats: 4,
    complexityTarget: 0.72,
    lookTitle: 'Obsidian Chalk · NN-Walk Monolith · Echo Trail · 4-Family Quartet · Spiral',
    masteringNotes:
      'Transparent unity pass by default so native stereo imaging stays pristine. Engage EQ, 4x tape saturation, M/S width, or bus compression here whenever sculpting.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
  {
    id: 'maskina-04-ver-ikkje-redde',
    indexLabel: '04',
    title: 'MASKINA 04 — Ver ikkje redde',
    subtitle: 'Preloaded suite playlist (4 / 7)',
    genre: 'Electronic Suite',
    bpm: 118,
    musicalKey: 'C Minor',
    durationSec: 454.03,
    bars: 223,
    audioUrl: '/assets/aistudio/MASKINA_04_Ver_ikkje_redde_5aba9c98.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'vj_triskelion',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.312,
    cutEveryBeats: 4,
    complexityTarget: 0.68,
    lookTitle: 'Obsidian Chalk · NN-Walk Echo Trail · Vertical Twin · Sentinel',
    masteringNotes:
      'Transparent unity pass by default so native stereo imaging stays pristine. Engage EQ, 4x tape saturation, M/S width, or bus compression here whenever sculpting.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
  {
    id: 'mosseveien-05-strange-attractor',
    indexLabel: '05',
    title: 'Mosseveien 05 — Strange Attractor',
    subtitle: 'Preloaded suite playlist (5 / 7)',
    genre: 'Electronic Suite',
    bpm: 112,
    musicalKey: 'D Minor',
    durationSec: 408.22,
    bars: 190,
    audioUrl: '/assets/aistudio/Mosseveien_05_Strange_Attractor_015df1e3.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'vj_mirror',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.105,
    cutEveryBeats: 4,
    complexityTarget: 0.68,
    lookTitle: 'Obsidian Chalk · NN-Walk 4-Family Quartet · Diagonal Ascent · Rosette',
    masteringNotes:
      'Transparent unity pass by default so native stereo imaging stays pristine. Engage EQ, 4x tape saturation, M/S width, or bus compression here whenever sculpting.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
  {
    id: 'mosseveien-06-singularity',
    indexLabel: '06',
    title: 'Mosseveien 06 — Singularity',
    subtitle: 'Preloaded suite playlist (6 / 7)',
    genre: 'Electronic Suite',
    bpm: 116,
    musicalKey: 'F Minor',
    durationSec: 408.22,
    bars: 197,
    audioUrl: '/assets/aistudio/Mosseveien_06_Singularity_d5ac979e.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'vj_tree',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.462,
    cutEveryBeats: 4,
    complexityTarget: 0.72,
    lookTitle: 'Obsidian Chalk · Fractal Spiral · Monumental Chorus · Triskelion',
    masteringNotes:
      'Transparent unity pass by default so native stereo imaging stays pristine. Engage EQ, 4x tape saturation, M/S width, or bus compression here whenever sculpting.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
  {
    id: 'mosseveien-vesper',
    indexLabel: '07',
    title: 'Mosseveien — Vesper',
    subtitle: 'Preloaded suite playlist (7 / 7)',
    genre: 'Electronic Suite',
    bpm: 104,
    musicalKey: 'A Minor',
    durationSec: 356.05,
    bars: 154,
    audioUrl: '/assets/aistudio/Mosseveien_Vesper_4d96e6ed.mp3',
    accentHex: '#FFFFFF',
    accentSecondaryHex: '#A1A5AA',
    accentRgb: [255, 255, 255],
    defaultLook: 'void',
    defaultComposition: 'vj_network',
    scenes: SUITE_SCENES,
    glyphRegionStart: 0.76,
    cutEveryBeats: 4,
    complexityTarget: 0.64,
    lookTitle: 'Obsidian Chalk · Hollow Procession · Ritual Halo · Vertical Twin',
    masteringNotes:
      'Transparent unity pass by default so native stereo imaging stays pristine. Engage EQ, 4x tape saturation, M/S width, or bus compression here whenever sculpting.',
    signatureParams: { ...TRANSPARENT_MASTER_PARAMS },
  },
];

export const SUITE_TRACK: TrackDefinition = PRELOADED_TRACKS[0];

export const MASTERING_PRESETS: Array<{
  id: Exclude<MasteringPresetId, 'custom'>;
  label: string;
  description: string;
  apply: (track: TrackDefinition) => MasteringParams;
}> = [
  {
    id: 'signature',
    label: 'Binaural Transparent',
    description: 'Unity transparent pass preserving the native binaural spatial field.',
    apply: (track) => ({ ...track.signatureParams }),
  },
  {
    id: 'streaming',
    label: 'Streaming -14',
    description: 'Balanced dynamic range with -1.0 dBFS true-peak margin for streaming platforms.',
    apply: () => ({
      inputTrimDb: 0.8,
      eqSubDb: 1.0,
      eqLowMidDb: -0.6,
      eqPresenceDb: 0.8,
      eqAirDb: 1.2,
      tapeDrive: 22,
      stereoWidth: 108,
      compThresholdDb: -18,
      compRatio: 2.2,
      compAttackMs: 22,
      limiterCeilingDb: -1.0,
      outputGainDb: 1.2,
    }),
  },
  {
    id: 'club',
    label: 'Warm Presence',
    description: 'Reinforced sub-bass weight, subtle harmonic glue, and -0.2 dBFS peak ceiling.',
    apply: () => ({
      inputTrimDb: 1.4,
      eqSubDb: 2.2,
      eqLowMidDb: -1.4,
      eqPresenceDb: 1.4,
      eqAirDb: 1.6,
      tapeDrive: 42,
      stereoWidth: 114,
      compThresholdDb: -15,
      compRatio: 3.2,
      compAttackMs: 12,
      limiterCeilingDb: -0.2,
      outputGainDb: 2.0,
    }),
  },
  {
    id: 'vinyl',
    label: 'Analog Tape',
    description: 'Warm mid-band saturation, tamed ultra-highs, and gentle optical glue.',
    apply: () => ({
      inputTrimDb: 0.6,
      eqSubDb: 1.2,
      eqLowMidDb: 0.9,
      eqPresenceDb: -0.4,
      eqAirDb: -1.2,
      tapeDrive: 62,
      stereoWidth: 98,
      compThresholdDb: -19,
      compRatio: 2.0,
      compAttackMs: 28,
      limiterCeilingDb: -0.8,
      outputGainDb: 1.4,
    }),
  },
];
