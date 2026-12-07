import type { RhythmSyncState } from '../types/mastering';
import { clamp } from './dspMath';

const FLUX_HISTORY_LEN = 42;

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

    // Adaptive rolling band peak AGC so quiet passages retain full musical expression
    if (energy > this.peakEma) {
      this.peakEma += (energy - this.peakEma) * clamp(dt * 10, 0.08, 0.5);
    } else {
      this.peakEma = Math.max(0.18, this.peakEma * Math.exp(-dt * 0.35));
    }
    const normEnergy = clamp((energy - this.noiseFloor * 0.6) / Math.max(0.16, this.peakEma), 0, 1);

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
 * Sample-rate-calibrated, zero-allocation real-time multi-instrument & rhythm tracker.
 * Separates live FFT + stereo time-domain audio into Kick, Bass (+ pitch), Snare, Vocal/Melody
 * (+ pitch centroid), Hi-Hat/Air, Stereo Pan/Spread, Beat-PLL, Drops, and Rhythm/Audio Activity Gates
 * so visual sequences freeze cleanly the instant rhythm or audio stops!
 */
export class RhythmInstrumentTracker {
  private readonly prevSpectrum: Float32Array;
  private readonly fftSize: number;

  // Tuned refractory windows catch fast double-kicks, snare fills, melodic arpeggios, and 16th/32nd hi-hats
  private readonly kickDet = new AdaptiveFluxDetector(1.26, 0.02, 0.115, 9.2, 0.048);
  private readonly bassDet = new AdaptiveFluxDetector(1.22, 0.018, 0.105, 7.6, 0.042);
  private readonly snareDet = new AdaptiveFluxDetector(1.34, 0.022, 0.105, 11.2, 0.044);
  private readonly melodyDet = new AdaptiveFluxDetector(1.25, 0.015, 0.095, 8.4, 0.036);
  private readonly hatDet = new AdaptiveFluxDetector(1.28, 0.012, 0.048, 17.5, 0.03);

  // Beat-tracking IOI ring buffer & phase-locked loop (PLL)
  private readonly ioiBuffer = new Float32Array(8);
  private ioiWrite = 0;
  private ioiCount = 0;
  private lastBeatSec = -10;
  private lastRhythmHitSec = -10;
  private estimatedBpm = 118;
  private beatPhase = 0;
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

