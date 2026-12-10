import type {
  LiveTelemetry,
  MasteringParams,
  SynthesizedTrackData,
  TrackDefinition,
} from '../types/mastering';
import {
  EQ_BANDS,
  buildTapeSaturationCurve,
  clamp,
  computeFrameLevels,
  computeStereoCorrelation,
  dbToGain,
  encodeStereoWav16,
  estimateMomentaryLufs,
} from './dspMath';

import { RhythmInstrumentTracker } from './rhythmSync';
import { SoundStructureTracker } from './audioStructure';
import { ScratchDeck } from './scratchDeck';
import { scratchMovement, scratchReleaseVelocity } from './scratchMotion';

const FFT_SIZE = 1024;
const SYNC_FFT_SIZE = 2048;
const BINS_COUNT = 64;

interface MasteringGraphNodes {
  inputTrim: GainNode;
  preAnalyser: AnalyserNode;
  dryGain: GainNode;
  wetGain: GainNode;
  eqFilters: BiquadFilterNode[];
  tapeShaper: WaveShaperNode;
  tapeDry: GainNode;
  tapeWet: GainNode;
  msSideGain: GainNode;
  busComp: DynamicsCompressorNode;
  limiter: DynamicsCompressorNode;
  outputGain: GainNode;
  masterVolume: GainNode;
  postAnalyser: AnalyserNode;
  syncAnalyser: AnalyserNode;
  leftAnalyser: AnalyserNode;
  rightAnalyser: AnalyserNode;
}

/**
 * Wires the complete Web Audio mastering chain onto any BaseAudioContext
 * (works identically for live AudioContext playback and OfflineAudioContext WAV export).
 */
function buildMasteringGraph(
  ctx: BaseAudioContext,
  params: MasteringParams,
  bypassed: boolean,
  volume: number
): MasteringGraphNodes {
  const inputTrim = ctx.createGain();
  inputTrim.gain.value = dbToGain(params.inputTrimDb);

  const preAnalyser = ctx.createAnalyser();
  preAnalyser.fftSize = FFT_SIZE;
  preAnalyser.smoothingTimeConstant = 0.78;

  // Dry A/B reference path
  const dryGain = ctx.createGain();
  dryGain.gain.value = bypassed ? 1 : 0;

  // Wet mastered chain path
  const wetGain = ctx.createGain();
  wetGain.gain.value = bypassed ? 0 : 1;

  // 1. 4-Band Mastering EQ
  const eqFilters = EQ_BANDS.map((band) => {
    const f = ctx.createBiquadFilter();
    f.type = band.type;
    f.frequency.value = band.freq;
    f.Q.value = band.q;
    f.gain.value = params[band.key];
    return f;
  });

  // 2. Parallel Analog Tape Harmonic Saturator (4x oversampled)
  const tapeShaper = ctx.createWaveShaper();
  tapeShaper.oversample = '4x';
  tapeShaper.curve = buildTapeSaturationCurve(params.tapeDrive) as Float32Array<ArrayBuffer>;

  const tapeWetAmount = clamp(params.tapeDrive / 100, 0, 1) * 0.72;
  const tapeDry = ctx.createGain();
  tapeDry.gain.value = 1 - tapeWetAmount * 0.55;
  const tapeWet = ctx.createGain();
  tapeWet.gain.value = tapeWetAmount;
  const tapeSum = ctx.createGain();

  // 3. True Mid-Side (M/S) Stereo Width Matrix
  const msSplit = ctx.createChannelSplitter(2);
  const midSum = ctx.createGain();
  midSum.gain.value = 0.5;

  const sideSum = ctx.createGain();
  sideSum.gain.value = 0.5;
  const rInvert = ctx.createGain();
  rInvert.gain.value = -1;

  const msSideGain = ctx.createGain();
  msSideGain.gain.value = clamp(params.stereoWidth / 100, 0, 2);

  const sideNegForR = ctx.createGain();
  sideNegForR.gain.value = -1;

  const msMerge = ctx.createChannelMerger(2);

  // 4. Bus Glue Compressor
  const busComp = ctx.createDynamicsCompressor();
  busComp.threshold.value = params.compThresholdDb;
  busComp.ratio.value = params.compRatio;
  busComp.attack.value = params.compAttackMs / 1000;
  busComp.release.value = 0.16;
  busComp.knee.value = 6;

  // 5. Brickwall Safety Limiter & Output Gain
  const outputGain = ctx.createGain();
  outputGain.gain.value = dbToGain(params.outputGainDb);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = params.limiterCeilingDb;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.045;
  limiter.knee.value = 0;

  // Post-master analyzers & master output fader
  const postSum = ctx.createGain();
  const postAnalyser = ctx.createAnalyser();
  postAnalyser.fftSize = FFT_SIZE;
  postAnalyser.smoothingTimeConstant = 0.65;

  // High-resolution low-latency analyser exclusively for tight rhythm & instrument stem sync
  const syncAnalyser = ctx.createAnalyser();
  syncAnalyser.fftSize = SYNC_FFT_SIZE;
  syncAnalyser.smoothingTimeConstant = 0.05;

  const meterSplit = ctx.createChannelSplitter(2);
  const leftAnalyser = ctx.createAnalyser();
  leftAnalyser.fftSize = 512;
  const rightAnalyser = ctx.createAnalyser();
  rightAnalyser.fftSize = 512;

  const masterVolume = ctx.createGain();
  masterVolume.gain.value = volume;

  // Connect input -> preAnalyser -> dry & wet splits
  inputTrim.connect(preAnalyser);
  preAnalyser.connect(dryGain);
  preAnalyser.connect(eqFilters[0]);

  for (let i = 0; i < eqFilters.length - 1; i++) {
    eqFilters[i].connect(eqFilters[i + 1]);
  }
  const eqOut = eqFilters[eqFilters.length - 1];

  eqOut.connect(tapeDry);
  eqOut.connect(tapeShaper);
  tapeShaper.connect(tapeWet);
  tapeDry.connect(tapeSum);
  tapeWet.connect(tapeSum);

  tapeSum.connect(msSplit);
  msSplit.connect(midSum, 0);
  msSplit.connect(sideSum, 0);
  msSplit.connect(midSum, 1);
  msSplit.connect(rInvert, 1);
  rInvert.connect(sideSum);
  sideSum.connect(msSideGain);

  midSum.connect(msMerge, 0, 0);
  msSideGain.connect(msMerge, 0, 0);

  midSum.connect(msMerge, 0, 1);
  msSideGain.connect(sideNegForR);
  sideNegForR.connect(msMerge, 0, 1);

  msMerge.connect(busComp);
  busComp.connect(outputGain);
  outputGain.connect(limiter);
  limiter.connect(wetGain);

  dryGain.connect(postSum);
  wetGain.connect(postSum);
  postSum.connect(postAnalyser);
  postSum.connect(syncAnalyser);
  postAnalyser.connect(meterSplit);
  meterSplit.connect(leftAnalyser, 0);
  meterSplit.connect(rightAnalyser, 1);

  postAnalyser.connect(masterVolume);
  masterVolume.connect(ctx.destination);

  return {
    inputTrim,
    preAnalyser,
    dryGain,
    wetGain,
    eqFilters,
    tapeShaper,
    tapeDry,
    tapeWet,
    msSideGain,
    busComp,
    limiter,
    outputGain,
    masterVolume,
    postAnalyser,
    syncAnalyser,
    leftAnalyser,
    rightAnalyser,
  };
}

