import type { MusicalRegime, RhythmSyncState } from '../types/mastering';
import { clamp } from './dspMath';

const FLUX_HISTORY_LEN = 42;
const TEMPO_SR = 50; // 50 Hz onset strength function for autocorrelation tempogram
const OSF_LEN = 220; // 4.4 seconds of rolling rhythmic history
const MIN_BPM = 56;
const MAX_BPM = 184;

class AdaptiveFluxDetector {
  private readonly history = new Float32Array(FLUX_HISTORY_LEN);
  private writeIdx = 0;
  private filled = 0;
  private lastTriggerSec = -10;
  private peakEma = 0.22;
  public hit = 0;
  public env = 0;
  public onset = false;
  public count = 0;

  private readonly thresholdSigma: number;
  private readonly minFluxFloor: number;
  private readonly refractorySec: number;
  private readonly decayRate: number;
  private readonly noiseFloor: number;

  constructor(
    thresholdSigma: number,
    minFluxFloor: number,
    refractorySec: number,
    decayRate: number,
    noiseFloor = 0.04
  ) {
    this.thresholdSigma = thresholdSigma;
    this.minFluxFloor = minFluxFloor;
    this.refractorySec = refractorySec;
    this.decayRate = decayRate;
    this.noiseFloor = noiseFloor;
  }

  public reset(): void {
    this.history.fill(0);
    this.writeIdx = 0;
    this.filled = 0;
    this.lastTriggerSec = -10;
    this.peakEma = 0.22;
    this.hit = 0;
    this.env = 0;
    this.onset = false;
    this.count = 0;
  }

  /**
   * Feeds a raw band energy (0..1) and positive spectral flux (0..1), returning true on the exact onset frame.
   * Cleanly gates to 0 during silence/breaks so visuals freeze when this instrument stops playing.
   */
  public step(
    energy: number,
    positiveFlux: number,
    timeSec: number,
    dt: number,
    silenceMuted = false
  ): boolean {
    this.onset = false;

    if (silenceMuted || energy < this.noiseFloor * 0.65) {
      // Rapid crisp decay to exact 0 during silence / instrument drops
      const fastRelease = Math.exp(-dt * 18);
      this.env *= fastRelease;
      if (this.env < 0.008) this.env = 0;
      this.hit = Math.max(0, this.hit * Math.exp(-dt * this.decayRate * 1.4));
      if (this.hit < 0.008) this.hit = 0;
      this.history[this.writeIdx] = 0;
      this.writeIdx = (this.writeIdx + 1) % FLUX_HISTORY_LEN;
      if (this.filled < FLUX_HISTORY_LEN) this.filled++;
      return false;
    }

    // Adaptive rolling band peak AGC so quiet solo piano/voice passages retain full expression
    if (energy > this.peakEma) {
      this.peakEma += (energy - this.peakEma) * clamp(dt * 10, 0.08, 0.5);
    } else {
      this.peakEma = Math.max(0.14, this.peakEma * Math.exp(-dt * 0.38));
    }
    const normEnergy = clamp((energy - this.noiseFloor * 0.6) / Math.max(0.13, this.peakEma), 0, 1);

    // Ultra-fast attack (~10ms), crisp musical release
    const attackAlpha = clamp(dt * 48, 0.3, 0.96);
    const releaseAlpha = clamp(dt * 12, 0.08, 0.55);
    this.env += (normEnergy - this.env) * (normEnergy > this.env ? attackAlpha : releaseAlpha);
    if (this.env < 0.008) this.env = 0;

    // Adaptive rolling mean + stdDev over recent ~0.7s window
    const count = Math.max(1, this.filled);
    let sum = 0;
    for (let i = 0; i < count; i++) sum += this.history[i];
    const mean = sum / count;

    let varSum = 0;
    for (let i = 0; i < count; i++) {
      const diff = this.history[i] - mean;
      varSum += diff * diff;
    }
    const std = Math.sqrt(varSum / count);

    this.history[this.writeIdx] = positiveFlux;
    this.writeIdx = (this.writeIdx + 1) % FLUX_HISTORY_LEN;
    if (this.filled < FLUX_HISTORY_LEN) this.filled++;

    // Decay previous hit cleanly
    this.hit = Math.max(0, this.hit * Math.exp(-dt * this.decayRate));
    if (this.hit < 0.008) this.hit = 0;

    const adaptiveThreshold = Math.max(this.minFluxFloor, mean + std * this.thresholdSigma);
    const ready = timeSec - this.lastTriggerSec >= this.refractorySec;

    if (ready && positiveFlux > adaptiveThreshold && energy > this.noiseFloor) {
      const strength = clamp(
        (positiveFlux - adaptiveThreshold) / Math.max(0.035, adaptiveThreshold * 1.25) + 0.56,
        0.5,
        1
      );
      this.hit = Math.max(this.hit, strength);
      this.lastTriggerSec = timeSec;
      this.onset = true;
      this.count++;
      return true;
    }
    return false;
  }
}

/**
 * Sample-rate-calibrated, zero-allocation real-time multi-instrument, voice/pitch & tempo tracker.
 * Separates ANY live audio source (solo piano, saxophone/voice, acoustic handclaps, orchestral swells,
 * electronic grooves, field recordings) into distinct rhythmic, harmonic, melodic-voice, percussive,
 * air, stereo, and autocorrelation-locked tempo streams.
 */
export class RhythmInstrumentTracker {
  private readonly prevSpectrum: Float32Array;
  private readonly fftSize: number;

  // Core 5 legacy instrument onset detectors (calibrated for crisp transient separation)
  private readonly kickDet = new AdaptiveFluxDetector(1.26, 0.02, 0.115, 9.2, 0.048);
  private readonly bassDet = new AdaptiveFluxDetector(1.22, 0.018, 0.105, 7.6, 0.042);
  private readonly snareDet = new AdaptiveFluxDetector(1.34, 0.022, 0.105, 11.2, 0.044);
  private readonly melodyDet = new AdaptiveFluxDetector(1.25, 0.015, 0.095, 8.4, 0.036);
  private readonly hatDet = new AdaptiveFluxDetector(1.28, 0.012, 0.048, 17.5, 0.03);

  // Extended source-aware instrument/voice detectors (HPSS-separated)
  private readonly voiceLeadDet = new AdaptiveFluxDetector(1.18, 0.012, 0.085, 7.2, 0.024);
  private readonly harmonyPadDet = new AdaptiveFluxDetector(1.22, 0.014, 0.14, 5.4, 0.026);
  private readonly percTransDet = new AdaptiveFluxDetector(1.24, 0.016, 0.072, 13.5, 0.032);