  // Smoothed pitch centroids & binaural stereo imaging
  private smoothedCentroid = 0.4;
  private smoothedBassPitch = 0.35;
  private smoothedPan = 0;
  private smoothedSpread = 0.25;
  private smoothedZcr = 0.12;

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
  };

  constructor(fftSize = 2048) {
    this.fftSize = fftSize;
    this.prevSpectrum = new Float32Array(fftSize / 2);
  }

  public reset(initialBpm = 118): void {
    this.prevSpectrum.fill(0);
    this.kickDet.reset();
    this.bassDet.reset();
    this.snareDet.reset();
    this.melodyDet.reset();
    this.hatDet.reset();
    this.ioiBuffer.fill(0);
    this.ioiWrite = 0;
    this.ioiCount = 0;
    this.lastBeatSec = -10;
    this.lastRhythmHitSec = -10;
    this.estimatedBpm = clamp(initialBpm, 65, 175);
    this.beatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;
    this.lastTimeSec = -1;
    this.fastRms = 0;
    this.slowRms = 0.06;
    this.dropImpact = 0;
    this.rhythmActivity = 0;
    this.audioActivity = 0;
    this.percussiveRatio = 0;
    this.smoothedCentroid = 0.4;
    this.smoothedBassPitch = 0.35;
    this.smoothedPan = 0;
    this.smoothedSpread = 0.25;
    this.smoothedZcr = 0.12;
  }

  private hzToBin(hz: number, sampleRate: number, maxBin: number): number {
    return clamp(Math.round((hz * this.fftSize) / sampleRate), 0, maxBin);
  }

  private bandStats(
    freqBytes: Uint8Array,
    b0: number,
    b1: number
  ): { energy: number; flux: number; peak: number } {
    const start = Math.max(0, b0);
    const end = Math.max(start + 1, Math.min(freqBytes.length, b1));
    let energySum = 0;
    let fluxSum = 0;
    let peak = 0;
    const count = end - start;

    for (let i = start; i < end; i++) {
      const mag = freqBytes[i] / 255;
      const shaped = Math.pow(mag, 1.15);
      energySum += shaped;
      if (shaped > peak) peak = shaped;
      const diff = shaped - this.prevSpectrum[i];
      if (diff > 0) fluxSum += diff;
    }

    return {
      energy: clamp((energySum / count) * 0.62 + peak * 0.38, 0, 1),
      flux: clamp((fluxSum / count) * 2.25, 0, 1),
      peak,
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

    // 1. Sample-rate-calibrated instrument frequency bands
    const bKick0 = this.hzToBin(28, sr, maxBin);
    const bKick1 = this.hzToBin(95, sr, maxBin);
    const bBass1 = this.hzToBin(250, sr, maxBin);
    const bSnareBody0 = this.hzToBin(180, sr, maxBin);
    const bSnareBody1 = this.hzToBin(420, sr, maxBin);
    const bVocal0 = this.hzToBin(300, sr, maxBin);
    const bVocal1 = this.hzToBin(2800, sr, maxBin);
    const bSnareCrack0 = this.hzToBin(1800, sr, maxBin);
    const bSnareCrack1 = this.hzToBin(4800, sr, maxBin);
    const bHat0 = this.hzToBin(6200, sr, maxBin);
    const bHat1 = this.hzToBin(16000, sr, maxBin);

    const kick = this.bandStats(freqBytes, bKick0, bKick1);
    const bass = this.bandStats(freqBytes, bKick1, bBass1);
    const snareBody = this.bandStats(freqBytes, bSnareBody0, bSnareBody1);
    const snareCrack = this.bandStats(freqBytes, bSnareCrack0, bSnareCrack1);
    const vocal = this.bandStats(freqBytes, bVocal0, bVocal1);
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

    // 2. Stereo L/R RMS, Binaural Pan, Side Spread, and Zero-Crossing Rate
    const len = Math.min(waveLeft.length, waveRight.length);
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

    // Check spectrum energy as well (unit tests sometimes pass pure synthetic FFT with zero time-domain waveform)
    const maxSpectralEnergy = Math.max(
      kick.energy,
      bass.energy,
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

    // 3. Adaptive per-instrument onset triggers (cleanly muted when silent)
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

    // 4. Rhythm Activity Gate & Audio Activity Gate — DROPS CLEANLY TO 0 WHEN RHYTHM STOPS!
    const anyDrumHit = kickFired || snareFired || hatFired;
    if (anyDrumHit) {
      this.lastRhythmHitSec = timeSec;
      this.rhythmActivity = 1.0;
    } else {
      const sinceDrum = timeSec - this.lastRhythmHitSec;
      const beatPeriod = 60 / clamp(this.estimatedBpm, 65, 175);
      // Hold rhythmActivity high across one beat interval; decay rapidly to 0 the instant drums stop!
      if (sinceDrum > beatPeriod * 1.15 || isSilent) {
        this.rhythmActivity *= Math.exp(-dt * 7.5);
        if (this.rhythmActivity < 0.015) this.rhythmActivity = 0;
      } else {
        this.rhythmActivity *= Math.exp(-dt * 0.75);
      }
    }

    const targetAudioAct = isSilent
      ? 0
      : clamp(Math.max(totalRms * 5.2, maxSpectralEnergy * 1.45), 0, 1);
    const actAlpha = targetAudioAct > this.audioActivity ? clamp(dt * 24, 0.2, 0.85) : clamp(dt * 9.5, 0.08, 0.45);
    this.audioActivity += (targetAudioAct - this.audioActivity) * actAlpha;
    if (this.audioActivity < 0.015) this.audioActivity = 0;

    // Instantaneous percussive vs harmonic balance
    const percInstant = clamp(
      (this.kickDet.hit * 0.55 + this.snareDet.hit * 0.55 + this.hatDet.hit * 0.4) /
        Math.max(0.22, this.kickDet.hit + this.snareDet.hit + this.hatDet.hit + this.melodyDet.env + this.bassDet.env * 0.6),
      0,
      1
    );
    this.percussiveRatio += (percInstant - this.percussiveRatio) * clamp(dt * 8, 0.06, 0.4);

    // 5. Adaptive Phase-Locked Beat Clock (freezes cleanly when rhythm stops!)
    const primaryBeatHit = kickFired || (snareFired && timeSec - this.lastBeatSec > 0.26);
    if (primaryBeatHit) {
      const ioi = timeSec - this.lastBeatSec;
      if (ioi >= 0.28 && ioi <= 1.05) {
        this.ioiBuffer[this.ioiWrite] = ioi;
        this.ioiWrite = (this.ioiWrite + 1) % this.ioiBuffer.length;
        if (this.ioiCount < this.ioiBuffer.length) this.ioiCount++;

        let sumIoi = 0;
        for (let i = 0; i < this.ioiCount; i++) sumIoi += this.ioiBuffer[i];
        const avgIoi = sumIoi / this.ioiCount;
        const targetBpm = clamp(60 / avgIoi, 65, 175);
        this.estimatedBpm += (targetBpm - this.estimatedBpm) * 0.24;
      }
      this.lastBeatSec = timeSec;
      this.beatPhase = 0;
      this.beatPulse = Math.max(this.beatPulse, kickFired ? 1.0 : 0.85);
      this.beatCount++;
    } else if (this.rhythmActivity > 0.05) {
      const beatsPerSec = (this.estimatedBpm / 60) * this.rhythmActivity;
      this.beatPhase = (this.beatPhase + dt * beatsPerSec) % 1;
      this.beatPulse = Math.max(0, this.beatPulse * Math.exp(-dt * 9.0));
    } else {
      // Rhythm has stopped — freeze beat phase & zero beat pulse!
      this.beatPulse = Math.max(0, this.beatPulse * Math.exp(-dt * 14));
    }

    // 6. Musical phrase intensity & drop climax detection
    this.fastRms += (totalRms - this.fastRms) * clamp(dt * 14, 0.1, 0.65);
    this.slowRms += (totalRms - this.slowRms) * clamp(dt * 0.55, 0.005, 0.08);
    const surge = this.fastRms - this.slowRms * 1.44;
    if (surge > 0.048 && (kickFired || snareFired)) {
      this.dropImpact = Math.max(this.dropImpact, clamp(surge * 8.0, 0.48, 1));
    } else {
      this.dropImpact = Math.max(0, this.dropImpact * Math.exp(-dt * 2.5));
    }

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
    s.beatPulse = Math.max(this.beatPulse, this.kickDet.hit * 0.92);
    s.beatCount = this.beatCount;
    s.barPhase = ((this.beatCount % 4) + this.beatPhase) / 4;
    s.estimatedBpm = this.estimatedBpm;
    s.dropImpact = this.dropImpact;
    s.phraseEnergy = clamp(this.slowRms * 3.4, 0, 1);
    s.rhythmActivity = this.rhythmActivity;
    s.audioActivity = this.audioActivity;
    s.percussiveRatio = this.percussiveRatio;
    return s;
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
    s.beatPulse = 0;
    s.beatCount = this.beatCount;
    s.barPhase = ((this.beatCount % 4) + this.beatPhase) / 4;
    s.estimatedBpm = this.estimatedBpm;
    s.dropImpact = 0;
    s.phraseEnergy = 0;
    s.rhythmActivity = 0;
    s.audioActivity = 0;
    s.percussiveRatio = 0;
    return s;
  }
}