export interface PlaylistEntry {
  name: string;
  url: string;
  fallbackUrl?: string;
  triedFallback?: boolean;
  isObjectUrl: boolean;
  durationSec?: number;
  trackId?: string;
}

export interface PlaylistSnapshot {
  index: number;
  count: number;
  currentName: string;
  currentUrl: string;
  names: string[];
  isCustom: boolean;
}

export class MasteringAudioEngine {
  private ctx: AudioContext | null = null;
  private nodes: MasteringGraphNodes | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;

  // Streaming HTMLAudioElement source (primary mode for preloaded playlist + uploaded multi-file playlists)
  private mediaEl: HTMLAudioElement | null = null;
  private mediaSourceNode: MediaElementAudioSourceNode | null = null;
  private activeMediaUrl: string | null = null;
  private fallbackMediaUrls: string[] = [];
  private fallbackIndex = 0;

  // Multi-file looping playlist queue
  private playlist: PlaylistEntry[] = [];
  private playlistIndex = 0;
  private isCustomPlaylist = false;
  private playlistChangeListener: ((snapshot: PlaylistSnapshot) => void) | null = null;

  // Decoded AudioBuffer source (legacy / single-buffer fallback)
  private bufferSource: AudioBufferSourceNode | null = null;
  private activeBuffer: AudioBuffer | null = null;
  private activeTrackData: SynthesizedTrackData | null = null;
  private readonly scratchDeck = new ScratchDeck();
  private scratchPosition: number | null = null;
  private scratchResume = false;
  private scratchLastMs = 0;
  private scratchFallback = false;
  private scratchVelocity = 0;
  private scratchCoasting = false;

  private mode: 'stream' | 'buffer' = 'stream';
  private isPlaying = false;
  private startCtxTime = 0;
  private offsetSec = 0;
  private knownDurationSec = 408.22;
  private bypassed = false;
  private volume = 0.92;
  private currentParams: MasteringParams;

  // Reusable typed arrays for zero-GC 60fps metering + rhythm sync
  private readonly rawPostFreq = new Uint8Array(FFT_SIZE / 2);
  private readonly rawSyncFreq = new Uint8Array(SYNC_FFT_SIZE / 2);
  private readonly structureFreq = new Float32Array(SYNC_FFT_SIZE / 2);
  private readonly structureWave = new Float32Array(SYNC_FFT_SIZE);
  private readonly structureTracker = new SoundStructureTracker();
  private readonly rawPreFreq = new Uint8Array(FFT_SIZE / 2);
  private readonly postBins = new Float32Array(BINS_COUNT);
  private readonly preBins = new Float32Array(BINS_COUNT);
  private readonly waveLeft = new Float32Array(512);
  private readonly waveRight = new Float32Array(512);
  private readonly rhythmTracker = new RhythmInstrumentTracker(SYNC_FFT_SIZE);
  private smoothedShortLufs = -16;

