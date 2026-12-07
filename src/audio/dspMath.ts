import type { MasteringParams } from '../types/mastering';

export const EQ_BANDS = [
  { key: 'eqSubDb' as const, label: 'Sub', freq: 65, type: 'lowshelf' as const, q: 0.72 },
  { key: 'eqLowMidDb' as const, label: 'Low-Mid', freq: 320, type: 'peaking' as const, q: 1.05 },
  { key: 'eqPresenceDb' as const, label: 'Presence', freq: 2800, type: 'peaking' as const, q: 1.15 },
  { key: 'eqAirDb' as const, label: 'Air', freq: 10500, type: 'highshelf' as const, q: 0.75 },
];

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number, floorDb = -72): number {
  if (gain <= 0) return floorDb;
  const db = 20 * Math.log10(gain);
  return Math.max(floorDb, db);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes the exact digital biquad magnitude response (in dB) for a single filter
 * using the RBJ Audio EQ Cookbook formulas, matching Web Audio BiquadFilterNode.
 */
export function biquadMagnitudeDb(
  type: 'lowshelf' | 'highshelf' | 'peaking',
  freq: number,
  gainDb: number,
  q: number,
  evalFreq: number,
  sampleRate = 44100
): number {
  if (Math.abs(gainDb) < 0.001) return 0;

  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const A = Math.pow(10, gainDb / 40);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  if (type === 'peaking') {
    const alpha = sinW0 / (2 * q);
    b0 = 1 + alpha * A;
    b1 = -2 * cosW0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosW0;
    a2 = 1 - alpha / A;
  } else if (type === 'lowshelf') {
    const alpha = (sinW0 / 2) * Math.sqrt((A + 1 / A) * (1 / q - 1) + 2);
    const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
    b0 = A * (A + 1 - (A - 1) * cosW0 + twoSqrtAAlpha);
    b1 = 2 * A * (A - 1 - (A + 1) * cosW0);
    b2 = A * (A + 1 - (A - 1) * cosW0 - twoSqrtAAlpha);
    a0 = A + 1 + (A - 1) * cosW0 + twoSqrtAAlpha;
    a1 = -2 * (A - 1 + (A + 1) * cosW0);
    a2 = A + 1 + (A - 1) * cosW0 - twoSqrtAAlpha;
  } else {
    const alpha = (sinW0 / 2) * Math.sqrt((A + 1 / A) * (1 / q - 1) + 2);
    const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
    b0 = A * (A + 1 + (A - 1) * cosW0 + twoSqrtAAlpha);
    b1 = -2 * A * (A - 1 + (A + 1) * cosW0);
    b2 = A * (A + 1 + (A - 1) * cosW0 - twoSqrtAAlpha);
    a0 = A + 1 - (A - 1) * cosW0 + twoSqrtAAlpha;
    a1 = 2 * (A - 1 - (A + 1) * cosW0);
    a2 = A + 1 - (A - 1) * cosW0 - twoSqrtAAlpha;
  }

  // Normalize coefficients
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  a1 /= a0;
  a2 /= a0;

  // Evaluate |H(e^jw)|^2 at evalFreq
  const w = (2 * Math.PI * evalFreq) / sampleRate;
  const phi = Math.sin(w / 2);
  const phi2 = phi * phi;

  const num =
    Math.pow(b0 + b1 + b2, 2) -
    4 * (b0 * b1 + 4 * b0 * b2 + b1 * b2) * phi2 +
    16 * b0 * b2 * phi2 * phi2;
  const den =
    Math.pow(1 + a1 + a2, 2) -
    4 * (a1 + 4 * a2 + a1 * a2) * phi2 +
    16 * a2 * phi2 * phi2;

  if (num <= 0 || den <= 0) return 0;
  return 10 * Math.log10(num / den);
}

/**
 * Evaluates total 4-band mastering EQ magnitude response in dB at any frequency.
 */
export function totalEqResponseDb(
  params: Pick<MasteringParams, 'eqSubDb' | 'eqLowMidDb' | 'eqPresenceDb' | 'eqAirDb'>,
  evalFreq: number,
  sampleRate = 44100
): number {
  let sum = 0;
  for (const band of EQ_BANDS) {
    sum += biquadMagnitudeDb(band.type, band.freq, params[band.key], band.q, evalFreq, sampleRate);
  }
  return sum;
}

/**
 * Soft-knee compressor transfer function (input dB -> output dB).
 */
export function compressorTransferDb(
  inputDb: number,
  thresholdDb: number,
  ratio: number,
  kneeDb = 6
): number {
  const safeRatio = Math.max(1, ratio);
  const halfKnee = kneeDb / 2;

  if (inputDb <= thresholdDb - halfKnee) {
    return inputDb;
  }
  if (inputDb >= thresholdDb + halfKnee) {
    return thresholdDb + (inputDb - thresholdDb) / safeRatio;
  }
  const overshoot = inputDb - (thresholdDb - halfKnee);
  return inputDb + ((1 / safeRatio - 1) * overshoot * overshoot) / (2 * kneeDb);
}

/**
 * Generates an asymmetric warm analog tape saturation WaveShaper curve.
 */
export function buildTapeSaturationCurve(drivePercent: number, samples = 2048): Float32Array {
  const curve = new Float32Array(samples);
  const drive = clamp(drivePercent, 0, 100) / 100;
  const k = 1 + drive * 6.5;
  const asymmetry = drive * 0.08;
  const norm = Math.tanh(k) || 1;

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    if (drive < 0.001) {
      curve[i] = x;
    } else {
      const shaped = (Math.tanh(k * (x + asymmetry)) - Math.tanh(k * asymmetry)) / norm;
      curve[i] = clamp(shaped, -1, 1);
    }
  }
  return curve;
}

