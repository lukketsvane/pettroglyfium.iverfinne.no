import type { VjSceneId } from '../components/vjScenes';
import type { IdeaSceneId } from '../components/ideaScenes';
import type { SoundStructure } from '../audio/audioStructure';

export type PetroglyphLookId =
  | 'ember'
  | 'crimson'
  | 'void'
  | 'cobalt'
  | 'ochre'
  | 'plum'
  | 'paper'
  | 'water';

export type MusicalRegime =
  | 'stillness'
  | 'voice_lead'
  | 'harmony_bed'
  | 'percussion'
  | 'groove'
  | 'ensemble_climax';

export type PetroglyphSceneComposition =
  | 'adaptive_ensemble'
  | IdeaSceneId
  | 'inspo_sanctuary_mural'
  | 'inspo_solar_river'
  | 'inspo_vortex_plume'
  | 'inspo_lineage_spire'
  | 'inspo_phylogeny_cloud'
  | 'inspo_hollow_rosette'
  | 'inspo_geodesic_map'
  | VjSceneId
  | 'nn_monolith'
  | 'nn_kaleidoscope'
  | 'nn_echo_trail'
  | 'nn_contact_sheet'
  | 'nn_totem_pillar'
  | 'nn_quad_families'
  | 'nn_sacred_clusters'
  | 'nn_twin_vortex'
  | 'nn_ceremonial_tapestry'
  | 'nn_cross_corpus'
  | 'nn_global_atlas'
  | 'view_grid'
  | 'view_frieze'
  | 'view_rain'
  | 'view_warp'
  | 'view_rings'
  | 'view_column'
  | 'view_mosaic'
  | 'view_globe'
  | 'view_stack'
  | 'view_helix'
  | 'view_herd'
  | 'view_pendulum'
  | 'view_script'
  | 'view_carousel'
  | 'view_ripple'
  | 'view_atom'
  | 'view_sea'
  | 'view_bloom'
  | 'view_cairn'
  | 'view_wallpaper'
  | 'view_school'
  | 'view_burst'
  | 'fractal_spiral'
  | 'tunnel_mandala'
  | 'radial_ring'
  | 'sun_wheel_hollow'
  | 'fractal_cascade'
  | 'sentinel'
  | 'outline_river'
  | 'diagonal_ascent'
  | 'vertical_twin'
  | 'cross_rosette'
  | 'triskelion'
  | 'cosmogram_swarm'
  | 'ritual_halo'
  | 'chorus_clash'
  | 'dissolve'
  | 'graph_ember'
  | 'graph_cosmos'
  | 'matrix'
  | 'monolith_tree'
  | 'frame_tunnel'
  | 'lattice'
  | 'quartet'
  | 'zigzag'
  | 'nested'
  | 'river'
  | 'kaleidoscope'
  | 'pentagram'
  | 'quad'
  | 'tapestry'
  | 'vortex'
  | 'mandala'
  | 'mirror'
  | 'mural'
  | 'chorus'
  | 'constellation'
  | 'procession'
  | 'hero';

export type PetroglyphComposition = 'auto' | PetroglyphSceneComposition;

export interface TrackSceneCue {
  look: PetroglyphLookId;
  composition: PetroglyphSceneComposition;
}

export type MasteringPresetId = 'signature' | 'streaming' | 'club' | 'vinyl' | 'custom';

export type DrawerTab = 'mastering' | 'metering' | 'tracks';