  // Beat-tracking IOI ring buffer + 50 Hz multi-band autocorrelation tempogram
  private readonly ioiBuffer = new Float32Array(10);
  private ioiWrite = 0;
  private ioiCount = 0;
  private readonly osfBuffer = new Float32Array(OSF_LEN);
  private readonly osfSmooth = new Float32Array(OSF_LEN);
  private readonly acfScratch = new Float32Array(64);
  private osfWrite = 0;
  private osfFilled = 0;
  private osfAccumDt = 0;
  private osfAccumPeak = 0;
  private tempogramFrameTick = 0;
  private tempogramBpm = 110;
  private tempoConfidence = 0;

  private lastBeatSec = -10;
  private lastRhythmHitSec = -10;
  private estimatedBpm = 118;
  private beatPhase = 0;
  private halfBeatPhase = 0;
  private beatPulse = 0;
  private beatCount = 0;
  private lastTimeSec = -1;

  // Musical phrase, silence gate, and drop energy envelopes
  private fastRms = 0;
  private slowRms = 0.06;
  private dropImpact = 0;
  private rhythmActivity = 0;
  private audioActivity = 0;
  private percussiveRatio = 0;
  private ambientBedEnv = 0;

  // Smoothed pitch, voicing, tonality, & binaural stereo imaging
  private smoothedCentroid = 0.4;
  private smoothedBassPitch = 0.35;
  private smoothedPan = 0;
  private smoothedSpread = 0.25;
  private smoothedZcr = 0.12;
  private smoothedLeadPitchHz = 0;
  private smoothedLeadPitchNorm = 0.48;
  private smoothedLeadVoicing = 0;
  private smoothedWaveVoicing = 0;
  private smoothedFlatness = 0.25;
  private prevLeadPitchNorm = 0.48;
  private smoothedRawVoice = 0;
  private smoothedRawHarmony = 0;
  private dominantRole: MusicalRegime = 'stillness';

  // Scratch mono buffer for zero-GC time-domain autocorrelation pitch tracking
  private readonly monoScratch = new Float32Array(512);

  // Reusable output object (zero per-frame GC pressure)
  private readonly state: RhythmSyncState = {
    kickEnv: 0,
    kickHit: 0,
    kickOnset: false,
    kickCount: 0,
    bassEnv: 0,
    bassHit: 0,
    bassOnset: false,
    bassCount: 0,
    bassPitch: 0.35,
    snareEnv: 0,
    snareHit: 0,
    snareOnset: false,
    snareCount: 0,
    vocalEnv: 0,
    melodyCentroid: 0.4,
    melodyHit: 0,
    melodyOnset: false,
    melodyCount: 0,
    hatEnv: 0,
    hatHit: 0,
    hatOnset: false,
    hatCount: 0,
    zcr: 0.12,
    stereoPan: 0,
    stereoSpread: 0.25,
    beatPhase: 0,
    beatPulse: 0,
    beatCount: 0,
    barPhase: 0,
    estimatedBpm: 118,
    dropImpact: 0,
    phraseEnergy: 0,
    rhythmActivity: 0,
    audioActivity: 0,
    percussiveRatio: 0,
    tempoConfidence: 0,
    halfBeatPhase: 0,
    voiceLeadEnv: 0,
    voiceLeadHit: 0,
    voiceLeadOnset: false,
    voiceLeadCount: 0,
    leadPitchHz: 0,
    leadPitchNorm: 0.48,
    leadVoicing: 0,
    harmonyPadEnv: 0,
    harmonyPadHit: 0,
    harmonyPadOnset: false,
    harmonyPadCount: 0,
    percTransientEnv: 0,
    percTransientHit: 0,
    percTransientOnset: false,
    percTransientCount: 0,
    spectralFlatness: 0.25,
    ambientBedEnv: 0,
    dominantRole: 'stillness',
  };

  constructor(fftSize = 2048) {
    this.fftSize = fftSize;
    this.prevSpectrum = new Float32Array(fftSize / 2);
  }

  public reset(initialBpm = 110): void {
    this.prevSpectrum.fill(0);
    this.kickDet.reset();
    this.bassDet.reset();
    this.snareDet.reset();
    this.melodyDet.reset();
    this.hatDet.reset();
    this.voiceLeadDet.reset();
    this.harmonyPadDet.reset();
    this.percTransDet.reset();
    this.ioiBuffer.fill(0);
    this.ioiWrite = 0;
    this.ioiCount = 0;
    this.osfBuffer.fill(0);
    this.osfWrite = 0;
    this.osfFilled = 0;
    this.osfAccumDt = 0;
    this.osfAccumPeak = 0;
    this.tempogramFrameTick = 0;
    this.tempogramBpm = clamp(initialBpm, MIN_BPM, MAX_BPM);
    this.tempoConfidence = 0;
    this.lastBeatSec = -10;
    this.lastRhythmHitSec = -10;
    this.estimatedBpm = clamp(initialBpm, MIN_BPM, MAX_BPM);
    this.beatPhase = 0;
    this.halfBeatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;
    this.lastTimeSec = -1;
    this.fastRms = 0;
    this.slowRms = 0.06;
    this.dropImpact = 0;
    this.rhythmActivity = 0;
    this.audioActivity = 0;
    this.percussiveRatio = 0;
    this.ambientBedEnv = 0;
    this.smoothedCentroid = 0.4;
    this.smoothedBassPitch = 0.35;
    this.smoothedPan = 0;
    this.smoothedSpread = 0.25;
    this.smoothedZcr = 0.12;
    this.smoothedLeadPitchHz = 0;
    this.smoothedLeadPitchNorm = 0.48;
    this.smoothedLeadVoicing = 0;
    this.smoothedWaveVoicing = 0;
    this.smoothedFlatness = 0.25;
    this.prevLeadPitchNorm = 0.48;
    this.smoothedRawVoice = 0;
    this.smoothedRawHarmony = 0;
    this.dominantRole = 'stillness';
  }

  private hzToBin(hz: number, sampleRate: number, maxBin: number): number {
    return clamp(Math.round((hz * this.fftSize) / sampleRate), 0, maxBin);
  }

