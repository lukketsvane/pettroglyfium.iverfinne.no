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
}

const REGIME_SCENE_POOLS: Record<MusicalRegime, readonly PetroglyphSceneComposition[]> = {
  stillness: ['adaptive_ensemble', 'idea_three_registers', 'idea_labyrinth_sanctuary'],
  voice_lead: [
    'adaptive_ensemble',
    'inspo_lineage_spire',
    'inspo_solar_river',
    'idea_shaman_story',
  ],
  harmony_bed: [
    'adaptive_ensemble',
    'inspo_hollow_rosette',
    'inspo_geodesic_map',
    'idea_ship_medallion',
    'idea_labyrinth_sanctuary',
  ],
  percussion: [
    'idea_checker_quilt',
    'idea_hub_triskelion',
    'idea_stag_constellation',
    'inspo_hollow_rosette',
    'nn_sacred_clusters',
  ],
  groove: [
    'idea_fjord_armada',
    'idea_diagonal_wave',
    'inspo_solar_river',
    'inspo_vortex_plume',
    'idea_stag_constellation',
  ],
  ensemble_climax: [
    'idea_solar_wall',
    'inspo_sanctuary_mural',
    'inspo_phylogeny_cloud',
    'idea_heraldic_totem',
    'idea_fjord_armada',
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

    // 2. Smooth pitch, voicing, formants, register, and stereo antiphony field
    const targetPitch = clamp(r.leadPitchNorm ?? r.melodyCentroid ?? 0.48, 0, 1);
    const targetVoicing = clamp(r.leadVoicing ?? (targetVoice > 0.25 ? 0.5 : 0), 0, 1);
    this.smoothPitchNorm += (targetPitch - this.smoothPitchNorm) * (1 - Math.exp(-safeDt * 12));
    this.smoothVoicing += (targetVoicing - this.smoothVoicing) * (1 - Math.exp(-safeDt * 10));
    this.smoothPan += (r.stereoPan - this.smoothPan) * (1 - Math.exp(-safeDt * 11));
    this.smoothSpread += (r.stereoSpread - this.smoothSpread) * (1 - Math.exp(-safeDt * 8));

    const targetBassPitch = clamp(r.bassPitch ?? 0.35, 0, 1);
    const targetBassVoicing = isAudible ? clamp(r.bassVoicing ?? 0, 0, 1) : 0;
    const targetHighPitch = isAudible ? clamp(r.highMelodicPitchNorm ?? 0, 0, 1) : 0;
    const targetFormant = isAudible ? clamp(r.formantBrightness ?? 0, 0, 1) : 0;
    const targetRichness = isAudible ? clamp(r.harmonicRichness ?? 0, 0, 1) : 0;
    const targetRegLow = isAudible ? clamp(r.registerLowNorm ?? 0, 0, 1) : 0;
    const targetRegHigh = isAudible ? clamp(r.registerHighNorm ?? 0, 0, 1) : 0;
    const targetRegSpan = isAudible ? clamp(r.registerSpan ?? 0, 0, 1) : 0;
    const targetTransPan = isAudible ? clamp(r.transientPan ?? r.stereoPan, -1, 1) : 0;

    this.smoothBassPitch += (targetBassPitch - this.smoothBassPitch) * (1 - Math.exp(-safeDt * 12));
    this.smoothBassVoicing = blend(this.smoothBassVoicing, targetBassVoicing, 16, 9);
    this.smoothHighMelodicPitch +=
      (targetHighPitch - this.smoothHighMelodicPitch) * (1 - Math.exp(-safeDt * 14));
    this.smoothFormantBrightness = blend(this.smoothFormantBrightness, targetFormant, 12, 8);
    this.smoothHarmonicRichness = blend(this.smoothHarmonicRichness, targetRichness, 12, 8);
    this.smoothRegisterLow = blend(this.smoothRegisterLow, targetRegLow, 12, 10);
    this.smoothRegisterHigh = blend(this.smoothRegisterHigh, targetRegHigh, 12, 10);
    this.smoothRegisterSpan = blend(this.smoothRegisterSpan, targetRegSpan, 12, 10);
    this.smoothTransientPan +=
      (targetTransPan - this.smoothTransientPan) * (1 - Math.exp(-safeDt * 14));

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

    // Sample melodic pitch contour every 75ms when voice/melody is sounding
    this.pitchSampleTimer += safeDt;
    if (this.pitchSampleTimer >= 0.075 && (this.stems.voice > 0.1 || this.stems.harmony > 0.12)) {
      this.pitchSampleTimer = 0;
      for (let i = 0; i < PITCH_HISTORY_LEN - 1; i++) {
        this.pitchHistory[i] = this.pitchHistory[i + 1];
      }
      this.pitchHistory[PITCH_HISTORY_LEN - 1] = this.smoothPitchNorm;
    }

    // 3. Advance per-instrument audio-gated morphological walks (freeze cleanly when stem is silent!)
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

    this.voiceWalk += dVoice * 1.0 + safeDt * this.stems.voice * 1.45 * react;
    this.harmonyWalk += dHarm * 1.0 + safeDt * this.stems.harmony * 0.72 * react;
    this.percWalk += dPerc * 1.5 + safeDt * this.stems.perc * 1.15 * react;
    this.kickWalk += dKick * 1.2 + safeDt * this.stems.kick * 0.9 * react;
    this.bassWalk += dBass * 0.9 + safeDt * this.stems.bass * 1.1 * react;
    this.airWalk += dAir * 1.0 + safeDt * this.stems.air * 1.8 * react;

    const hmCount = r.highMelodicCount ?? 0;
    const dHm = Math.max(0, Math.min(4, hmCount - this.lastHighMelodicCount));
    this.lastHighMelodicCount = hmCount;
    if (isAudible) {
      this.highMelodicWalk += dHm * 1.0 + safeDt * this.ranges.highMelodic * 1.35 * react;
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
          safeDt * leftAct * (this.antiphonySide === -1 ? 1.45 : 0.85) * react;
      }
      if (rightAct > 0.04) {
        this.rightChoirWalk +=
          safeDt * rightAct * (this.antiphonySide === 1 ? 1.45 : 0.85) * react;
      }
    }

    // 4. Tempo-locked clock (strictly synced to live BPM when rhythmic!) & legato melodic flow clock
    const beatsPerSec = bpm / 60;
    const rhythmicDrive = clamp(r.rhythmActivity * 0.65 + tempoConf * 0.55, 0, 1);
    this.tempoClock += safeDt * beatsPerSec * rhythmicDrive * react;
    this.melodicFlow +=
      safeDt * (this.stems.voice * 1.2 + this.stems.harmony * 0.75 + this.stems.ambient * 0.35) * react;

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

        // Shift auto scene smoothly when a genuine new musical section begins (min 9s hold so scenes breathe!)
        if (this.autoCompHoldSec >= 9.0 && rawRegime !== 'stillness') {
          const pool = REGIME_SCENE_POOLS[rawRegime];
          const visit = this.regimeVisitCount[rawRegime]++;
          const nextComp = pool[visit % pool.length];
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

    // Advance phraseChapter on confirmed drops or 16/32-beat phrases when active
    if (!chapterAdvanced && isAudible && this.regime !== 'stillness') {
      const dropTrigger = r.dropImpact > 0.55 && this.chapterHoldSec >= 4.0;
      const beatPhraseTrigger =
        r.beatCount > 0 &&
        r.beatCount !== this.lastChapterBeat &&
        r.beatCount % 16 === 0 &&
        r.rhythmActivity > 0.35 &&
        this.chapterHoldSec >= 5.0;
      if (dropTrigger || beatPhraseTrigger) {
        this.phraseChapter++;
        this.chapterHoldSec = 0;
        this.lastChapterBeat = r.beatCount;
      }
    }

    // Also allow gentle phrase rotation if staying in the same active regime for >24 seconds on a climax/drop
    if (
      this.autoCompHoldSec >= 24.0 &&
      this.regime !== 'stillness' &&
      (r.dropImpact > 0.42 || (r.beatCount > 0 && r.beatCount % 32 === 0 && r.kickOnset))
    ) {
      const pool = REGIME_SCENE_POOLS[this.regime];
      const visit = this.regimeVisitCount[this.regime]++;
      this.activeAutoComp = pool[visit % pool.length];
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
    };
  }

  private pickDominantStem(audioActivity: number): DominantStemName {
    if (audioActivity < 0.055) return 'stillness';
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
