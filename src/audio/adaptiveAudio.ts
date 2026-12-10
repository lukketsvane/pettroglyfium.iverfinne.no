import type {
  MusicalRegime,
  PetroglyphSceneComposition,
  RhythmSyncState,
} from '../types/mastering';
import { clamp } from './dspMath';

export type DominantStemName =
  | 'stillness'
  | 'voice'
  | 'harmony'
  | 'percussion'
  | 'kick'
  | 'bass'
  | 'air';

export type AcousticScaleTier =
  | 'stillness'
  | 'spoken_word'
  | 'solo_intimate'
  | 'chamber_groove'
  | 'full_ensemble';

export interface AdaptiveStemLevels {
  kick: number;
  bass: number;
  perc: number;
  harmony: number;
  voice: number;
  air: number;
  ambient: number;
}

export interface AdaptiveRangeLevels {
  subBass: number;
  pitchedBass: number;
  lowHarmony: number;
  highHarmony: number;
  soloVoice: number;
  highMelodic: number;
  woodPerc: number;
  crackPerc: number;
  airShimmer: number;
}

export interface AdaptiveAudioDirective {
  /** Hysteresis-stabilized musical regime */
  regime: MusicalRegime;
  /** Currently leading instrument/voice channel */
  dominantStem: DominantStemName;
  /** Smooth, AGC-balanced 0..1 levels for all 7 musical parts */
  stems: AdaptiveStemLevels;
  /** Real-time locked tempo in BPM (56..184) */
  bpm: number;
  /** 0 = rubato/free-time/ambient, 1 = crisp rhythmic beat lock */
  tempoConfidence: number;
  /** Beat phase 0..1 and half-beat subdivision 0..1 */
  beatPhase: number;
  halfBeatPhase: number;
  /** Crisp beat pulse scaled by tempo lock (0 during rubato, strong during grooves) */
  tempoBeatPulse: number;
  /** Smooth melodic pitch altitude (0 = low, 1 = soaring high) */
  leadPitchNorm: number;
  /** Harmonic voicing confidence (0..1) */
  leadVoicing: number;
  /** Smooth stereo pan (-1..+1) and spread (0..1) */
  stereoPan: number;
  stereoSpread: number;
  /** Continuous audio-gated phase accumulators per musical role (freeze on silence!) */
  voiceWalk: number;
  harmonyWalk: number;
  percWalk: number;
  kickWalk: number;
  bassWalk: number;
  airWalk: number;
  /** Tempo-locked continuous rotational clock (advances strictly by live BPM * rhythm lock) */
  tempoClock: number;
  /** Fluid legato melodic/harmonic flow clock (advances when voices/chords sing in rubato or groove) */
  melodicFlow: number;
  /** Recent pitch contour history (oldest -> newest, 12 samples) for melodic trails */
  pitchHistory: readonly number[];
  /** Source-adaptive auto composition recommendation */
  autoComposition: PetroglyphSceneComposition;
  /** 9-band HPSS-separated musical range levels (0..1) */
  ranges?: AdaptiveRangeLevels;
  /** Log-mapped bass pitch altitude (0..1 across 36-240 Hz) */
  bassPitchNorm?: number;
  /** Harmonic-comb bass voicing confidence (0..1) */
  bassVoicing?: number;
  /** High-melodic register pitch altitude (0..1 across 1550-5600 Hz) */
  highMelodicPitchNorm?: number;
  /** Voice/horn formant brightness ratio (0..1) */
  formantBrightness?: number;
  /** Harmonic richness / active harmonic density (0..1) */
  harmonicRichness?: number;
  /** Smoothed active frequency register lower bound (0..1) */
  registerLow?: number;
  /** Smoothed active frequency register upper bound (0..1) */
  registerHigh?: number;
  /** Smoothed active frequency register span (0..1) */
  registerSpan?: number;
  /** Pre-emphasized first-difference stereo transient pan (-1..+1) */
  transientPan?: number;
  /** Hysteresis-stabilized stereo antiphony side (-1 left, 0 center, +1 right) */
  antiphonySide?: -1 | 0 | 1;
  /** Audio-gated high-melodic walk accumulator */
  highMelodicWalk?: number;
  /** Audio-gated left-channel choir walk accumulator */
  leftChoirWalk?: number;
  /** Audio-gated right-channel choir walk accumulator */
  rightChoirWalk?: number;
  /** Monotonic musical chapter counter advancing on confirmed regimes, drops, and 16-beat phrases */
  phraseChapter?: number;
  /** Hysteresis-stabilized 5-tier dynamic range scale from stillness & spoken word up to full ensemble */
  scaleTier?: AcousticScaleTier;
  /** Continuous multi-stem & spectral texture density (0 = silence, ~0.12 = speech/solo, ~0.5 = groove, 1 = full climax) */
  acousticDensity?: number;
  /** Conversational spoken-word confidence (0..1) */
  speechConfidence?: number;
  /** Syllable-locked discrete step accumulator (advances 1-to-1 on spoken syllables, holds still in breath pauses) */
  syllableWalk?: number;
  /** Crisp syllable articulation pulse (0..1) */
  syllablePulse?: number;
  /** Vowel jaw/F1-F2 formant openness (0..1) */
  vowelOpenness?: number;
  /** Plosive & sibilant consonant crispness (0..1) */
  consonantCrispness?: number;
  /** Current breath / inter-sentence pause duration in seconds */
  phrasePauseSec?: number;
  /** Monotonic spoken sentence / utterance counter advancing after breath pauses >= 0.28s */
  utteranceIndex?: number;
}

const SPOKEN_WORD_SCENE_POOL: readonly PetroglyphSceneComposition[] = [
  'idea_spoken_dialogue',
  'adaptive_ensemble',
  'idea_poetic_relics',
  'idea_shadow_zig_zag',
  'idea_three_registers',
  'inspo_lineage_spire',
];