export interface MasteringParams {
  /** Input gain trim in dB (-6 to +6) */
  inputTrimDb: number;
  /** Low shelf at 65 Hz in dB (-6 to +6) */
  eqSubDb: number;
  /** Low-mid bell at 320 Hz in dB (-6 to +6) */
  eqLowMidDb: number;
  /** Presence bell at 2800 Hz in dB (-6 to +6) */
  eqPresenceDb: number;
  /** High shelf air at 10500 Hz in dB (-6 to +6) */
  eqAirDb: number;
  /** Analog tape saturation drive (0 to 100%) */
  tapeDrive: number;
  /** Mid-Side stereo width percentage (0% mono, 100% neutral, 180% wide) */
  stereoWidth: number;
  /** Bus glue compressor threshold in dB (-36 to 0) */
  compThresholdDb: number;
  /** Bus glue compressor ratio (1 to 10) */
  compRatio: number;
  /** Bus glue compressor attack in ms (2 to 60) */
  compAttackMs: number;
  /** Brickwall limiter output ceiling in dBFS (-3.0 to -0.1) */
  limiterCeilingDb: number;
  /** Makeup / output gain in dB (-6 to +6) */
  outputGainDb: number;
}

export interface TrackDefinition {
  id: string;
  indexLabel: string;
  title: string;
  subtitle: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  durationSec: number;
  bars: number;
  /** Primary public audio URL for this suite */
  audioUrl: string;
  /** Optional fallback public audio URL */
  fallbackAudioUrl?: string;
  accentHex: string;
  accentSecondaryHex: string;
  accentRgb: [number, number, number];
  /** Default atmospheric look on first frame */
  defaultLook: PetroglyphLookId;
  /** Default carving composition on first frame */
  defaultComposition: PetroglyphSceneComposition;
  /** Curated scene cues for this suite */
  scenes: TrackSceneCue[];
  /** Starting region (0..1) inside the 9,998 nearest-neighbour carving archive */
  glyphRegionStart: number;
  /** Beat division for carving cuts */
  cutEveryBeats: number;
  /** Target morphological complexity (0..1) inside the carving archive */
  complexityTarget: number;
  lookTitle: string;
  masteringNotes: string;
  signatureParams: MasteringParams;
}

export interface SynthesizedTrackData {
  trackId: string;
  sampleRate: number;
  length: number;
  durationSec: number;
  left: Float32Array;
  right: Float32Array;
  waveformPeaks: Float32Array;
}