  constructor(initialParams: MasteringParams) {
    this.currentParams = { ...initialParams };
    this.scratchDeck.onCoastPosition = (seconds, finished) => {
      if (!this.scratchCoasting) return;
      this.scratchPosition = seconds;
      if (finished) this.finishScratch();
    };
  }

  public onPlaylistChange(listener: ((snapshot: PlaylistSnapshot) => void) | null): void {
    this.playlistChangeListener = listener;
  }

  public getPlaylistSnapshot(): PlaylistSnapshot {
    const active = this.playlist[this.playlistIndex];
    const currentUrl = active?.url ?? this.activeMediaUrl ?? '';
    return {
      index: this.playlistIndex,
      count: this.playlist.length,
      currentName: active?.name ?? currentUrl,
      currentUrl,
      names: this.playlist.map((p) => p.name),
      isCustom: this.isCustomPlaylist,
    };
  }

  private emitPlaylistChange(): void {
    this.playlistChangeListener?.(this.getPlaylistSnapshot());
  }

  private revokeObjectUrls(entries: PlaylistEntry[]): void {
    for (const entry of entries) {
      if (entry.isObjectUrl) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {
          // Ignore revoke errors
        }
      }
    }
  }

  private configureIosAudioSession(): void {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore on browsers without navigator.audioSession
    }
  }

  private ensureContext(): AudioContext | null {
    this.configureIosAudioSession();
    if (this.ctx && (this.ctx.state as string) === 'closed') {
      this.ctx = null;
      this.nodes = null;
      this.mediaSourceNode = null;
      this.recDest = null;
    }
    if (!this.ctx) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.nodes = buildMasteringGraph(this.ctx, this.currentParams, this.bypassed, this.volume);
        this.scratchDeck.connect(this.ctx, this.nodes.inputTrim);
      } catch {
        this.ctx = null;
        this.nodes = null;
        return null;
      }
    }
    return this.ctx;
  }

  /**
   * Safely resumes a suspended or iOS-interrupted AudioContext without ever
   * letting "Failed to start the audio device" surface as an unhandled rejection.
   */
  private async safeResumeContext(ctx: AudioContext | null): Promise<boolean> {
    if (!ctx) return false;
    const state = ctx.state as string;
    if (state === 'running') return true;
    if (state === 'closed') return false;

    try {
      await ctx.resume();
      if ((ctx.state as string) === 'running') return true;
    } catch {
      // Fall through to silent-buffer unlock retry for iOS WebKit / CoreAudio hiccups
    }

    try {
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
      await ctx.resume();
      return (ctx.state as string) === 'running';
    } catch {
      return false;
    }
  }

  private attachMediaElementToGraph(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.nodes || !this.mediaEl) return;
    if (!this.mediaSourceNode) {
      try {
        this.mediaSourceNode = ctx.createMediaElementSource(this.mediaEl);
        this.mediaSourceNode.connect(this.nodes.inputTrim);
        this.mediaEl.volume = 1;
      } catch {
        // Ignore if element is already attached or context unavailable
      }
    }
  }

  private ensureMediaElement(): HTMLAudioElement {
    if (!this.mediaEl) {
      const audio = new Audio();
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';
      audio.loop = true;
      audio.setAttribute('data-testid', 'suite-audio');

      audio.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          this.knownDurationSec = audio.duration;
        }
      });

      audio.addEventListener('ended', () => {
        if (this.playlist.length > 1) {
          void this.selectPlaylistIndex((this.playlistIndex + 1) % this.playlist.length, true).catch(
            () => {}
          );
        }
      });

      audio.addEventListener('error', () => {
        const activeEntry = this.playlist[this.playlistIndex];
        if (activeEntry && activeEntry.fallbackUrl && !activeEntry.triedFallback) {
          activeEntry.triedFallback = true;
          activeEntry.url = activeEntry.fallbackUrl;
          this.activeMediaUrl = activeEntry.url;
          this.cancelScratch();
          this.scratchDeck.load(activeEntry.url);
          audio.src = encodeURI(activeEntry.url);
          audio.load();
          this.emitPlaylistChange();
          if (this.isPlaying) {
            audio.play().catch(() => {});
          }
          return;
        }
        if (!this.isCustomPlaylist && this.fallbackIndex < this.fallbackMediaUrls.length) {
          const nextUrl = this.fallbackMediaUrls[this.fallbackIndex++];
          this.activeMediaUrl = nextUrl;
          this.cancelScratch();
          this.scratchDeck.load(nextUrl);
          this.playlist = [{ name: nextUrl, url: nextUrl, isObjectUrl: false }];
          this.playlistIndex = 0;
          audio.src = encodeURI(nextUrl);
          audio.load();
          this.emitPlaylistChange();
          if (this.isPlaying) {
            audio.play().catch(() => {});
          }
        } else if (this.playlist.length > 1 && this.isPlaying) {
          void this.selectPlaylistIndex((this.playlistIndex + 1) % this.playlist.length, true).catch(
            () => {}
          );
        }
      });

      this.mediaEl = audio;
    }
    return this.mediaEl;
  }

  private async selectPlaylistIndex(index: number, autoPlay: boolean): Promise<void> {
    if (this.playlist.length === 0) return;
    const safeIdx = ((index % this.playlist.length) + this.playlist.length) % this.playlist.length;
    this.playlistIndex = safeIdx;
    const entry = this.playlist[safeIdx];

    this.stopBufferSource();
    this.mode = 'stream';
    this.activeBuffer = null;
    this.activeTrackData = null;
    this.activeMediaUrl = entry.url;
    this.cancelScratch();
    this.scratchDeck.load(entry.url);
    if (entry.durationSec && entry.durationSec > 0) {
      this.knownDurationSec = entry.durationSec;
    }
    this.offsetSec = 0;

    const audio = this.ensureMediaElement();
    // Single-track playlists loop gaplessly via HTMLAudioElement.loop; multi-track playlists advance & wrap on 'ended'
    audio.loop = this.playlist.length <= 1;
    audio.src = entry.isObjectUrl ? entry.url : encodeURI(entry.url);
    audio.currentTime = 0;
    audio.load();
    this.emitPlaylistChange();

    if (autoPlay) {
      const ctx = this.ensureContext();
      const resumed = await this.safeResumeContext(ctx);
      if (resumed || this.mediaSourceNode) {
        this.attachMediaElementToGraph();
      }
      await audio.play();
      this.isPlaying = true;
    }
  }

  /**
   * Preloads a curated multi-track playlist into an HTMLAudioElement routed into
   * the live Web Audio mastering chain, looping endlessly across all tracks.
   */
  public loadPreloadedPlaylist(tracks: TrackDefinition[]): HTMLAudioElement {
    this.stopBufferSource();
    this.revokeObjectUrls(this.playlist);
    this.mode = 'stream';
    this.fallbackMediaUrls = [];
    this.fallbackIndex = 0;
    this.isCustomPlaylist = false;
    this.playlist = tracks.map((t) => ({
      name: t.title,
      url: t.audioUrl,
      fallbackUrl: t.fallbackAudioUrl,
      triedFallback: false,
      isObjectUrl: false,
      durationSec: t.durationSec,
      trackId: t.id,
    }));
    this.playlistIndex = 0;

    const first = this.playlist[0];
    this.knownDurationSec = first?.durationSec ?? 408.22;
    this.activeMediaUrl = first?.url ?? null;
    this.cancelScratch();
    this.scratchDeck.load(this.activeMediaUrl);

    const audio = this.ensureMediaElement();
    audio.loop = this.playlist.length <= 1;
    if (first) {
      audio.src = encodeURI(first.url);
      audio.load();
    }
    this.emitPlaylistChange();
    return audio;
  }

  /**
   * Preloads a single streaming Suite URL into an HTMLAudioElement routed into
   * the live Web Audio mastering chain for instant playback and zero decode lag.
   */
  public loadStreamingSuite(
    primaryUrl: string,
    fallbackUrls: string[] = [],
    expectedDurationSec = 408.22
  ): HTMLAudioElement {
    this.stopBufferSource();
    this.revokeObjectUrls(this.playlist);
    this.mode = 'stream';
    this.knownDurationSec = expectedDurationSec;
    this.activeMediaUrl = primaryUrl;
    this.cancelScratch();
    this.scratchDeck.load(primaryUrl);
    this.fallbackMediaUrls = fallbackUrls;
    this.fallbackIndex = 0;
    this.isCustomPlaylist = false;
    this.playlist = [
      {
        name: primaryUrl,
        url: primaryUrl,
        isObjectUrl: false,
        durationSec: expectedDurationSec,
      },
    ];
    this.playlistIndex = 0;

    const audio = this.ensureMediaElement();
    audio.loop = true;
    audio.src = encodeURI(primaryUrl);
    audio.load();
    this.emitPlaylistChange();
    return audio;
  }

  /**
   * Replaces or appends user-uploaded audio files as a looping streaming playlist
   * routed straight through the real-time Web Audio mastering engine.
   */
  public async loadPlaylistFiles(
    files: File[],
    mode: 'replace' | 'append' = 'replace',
    autoPlay = true
  ): Promise<PlaylistSnapshot> {
    const audioFiles = files.filter((f) => f && f.size > 0);
    if (audioFiles.length === 0) return this.getPlaylistSnapshot();

    const newEntries: PlaylistEntry[] = audioFiles.map((file) => ({
      name: file.name,
      url: URL.createObjectURL(file),
      isObjectUrl: true,
    }));

    const shouldReplace = mode === 'replace' || !this.isCustomPlaylist;
    if (shouldReplace) {
      this.revokeObjectUrls(this.playlist);
      this.playlist = newEntries;
      this.isCustomPlaylist = true;
      await this.selectPlaylistIndex(0, autoPlay);
    } else {
      this.playlist = [...this.playlist, ...newEntries];
      this.isCustomPlaylist = true;
      const audio = this.ensureMediaElement();
      audio.loop = this.playlist.length <= 1;
      this.emitPlaylistChange();
      if (autoPlay && !this.isPlaying) {
        await this.play();
      }
    }

    return this.getPlaylistSnapshot();
  }

  public async selectTrackByIndex(index: number, autoPlay = this.isPlaying): Promise<void> {
    if (this.playlist.length === 0) return;
    await this.selectPlaylistIndex(index, autoPlay);
  }

  public async nextTrack(): Promise<void> {
    if (this.playlist.length <= 1) {
      this.seek(0);
      return;
    }
    await this.selectPlaylistIndex(this.playlistIndex + 1, this.isPlaying);
  }

  public async prevTrack(): Promise<void> {
    if (this.playlist.length <= 1) {
      this.seek(0);
      return;
    }
    await this.selectPlaylistIndex(this.playlistIndex - 1, this.isPlaying);
  }

  public getActiveAudioUrl(): string | null {
    const active = this.playlist[this.playlistIndex];
    if (!active) return this.activeMediaUrl;
    return active.isObjectUrl ? active.name : active.url;
  }

  public getMediaElement(): HTMLAudioElement | null {
    return this.mediaEl;
  }

  /**
   * Returns a live MediaStream tapped from post-master output for canvas+audio MediaRecorder capture.
   */
  public getMediaStream(): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.nodes || typeof ctx.createMediaStreamDestination !== 'function') return null;
    if (!this.recDest) {
      this.recDest = ctx.createMediaStreamDestination();
      this.nodes.postAnalyser.connect(this.recDest);
    }
    return this.recDest.stream;
  }

  /**
   * Decodes a user-dropped audio ArrayBuffer directly into the live Web Audio mastering chain.
   */
  public async loadAudioArrayBuffer(
    arrayBuffer: ArrayBuffer,
    trackId: string,
    autoPlay = true
  ): Promise<SynthesizedTrackData> {
    if (this.mediaEl && !this.mediaEl.paused) {
      this.mediaEl.pause();
    }

    const ctx = this.ensureContext();
    if (!ctx) throw new Error('Web Audio context unavailable');
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const left = decoded.getChannelData(0);
    const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;

    const peaksCount = 180;
    const waveformPeaks = new Float32Array(peaksCount);
    const blockSize = Math.max(1, Math.floor(decoded.length / peaksCount));
    for (let b = 0; b < peaksCount; b++) {
      let max = 0;
      const start = b * blockSize;
      const end = Math.min(decoded.length, start + blockSize);
      for (let i = start; i < end; i += 8) {
        const v = Math.max(Math.abs(left[i]), Math.abs(right[i]));
        if (v > max) max = v;
      }
      waveformPeaks[b] = clamp(max, 0.04, 1);
    }

    const data: SynthesizedTrackData = {
      trackId,
      sampleRate: decoded.sampleRate,
      length: decoded.length,
      durationSec: decoded.duration,
      left,
      right,
      waveformPeaks,
    };

    this.mode = 'buffer';
    this.activeTrackData = data;
    this.activeBuffer = decoded;
    this.cancelScratch();
    this.scratchDeck.load(decoded);
    this.knownDurationSec = decoded.duration;
    this.offsetSec = 0;

    if (autoPlay) {
      await this.safeResumeContext(ctx);
      this.startBufferSourceAt(0);
    }

    return data;
  }

  public async loadAudioFile(file: File, autoPlay = true): Promise<void> {
    await this.loadPlaylistFiles([file], 'replace', autoPlay);
  }

  public getDurationSec(): number {
    if (this.mode === 'stream' && this.mediaEl && Number.isFinite(this.mediaEl.duration) && this.mediaEl.duration > 0) {
      return this.mediaEl.duration;
    }
    return this.activeTrackData?.durationSec ?? this.knownDurationSec;
  }

  private stopBufferSource() {
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
      this.bufferSource = null;
    }
  }

  private startBufferSourceAt(offsetSec: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.nodes || !this.activeTrackData || !this.activeBuffer) return;

    this.stopBufferSource();
    const src = ctx.createBufferSource();
    src.buffer = this.activeBuffer;
    src.loop = true;
    src.connect(this.nodes.inputTrim);

    const dur = Math.max(0.1, this.activeTrackData.durationSec);
    const safeOffset = ((offsetSec % dur) + dur) % dur;
    src.start(0, safeOffset);

    this.bufferSource = src;
    this.offsetSec = safeOffset;
    this.startCtxTime = ctx.currentTime;
    this.isPlaying = true;
  }

  /**
   * Safely resumes the Web Audio context inside iOS touch handlers or foreground return.
   * When `onlyIfActive` is true (e.g. pageshow / visibilitychange), never constructs a
   * fresh AudioContext before the user has interacted.
   */
  public unlockAudio(onlyIfActive = false): void {
    if (onlyIfActive && (!this.ctx || !this.isPlaying)) {
      return;
    }
    try {
      const ctx = this.ensureContext();
      if (ctx && (ctx.state as string) !== 'running') {
        void this.safeResumeContext(ctx).catch(() => {});
      }
    } catch {
      // Ignore unlock errors on restricted environments
    }
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    const resumed = await this.safeResumeContext(ctx);

    if (this.mode === 'stream') {
      if (!this.mediaEl) return;
      if (resumed || this.mediaSourceNode) {
        this.attachMediaElementToGraph();
      }
      await this.mediaEl.play();
      this.isPlaying = true;
    } else if (!this.isPlaying && resumed) {
      this.startBufferSourceAt(this.offsetSec);
    }
  }

  public pause(): void {
    if (this.scratchPosition !== null) {
      this.scratchResume = false;
      this.finishScratch();
    }
    if (!this.isPlaying) return;
    if (this.mode === 'stream') {
      if (this.mediaEl) {
        this.offsetSec = this.mediaEl.currentTime || 0;
        this.mediaEl.pause();
      }
    } else {
      this.offsetSec = this.getCurrentTime();
      this.stopBufferSource();
    }
    this.isPlaying = false;
    // Keep AudioContext open on pause in stream mode to prevent iOS CoreAudio
    // "Failed to start the audio device" failures on rapid pause/resume cycles.
  }

  public getIsScratching(): boolean {
    return this.scratchPosition !== null;
  }

  public scratch(deltaNormX: number): void {
    const duration = this.getDurationSec();
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(deltaNormX)) return;
    const now = performance.now();
    if (this.scratchCoasting) {
      this.scratchCoasting = false;
      this.scratchVelocity = 0;
      this.scratchLastMs = now - 16;
    }
    if (this.scratchPosition === null && !this.scratchFallback) {
      const position = this.getCurrentTime();
      this.scratchLastMs = now - 16;
      this.scratchVelocity = 0;
      if (this.scratchDeck.start(position)) {
        this.scratchResume = this.isPlaying;
        this.scratchPosition = position;
        if (this.mode === 'stream') this.mediaEl?.pause();
        else this.stopBufferSource();
      } else {
        this.scratchFallback = true;
      }
    }
    const interval = Math.max(.008, (now - this.scratchLastMs) / 1000);
    const movement = scratchMovement(deltaNormX, interval);
    this.scratchLastMs = now;
    if (this.scratchPosition === null) {
      this.seek(this.getCurrentTime() + movement.deltaSec);
      return;
    }
    const before = this.scratchPosition;
    this.scratchPosition = clamp(before + movement.deltaSec, 0, Math.max(0,duration - .1));
    const velocity = (this.scratchPosition - before) / Math.min(.08, interval);
    this.scratchVelocity = Math.sign(velocity) !== Math.sign(this.scratchVelocity)
      ? velocity
      : this.scratchVelocity * .25 + velocity * .75;
    this.scratchDeck.move(this.scratchPosition,interval);
  }

  public endScratch(): void {
    this.scratchFallback = false;
    if (this.scratchPosition === null || this.scratchCoasting) return;
    const velocity = scratchReleaseVelocity(this.scratchVelocity,(performance.now()-this.scratchLastMs)/1000);
    if (Math.abs(velocity) >= .45) {
      this.scratchCoasting = true;
      this.scratchDeck.coast(velocity);
    } else {
      this.finishScratch();
    }
  }

  private finishScratch(): void {
    if (this.scratchPosition === null) return;
    const position = this.scratchPosition;
    const resume = this.scratchResume;
    this.cancelScratch();
    this.isPlaying = false;
    this.seek(position);
    if (resume) {
      if (this.mode === 'stream' && this.mediaEl) {
        this.mediaEl.play().then(() => { this.isPlaying = !this.mediaEl?.paused; }).catch(() => {});
      } else {
        this.startBufferSourceAt(position);
      }
    }
  }

  private cancelScratch(): void {
    this.scratchDeck.stop();
    this.scratchPosition = null;
    this.scratchResume = false;
    this.scratchFallback = false;
    this.scratchVelocity = 0;
    this.scratchCoasting = false;
  }

  public seek(seconds: number): void {
    const dur = Math.max(1, this.getDurationSec());
    const clamped = clamp(seconds, 0, Math.max(0, dur - 0.1));
    this.offsetSec = clamped;

    if (this.mode === 'stream') {
      if (this.mediaEl) {
        try {
          this.mediaEl.currentTime = clamped;
        } catch {
          // Ignore seek before metadata ready
        }
      }
    } else if (this.isPlaying) {
      this.startBufferSourceAt(clamped);
    }
  }

  public getCurrentTime(): number {
    if (this.scratchPosition !== null) return this.scratchPosition;
    if (this.mode === 'stream') {
      if (this.mediaEl) return this.mediaEl.currentTime || 0;
      return this.offsetSec;
    }
    if (!this.activeTrackData) return 0;
    if (!this.isPlaying || !this.ctx) return this.offsetSec;
    const elapsed = Math.max(0, this.ctx.currentTime - this.startCtxTime);
    return (this.offsetSec + elapsed) % this.activeTrackData.durationSec;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public updateParams(params: MasteringParams): void {
    this.currentParams = { ...params };
    if (!this.ctx || !this.nodes) return;

    const now = this.ctx.currentTime;
    const tc = 0.025;

    this.nodes.inputTrim.gain.setTargetAtTime(dbToGain(params.inputTrimDb), now, tc);
    EQ_BANDS.forEach((band, i) => {
      this.nodes?.eqFilters[i].gain.setTargetAtTime(params[band.key], now, tc);
    });

    this.nodes.tapeShaper.curve = buildTapeSaturationCurve(
      params.tapeDrive
    ) as Float32Array<ArrayBuffer>;
    const wetAmt = clamp(params.tapeDrive / 100, 0, 1) * 0.72;
    this.nodes.tapeDry.gain.setTargetAtTime(1 - wetAmt * 0.55, now, tc);
    this.nodes.tapeWet.gain.setTargetAtTime(wetAmt, now, tc);

    this.nodes.msSideGain.gain.setTargetAtTime(clamp(params.stereoWidth / 100, 0, 2), now, tc);

    this.nodes.busComp.threshold.setTargetAtTime(params.compThresholdDb, now, tc);
    this.nodes.busComp.ratio.setTargetAtTime(params.compRatio, now, tc);
    this.nodes.busComp.attack.setTargetAtTime(params.compAttackMs / 1000, now, tc);

    this.nodes.limiter.threshold.setTargetAtTime(params.limiterCeilingDb, now, tc);
    this.nodes.outputGain.gain.setTargetAtTime(dbToGain(params.outputGainDb), now, tc);
  }

  public setBypassed(bypassed: boolean): void {
    this.bypassed = bypassed;
    if (!this.ctx || !this.nodes) return;
    const now = this.ctx.currentTime;
    this.nodes.dryGain.gain.setTargetAtTime(bypassed ? 1 : 0, now, 0.015);
    this.nodes.wetGain.gain.setTargetAtTime(bypassed ? 0 : 1, now, 0.015);
  }

  public setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    if (this.mediaEl && !this.mediaSourceNode) {
      this.mediaEl.volume = this.volume;
    }
    if (!this.ctx || !this.nodes) return;
    this.nodes.masterVolume.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
  }

  /**
   * Samples live Web Audio analyzers (or serene standby profile when paused)
   * with zero allocations per animation frame.
   */
  public readTelemetry(timeSec: number): LiveTelemetry {
    if (
      this.isPlaying &&
      this.mode === 'stream' &&
      this.mediaEl &&
      !this.mediaSourceNode &&
      this.ctx &&
      this.ctx.state === 'running'
    ) {
      this.attachMediaElementToGraph();
    }

    const structureKey=this.mode==='buffer'?this.activeBuffer:this.activeMediaUrl;
    const hasLiveAudio = Boolean((this.isPlaying || this.scratchPosition!==null) && this.ctx && this.nodes && this.ctx.state === 'running');

    if (hasLiveAudio && this.nodes && this.ctx) {
      this.nodes.postAnalyser.getByteFrequencyData(this.rawPostFreq);
      this.nodes.syncAnalyser.getByteFrequencyData(this.rawSyncFreq);
      this.nodes.syncAnalyser.getFloatFrequencyData(this.structureFreq);
      this.nodes.syncAnalyser.getFloatTimeDomainData(this.structureWave);
      this.nodes.preAnalyser.getByteFrequencyData(this.rawPreFreq);
      this.nodes.leftAnalyser.getFloatTimeDomainData(this.waveLeft);
      this.nodes.rightAnalyser.getFloatTimeDomainData(this.waveRight);

      const maxBin = this.rawSyncFreq.length - 1;
      for (let i = 0; i < BINS_COUNT; i++) {
        const t0 = i / BINS_COUNT;
        const t1 = (i + 1) / BINS_COUNT;
        const startBin = Math.floor(Math.pow(t0, 1.92) * maxBin);
        const endBin = Math.max(startBin + 1, Math.floor(Math.pow(t1, 1.92) * maxBin));
        let postSum = 0;
        let preSum = 0;
        const count = endBin - startBin;
        for (let b = startBin; b < endBin; b++) {
          postSum += this.rawSyncFreq[b];
          preSum += this.rawPreFreq[Math.min(this.rawPreFreq.length - 1, b >> 1)];
        }
        this.postBins[i] = postSum / (count * 255);
        this.preBins[i] = preSum / (count * 255);
      }

      const leftLv = computeFrameLevels(this.waveLeft);
      const rightLv = computeFrameLevels(this.waveRight);
      const truePeakDb = Math.max(leftLv.peakDb, rightLv.peakDb);
      const momentaryLufs = estimateMomentaryLufs(leftLv.rmsDb, rightLv.rmsDb);
      this.smoothedShortLufs += (momentaryLufs - this.smoothedShortLufs) * 0.06;

      const stereoCorrelation = computeStereoCorrelation(this.waveLeft, this.waveRight);
      const compGr = this.bypassed ? 0 : Math.min(0, this.nodes.busComp.reduction);
      const limGr = this.bypassed ? 0 : Math.min(0, this.nodes.limiter.reduction);
      const gainReductionDb = Math.max(-18, compGr + limGr);
      const rhythm = this.rhythmTracker.analyzeLive(
        this.rawSyncFreq,
        this.waveLeft,
        this.waveRight,
        this.ctx.sampleRate,
        timeSec
      );

      return {
        momentaryLufs,
        shortTermLufs: this.smoothedShortLufs,
        truePeakDb,
        leftRmsDb: leftLv.rmsDb,
        rightRmsDb: rightLv.rmsDb,
        gainReductionDb,
        stereoCorrelation,
        dynamicRangeDb: clamp(truePeakDb - this.smoothedShortLufs, 2, 22),
        bandEnergies: this.computeBands(this.postBins),
        rhythm,
        soundStructure:this.structureTracker.read(this.structureFreq,this.structureWave,this.ctx.sampleRate,timeSec,structureKey),
        postBins: this.postBins,
        preBins: this.preBins,
        waveLeft: this.waveLeft,
        waveRight: this.waveRight,
      };
    }

    // Serene breathing standby telemetry when paused
    const widthScale = this.bypassed ? 1 : this.currentParams.stereoWidth / 100;
    const eqSubBoost = this.bypassed ? 0 : this.currentParams.eqSubDb * 0.025;
    const eqAirBoost = this.bypassed ? 0 : this.currentParams.eqAirDb * 0.02;

    for (let i = 0; i < BINS_COUNT; i++) {
      const n = i / BINS_COUNT;
      const harmonic =
        0.16 * Math.exp(-n * 2.4) +
        0.09 * Math.sin(timeSec * 1.4 + i * 0.28) * Math.sin(timeSec * 0.6 + i * 0.11) +
        0.05 * Math.cos(timeSec * 2.1 - i * 0.19);
      const preVal = clamp(Math.abs(harmonic) * 0.72, 0.02, 0.45);
      const tilt = n < 0.25 ? eqSubBoost : n > 0.65 ? eqAirBoost : 0;
      this.preBins[i] = preVal;
      this.postBins[i] = clamp(preVal + tilt + (this.bypassed ? 0 : 0.03), 0.02, 0.55);
    }

    for (let i = 0; i < this.waveLeft.length; i++) {
      const p = (i / this.waveLeft.length) * Math.PI * 4;
      this.waveLeft[i] = Math.sin(p + timeSec * 1.8) * 0.14 + Math.sin(p * 2.5 - timeSec * 1.1) * 0.06;
      this.waveRight[i] =
        Math.sin(p + timeSec * 1.8 + 0.35 * widthScale) * 0.14 +
        Math.sin(p * 2.5 - timeSec * 1.1 - 0.25 * widthScale) * 0.06;
    }

    return {
      momentaryLufs: -60,
      shortTermLufs: -60,
      truePeakDb: -60,
      leftRmsDb: -60,
      rightRmsDb: -60,
      gainReductionDb: 0,
      stereoCorrelation: clamp(1 - (widthScale - 1) * 0.25, 0.2, 1),
      dynamicRangeDb: 0,
      bandEnergies: this.computeBands(this.postBins),
      rhythm: this.rhythmTracker.readStandby(timeSec),
      soundStructure:this.structureTracker.standby(structureKey),
      postBins: this.postBins,
      preBins: this.preBins,
      waveLeft: this.waveLeft,
      waveRight: this.waveRight,
    };
  }

  private computeBands(bins: Float32Array) {
    const avg = (from: number, to: number) => {
      let s = 0;
      for (let i = from; i < to; i++) s += bins[i];
      return s / Math.max(1, to - from);
    };
    return {
      sub: avg(0, 8),
      low: avg(8, 18),
      mid: avg(18, 34),
      highMid: avg(34, 48),
      air: avg(48, 64),
    };
  }

  /**
   * Renders the active suite offline through the exact active mastering chain
   * and returns a downloadable 16-bit stereo WAV Blob.
   */
  public async renderMasteredWav(
    track: TrackDefinition,
    params: MasteringParams,
    bypassed: boolean
  ): Promise<Blob> {
    let sourceBuffer = this.activeBuffer;
    if (!sourceBuffer) {
      const activeEntry = this.playlist[this.playlistIndex];
      const url = activeEntry?.url ?? this.activeMediaUrl ?? track.audioUrl;
      const fetchUrl = activeEntry?.isObjectUrl || url.startsWith('blob:') ? url : encodeURI(url);
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error('Unable to load suite audio for WAV export');
      const raw = await res.arrayBuffer();
      const ctx = this.ensureContext();
      if (!ctx) throw new Error('Web Audio context unavailable');
      sourceBuffer = await ctx.decodeAudioData(raw);
    }

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    const offline = new OfflineCtx(2, sourceBuffer.length, sourceBuffer.sampleRate);
    const nodes = buildMasteringGraph(offline, params, bypassed, 1);

    const buffer = offline.createBuffer(2, sourceBuffer.length, sourceBuffer.sampleRate);
    buffer.getChannelData(0).set(sourceBuffer.getChannelData(0));
    buffer
      .getChannelData(1)
      .set(
        sourceBuffer.numberOfChannels > 1
          ? sourceBuffer.getChannelData(1)
          : sourceBuffer.getChannelData(0)
      );

    const src = offline.createBufferSource();
    src.buffer = buffer;
    src.connect(nodes.inputTrim);
    src.start(0);

    const rendered = await offline.startRendering();
    const wavBytes = encodeStereoWav16(
      rendered.getChannelData(0),
      rendered.getChannelData(1),
      rendered.sampleRate
    );
    return new Blob([wavBytes], { type: 'audio/wav' });
  }

  public dispose(): void {
    this.cancelScratch();
    this.scratchDeck.dispose();
    this.stopBufferSource();
    this.revokeObjectUrls(this.playlist);
    this.playlist = [];
    if (this.mediaEl) {
      this.mediaEl.pause();
      this.mediaEl.src = '';
      this.mediaEl = null;
    }
    this.mediaSourceNode = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.nodes = null;
    }
  }
}