const SOLO_INTIMATE_SCENE_POOL: readonly PetroglyphSceneComposition[] = [
  'idea_chamber_solo',
  'adaptive_ensemble',
  'idea_poetic_relics',
  'idea_three_registers',
  'inspo_lineage_spire',
  'idea_heraldic_totem',
];

const REGIME_SCENE_POOLS: Record<MusicalRegime, readonly PetroglyphSceneComposition[]> = {
  stillness: [
    'idea_poetic_relics',
    'idea_chamber_solo',
    'idea_three_registers',
    'adaptive_ensemble',
    'idea_shadow_zig_zag',
  ],
  voice_lead: [
    'idea_butterfly_portal',
    'idea_shadow_zig_zag',
    'inspo_lineage_spire',
    'inspo_solar_river',
    'idea_hourglass_monolith',
    'idea_stag_constellation',
    'nn_totem_pillar',
  ],
  harmony_bed: [
    'idea_twin_gyres',
    'idea_oculus_ring_dance',
    'inspo_hollow_rosette',
    'inspo_geodesic_map',
    'idea_void_chasm',
    'idea_labyrinth_sanctuary',
    'nn_sacred_clusters',
  ],
  percussion: [
    'idea_chevron_pyramid',
    'idea_brick_ship_frieze',
    'idea_checker_quilt',
    'idea_hub_triskelion',
    'inspo_hollow_rosette',
    'nn_kaleidoscope',
    'idea_ship_medallion',
  ],
  groove: [
    'idea_twin_migration',
    'idea_twin_gyres',
    'inspo_solar_river',
    'inspo_vortex_plume',
    'idea_brick_ship_frieze',
    'idea_fjord_armada',
    'nn_twin_vortex',
  ],
  ensemble_climax: [
    'idea_quad_tree_tapestry',
    'idea_solar_wall',
    'inspo_sanctuary_mural',
    'inspo_phylogeny_cloud',
    'idea_chevron_pyramid',
    'nn_ceremonial_tapestry',
    'idea_diagonal_wave',
  ],
};

const PITCH_HISTORY_LEN = 12;

/**
 * Pure, deterministic musical director that translates live multi-stem & tempo telemetry
 * into expressive, non-jittery, source-faithful visual directives for ANY audio track.
 */
export class AdaptiveAudioDirector {
  private stems: AdaptiveStemLevels = {
    kick: 0,
    bass: 0,
    perc: 0,
    harmony: 0,
    voice: 0,
    air: 0,
    ambient: 0,
  };
  private ranges: AdaptiveRangeLevels = {
    subBass: 0,
    pitchedBass: 0,
    lowHarmony: 0,
    highHarmony: 0,
    soloVoice: 0,
    highMelodic: 0,
    woodPerc: 0,
    crackPerc: 0,
    airShimmer: 0,
  };
  private regime: MusicalRegime = 'stillness';
  private pendingRegime: MusicalRegime = 'stillness';
  private pendingRegimeSec = 0;
  private regimeHoldSec = 0;

  private activeAutoComp: PetroglyphSceneComposition = 'adaptive_ensemble';
  private autoCompHoldSec = 0;
  private regimeVisitCount: Record<MusicalRegime, number> = {
    stillness: 0,
    voice_lead: 0,
    harmony_bed: 0,
    percussion: 0,
    groove: 0,
    ensemble_climax: 0,
  };

  private voiceWalk = 0;
  private harmonyWalk = 0;
  private percWalk = 0;
  private kickWalk = 0;
  private bassWalk = 0;
  private airWalk = 0;
  private tempoClock = 0;
  private melodicFlow = 0;
  private smoothPitchNorm = 0.48;
  private smoothVoicing = 0;
  private smoothPan = 0;
  private smoothSpread = 0.25;
  private pitchHistory: number[] = Array.from({ length: PITCH_HISTORY_LEN }, () => 0.48);
  private pitchSampleTimer = 0;

  private lastVoiceCount = 0;
  private lastHarmonyCount = 0;
  private lastPercCount = 0;
  private lastKickCount = 0;
  private lastBassCount = 0;
  private lastAirCount = 0;
  private lastHighMelodicCount = 0;
  private smoothBassPitch = 0.35;
  private smoothBassVoicing = 0;
  private smoothHighMelodicPitch = 0;
  private smoothFormantBrightness = 0;
  private smoothHarmonicRichness = 0;
  private smoothRegisterLow = 0;
  private smoothRegisterHigh = 0;
  private smoothRegisterSpan = 0;
  private smoothTransientPan = 0;
  private antiphonySide: -1 | 0 | 1 = 0;
  private pendingAntiphonySide: -1 | 0 | 1 = 0;
  private pendingAntiphonySec = 0;
  private highMelodicWalk = 0;
  private leftChoirWalk = 0;
  private rightChoirWalk = 0;
  private phraseChapter = 0;
  private chapterHoldSec = 0;
  private lastChapterBeat = 0;
  private hasPickedInitialAutoComp = false;
  private scaleTier: AcousticScaleTier = 'stillness';
  private pendingScaleTier: AcousticScaleTier = 'stillness';
  private pendingScaleTierSec = 0;
  private smoothAcousticDensity = 0;
  private smoothSpeechConfidence = 0;
  private syllableWalk = 0;
  private lastSyllableCount = 0;
  private smoothSyllablePulse = 0;
  private smoothVowelOpenness = 0;
  private smoothConsonantCrispness = 0;
  private phrasePauseSec = 0;
  private maxSilenceInPauseSec = 0;
  private hasSpokenSyllable = false;
  private utteranceIndex = 0;
  private lastChapterUtterance = 0;
  private spokenPoolVisit = 0;
  private soloPoolVisit = 0;
  private trackKey = '';