export interface RhythmSyncState {
  /** 28–95 Hz sub-kick fast envelope (0..1) */
  kickEnv: number;
  /** Snappy adaptive kick drum transient impact (0..1, fast attack / ~130ms decay) */
  kickHit: number;
  /** True on the exact frame a kick drum onset fires */
  kickOnset: boolean;
  /** Monotonic count of detected kick drum onsets */
  kickCount: number;
  /** 95–250 Hz warm bassline sustained energy (0..1) */
  bassEnv: number;
  /** Bassline articulation / pluck transient (0..1) */
  bassHit: number;
  /** True on the exact frame a bass note onset fires */
  bassOnset: boolean;
  /** Monotonic count of detected bass note onsets */
  bassCount: number;
  /** Normalized bassline pitch height (0..1 across 35–240 Hz) */
  bassPitch: number;
  /** 180–420 Hz + 1800–4800 Hz snare/clap body energy (0..1) */
  snareEnv: number;
  /** Snappy snare / clap crack transient impact (0..1, ~105ms decay) */
  snareHit: number;
  /** True on the exact frame a snare/clap onset fires */
  snareOnset: boolean;
  /** Monotonic count of detected snare/clap onsets */
  snareCount: number;
  /** 300–2800 Hz vocal / lead synth / melodic prominence (0..1) */
  vocalEnv: number;
  /** Normalized melodic spectral centroid pitch height (0..1, low=0, bright=1) */
  melodyCentroid: number;
  /** Vocal syllable / melodic note attack transient (0..1) */
  melodyHit: number;
  /** True on the exact frame a melodic/vocal note onset fires */
  melodyOnset: boolean;
  /** Monotonic count of detected melodic/vocal note onsets */
  melodyCount: number;
  /** 6200–16000 Hz hi-hat / shaker / cymbal crisp air energy (0..1) */
  hatEnv: number;
  /** Ultra-snappy hi-hat / percussive air transient (0..1, ~65ms decay) */
  hatHit: number;
  /** True on the exact frame a hi-hat / percussive air tick fires */
  hatOnset: boolean;
  /** Monotonic count of detected hi-hat / shaker ticks */
  hatCount: number;
  /** Time-domain zero-crossing rate percussive crispness (0..1) */
  zcr: number;
  /** Real-time stereo pan balance (-1 = hard left, 0 = center, +1 = hard right) */
  stereoPan: number;
  /** Real-time binaural stereo side-energy spread (0..1) */
  stereoSpread: number;
  /** Adaptive phase-locked beat oscillator (0..1 repeating every beat) */
  beatPhase: number;
  /** Crisp downbeat/beat slam impulse (0..1) */
  beatPulse: number;
  /** Monotonic count of detected rhythmic beats */
  beatCount: number;
  /** 4-beat bar phase (0..1) */
  barPhase: number;
  /** Estimated live tempo in BPM (56..184 across any genre/instrumentation) */
  estimatedBpm: number;
  /** Musical energy drop / climax impact when fast RMS surges over phrase RMS (0..1) */
  dropImpact: number;
  /** Slow musical phrase intensity (0..1) */
  phraseEnergy: number;
  /** Smooth 0..1 gate that drops cleanly to 0 when drums/rhythm pause or stop */
  rhythmActivity: number;
  /** Smooth 0..1 gate that drops cleanly to 0 during silence/breaks */
  audioActivity: number;
  /** Instantaneous percussive-vs-harmonic ratio (0 = pure pad/melody, 1 = sharp drums) */
  percussiveRatio: number;
  /** Autocorrelation tempo lock confidence (0 = free-time/rubato/ambient, 1 = tight rhythmic pulse) */
  tempoConfidence?: number;
  /** Eighth-note subdivision phase locked to live BPM (0..1) */
  halfBeatPhase?: number;
  /** Isolated tonal solo voice / horn / sax / lead melody envelope (0..1) */
  voiceLeadEnv?: number;
  /** Expressive voice/lead note or syllable attack transient (0..1) */
  voiceLeadHit?: number;
  /** True on exact frame a voice/lead melodic note articulates */
  voiceLeadOnset?: boolean;
  /** Monotonic count of voice/lead melodic articulations */
  voiceLeadCount?: number;
  /** Tracked fundamental pitch in Hz when a tonal voice/instrument is active (0 when unvoiced) */
  leadPitchHz?: number;
  /** Smooth normalized melodic pitch altitude (0 = low register, 1 = soaring high register) */
  leadPitchNorm?: number;
  /** Harmonic periodicity / voicing confidence (0 = noise/percussion, 1 = pure voiced tone) */
  leadVoicing?: number;
  /** Polyphonic harmonic bed (piano chords, pads, strings, warm keys) envelope (0..1) */
  harmonyPadEnv?: number;
  /** Chordal / piano harmonic attack transient (0..1) */
  harmonyPadHit?: number;
  /** True on exact frame a chord/piano harmonic attack occurs */
  harmonyPadOnset?: boolean;
  /** Monotonic count of harmonic chord attacks */
  harmonyPadCount?: number;
  /** Broadband acoustic/electronic percussion (handclaps, woodblocks, snares, rimshots, foley) envelope (0..1) */
  percTransientEnv?: number;
  /** Sharp broadband percussive strike transient (0..1) */
  percTransientHit?: number;
  /** True on exact frame a broadband percussive transient hits */
  percTransientOnset?: boolean;
  /** Monotonic count of broadband percussive hits */
  percTransientCount?: number;
  /** Mid/high spectral flatness (0 = pure harmonic tone, 1 = broadband noise/percussion) */
  spectralFlatness?: number;
  /** Smooth atmospheric / room / reverse-sweep bed energy (0..1) */
  ambientBedEnv?: number;
  /** Real-time classified musical regime for source-aware choreography */
  dominantRole?: MusicalRegime;
  /** 28-85 Hz sub-bass envelope (0..1) */
  subBassEnv?: number;
  /** 55-245 Hz H-masked pitched bass envelope (0..1) */
  pitchedBassEnv?: number;
  /** Harmonic-comb bass voicing confidence (0..1) */
  bassVoicing?: number;
  /** 130-520 Hz H-masked low-harmony envelope (0..1) */
  lowHarmonyEnv?: number;
  /** 520-1650 Hz H-masked high-harmony envelope (0..1) */
  highHarmonyEnv?: number;
  /** 1550-5600 Hz H-masked high-crest melodic envelope (0..1) */
  highMelodicEnv?: number;
  /** High-melodic bell/chime/lead transient impact (0..1) */
  highMelodicHit?: number;
  /** True on exact frame a high-melodic peak onset fires */
  highMelodicOnset?: boolean;
  /** Monotonic count of high-melodic onsets */
  highMelodicCount?: number;
  /** Normalized pitch height within 1550-5600 Hz high-melodic register (0..1) */
  highMelodicPitchNorm?: number;
  /** 240-1350 Hz P-masked wood/mallet/tom percussion envelope (0..1) */
  woodPercEnv?: number;
  /** 1350-5600 Hz P-masked crack/clap/snare percussion envelope (0..1) */
  crackPercEnv?: number;
  /** Voice/horn formant brightness ratio (800-3200 Hz / 200-3200 Hz harmonic energy) */
  formantBrightness?: number;
  /** Harmonic richness / active harmonic-band density (0..1) */
  harmonicRichness?: number;
  /** Normalized lowest active frequency register boundary (0..1 across 28-16000 Hz) */
  registerLowNorm?: number;
  /** Normalized highest active frequency register boundary (0..1 across 28-16000 Hz) */
  registerHighNorm?: number;
  /** Active spectral register span (registerHighNorm - registerLowNorm, 0..1) */
  registerSpan?: number;
  /** Pre-emphasized first-difference stereo transient pan (-1 left .. +1 right) */
  transientPan?: number;
  /** Pre-emphasized left-channel transient/melodic activity (0..1) */
  leftActivity?: number;
  /** Pre-emphasized right-channel transient/melodic activity (0..1) */
  rightActivity?: number;
  /** Conversational human speech prosody confidence (0 = music/drums/steady tone, 1 = natural spoken voice) */
  speechPresence?: number;
  /** Spoken syllable impulse envelope (0..1, crisp attack on every syllable) */
  syllableHit?: number;
  /** True on the exact frame a spoken syllable / word onset articulates */
  syllableOnset?: boolean;
  /** Monotonic count of detected spoken syllables */
  syllableCount?: number;
  /** Vowel jaw/F1-F2 formant openness (0 = closed hum/u/m, 1 = open vowel a/e/o) */
  vowelOpenness?: number;
  /** Plosive & sibilant consonant crispness (0 = pure vowel, 1 = crisp p/t/k/s/sh) */
  consonantCrispness?: number;
  /** Duration in seconds of the current inter-word / inter-sentence breath pause */
  phraseGapSec?: number;
}

export interface LiveTelemetry {
  momentaryLufs: number;
  shortTermLufs: number;
  truePeakDb: number;
  leftRmsDb: number;
  rightRmsDb: number;
  gainReductionDb: number;
  stereoCorrelation: number;
  dynamicRangeDb: number;
  bandEnergies: {
    sub: number;
    low: number;
    mid: number;
    highMid: number;
    air: number;
  };
  /** Real-time multi-instrument rhythm, onset, melody, stereo, and beat-PLL sync state */
  rhythm: RhythmSyncState;
  soundStructure?: SoundStructure;
  /** Downsampled 64-bin normalized post-master FFT (0..1) */
  postBins: Float32Array;
  /** Downsampled 64-bin normalized pre-master FFT (0..1) */
  preBins: Float32Array;
  /** Time-domain left channel slice (-1..1) */
  waveLeft: Float32Array;
  /** Time-domain right channel slice (-1..1) */
  waveRight: Float32Array;
}