  private bandStats(
    freqBytes: Uint8Array,
    b0: number,
    b1: number
  ): {
    energy: number;
    flux: number;
    peak: number;
    peakBin: number;
    mean: number;
    flatness: number;
    crest: number;
  } {
    const start = Math.max(0, b0);
    const end = Math.max(start + 1, Math.min(freqBytes.length, b1));
    let energySum = 0;
    let fluxSum = 0;
    let peak = 0;
    let peakBin = start;
    let logSum = 0;
    const count = end - start;

    for (let i = start; i < end; i++) {
      const mag = freqBytes[i] / 255;
      const shaped = Math.pow(mag, 1.15);
      energySum += shaped;
      logSum += Math.log(shaped + 1e-4);
      if (shaped > peak) {
        peak = shaped;
        peakBin = i;
      }
      const diff = shaped - this.prevSpectrum[i];
      if (diff > 0) fluxSum += diff;
    }

    const mean = energySum / count;
    const geoMean = Math.exp(logSum / count);
    const flatness = mean > 0.004 ? clamp(geoMean / (mean + 1e-4), 0, 1) : 0.5;
    const crest = mean > 0.004 ? peak / (mean + 1e-4) : 1;

    return {
      energy: clamp(mean * 0.62 + peak * 0.38, 0, 1),
      flux: clamp((fluxSum / count) * 2.25, 0, 1),
      peak,
      peakBin,
      mean,
      flatness,
      crest,
    };
  }

  private bandCentroid(freqBytes: Uint8Array, b0: number, b1: number, fallback: number): number {
    const start = Math.max(0, b0);
    const end = Math.max(start + 1, Math.min(freqBytes.length, b1));
    let weighted = 0;
    let weightSum = 0;
    for (let i = start; i < end; i++) {
      const m = freqBytes[i] / 255;
      const w = m * m;
      weighted += ((i - start) / Math.max(1, end - start)) * w;
      weightSum += w;
    }
    return weightSum > 0.002 ? clamp(weighted / weightSum, 0, 1) : fallback;
  }

  /**
   * Lightweight normalized autocorrelation F0 & voicing estimator on mono waveform (95..1100 Hz).
   */
  private estimateWaveformPitch(
    mono: Float32Array,
    len: number,
    rms: number,
    sampleRate: number
  ): { pitchHz: number; voicing: number } {
    if (rms < 0.006 || len < 128) return { pitchHz: 0, voicing: 0 };

    const stride = sampleRate >= 40000 ? 2 : 1;
    const sr = sampleRate / stride;
    const n = Math.floor(len / stride);
    const minLag = Math.max(3, Math.floor(sr / 1100));
    const maxLag = Math.min(Math.floor(sr / 95), Math.floor(n * 0.58));
    if (maxLag <= minLag + 2) return { pitchHz: 0, voicing: 0 };

    let bestCorr = 0;
    let bestLag = -1;
    let prevCorr = 0;
    let prevPrevCorr = 0;

    // First-peak harmonic-aware search avoids sub-octave jumps
    for (let lag = minLag; lag <= maxLag; lag++) {
      let xy = 0;
      let xx = 0;
      let yy = 0;
      const limit = n - lag;
      for (let i = 0; i < limit; i++) {
        const a = mono[i * stride];
        const b = mono[(i + lag) * stride];
        xy += a * b;
        xx += a * a;
        yy += b * b;
      }
      const corr = xy / Math.sqrt(Math.max(1e-12, xx * yy));
      if (lag >= minLag + 2) {
        if (prevCorr > 0.56 && prevCorr >= prevPrevCorr && prevCorr >= corr) {
          if (prevCorr > bestCorr) {
            bestCorr = prevCorr;
            bestLag = lag - 1;
            // Early accept strong fundamental peak so we don't jump to 2x period
            if (prevCorr > 0.78) break;
          }
        }
      }
      prevPrevCorr = prevCorr;
      prevCorr = corr;
    }

    if (bestLag < 0 || bestCorr < 0.56) {
      return { pitchHz: 0, voicing: clamp((bestCorr - 0.32) * 1.4, 0, 0.35) };
    }
    const pitchHz = sr / bestLag;
    const voicing = clamp((bestCorr - 0.45) / 0.45, 0, 1);
    return { pitchHz, voicing };
  }

  /**
   * 50 Hz multi-band onset-strength comb autocorrelation tempogram (56..184 BPM).
   * Works seamlessly across 4/4 electronic kicks, acoustic handclaps, woodblocks, funk grooves,
   * waltzes, jazz rides, and breakbeats — while dropping tempoConfidence to 0 during rubato/ambient!
   */
  private updateTempogram(): void {
    const n = this.osfFilled;
    if (n < 70) {
      this.tempoConfidence *= 0.94;
      return;
    }

    // Build chronological smoothed OSF (3-tap [0.24, 0.52, 0.24]) so fractional-sample beats
    // like 128 BPM (lag = 23.44 @ 50 Hz) correlate crisply without slipping into half-time!
    let meanOsf = 0;
    for (let i = 0; i < n; i++) {
      const idx = (this.osfWrite - n + i + OSF_LEN) % OSF_LEN;
      meanOsf += this.osfBuffer[idx];
    }
    meanOsf /= n;

    let zeroLag = 0;
    for (let i = 0; i < n; i++) {
      const iPrev = Math.max(0, i - 1);
      const iNext = Math.min(n - 1, i + 1);
      const vPrev = this.osfBuffer[(this.osfWrite - n + iPrev + OSF_LEN) % OSF_LEN];
      const vCur = this.osfBuffer[(this.osfWrite - n + i + OSF_LEN) % OSF_LEN];
      const vNext = this.osfBuffer[(this.osfWrite - n + iNext + OSF_LEN) % OSF_LEN];
      const sm = Math.max(0, vPrev * 0.24 + vCur * 0.52 + vNext * 0.24 - meanOsf * 0.42);
      this.osfSmooth[i] = sm;
      zeroLag += sm * sm;
    }

    if (zeroLag < 0.03) {
      this.tempoConfidence *= 0.85;
      return;
    }

    const minLag = Math.round((TEMPO_SR * 60) / MAX_BPM); // ~16
    const maxLag = Math.min(Math.round((TEMPO_SR * 60) / MIN_BPM), Math.floor(n * 0.48)); // ~54

    this.acfScratch.fill(0);
    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0;
      const count = n - lag;
      for (let i = 0; i < count; i++) {
        sum += this.osfSmooth[i] * this.osfSmooth[i + lag];
      }
      // Length-compensated normalized autocorrelation so shorter lags aren't unfairly biased
      this.acfScratch[lag] = (sum / zeroLag) * (n / Math.max(1, count));
    }