/**
 * Computes stereo phase correlation in [-1, +1] between L and R buffers.
 * +1 = mono/in-phase, 0 = uncorrelated/wide stereo, -1 = out-of-phase.
 */
export function computeStereoCorrelation(left: Float32Array, right: Float32Array): number {
  const len = Math.min(left.length, right.length);
  if (len === 0) return 1;

  let sumLR = 0;
  let sumLL = 0;
  let sumRR = 0;

  for (let i = 0; i < len; i++) {
    const l = left[i];
    const r = right[i];
    sumLR += l * r;
    sumLL += l * l;
    sumRR += r * r;
  }

  const denom = Math.sqrt(sumLL * sumRR);
  if (denom < 1e-9) return 1;
  return clamp(sumLR / denom, -1, 1);
}

/**
 * Computes RMS and peak dBFS for a time-domain frame.
 */
export function computeFrameLevels(samples: Float32Array): { rmsDb: number; peakDb: number } {
  if (samples.length === 0) return { rmsDb: -72, peakDb: -72 };
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    sumSq += v * v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return {
    rmsDb: gainToDb(rms, -72),
    peakDb: gainToDb(peak, -72),
  };
}

/**
 * Approximates momentary LUFS from stereo RMS levels using standard -0.691 K-weighting offset.
 */
export function estimateMomentaryLufs(leftRmsDb: number, rightRmsDb: number): number {
  const linL = dbToGain(leftRmsDb);
  const linR = dbToGain(rightRmsDb);
  const meanSquare = (linL * linL + linR * linR) * 0.5;
  if (meanSquare < 1e-10) return -60;
  return clamp(-0.691 + 10 * Math.log10(meanSquare), -60, 0);
}

/**
 * Downsamples raw stereo PCM into N normalized peak buckets for interactive waveform display.
 */
export function computeWaveformPeaks(
  left: Float32Array,
  right: Float32Array,
  bucketCount = 180
): Float32Array {
  const peaks = new Float32Array(bucketCount);
  const total = Math.min(left.length, right.length);
  if (total === 0 || bucketCount <= 0) return peaks;

  const stride = total / bucketCount;
  let globalMax = 0.001;

  for (let b = 0; b < bucketCount; b++) {
    const start = Math.floor(b * stride);
    const end = Math.min(total, Math.floor((b + 1) * stride));
    let localPeak = 0;
    const step = Math.max(1, Math.floor((end - start) / 48));
    for (let i = start; i < end; i += step) {
      const m = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (m > localPeak) localPeak = m;
    }
    peaks[b] = localPeak;
    if (localPeak > globalMax) globalMax = localPeak;
  }

  for (let b = 0; b < bucketCount; b++) {
    peaks[b] = clamp(peaks[b] / globalMax, 0.06, 1);
  }
  return peaks;
}

/**
 * Encodes stereo Float32Array PCM into a standard 16-bit PCM WAV ArrayBuffer.
 */
export function encodeStereoWav16(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): ArrayBuffer {
  const numFrames = Math.min(left.length, right.length);
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = clamp(left[i], -1, 1);
    const r = clamp(right[i], -1, 1);
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return buffer;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}