  public reset(trackKey = ''): void {
    this.trackKey = trackKey;
    this.stems = { kick: 0, bass: 0, perc: 0, harmony: 0, voice: 0, air: 0, ambient: 0 };
    this.ranges = {
      subBass: 0,
      pitchedBass: 0,
      lowHarmony: 0,
      highHarmony: 0,
      soloVoice: 0,
      highMelodic: 0,
      woodPerc: 0,
      crackPerc: 0,
      airShimmer: 0,
    };
    this.regime = 'stillness';
    this.pendingRegime = 'stillness';
    this.pendingRegimeSec = 0;
    this.regimeHoldSec = 0;
    this.activeAutoComp = 'adaptive_ensemble';
    this.autoCompHoldSec = 0;
    this.regimeVisitCount = {
      stillness: 0,
      voice_lead: 0,
      harmony_bed: 0,
      percussion: 0,
      groove: 0,
      ensemble_climax: 0,
    };
    this.voiceWalk = 0;
    this.harmonyWalk = 0;
    this.percWalk = 0;
    this.kickWalk = 0;
    this.bassWalk = 0;
    this.airWalk = 0;
    this.tempoClock = 0;
    this.melodicFlow = 0;
    this.smoothPitchNorm = 0.48;
    this.smoothVoicing = 0;
    this.smoothPan = 0;
    this.smoothSpread = 0.25;
    this.pitchHistory = Array.from({ length: PITCH_HISTORY_LEN }, () => 0.48);
    this.pitchSampleTimer = 0;
    this.lastVoiceCount = 0;
    this.lastHarmonyCount = 0;
    this.lastPercCount = 0;
    this.lastKickCount = 0;
    this.lastBassCount = 0;
    this.lastAirCount = 0;
    this.lastHighMelodicCount = 0;
    this.smoothBassPitch = 0.35;
    this.smoothBassVoicing = 0;
    this.smoothHighMelodicPitch = 0;
    this.smoothFormantBrightness = 0;
    this.smoothHarmonicRichness = 0;
    this.smoothRegisterLow = 0;
    this.smoothRegisterHigh = 0;
    this.smoothRegisterSpan = 0;
    this.smoothTransientPan = 0;
    this.antiphonySide = 0;
    this.pendingAntiphonySide = 0;
    this.pendingAntiphonySec = 0;
    this.highMelodicWalk = 0;
    this.leftChoirWalk = 0;
    this.rightChoirWalk = 0;
    this.phraseChapter = 0;
    this.chapterHoldSec = 0;
    this.lastChapterBeat = 0;
    this.hasPickedInitialAutoComp = false;
    this.scaleTier = 'stillness';
    this.pendingScaleTier = 'stillness';
    this.pendingScaleTierSec = 0;
    this.smoothAcousticDensity = 0;
    this.smoothSpeechConfidence = 0;
    this.syllableWalk = 0;
    this.lastSyllableCount = 0;
    this.smoothSyllablePulse = 0;
    this.smoothVowelOpenness = 0;
    this.smoothConsonantCrispness = 0;
    this.phrasePauseSec = 0;
    this.maxSilenceInPauseSec = 0;
    this.hasSpokenSyllable = false;
    this.utteranceIndex = 0;
    this.lastChapterUtterance = 0;
    this.spokenPoolVisit = 0;
    this.soloPoolVisit = 0;
  }