    let bestScore = 0;
    let bestRawNorm = 0;
    let bestLag = Math.round((TEMPO_SR * 60) / this.estimatedBpm);

    for (let lag = minLag; lag <= maxLag; lag++) {
      const normAcf = this.acfScratch[lag];

      // 2x bar harmonic reinforcement
      const lag2 = lag * 2;
      let normAcf2 = 0;
      if (lag2 < n - 8) {
        let sum2 = 0;
        const c2 = n - lag2;
        for (let i = 0; i < c2; i++) {
          sum2 += this.osfSmooth[i] * this.osfSmooth[i + lag2];
        }
        normAcf2 = (sum2 / zeroLag) * (n / Math.max(1, c2));
      }

      const candBpm = (TEMPO_SR * 60) / lag;

      // Perceptual tempo prior centered around 114 BPM (favors true beat over sluggish half-time)
      const distFromCenter = (candBpm - 114) / 48;
      const prior = 0.68 + 0.32 * Math.exp(-0.5 * distFromCenter * distFromCenter);

      // Gentle continuity preference for current locked tempo
      const distFromCurr = Math.abs(candBpm - this.estimatedBpm) / 28;
      const continuity = 1 + 0.1 * Math.exp(-0.5 * distFromCurr * distFromCurr);

      const score = (normAcf * 0.72 + normAcf2 * 0.34) * prior * continuity;
      if (score > bestScore) {
        bestScore = score;
        bestRawNorm = clamp(normAcf * 0.76 + normAcf2 * 0.36, 0, 1);
        bestLag = lag;
      }
    }

    // Half-time subharmonic guard: if half the lag (double BPM) also has a strong peak, promote it
    const halfLag = Math.round(bestLag * 0.5);
    if (halfLag >= minLag && halfLag <= maxLag) {
      const halfPeak = Math.max(
        this.acfScratch[Math.max(minLag, halfLag - 1)],
        this.acfScratch[halfLag],
        this.acfScratch[Math.min(maxLag, halfLag + 1)]
      );
      if (halfPeak >= this.acfScratch[bestLag] * 0.78) {
        if (this.acfScratch[Math.max(minLag, halfLag - 1)] === halfPeak) {
          bestLag = Math.max(minLag, halfLag - 1);
        } else if (this.acfScratch[Math.min(maxLag, halfLag + 1)] === halfPeak) {
          bestLag = Math.min(maxLag, halfLag + 1);
        } else {
          bestLag = halfLag;
        }
      }
    }

    // Sub-sample parabolic interpolation around bestLag for crisp fractional BPM accuracy
    let refinedLag = bestLag;
    if (bestLag > minLag && bestLag < maxLag) {
      const yL = this.acfScratch[bestLag - 1];
      const yC = this.acfScratch[bestLag];
      const yR = this.acfScratch[bestLag + 1];
      const denom = yL - 2 * yC + yR;
      if (denom < -1e-4) {
        refinedLag = bestLag + clamp((0.5 * (yL - yR)) / denom, -0.5, 0.5);
      }
    }

    const candBpm = clamp((TEMPO_SR * 60) / Math.max(minLag, refinedLag), MIN_BPM, MAX_BPM);
    const rawConf = clamp((bestRawNorm - 0.16) * 1.9, 0, 1);

