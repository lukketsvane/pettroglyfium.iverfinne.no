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
}

const REGIME_SCENE_POOLS: Record<MusicalRegime, readonly PetroglyphSceneComposition[]> = {
  stillness: ['adaptive_ensemble'],
  voice_lead: ['adaptive_ensemble', 'nn_ceremonial_tapestry', 'nn_echo_trail'],
  harmony_bed: ['adaptive_ensemble', 'nn_ceremonial_tapestry', 'nn_cross_corpus'],
  percussion: ['adaptive_ensemble', 'nn_sacred_clusters', 'nn_contact_sheet'],
  groove: ['adaptive_ensemble', 'nn_sacred_clusters', 'nn_cross_corpus'],
  ensemble_climax: ['adaptive_ensemble', 'nn_global_atlas', 'nn_sacred_clusters', 'nn_ceremonial_tapestry'],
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
  private trackKey = '';

  public reset(trackKey = ''): void {
    this.trackKey = trackKey;
    this.stems = { kick: 0, bass: 0, perc: 0, harmony: 0, voice: 0, air: 0, ambient: 0 };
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

    // 2. Smooth pitch, voicing, and stereo field
    const targetPitch = clamp(r.leadPitchNorm ?? r.melodyCentroid ?? 0.48, 0, 1);
    const targetVoicing = clamp(r.leadVoicing ?? (targetVoice > 0.25 ? 0.5 : 0), 0, 1);
    this.smoothPitchNorm += (targetPitch - this.smoothPitchNorm) * (1 - Math.exp(-safeDt * 12));
    this.smoothVoicing += (targetVoicing - this.smoothVoicing) * (1 - Math.exp(-safeDt * 10));
    this.smoothPan += (r.stereoPan - this.smoothPan) * (1 - Math.exp(-safeDt * 11));
    this.smoothSpread += (r.stereoSpread - this.smoothSpread) * (1 - Math.exp(-safeDt * 8));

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

    if (rawRegime !== this.regime) {
      if (rawRegime === this.pendingRegime) {
        this.pendingRegimeSec += safeDt;
      } else {
        this.pendingRegime = rawRegime;
        this.pendingRegimeSec = 0;
      }

      // Fast response into climax or percussion breakdown (~0.65s), gentler dwell for calm shifts (~1.25s)
      const neededConfirmSec =
        rawRegime === 'ensemble_climax' || rawRegime === 'percussion'
          ? 0.65
          : rawRegime === 'stillness'
          ? 1.5
          : 1.1;

      if (this.pendingRegimeSec >= neededConfirmSec && this.regimeHoldSec >= 1.2) {
        this.regime = rawRegime;
        this.regimeHoldSec = 0;
        this.pendingRegimeSec = 0;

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