  public step(
    r: RhythmSyncState,
    dt: number,
    playing: boolean,
    reactivity = 1.15,
    trackKey = ''
  ): AdaptiveAudioDirective {
    if (trackKey && trackKey !== this.trackKey) {
      this.reset(trackKey);
    }

    const safeDt = clamp(dt, 0.004, 0.08);
    const react = clamp(reactivity, 0.4, 2.4);
    const bpm = clamp(r.estimatedBpm || 110, 56, 184);
    const tempoConf = clamp(r.tempoConfidence ?? (r.rhythmActivity > 0.35 ? 0.55 : 0), 0, 1);

    if (!playing) {
      // Hold completely still on pause, gently preserving current scene
      return {
        regime: 'stillness',
        dominantStem: 'stillness',
        stems: { ...this.stems },
        bpm,
        tempoConfidence: 0,
        beatPhase: r.beatPhase,
        halfBeatPhase: r.halfBeatPhase ?? (r.beatPhase * 2) % 1,
        tempoBeatPulse: 0,
        leadPitchNorm: this.smoothPitchNorm,
        leadVoicing: 0,
        stereoPan: 0,
        stereoSpread: 0.25,
        voiceWalk: this.voiceWalk,
        harmonyWalk: this.harmonyWalk,
        percWalk: this.percWalk,
        kickWalk: this.kickWalk,
        bassWalk: this.bassWalk,
        airWalk: this.airWalk,
        tempoClock: this.tempoClock,
        melodicFlow: this.melodicFlow,
        pitchHistory: this.pitchHistory,
        autoComposition: this.activeAutoComp,
        ranges: { ...this.ranges },
        bassPitchNorm: this.smoothBassPitch,
        bassVoicing: 0,
        highMelodicPitchNorm: this.smoothHighMelodicPitch,
        formantBrightness: 0,
        harmonicRichness: 0,
        registerLow: 0,
        registerHigh: 0,
        registerSpan: 0,
        transientPan: 0,
        antiphonySide: this.antiphonySide,
        highMelodicWalk: this.highMelodicWalk,
        leftChoirWalk: this.leftChoirWalk,
        rightChoirWalk: this.rightChoirWalk,
        phraseChapter: this.phraseChapter,
        scaleTier: 'stillness',
        acousticDensity: 0,
        speechConfidence: this.smoothSpeechConfidence,
        syllableWalk: this.syllableWalk,
        syllablePulse: 0,
        vowelOpenness: 0,
        consonantCrispness: 0,
        phrasePauseSec: this.phrasePauseSec,
        utteranceIndex: this.utteranceIndex,
      };
    }

    // 1. Extract and smooth all 7 musical stem levels (fast attack, musical release)
    const targetKick = clamp(Math.max(r.kickEnv, r.kickHit * 0.92), 0, 1);
    const targetBass = clamp(Math.max(r.bassEnv, r.bassHit * 0.85), 0, 1);
    const targetPerc = clamp(
      Math.max(r.percTransientEnv ?? 0, r.percTransientHit ?? 0, r.snareEnv * 0.85, r.snareHit * 0.92),
      0,
      1
    );
    const targetHarmony = clamp(
      Math.max(r.harmonyPadEnv ?? r.bassEnv * 0.45, (r.harmonyPadHit ?? 0) * 0.85),
      0,
      1
    );
    const targetVoice = clamp(
      Math.max(r.voiceLeadEnv ?? r.vocalEnv * 0.7, (r.voiceLeadHit ?? r.melodyHit) * 0.9),
      0,
      1
    );
    const targetAir = clamp(Math.max(r.hatEnv, r.hatHit * 0.9), 0, 1);
    const targetAmbient = clamp(r.ambientBedEnv ?? r.phraseEnergy * 0.5, 0, 1);

    const blend = (curr: number, target: number, atkRate: number, relRate: number) => {
      const rate = target > curr ? atkRate : relRate;
      const next = curr + (target - curr) * (1 - Math.exp(-safeDt * rate));
      return next < 0.008 ? 0 : next;
    };

    this.stems.kick = blend(this.stems.kick, targetKick, 34, 9.5);
    this.stems.bass = blend(this.stems.bass, targetBass, 24, 7.5);
    this.stems.perc = blend(this.stems.perc, targetPerc, 38, 11.5);
    this.stems.harmony = blend(this.stems.harmony, targetHarmony, 18, 5.2);
    this.stems.voice = blend(this.stems.voice, targetVoice, 28, 7.8);
    this.stems.air = blend(this.stems.air, targetAir, 36, 13.0);
    this.stems.ambient = blend(this.stems.ambient, targetAmbient, 8, 3.8);

    // 1b. Smooth 9-band HPSS musical range levels
    const isAudible = r.audioActivity > 0.04;
    const targetSubBass = isAudible ? clamp(r.subBassEnv ?? r.kickEnv, 0, 1) : 0;
    const targetPitchedBass = isAudible ? clamp(r.pitchedBassEnv ?? r.bassEnv, 0, 1) : 0;
    const targetLowHarmony = isAudible ? clamp(r.lowHarmonyEnv ?? targetHarmony * 0.7, 0, 1) : 0;
    const targetHighHarmony = isAudible ? clamp(r.highHarmonyEnv ?? targetHarmony * 0.6, 0, 1) : 0;
    const targetHighMelodic = isAudible
      ? clamp(Math.max(r.highMelodicEnv ?? 0, (r.highMelodicHit ?? 0) * 0.9), 0, 1)
      : 0;
    const targetWoodPerc = isAudible ? clamp(r.woodPercEnv ?? r.snareEnv * 0.5, 0, 1) : 0;
    const targetCrackPerc = isAudible ? clamp(r.crackPercEnv ?? r.snareEnv * 0.7, 0, 1) : 0;

    this.ranges.subBass = blend(this.ranges.subBass, targetSubBass, 36, 11.0);
    this.ranges.pitchedBass = blend(this.ranges.pitchedBass, targetPitchedBass, 28, 8.5);
    this.ranges.lowHarmony = blend(this.ranges.lowHarmony, targetLowHarmony, 20, 6.0);
    this.ranges.highHarmony = blend(this.ranges.highHarmony, targetHighHarmony, 20, 6.0);
    this.ranges.soloVoice = this.stems.voice;
    this.ranges.highMelodic = blend(this.ranges.highMelodic, targetHighMelodic, 32, 9.5);
    this.ranges.woodPerc = blend(this.ranges.woodPerc, targetWoodPerc, 40, 13.0);
    this.ranges.crackPerc = blend(this.ranges.crackPerc, targetCrackPerc, 42, 14.0);
    this.ranges.airShimmer = this.stems.air;

    // 2. Smooth pitch (with micro-tremor deadband), voicing, formants, register, and stereo antiphony field
    const targetPitch = clamp(r.leadPitchNorm ?? r.melodyCentroid ?? 0.48, 0, 1);
    const targetVoicing = clamp(r.leadVoicing ?? (targetVoice > 0.25 ? 0.5 : 0), 0, 1);
    if (Math.abs(targetPitch - this.smoothPitchNorm) > 0.011) {
      this.smoothPitchNorm += (targetPitch - this.smoothPitchNorm) * (1 - Math.exp(-safeDt * 8.5));
    }
    this.smoothVoicing += (targetVoicing - this.smoothVoicing) * (1 - Math.exp(-safeDt * 10));
    if (Math.abs(r.stereoPan - this.smoothPan) > 0.012) {
      this.smoothPan += (r.stereoPan - this.smoothPan) * (1 - Math.exp(-safeDt * 9));
    }
    this.smoothSpread += (r.stereoSpread - this.smoothSpread) * (1 - Math.exp(-safeDt * 7.5));

    const targetBassPitch = clamp(r.bassPitch ?? 0.35, 0, 1);
    const targetBassVoicing = isAudible ? clamp(r.bassVoicing ?? 0, 0, 1) : 0;
    const targetHighPitch = isAudible ? clamp(r.highMelodicPitchNorm ?? 0, 0, 1) : 0;
    const targetFormant = isAudible ? clamp(r.formantBrightness ?? 0, 0, 1) : 0;
    const targetRichness = isAudible ? clamp(r.harmonicRichness ?? 0, 0, 1) : 0;
    const targetRegLow = isAudible ? clamp(r.registerLowNorm ?? 0, 0, 1) : 0;
    const targetRegHigh = isAudible ? clamp(r.registerHighNorm ?? 0, 0, 1) : 0;
    const targetRegSpan = isAudible ? clamp(r.registerSpan ?? 0, 0, 1) : 0;
    const targetTransPan = isAudible ? clamp(r.transientPan ?? r.stereoPan, -1, 1) : 0;

    if (Math.abs(targetBassPitch - this.smoothBassPitch) > 0.012) {
      this.smoothBassPitch += (targetBassPitch - this.smoothBassPitch) * (1 - Math.exp(-safeDt * 8.5));
    }
    this.smoothBassVoicing = blend(this.smoothBassVoicing, targetBassVoicing, 16, 9);
    if (Math.abs(targetHighPitch - this.smoothHighMelodicPitch) > 0.012) {
      this.smoothHighMelodicPitch +=
        (targetHighPitch - this.smoothHighMelodicPitch) * (1 - Math.exp(-safeDt * 9.5));
    }
    this.smoothFormantBrightness = blend(this.smoothFormantBrightness, targetFormant, 10, 7);
    this.smoothHarmonicRichness = blend(this.smoothHarmonicRichness, targetRichness, 10, 7);
    this.smoothRegisterLow = blend(this.smoothRegisterLow, targetRegLow, 10, 8);
    this.smoothRegisterHigh = blend(this.smoothRegisterHigh, targetRegHigh, 10, 8);
    this.smoothRegisterSpan = blend(this.smoothRegisterSpan, targetRegSpan, 10, 8);
    this.smoothTransientPan +=
      (targetTransPan - this.smoothTransientPan) * (1 - Math.exp(-safeDt * 12));

    // Antiphony side with ~0.35s hysteresis on |transientPan| > 0.16
    let candSide: -1 | 0 | 1 = this.antiphonySide;
    if (!isAudible) {
      candSide = 0;
    } else if (this.smoothTransientPan < -0.16) {
      candSide = -1;
    } else if (this.smoothTransientPan > 0.16) {
      candSide = 1;
    } else if (Math.abs(this.smoothTransientPan) < 0.09) {
      candSide = 0;
    }
    if (candSide !== this.antiphonySide) {
      if (candSide === this.pendingAntiphonySide) {
        this.pendingAntiphonySec += safeDt;
      } else {
        this.pendingAntiphonySide = candSide;
        this.pendingAntiphonySec = 0;
      }
      if (this.pendingAntiphonySec >= 0.35) {
        this.antiphonySide = candSide;
        this.pendingAntiphonySec = 0;
      }
    } else {
      this.pendingAntiphonySide = candSide;
      this.pendingAntiphonySec = 0;
    }

    // Sample melodic pitch contour calmly every 150ms when voice/melody is sounding (zero 75ms stair-jitter)
    this.pitchSampleTimer += safeDt;
    if (this.pitchSampleTimer >= 0.15 && (this.stems.voice > 0.1 || this.stems.harmony > 0.12)) {
      this.pitchSampleTimer = 0;
      for (let i = 0; i < PITCH_HISTORY_LEN - 1; i++) {
        this.pitchHistory[i] = this.pitchHistory[i + 1];
      }
      this.pitchHistory[PITCH_HISTORY_LEN - 1] = this.smoothPitchNorm;
    }

    // 3. Advance per-instrument audio-gated morphological walks (crisp onsets + calm non-strobing legato glide)
    const voiceCount = r.voiceLeadCount ?? r.melodyCount;
    const harmCount = r.harmonyPadCount ?? 0;
    const percCount = Math.max(r.percTransientCount ?? 0, r.snareCount);

    const dVoice = Math.max(0, Math.min(4, voiceCount - this.lastVoiceCount));
    const dHarm = Math.max(0, Math.min(4, harmCount - this.lastHarmonyCount));
    const dPerc = Math.max(0, Math.min(4, percCount - this.lastPercCount));
    const dKick = Math.max(0, Math.min(4, r.kickCount - this.lastKickCount));
    const dBass = Math.max(0, Math.min(4, r.bassCount - this.lastBassCount));
    const dAir = Math.max(0, Math.min(4, r.hatCount - this.lastAirCount));

    this.lastVoiceCount = voiceCount;
    this.lastHarmonyCount = harmCount;
    this.lastPercCount = percCount;
    this.lastKickCount = r.kickCount;
    this.lastBassCount = r.bassCount;
    this.lastAirCount = r.hatCount;

    this.voiceWalk += dVoice * 1.0 + safeDt * this.stems.voice * 0.48 * react;
    this.harmonyWalk += dHarm * 1.0 + safeDt * this.stems.harmony * 0.34 * react;
    this.percWalk += dPerc * 1.2 + safeDt * this.stems.perc * 0.42 * react;
    this.kickWalk += dKick * 1.0 + safeDt * this.stems.kick * 0.36 * react;
    this.bassWalk += dBass * 0.95 + safeDt * this.stems.bass * 0.42 * react;
    this.airWalk += dAir * 1.0 + safeDt * this.stems.air * 0.52 * react;

    const hmCount = r.highMelodicCount ?? 0;
    const dHm = Math.max(0, Math.min(4, hmCount - this.lastHighMelodicCount));
    this.lastHighMelodicCount = hmCount;
    if (isAudible) {
      this.highMelodicWalk += dHm * 1.0 + safeDt * this.ranges.highMelodic * 0.48 * react;
      const leftAct = clamp(
        r.leftActivity ?? (r.stereoPan < -0.1 ? r.audioActivity : r.audioActivity * 0.5),
        0,
        1
      );
      const rightAct = clamp(
        r.rightActivity ?? (r.stereoPan > 0.1 ? r.audioActivity : r.audioActivity * 0.5),
        0,
        1
      );
      if (leftAct > 0.04) {
        this.leftChoirWalk +=
          safeDt * leftAct * (this.antiphonySide === -1 ? 0.68 : 0.4) * react;
      }
      if (rightAct > 0.04) {
        this.rightChoirWalk +=
          safeDt * rightAct * (this.antiphonySide === 1 ? 0.68 : 0.4) * react;
      }
    }

    // 4. Tempo-locked clock (strictly synced to live BPM when rhythmic!) & legato melodic flow clock
    const beatsPerSec = bpm / 60;
    const rhythmicDrive = clamp(r.rhythmActivity * 0.65 + tempoConf * 0.55, 0, 1);
    this.tempoClock += safeDt * beatsPerSec * rhythmicDrive * react;
    this.melodicFlow +=
      safeDt * (this.stems.voice * 1.2 + this.stems.harmony * 0.75 + this.stems.ambient * 0.35) * react;

    // 4b. Speech prosody, 1-to-1 syllable articulation walk, breath-pause utterance counter & 5-tier dynamic density
    const rawSpeech = clamp(r.speechPresence ?? 0, 0, 1);
    const speechRate =
      rawSpeech > this.smoothSpeechConfidence
        ? 10.0
        : (r.phraseGapSec ?? 0) > 1.1 || this.stems.kick > 0.28
        ? 6.0
        : 1.2;
    this.smoothSpeechConfidence = blend(this.smoothSpeechConfidence, rawSpeech, 10.0, speechRate);
    this.smoothVowelOpenness = blend(this.smoothVowelOpenness, isAudible ? clamp(r.vowelOpenness ?? 0, 0, 1) : 0, 22, 12);
    this.smoothConsonantCrispness = blend(
      this.smoothConsonantCrispness,
      isAudible ? clamp(r.consonantCrispness ?? 0, 0, 1) : 0,
      36,
      15
    );
    this.smoothSyllablePulse = blend(
      this.smoothSyllablePulse,
      isAudible ? clamp(r.syllableHit ?? (r.voiceLeadHit ?? 0) * 0.85, 0, 1) : 0,
      44,
      13
    );

    const syllCount = r.syllableCount ?? voiceCount;
    const dSyll = Math.max(0, Math.min(4, syllCount - this.lastSyllableCount));
    this.lastSyllableCount = syllCount;

    const speechQuietNow =
      !isAudible ||
      (r.phraseGapSec ?? 0) > 0.06 ||
      (this.stems.voice < 0.075 && (r.syllableHit ?? 0) < 0.06 && dSyll === 0);

    if (speechQuietNow) {
      this.phrasePauseSec = Math.min(12, Math.max(this.phrasePauseSec + safeDt, r.phraseGapSec ?? 0));
      this.maxSilenceInPauseSec = Math.max(this.maxSilenceInPauseSec, this.phrasePauseSec);
    } else {
      if (this.hasSpokenSyllable && this.maxSilenceInPauseSec >= 0.28 && (dSyll > 0 || this.stems.voice > 0.14)) {
        this.utteranceIndex++;
        this.maxSilenceInPauseSec = 0;
      }
      this.phrasePauseSec = 0;
    }

    if (isAudible && dSyll > 0) {
      this.syllableWalk += dSyll;
      this.hasSpokenSyllable = true;
      this.maxSilenceInPauseSec = 0;
    }

    const soloSpeechDiscount =
      this.stems.kick < 0.22
        ? clamp((this.smoothSpeechConfidence - 0.18) / 0.42, 0, 1)
        : 0;
    const effBass = this.stems.bass * (1 - soloSpeechDiscount * 0.78);
    const effHarm = this.stems.harmony * (1 - soloSpeechDiscount * 0.72);
    const effPerc = this.stems.perc * (1 - soloSpeechDiscount * 0.72);

    const activeLayerCount =
      (this.stems.kick > 0.22 ? 1 : 0) +
      (effBass > 0.22 ? 1 : 0) +
      (effPerc > 0.22 ? 1 : 0) +
      (effHarm > 0.22 ? 1 : 0) +
      (this.stems.voice > 0.22 ? 1 : 0) +
      (this.stems.air > 0.22 ? 1 : 0);
    const stemEnergySum =
      this.stems.kick * 1.15 +
      effBass * 0.95 +
      effPerc * 0.95 +
      effHarm * 0.88 +
      this.stems.voice * 0.72 +
      this.stems.air * 0.62;
    const layerNorm = clamp((activeLayerCount - 1) / 3.6, 0, 1);
    const stemNorm = clamp(stemEnergySum / 2.75, 0, 1);
    const activityDrive = clamp(
      r.audioActivity * 0.24 + r.rhythmActivity * 0.28 + tempoConf * 0.14 + r.dropImpact * 0.26,
      0,
      0.72
    );
    const spectralBreadth = clamp(
      this.smoothRegisterSpan * 0.2 + this.smoothHarmonicRichness * 0.18,
      0,
      0.34
    );
    const speechRestraint = 1 - soloSpeechDiscount * 0.64;
    const rawDensity = !isAudible
      ? 0
      : clamp(
          (layerNorm * 0.34 + stemNorm * 0.26 + activityDrive + spectralBreadth) * speechRestraint,
          0.06,
          1
        );
    this.smoothAcousticDensity = blend(this.smoothAcousticDensity, rawDensity, 7.5, 6.0);

    const candTier: AcousticScaleTier = !isAudible && this.phrasePauseSec > 0.85
      ? 'stillness'
      : this.smoothSpeechConfidence >= 0.44 && this.stems.kick < 0.24 && r.dropImpact < 0.35
      ? 'spoken_word'
      : !isAudible && this.scaleTier === 'stillness'
      ? 'stillness'
      : this.smoothAcousticDensity >= 0.66 ||
        r.dominantRole === 'ensemble_climax' ||
        this.regime === 'ensemble_climax' ||
        r.dropImpact > 0.48
      ? 'full_ensemble'
      : this.smoothAcousticDensity < 0.33 &&
        r.rhythmActivity < 0.38 &&
        tempoConf < 0.35 &&
        this.stems.kick < 0.2 &&
        activeLayerCount <= 2
      ? 'solo_intimate'
      : 'chamber_groove';

    const prevScaleTier = this.scaleTier;
    if (candTier !== this.scaleTier) {
      if (candTier === this.pendingScaleTier) {
        this.pendingScaleTierSec += safeDt;
      } else {
        this.pendingScaleTier = candTier;
        this.pendingScaleTierSec = 0;
      }
      const tierConfirmSec =
        this.scaleTier === 'stillness'
          ? 0.28
          : candTier === 'spoken_word' || candTier === 'full_ensemble'
          ? 0.35
          : candTier === 'stillness'
          ? 1.2
          : 0.72;
      if (this.pendingScaleTierSec >= tierConfirmSec) {
        this.scaleTier = candTier;
        this.pendingScaleTierSec = 0;
      }
    } else {
      this.pendingScaleTier = candTier;
      this.pendingScaleTierSec = 0;
    }

    // 5. Hysteresis-stabilized musical regime + source-aware auto scene transitions
    const rawRegime: MusicalRegime = r.dominantRole ?? 'stillness';
    this.regimeHoldSec += safeDt;
    this.autoCompHoldSec += safeDt;
    this.chapterHoldSec += safeDt;
    let chapterAdvanced = false;

    if (rawRegime !== this.regime) {
      if (rawRegime === this.pendingRegime) {
        this.pendingRegimeSec += safeDt;
      } else if (
        this.regime === 'stillness' &&
        rawRegime !== 'stillness' &&
        this.pendingRegime !== 'stillness'
      ) {
        // Exiting stillness under sustained audio: keep accumulating confirmation across active role flips
        this.pendingRegime = rawRegime;
        this.pendingRegimeSec += safeDt;
      } else {
        this.pendingRegime = rawRegime;
        this.pendingRegimeSec = 0;
      }

      // Fast response into climax/percussion (~0.65s) and exiting stillness (~0.45s), gentler dwell for calm shifts
      const neededConfirmSec =
        this.regime === 'stillness'
          ? 0.45
          : rawRegime === 'ensemble_climax' || rawRegime === 'percussion'
          ? 0.65
          : rawRegime === 'stillness'
          ? 1.5
          : 1.1;
      const minHoldSec = this.regime === 'stillness' ? 0.45 : 1.2;

      if (this.pendingRegimeSec >= neededConfirmSec && this.regimeHoldSec >= minHoldSec) {
        const prevRegime = this.regime;
        this.regime = rawRegime;
        this.regimeHoldSec = 0;
        this.pendingRegimeSec = 0;
        if (rawRegime !== 'stillness' && prevRegime !== rawRegime) {
          this.phraseChapter++;
          this.chapterHoldSec = 0;
          chapterAdvanced = true;
        }

        // Shift auto scene smoothly when a genuine new musical section begins (immediate on first exit from stillness, min 4.5s hold thereafter!)
        if (
          rawRegime !== 'stillness' &&
          (!this.hasPickedInitialAutoComp || this.autoCompHoldSec >= 4.5)
        ) {
          const nextComp = this.pickNextAutoScene(rawRegime, this.scaleTier);
          this.hasPickedInitialAutoComp = true;
          if (nextComp !== this.activeAutoComp) {
            this.activeAutoComp = nextComp;
            this.autoCompHoldSec = 0;
          }
        }
      }
    } else {
      this.pendingRegime = rawRegime;
      this.pendingRegimeSec = 0;
    }

    // Immediate scale-tier choreography shift when entering or transitioning across tiers
    if (
      prevScaleTier !== this.scaleTier &&
      this.scaleTier !== 'stillness' &&
      (this.scaleTier === 'spoken_word' || this.autoCompHoldSec >= 2.2)
    ) {
      const activeReg = this.regime === 'stillness' ? (rawRegime === 'stillness' ? 'voice_lead' : rawRegime) : this.regime;
      const nextComp = this.pickNextAutoScene(activeReg, this.scaleTier);
      this.hasPickedInitialAutoComp = true;
      if (nextComp !== this.activeAutoComp) {
        this.activeAutoComp = nextComp;
        this.autoCompHoldSec = 0;
      }
    }

    // Advance phraseChapter on confirmed drops, 16-beat musical bars, spoken sentence pairs, or sustained 6.5s phrases
    if (!chapterAdvanced && isAudible && (this.regime !== 'stillness' || this.scaleTier === 'spoken_word')) {
      const dropTrigger = r.dropImpact > 0.48 && this.chapterHoldSec >= 3.2;
      const beatPhraseTrigger =
        r.beatCount > 0 &&
        r.beatCount !== this.lastChapterBeat &&
        r.beatCount % 16 === 0 &&
        r.rhythmActivity > 0.28 &&
        this.chapterHoldSec >= 4.5;
      const speechPhraseTrigger =
        this.utteranceIndex > 0 &&
        this.utteranceIndex !== this.lastChapterUtterance &&
        this.utteranceIndex % 2 === 0 &&
        this.chapterHoldSec >= 3.2;
      const sustainedPhraseTrigger = this.chapterHoldSec >= 6.8;
      if (dropTrigger || beatPhraseTrigger || speechPhraseTrigger || sustainedPhraseTrigger) {
        this.phraseChapter++;
        this.chapterHoldSec = 0;
        this.lastChapterBeat = r.beatCount;
        this.lastChapterUtterance = this.utteranceIndex;
        chapterAdvanced = true;
      }
    }

    // Automatic programme scene swap on phrase chapters, drops, utterances, and musical cadences (~5.5–7.8s)
    const hasMusicalSwapTrigger =
      chapterAdvanced ||
      r.dropImpact > 0.42 ||
      r.kickOnset ||
      r.snareOnset ||
      dVoice > 0 ||
      dSyll > 0 ||
      this.autoCompHoldSec >= 7.8;
    if (
      isAudible &&
      (this.regime !== 'stillness' || this.scaleTier === 'spoken_word') &&
      this.autoCompHoldSec >= 5.5 &&
      hasMusicalSwapTrigger
    ) {
      const activeReg = this.regime === 'stillness' ? 'voice_lead' : this.regime;
      this.activeAutoComp = this.pickNextAutoScene(activeReg, this.scaleTier);
      this.hasPickedInitialAutoComp = true;
      this.autoCompHoldSec = 0;
    }

    // 6. Identify the instantaneous dominant instrument/voice stem
    const dominantStem = this.pickDominantStem(r.audioActivity);

    return {
      regime: this.regime,
      dominantStem,
      stems: { ...this.stems },
      bpm,
      tempoConfidence: tempoConf,
      beatPhase: r.beatPhase,
      halfBeatPhase: r.halfBeatPhase ?? (r.beatPhase * 2) % 1,
      tempoBeatPulse: r.beatPulse * clamp(0.35 + tempoConf * 0.65, 0, 1),
      leadPitchNorm: this.smoothPitchNorm,
      leadVoicing: this.smoothVoicing,
      stereoPan: this.smoothPan,
      stereoSpread: this.smoothSpread,
      voiceWalk: this.voiceWalk,
      harmonyWalk: this.harmonyWalk,
      percWalk: this.percWalk,
      kickWalk: this.kickWalk,
      bassWalk: this.bassWalk,
      airWalk: this.airWalk,
      tempoClock: this.tempoClock,
      melodicFlow: this.melodicFlow,
      pitchHistory: this.pitchHistory,
      autoComposition: this.activeAutoComp,
      ranges: { ...this.ranges },
      bassPitchNorm: this.smoothBassPitch,
      bassVoicing: this.smoothBassVoicing,
      highMelodicPitchNorm: this.smoothHighMelodicPitch,
      formantBrightness: this.smoothFormantBrightness,
      harmonicRichness: this.smoothHarmonicRichness,
      registerLow: this.smoothRegisterLow,
      registerHigh: this.smoothRegisterHigh,
      registerSpan: this.smoothRegisterSpan,
      transientPan: this.smoothTransientPan,
      antiphonySide: this.antiphonySide,
      highMelodicWalk: this.highMelodicWalk,
      leftChoirWalk: this.leftChoirWalk,
      rightChoirWalk: this.rightChoirWalk,
      phraseChapter: this.phraseChapter,
      scaleTier: this.scaleTier,
      acousticDensity: this.smoothAcousticDensity,
      speechConfidence: this.smoothSpeechConfidence,
      syllableWalk: this.syllableWalk,
      syllablePulse: this.smoothSyllablePulse,
      vowelOpenness: this.smoothVowelOpenness,
      consonantCrispness: this.smoothConsonantCrispness,
      phrasePauseSec: this.phrasePauseSec,
      utteranceIndex: this.utteranceIndex,
    };
  }