    this.tempoConfidence +=
      (rawConf - this.tempoConfidence) * (rawConf > this.tempoConfidence ? 0.25 : 0.12);
    if (rawConf > 0.26) {
      this.tempogramBpm += (candBpm - this.tempogramBpm) * 0.26;
      this.estimatedBpm += (this.tempogramBpm - this.estimatedBpm) * (0.16 + rawConf * 0.2);
    }
  }

  /**
   * Processes one live audio analysis frame from a low-smoothing 2048-point AnalyserNode
   * plus stereo L/R time-domain arrays.
   */
  public analyzeLive(
    freqBytes: Uint8Array,
    waveLeft: Float32Array,
    waveRight: Float32Array,
    sampleRate: number,
    timeSec: number
  ): RhythmSyncState {
    const dt =
      this.lastTimeSec < 0
        ? 1 / 60
        : clamp(timeSec - this.lastTimeSec, 0.004, 0.08);
    this.lastTimeSec = timeSec;

    const maxBin = freqBytes.length - 1;
    const sr = sampleRate > 8000 ? sampleRate : 44100;

    // 1. Sample-rate-calibrated multi-stem frequency bands
    const bKick0 = this.hzToBin(28, sr, maxBin);
    const bKick1 = this.hzToBin(95, sr, maxBin);
    const bBass1 = this.hzToBin(250, sr, maxBin);
    const bHarm0 = this.hzToBin(130, sr, maxBin);
    const bHarm1 = this.hzToBin(1150, sr, maxBin);
    const bSnareBody0 = this.hzToBin(180, sr, maxBin);
    const bSnareBody1 = this.hzToBin(420, sr, maxBin);
    const bVocal0 = this.hzToBin(300, sr, maxBin);
    const bVocal1 = this.hzToBin(2800, sr, maxBin);
    const bSnareCrack0 = this.hzToBin(1800, sr, maxBin);
    const bSnareCrack1 = this.hzToBin(4800, sr, maxBin);
    const bPercMid0 = this.hzToBin(450, sr, maxBin);
    const bPercMid1 = this.hzToBin(5800, sr, maxBin);
    const bHat0 = this.hzToBin(6200, sr, maxBin);
    const bHat1 = this.hzToBin(16000, sr, maxBin);

    const kick = this.bandStats(freqBytes, bKick0, bKick1);
    const bass = this.bandStats(freqBytes, bKick1, bBass1);
    const harmonyBand = this.bandStats(freqBytes, bHarm0, bHarm1);
    const snareBody = this.bandStats(freqBytes, bSnareBody0, bSnareBody1);
    const snareCrack = this.bandStats(freqBytes, bSnareCrack0, bSnareCrack1);
    const vocal = this.bandStats(freqBytes, bVocal0, bVocal1);
    const percMid = this.bandStats(freqBytes, bPercMid0, bPercMid1);
    const hat = this.bandStats(freqBytes, bHat0, bHat1);

    // Pitch centroids for melody (300–2800 Hz) and bassline (35–240 Hz)
    const rawCentroid = this.bandCentroid(freqBytes, bVocal0, bVocal1, this.smoothedCentroid);
    const rawBassPitch = this.bandCentroid(freqBytes, bKick0, bBass1, this.smoothedBassPitch);
    this.smoothedCentroid += (rawCentroid - this.smoothedCentroid) * clamp(dt * 14, 0.1, 0.6);
    this.smoothedBassPitch += (rawBassPitch - this.smoothedBassPitch) * clamp(dt * 12, 0.08, 0.55);

    // Store current spectrum for next-frame half-wave rectified spectral flux
    for (let i = 0; i < freqBytes.length; i++) {
      this.prevSpectrum[i] = Math.pow(freqBytes[i] / 255, 1.15);
    }

    // 2. Stereo L/R RMS, Binaural Pan, Side Spread, Zero-Crossing Rate & Mono Pitch Buffer
    const len = Math.min(waveLeft.length, waveRight.length, this.monoScratch.length);
    let sumL = 0;
    let sumR = 0;
    let sumMid = 0;
    let sumSide = 0;
    let crossings = 0;
    let prevSample = 0;

    for (let i = 0; i < len; i++) {
      const l = waveLeft[i];
      const r = waveRight[i];
      sumL += l * l;
      sumR += r * r;
      const mid = (l + r) * 0.5;
      const side = (l - r) * 0.5;
      this.monoScratch[i] = mid;
      sumMid += mid * mid;
      sumSide += side * side;
      if (i > 0 && ((mid >= 0 && prevSample < 0) || (mid < 0 && prevSample >= 0))) {
        crossings++;
      }
      prevSample = mid;
    }

    const rmsL = Math.sqrt(sumL / Math.max(1, len));
    const rmsR = Math.sqrt(sumR / Math.max(1, len));
    const rmsMid = Math.sqrt(sumMid / Math.max(1, len));
    const rmsSide = Math.sqrt(sumSide / Math.max(1, len));
    const totalRms = (rmsL + rmsR) * 0.5;

    const maxSpectralEnergy = Math.max(
      kick.energy,
      bass.energy,
      harmonyBand.energy,
      snareBody.energy,
      snareCrack.energy,
      vocal.energy,
      hat.energy
    );
    const isSilent = totalRms < 0.005 && maxSpectralEnergy < 0.035;

    const rawPan = rmsL + rmsR > 0.004 ? clamp(((rmsR - rmsL) / (rmsL + rmsR)) * 2.2, -1, 1) : 0;
    const rawSpread = rmsMid + rmsSide > 0.004 ? clamp((rmsSide / (rmsMid + rmsSide)) * 1.9, 0, 1) : 0;
    const rawZcr = clamp((crossings / Math.max(1, len)) * 2.4, 0, 1);

    this.smoothedPan += (rawPan - this.smoothedPan) * clamp(dt * 12, 0.08, 0.55);
    this.smoothedSpread += (rawSpread - this.smoothedSpread) * clamp(dt * 10, 0.06, 0.5);
    this.smoothedZcr += (rawZcr - this.smoothedZcr) * clamp(dt * 14, 0.1, 0.6);

    // 3. Harmonic-Percussive Separation (HPSS-lite) + Pitch / Voicing Tracking
    const midFlatness = clamp(vocal.flatness * 0.65 + percMid.flatness * 0.35, 0, 1);
    this.smoothedFlatness += (midFlatness - this.smoothedFlatness) * clamp(dt * 12, 0.08, 0.5);

    // Tonal peakiness in vocal/horn band (high crest + low flatness = solo voice/horn/lead!)
    const vocalTonality = clamp(1 - vocal.flatness * 1.35, 0, 1);
    const vocalCrestNorm = clamp((vocal.crest - 1.7) / 4.2, 0, 1);
    const harmTonality = clamp(1 - harmonyBand.flatness * 1.28, 0, 1);

    const wavePitch = isSilent
      ? { pitchHz: 0, voicing: 0 }
      : this.estimateWaveformPitch(this.monoScratch, len, rmsMid, sr);

    // Spectral fallback for pitch when waveform is quiet or complex polyphony masks time-domain F0
    const binHz = sr / this.fftSize;
    const specPeakHz = vocal.peakBin * binHz;
    const specVoicing =
      !isSilent && vocal.peak > 0.14 && vocalTonality > 0.45 && vocalCrestNorm > 0.3
        ? clamp(vocalTonality * 0.55 + vocalCrestNorm * 0.45, 0, 0.92)
        : 0;

    const activePitchHz =
      wavePitch.voicing >= 0.42 && wavePitch.pitchHz > 0
        ? wavePitch.pitchHz
        : specVoicing >= 0.48 && specPeakHz >= 110 && specPeakHz <= 2400
        ? specPeakHz
        : 0;
    const rawVoicing = isSilent ? 0 : Math.max(wavePitch.voicing, specVoicing * 0.88);
    this.smoothedLeadVoicing +=
      (rawVoicing - this.smoothedLeadVoicing) * clamp(dt * (rawVoicing > this.smoothedLeadVoicing ? 16 : 9), 0.08, 0.6);
    if (this.smoothedLeadVoicing < 0.01) this.smoothedLeadVoicing = 0;
    const rawWaveVoicing = isSilent ? 0 : wavePitch.voicing;
    this.smoothedWaveVoicing +=
      (rawWaveVoicing - this.smoothedWaveVoicing) * clamp(dt * 12, 0.08, 0.5);
    if (this.smoothedWaveVoicing < 0.01) this.smoothedWaveVoicing = 0;

    if (activePitchHz > 0) {
      this.smoothedLeadPitchHz =
        this.smoothedLeadPitchHz > 0
          ? this.smoothedLeadPitchHz + (activePitchHz - this.smoothedLeadPitchHz) * clamp(dt * 18, 0.12, 0.65)
          : activePitchHz;
      // Map musical register 95 Hz (G2) .. 960 Hz (B5) -> 0..1 logarithmically
      const pitchNormTarget = clamp(Math.log2(this.smoothedLeadPitchHz / 95) / 3.35, 0, 1);
      this.smoothedLeadPitchNorm += (pitchNormTarget - this.smoothedLeadPitchNorm) * clamp(dt * 15, 0.12, 0.6);
    } else if (isSilent) {
      this.smoothedLeadPitchHz = 0;
    }

    const pitchJumpFlux = Math.abs(this.smoothedLeadPitchNorm - this.prevLeadPitchNorm) * 2.4;
    this.prevLeadPitchNorm = this.smoothedLeadPitchNorm;

    // 4. Adaptive per-instrument onset triggers (5 legacy + 3 HPSS voice/harmony/percussion stems)
    const snareEnergy = clamp(snareBody.energy * 0.42 + snareCrack.energy * 0.58, 0, 1);
    const snareFlux = clamp(snareCrack.flux * 0.74 + snareBody.flux * 0.26, 0, 1);

    const kickFired = this.kickDet.step(kick.energy, kick.flux, timeSec, dt, isSilent);
    const bassFired = this.bassDet.step(bass.energy, bass.flux, timeSec, dt, isSilent);
    const snareFired = this.snareDet.step(snareEnergy, snareFlux, timeSec, dt, isSilent);
    const melodyFired = this.melodyDet.step(vocal.energy, vocal.flux, timeSec, dt, isSilent);
    const hatFired = this.hatDet.step(
      hat.energy,
      clamp(hat.flux * 0.8 + rawZcr * 0.25 * hat.energy, 0, 1),
      timeSec,
      dt,
      isSilent
    );

    // Voice/Solo Lead stem: rewards high tonality + spectral crest + voicing, suppresses broadband claps/noise
    const voiceGateFactor = clamp(
      vocalTonality * 0.52 + vocalCrestNorm * 0.28 + this.smoothedLeadVoicing * 0.42 - midFlatness * 0.55,
      0,
      1
    );
    const voiceLeadRawEnergy = clamp(vocal.energy * (0.14 + voiceGateFactor * 1.15), 0, 1);
    const voiceLeadRawFlux = clamp(
      (vocal.flux * 0.82 + pitchJumpFlux * 0.35) * (0.2 + voiceGateFactor * 1.05),
      0,
      1
    );
    const voiceLeadFired = this.voiceLeadDet.step(
      voiceLeadRawEnergy,
      voiceLeadRawFlux,
      timeSec,
      dt,
      isSilent || voiceGateFactor < 0.18
    );

    // Polyphonic Harmony Bed stem (piano chords, strings, warm keys, pads):
    // Warm tonal spread in 130–1150 Hz; rejects sharp broadband claps/noise bursts
    const spreadHarmonyFactor = clamp(
      harmTonality * 0.68 +
        (1 - vocalCrestNorm * 0.42) * 0.28 -
        midFlatness * 0.72 -
        rawZcr * 0.38,
      0,
      1
    );
    const harmonyRawEnergy = clamp(
      (harmonyBand.energy * 0.78 + bass.energy * 0.22) * spreadHarmonyFactor * 1.25,
      0,
      1
    );
    const harmonyRawFlux = clamp(harmonyBand.flux * spreadHarmonyFactor * 1.2, 0, 1);
    const harmonyPadFired = this.harmonyPadDet.step(
      harmonyRawEnergy,
      harmonyRawFlux,
      timeSec,
      dt,
      isSilent || spreadHarmonyFactor < 0.2
    );

    // Track pre-AGC raw voice vs harmony spectral energy so quiet upper overtones of a low-mid piano chord
    // don't out-normalize a lush harmonic bed in regime classification
    const rawBlend = clamp(dt * 10, 0.08, 0.45);
    this.smoothedRawVoice += ((isSilent ? 0 : voiceLeadRawEnergy) - this.smoothedRawVoice) * rawBlend;
    this.smoothedRawHarmony +=
      ((isSilent ? 0 : harmonyRawEnergy) - this.smoothedRawHarmony) * rawBlend;

    // Broadband Percussion stem (handclaps, woodblocks, snares, rimshots, stomps, foley):
    // Rewards sharp flux + broadband spectral flatness / ZCR, rejects pure smooth tones!
    const percSharpness = clamp(
      midFlatness * 0.78 + rawZcr * 0.42 + (1 - this.smoothedLeadVoicing) * 0.32 - vocalCrestNorm * 0.28,
      0,
      1
    );
    const percRawEnergy = clamp(
      (snareEnergy * 0.48 + percMid.energy * 0.42 + hat.energy * 0.22) * (0.24 + percSharpness * 1.05),
      0,
      1
    );
    const percRawFlux = clamp(
      (snareFlux * 0.52 + percMid.flux * 0.48 + hat.flux * 0.25) * (0.3 + percSharpness * 1.15),
      0,
      1
    );
    const percTransFired = this.percTransDet.step(
      percRawEnergy,
      percRawFlux,
      timeSec,
      dt,
      isSilent || percSharpness < 0.18
    );

    // 5. Multi-band onset strength accumulation for universal 50 Hz autocorrelation tempogram
    const compositeOsf = isSilent
      ? 0
      : clamp(
          kick.flux * 1.35 +
            percRawFlux * 1.25 +
            snareFlux * 0.75 +
            bass.flux * 0.4 +
            harmonyRawFlux * 0.35 +
            hat.flux * 0.45 +
            (kickFired ? 0.55 : 0) +
            (percTransFired || snareFired ? 0.45 : 0),
          0,
          2.2
        );

    this.osfAccumDt += dt;
    if (compositeOsf > this.osfAccumPeak) this.osfAccumPeak = compositeOsf;
    const osfStepSec = 1 / TEMPO_SR;
    while (this.osfAccumDt >= osfStepSec) {
      this.osfAccumDt -= osfStepSec;
      this.osfBuffer[this.osfWrite] = this.osfAccumPeak;
      this.osfWrite = (this.osfWrite + 1) % OSF_LEN;
      if (this.osfFilled < OSF_LEN) this.osfFilled++;
      this.osfAccumPeak *= 0.35;
    }

    this.tempogramFrameTick++;
    if (this.tempogramFrameTick >= 4 || kickFired || snareFired || percTransFired) {
      this.tempogramFrameTick = 0;
      this.updateTempogram();
    }

    // 6. Rhythm Activity Gate & Audio Activity Gate — DROPS CLEANLY TO 0 WHEN RHYTHM STOPS!
    const anyDrumHit = kickFired || snareFired || hatFired || percTransFired;
    if (anyDrumHit) {
      this.lastRhythmHitSec = timeSec;
      this.rhythmActivity = 1.0;
    } else {
      const sinceDrum = timeSec - this.lastRhythmHitSec;
      const beatPeriod = 60 / clamp(this.estimatedBpm, MIN_BPM, MAX_BPM);
      if (sinceDrum > beatPeriod * 1.25 || isSilent) {
        this.rhythmActivity *= Math.exp(-dt * 7.5);
        if (this.rhythmActivity < 0.015) this.rhythmActivity = 0;
      } else {
        this.rhythmActivity *= Math.exp(-dt * 0.72);
      }
    }

    const targetAudioAct = isSilent
      ? 0
      : clamp(Math.max(totalRms * 5.2, maxSpectralEnergy * 1.45), 0, 1);
    const actAlpha =
      targetAudioAct > this.audioActivity
        ? clamp(dt * 24, 0.2, 0.85)
        : clamp(dt * 9.5, 0.08, 0.45);
    this.audioActivity += (targetAudioAct - this.audioActivity) * actAlpha;
    if (this.audioActivity < 0.015) this.audioActivity = 0;

    // Smooth ambient/room bed envelope (low-flux sustained signal)
    const targetAmbient = isSilent
      ? 0
      : clamp(this.audioActivity * (1 - clamp(compositeOsf * 0.65, 0, 0.75)), 0, 1);
    this.ambientBedEnv += (targetAmbient - this.ambientBedEnv) * clamp(dt * 4.5, 0.03, 0.25);
    if (this.ambientBedEnv < 0.01) this.ambientBedEnv = 0;

    // Instantaneous percussive vs harmonic balance
    const percInstant = clamp(
      (this.kickDet.hit * 0.5 +
        this.snareDet.hit * 0.5 +
        this.percTransDet.hit * 0.65 +
        this.hatDet.hit * 0.38) /
        Math.max(
          0.22,
          this.kickDet.hit +
            this.snareDet.hit +
            this.percTransDet.hit +
            this.hatDet.hit +
            this.voiceLeadDet.env * 1.1 +
            this.harmonyPadDet.env * 0.95 +
            this.bassDet.env * 0.55
        ),
      0,
      1
    );
    this.percussiveRatio += (percInstant - this.percussiveRatio) * clamp(dt * 8, 0.06, 0.4);

    // 7. Adaptive Phase-Locked Beat & Subdivision Clock (works on kicks, snares, claps, woodblocks!)
    const primaryBeatHit =
      kickFired ||
      ((snareFired || percTransFired) && timeSec - this.lastBeatSec > 0.25);

    if (primaryBeatHit) {
      const ioi = timeSec - this.lastBeatSec;
      if (ioi >= 0.28 && ioi <= 1.12) {
        this.ioiBuffer[this.ioiWrite] = ioi;
        this.ioiWrite = (this.ioiWrite + 1) % this.ioiBuffer.length;
        if (this.ioiCount < this.ioiBuffer.length) this.ioiCount++;

        let sumIoi = 0;
        for (let i = 0; i < this.ioiCount; i++) sumIoi += this.ioiBuffer[i];
        const avgIoi = sumIoi / this.ioiCount;
        const ioiBpm = clamp(60 / avgIoi, MIN_BPM, MAX_BPM);
        // Fast IOI lock blends smoothly with the multi-band autocorrelation tempogram
        const ioiWeight = this.tempoConfidence > 0.45 ? 0.16 : 0.28;
        this.estimatedBpm += (ioiBpm - this.estimatedBpm) * ioiWeight;
      }
      this.lastBeatSec = timeSec;
      this.beatPhase = 0;
      this.halfBeatPhase = 0;
      this.beatPulse = Math.max(this.beatPulse, kickFired ? 1.0 : 0.85);
      this.beatCount++;
    } else if (this.rhythmActivity > 0.05) {
      const beatsPerSec = (this.estimatedBpm / 60) * clamp(0.4 + this.rhythmActivity * 0.6, 0, 1);
      this.beatPhase = (this.beatPhase + dt * beatsPerSec) % 1;
      this.halfBeatPhase = (this.beatPhase * 2) % 1;
      this.beatPulse = Math.max(0, this.beatPulse * Math.exp(-dt * 9.0));
    } else {
      this.beatPulse = Math.max(0, this.beatPulse * Math.exp(-dt * 14));
      this.tempoConfidence *= Math.exp(-dt * 1.2);
    }

    // 8. Musical phrase intensity & drop climax detection
    this.fastRms += (totalRms - this.fastRms) * clamp(dt * 14, 0.1, 0.65);
    this.slowRms += (totalRms - this.slowRms) * clamp(dt * 0.55, 0.005, 0.08);
    const surge = this.fastRms - this.slowRms * 1.44;
    if (surge > 0.048 && (kickFired || snareFired || percTransFired)) {
      this.dropImpact = Math.max(this.dropImpact, clamp(surge * 8.0, 0.48, 1));
    } else {
      this.dropImpact = Math.max(0, this.dropImpact * Math.exp(-dt * 2.5));
    }

    // 9. Classify live dominant musical regime
    this.dominantRole = this.classifyRegime();

    const s = this.state;
    s.kickEnv = this.kickDet.env;
    s.kickHit = this.kickDet.hit;
    s.kickOnset = kickFired;
    s.kickCount = this.kickDet.count;
    s.bassEnv = this.bassDet.env;
    s.bassHit = this.bassDet.hit;
    s.bassOnset = bassFired;
    s.bassCount = this.bassDet.count;
    s.bassPitch = this.smoothedBassPitch;
    s.snareEnv = this.snareDet.env;
    s.snareHit = this.snareDet.hit;
    s.snareOnset = snareFired;
    s.snareCount = this.snareDet.count;
    s.vocalEnv = this.melodyDet.env;
    s.melodyCentroid = this.smoothedCentroid;
    s.melodyHit = this.melodyDet.hit;
    s.melodyOnset = melodyFired;
    s.melodyCount = this.melodyDet.count;
    s.hatEnv = this.hatDet.env;
    s.hatHit = this.hatDet.hit;
    s.hatOnset = hatFired;
    s.hatCount = this.hatDet.count;
    s.zcr = this.smoothedZcr;
    s.stereoPan = this.smoothedPan;
    s.stereoSpread = this.smoothedSpread;
    s.beatPhase = this.beatPhase;
    s.halfBeatPhase = this.halfBeatPhase;
    s.beatPulse = Math.max(this.beatPulse, this.kickDet.hit * 0.92, this.percTransDet.hit * 0.78);
    s.beatCount = this.beatCount;
    s.barPhase = ((this.beatCount % 4) + this.beatPhase) / 4;
    s.estimatedBpm = this.estimatedBpm;
    s.tempoConfidence = clamp(this.tempoConfidence, 0, 1);
    s.dropImpact = this.dropImpact;
    s.phraseEnergy = clamp(this.slowRms * 3.4, 0, 1);
    s.rhythmActivity = this.rhythmActivity;
    s.audioActivity = this.audioActivity;
    s.percussiveRatio = this.percussiveRatio;
    s.voiceLeadEnv = this.voiceLeadDet.env;
    s.voiceLeadHit = this.voiceLeadDet.hit;
    s.voiceLeadOnset = voiceLeadFired;
    s.voiceLeadCount = this.voiceLeadDet.count;
    s.leadPitchHz = this.smoothedLeadPitchHz;
    s.leadPitchNorm = this.smoothedLeadPitchNorm;
    s.leadVoicing = this.smoothedLeadVoicing;
    s.harmonyPadEnv = this.harmonyPadDet.env;
    s.harmonyPadHit = this.harmonyPadDet.hit;
    s.harmonyPadOnset = harmonyPadFired;
    s.harmonyPadCount = this.harmonyPadDet.count;
    s.percTransientEnv = this.percTransDet.env;
    s.percTransientHit = this.percTransDet.hit;
    s.percTransientOnset = percTransFired;
    s.percTransientCount = this.percTransDet.count;
    s.spectralFlatness = this.smoothedFlatness;
    s.ambientBedEnv = this.ambientBedEnv;
    s.dominantRole = this.dominantRole;
    return s;
  }

  private classifyRegime(): MusicalRegime {
    if (this.audioActivity < 0.055) return 'stillness';

    const voice = this.voiceLeadDet.env;
    const harm = this.harmonyPadDet.env;
    const perc = Math.max(this.percTransDet.env, this.snareDet.env);
    const kick = this.kickDet.env;
    const bass = this.bassDet.env;

    const multiStemCount =
      (kick > 0.26 ? 1 : 0) +
      (bass > 0.26 ? 1 : 0) +
      (perc > 0.26 ? 1 : 0) +
      (harm > 0.26 ? 1 : 0) +
      (voice > 0.26 ? 1 : 0);

    if (
      this.audioActivity > 0.56 &&
      (this.dropImpact > 0.34 || (multiStemCount >= 4 && this.rhythmActivity > 0.45))
    ) {
      return 'ensemble_climax';
    }

    // Pure acoustic percussion / claps / woodblocks / drum solo without heavy low-end groove, voice, or chord bed
    if (
      (perc > 0.24 || this.percussiveRatio > 0.56) &&
      voice < 0.3 &&
      harm < 0.32 &&
      kick < 0.28 &&
      bass < 0.26 &&
      (this.smoothedFlatness > 0.26 || this.percussiveRatio > 0.62)
    ) {
      return 'percussion';
    }

    // Locked rhythmic groove (beats + low-end kick/bass or harmonic/melodic interplay)
    if (
      this.rhythmActivity > 0.42 &&
      (kick > 0.28 ||
        (bass > 0.26 && (perc > 0.26 || this.tempoConfidence > 0.3)) ||
        (this.tempoConfidence > 0.34 && (harm > 0.24 || voice > 0.24)))
    ) {
      return 'groove';
    }

    // Expressive solo voice / saxophone / horn / lead melody:
    // Monophonic voice/horn has high time-domain periodicity (smoothedWaveVoicing) OR vocal-band spectral dominance;
    // Polyphonic low-mid piano chords have low time-domain periodicity and strong harmonyBand weight -> harmony_bed!
    const monophonicSoloLead =
      this.smoothedWaveVoicing > 0.58 && this.smoothedLeadPitchHz >= 180;
    const vocalDominatesHarmony =
      this.smoothedRawVoice >= this.smoothedRawHarmony * 0.86;
    if (
      voice > 0.22 &&
      voice >= harm * 0.78 &&
      (monophonicSoloLead || vocalDominatesHarmony) &&
      (this.smoothedLeadVoicing > 0.22 || voice > perc * 1.15)
    ) {
      return 'voice_lead';
    }

    // Sustained harmonic piano chords, pads, strings, or ambient atmosphere
    if (harm > 0.14 || this.ambientBedEnv > 0.14 || bass > 0.16) {
      return 'harmony_bed';
    }

    return this.rhythmActivity > 0.22 ? 'percussion' : 'harmony_bed';
  }

  /**
   * True zero-motion standby state when paused — carvings hold completely still until audio plays.
   */
  public readStandby(_timeSec: number): RhythmSyncState {
    const s = this.state;
    s.kickEnv = 0;
    s.kickHit = 0;
    s.kickOnset = false;
    s.bassEnv = 0;
    s.bassHit = 0;
    s.bassOnset = false;
    s.bassPitch = this.smoothedBassPitch;
    s.snareEnv = 0;
    s.snareHit = 0;
    s.snareOnset = false;
    s.vocalEnv = 0;
    s.melodyCentroid = this.smoothedCentroid;
    s.melodyHit = 0;
    s.melodyOnset = false;
    s.hatEnv = 0;
    s.hatHit = 0;
    s.hatOnset = false;
    s.zcr = 0;
    s.stereoPan = 0;
    s.stereoSpread = 0;
    s.beatPhase = this.beatPhase;
    s.halfBeatPhase = this.halfBeatPhase;
    s.beatPulse = 0;
    s.beatCount = this.beatCount;
    s.barPhase = ((this.beatCount % 4) + this.beatPhase) / 4;
    s.estimatedBpm = this.estimatedBpm;
    s.tempoConfidence = 0;
    s.dropImpact = 0;
    s.phraseEnergy = 0;
    s.rhythmActivity = 0;
    s.audioActivity = 0;
    s.percussiveRatio = 0;
    s.voiceLeadEnv = 0;
    s.voiceLeadHit = 0;
    s.voiceLeadOnset = false;
    s.leadPitchHz = 0;
    s.leadPitchNorm = this.smoothedLeadPitchNorm;
    s.leadVoicing = 0;
    s.harmonyPadEnv = 0;
    s.harmonyPadHit = 0;
    s.harmonyPadOnset = false;
    s.percTransientEnv = 0;
    s.percTransientHit = 0;
    s.percTransientOnset = false;
    s.spectralFlatness = 0;
    s.ambientBedEnv = 0;
    s.dominantRole = 'stillness';
    return s;
  }
}