  private pickNextAutoScene(
    regime: MusicalRegime,
    tier: AcousticScaleTier
  ): PetroglyphSceneComposition {
    if (tier === 'spoken_word') {
      let cand = SPOKEN_WORD_SCENE_POOL[this.spokenPoolVisit++ % SPOKEN_WORD_SCENE_POOL.length];
      if (cand === this.activeAutoComp && SPOKEN_WORD_SCENE_POOL.length > 1) {
        cand = SPOKEN_WORD_SCENE_POOL[this.spokenPoolVisit++ % SPOKEN_WORD_SCENE_POOL.length];
      }
      return cand;
    }
    if (tier === 'solo_intimate' && (regime === 'voice_lead' || regime === 'harmony_bed')) {
      let cand = SOLO_INTIMATE_SCENE_POOL[this.soloPoolVisit++ % SOLO_INTIMATE_SCENE_POOL.length];
      if (cand === this.activeAutoComp && SOLO_INTIMATE_SCENE_POOL.length > 1) {
        cand = SOLO_INTIMATE_SCENE_POOL[this.soloPoolVisit++ % SOLO_INTIMATE_SCENE_POOL.length];
      }
      return cand;
    }
    const pool = REGIME_SCENE_POOLS[regime];
    let cand = pool[this.regimeVisitCount[regime]++ % pool.length];
    if (cand === this.activeAutoComp && pool.length > 1) {
      cand = pool[this.regimeVisitCount[regime]++ % pool.length];
    }
    return cand;
  }

  private pickDominantStem(audioActivity: number): DominantStemName {
    if (audioActivity < 0.055) return 'stillness';
    if (this.smoothSpeechConfidence >= 0.44 && this.stems.kick < 0.24) {
      return 'voice';
    }
    const pairs: Array<[DominantStemName, number]> = [
      ['voice', this.stems.voice * 1.12],
      ['percussion', this.stems.perc * 1.06],
      ['kick', this.stems.kick * 1.04],
      ['harmony', this.stems.harmony * 1.0],
      ['bass', this.stems.bass * 0.96],
      ['air', this.stems.air * 0.88],
    ];
    let best: DominantStemName = 'harmony';
    let bestVal = 0.08;
    for (const [name, val] of pairs) {
      if (val > bestVal) {
        bestVal = val;
        best = name;
      }
    }
    return best;
  }
}
