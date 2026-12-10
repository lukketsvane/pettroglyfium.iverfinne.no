import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PetroglyphComposition,
  PetroglyphLookId,
  PetroglyphSceneComposition,
} from './types/mastering';
import {
  COMPOSITION_MODES,
  PRELOADED_TRACKS,
  SUITE_TRACK,
} from './audio/tracks';
import { MasteringAudioEngine } from './audio/masteringEngine';
import {
  ARCHIVE_COLLECTIONS,
  type ArchiveCollectionId,
} from './audio/petroglyphLib';
import { PetroglyphCanvas } from './components/PetroglyphCanvas';
import { DEFAULT_SOUND_SEPARATION } from './components/soundEmbodiment';
import { IDEA_SCENES } from './components/ideaScenes';
import {
  MORPH_STEPS_PER_VIEW,
  resolveContinuumCursor,
  stepContinuumCursor,
} from './components/morphologicalContinuum';
import { VJ_SCENES } from './components/vjScenes';
import { clamp } from './audio/dspMath';
import {
  IosStageGestureController,
  adjustSoundSeparation,
  adjustThreeFingerHorizontal,
  adjustThreeFingerVertical,
  isBottomCornerPoint,
  type IosGestureAction,
  type TouchPointSample,
} from './utils/iosGestures';

const STAGE_PREFS_KEY = 'auralis_stage_prefs_v1';

interface SavedStagePrefs {
  soundSeparation?: number;
  reactivityScale?: number;
  masterVolume?: number;
  lineagePan?: number;
  carvingScale?: number;
  stereoWidth?: number;
  sonicTilt?: number;
  activeCollection?: ArchiveCollectionId;
}

const VALID_COLLECTIONS = new Set<ArchiveCollectionId>(
  ARCHIVE_COLLECTIONS.map((c) => c.id)
);

function loadSavedStagePrefs(): SavedStagePrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STAGE_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedStagePrefs;
    return {
      soundSeparation:
        typeof parsed.soundSeparation === 'number'
          ? clamp(parsed.soundSeparation, 0, 1)
          : undefined,
      reactivityScale:
        typeof parsed.reactivityScale === 'number'
          ? clamp(parsed.reactivityScale, 0.45, 2.4)
          : undefined,
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? clamp(parsed.masterVolume, 0.18, 1)
          : undefined,
      lineagePan:
        typeof parsed.lineagePan === 'number'
          ? clamp(parsed.lineagePan, -16, 16)
          : undefined,
      carvingScale:
        typeof parsed.carvingScale === 'number'
          ? clamp(parsed.carvingScale, 0.68, 1.38)
          : undefined,
      stereoWidth:
        typeof parsed.stereoWidth === 'number'
          ? clamp(parsed.stereoWidth, 60, 165)
          : undefined,
      sonicTilt:
        typeof parsed.sonicTilt === 'number'
          ? clamp(parsed.sonicTilt, -1, 1)
          : undefined,
      activeCollection:
        typeof parsed.activeCollection === 'string' &&
        VALID_COLLECTIONS.has(parsed.activeCollection as ArchiveCollectionId)
          ? (parsed.activeCollection as ArchiveCollectionId)
          : undefined,
    };
  } catch {
    return {};
  }
}

/** Curated 100% archival Obsidian-Chalk compositions navigated seamlessly via vertical swipe or arrows */
const SWIPE_COMPOSITIONS: PetroglyphSceneComposition[] = [
  ...IDEA_SCENES.map(({ id }) => id),
  'adaptive_ensemble',
  'inspo_sanctuary_mural',
  'inspo_solar_river',
  'inspo_vortex_plume',
  'inspo_lineage_spire',
  'inspo_phylogeny_cloud',
  'inspo_hollow_rosette',
  'inspo_geodesic_map',
  'nn_sacred_clusters',
  'nn_twin_vortex',
  'nn_ceremonial_tapestry',
  'nn_cross_corpus',
  'nn_global_atlas',
  ...VJ_SCENES.map(({ id }) => id),
  'nn_monolith',
  'nn_kaleidoscope',
  'nn_echo_trail',
  'nn_contact_sheet',
  'nn_totem_pillar',
  'nn_quad_families',
  'fractal_spiral',
  'tunnel_mandala',
  'radial_ring',
  'sentinel',
  'diagonal_ascent',
  'chorus_clash',
  'cross_rosette',
  'triskelion',
  'cosmogram_swarm',
  'vertical_twin',
  'outline_river',
];

function extractTouchPoints(list: React.TouchList): TouchPointSample[] {
  const pts: TouchPointSample[] = [];
  for (let i = 0; i < list.length; i++) {
    const t = list.item(i);
    if (t) pts.push({ id: t.identifier, x: t.clientX, y: t.clientY });
  }
  return pts;
}

export default function App() {
  const [playlistCount, setPlaylistCount] = useState<number>(PRELOADED_TRACKS.length);
  const [playlistIndex, setPlaylistIndex] = useState<number>(0);
  const [isCustomPlaylist, setIsCustomPlaylist] = useState<boolean>(false);

  const activeTrack = isCustomPlaylist
    ? SUITE_TRACK
    : (PRELOADED_TRACKS[playlistIndex] ?? SUITE_TRACK);

  // Pure #000000 & #FFFFFF monochrome stage — zero gradients, zero visible UI, zero drawers
  const [lookOverride, setLookOverride] = useState<PetroglyphLookId | null>('void');
  const [renderedLook, setRenderedLook] = useState<PetroglyphLookId>('void');
  const initialQueryComp = (() => {
    if (typeof window === 'undefined') return null;
    try {
      const q = new URLSearchParams(window.location.search).get('view');
      if (q && SWIPE_COMPOSITIONS.includes(q as PetroglyphSceneComposition)) {
        return q as PetroglyphSceneComposition;
      }
    } catch {
      // Ignore malformed URL query params
    }
    return null;
  })();

  const [composition, setComposition] = useState<PetroglyphComposition>(
    initialQueryComp ?? 'auto'
  );
  const [viewCursor, setViewCursor] = useState<number>(() => {
    if (!initialQueryComp) return 0;
    const idx = SWIPE_COMPOSITIONS.indexOf(initialQueryComp);
    return idx >= 0 ? idx : 0;
  });
  const [renderedComp, setRenderedComp] = useState<PetroglyphSceneComposition>(
    initialQueryComp ?? SUITE_TRACK.defaultComposition
  );
  const continuum = resolveContinuumCursor(SWIPE_COMPOSITIONS, viewCursor);
  const [audioSourceUrl, setAudioSourceUrl] = useState<string>(SUITE_TRACK.audioUrl);

  // Continuous zero-UI 2-finger & 3-finger pan stage controls (persisted across iOS Home Screen sessions)
  const initialPrefsRef = useRef<SavedStagePrefs | null>(null);
  if (initialPrefsRef.current === null) {
    initialPrefsRef.current = loadSavedStagePrefs();
  }
  const [soundSeparation,setSoundSeparation]=useState(initialPrefsRef.current.soundSeparation??DEFAULT_SOUND_SEPARATION);
  const [reactivityScale, setReactivityScale] = useState<number>(
    initialPrefsRef.current.reactivityScale ?? 1.15
  );
  const [masterVolume, setMasterVolume] = useState<number>(
    initialPrefsRef.current.masterVolume ?? 0.92
  );
  const [lineagePan, setLineagePan] = useState<number>(
    initialPrefsRef.current.lineagePan ?? 0
  );
  const [carvingScale, setCarvingScale] = useState<number>(
    initialPrefsRef.current.carvingScale ?? 1
  );
  const [stereoWidth, setStereoWidth] = useState<number>(
    initialPrefsRef.current.stereoWidth ?? 100
  );
  const [sonicTilt, setSonicTilt] = useState<number>(
    initialPrefsRef.current.sonicTilt ?? 0
  );
  const [activeCollection, setActiveCollection] = useState<ArchiveCollectionId>(
    initialPrefsRef.current.activeCollection ?? 'all'
  );
  const [gestureSeedBump, setGestureSeedBump] = useState<number>(0);
  const [lastGesture, setLastGesture] = useState<string>('none');

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);

  const stageRef = useRef<HTMLElement | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadModeRef = useRef<'replace' | 'append'>('replace');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const compModeRef = useRef<PetroglyphComposition>(composition);
  compModeRef.current = composition;
  const renderedCompRef = useRef<PetroglyphSceneComposition>(renderedComp);
  renderedCompRef.current = renderedComp;
  const viewCursorRef = useRef<number>(viewCursor);
  viewCursorRef.current = viewCursor;

  const engineRef = useRef<MasteringAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new MasteringAudioEngine(SUITE_TRACK.signatureParams);
  }

  useEffect(() => {
    document.documentElement.style.setProperty('--studio-accent', '#FFFFFF');
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.onPlaylistChange((snap) => {
      setAudioSourceUrl(snap.isCustom ? snap.currentName : snap.currentUrl);
      setPlaylistCount(snap.count);
      setPlaylistIndex(snap.index);
      setIsCustomPlaylist(snap.isCustom);
    });

    const audioEl = engine.loadPreloadedPlaylist(PRELOADED_TRACKS);
    engine.setVolume(initialPrefsRef.current?.masterVolume ?? 0.92);

    const onPlay = () => setIsPlaying(true);
    const onPause = () => { if (!engine.getIsScratching()) setIsPlaying(false); };
    const onLoadedMeta = () => {
      const current = engine.getActiveAudioUrl();
      if (current) setAudioSourceUrl(current);
    };

    audioEl.addEventListener('play', onPlay);
    audioEl.addEventListener('pause', onPause);
    audioEl.addEventListener('loadedmetadata', onLoadedMeta);

    return () => {
      audioEl.removeEventListener('play', onPlay);
      audioEl.removeEventListener('pause', onPause);
      audioEl.removeEventListener('loadedmetadata', onLoadedMeta);
      engine.onPlaylistChange(null);
      engine.dispose();
    };
  }, []);

  const sculptedMasteringParams = {
    ...SUITE_TRACK.signatureParams,
    stereoWidth: Math.round(stereoWidth),
    eqSubDb: Number((sonicTilt * 2.6).toFixed(2)),
    eqLowMidDb: Number((sonicTilt * 0.9).toFixed(2)),
    eqPresenceDb: Number((sonicTilt * 1.6).toFixed(2)),
    eqAirDb: Number((sonicTilt * 1.4).toFixed(2)),
    tapeDrive: Math.round(Math.max(0, sonicTilt) * 34),
  };

  useEffect(() => {
    engineRef.current?.updateParams({
      ...SUITE_TRACK.signatureParams,
      stereoWidth: Math.round(stereoWidth),
      eqSubDb: Number((sonicTilt * 2.6).toFixed(2)),
      eqLowMidDb: Number((sonicTilt * 0.9).toFixed(2)),
      eqPresenceDb: Number((sonicTilt * 1.6).toFixed(2)),
      eqAirDb: Number((sonicTilt * 1.4).toFixed(2)),
      tapeDrive: Math.round(Math.max(0, sonicTilt) * 34),
    });
  }, [sonicTilt, stereoWidth]);

  // Persist pan/volume preferences quietly for instant iPhone Home Screen relaunch
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STAGE_PREFS_KEY,
        JSON.stringify({
          soundSeparation: Number(soundSeparation.toFixed(3)),
          reactivityScale: Number(reactivityScale.toFixed(3)),
          masterVolume: Number(masterVolume.toFixed(3)),
          lineagePan: Number(lineagePan.toFixed(3)),
          carvingScale: Number(carvingScale.toFixed(3)),
          stereoWidth: Number(stereoWidth.toFixed(1)),
          sonicTilt: Number(sonicTilt.toFixed(3)),
          activeCollection,
        })
      );
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }, [
    soundSeparation,
    reactivityScale,
    masterVolume,
    lineagePan,
    carvingScale,
    stereoWidth,
    sonicTilt,
    activeCollection,
  ]);

  // Prevent native iOS Safari gesturestart/gesturechange pinch hijack over the full-bleed stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const blockSafariGesture = (ev: Event) => {
      ev.preventDefault();
    };
    el.addEventListener('gesturestart', blockSafariGesture, { passive: false });
    el.addEventListener('gesturechange', blockSafariGesture, { passive: false });
    el.addEventListener('gestureend', blockSafariGesture, { passive: false });
    return () => {
      el.removeEventListener('gesturestart', blockSafariGesture);
      el.removeEventListener('gesturechange', blockSafariGesture);
      el.removeEventListener('gestureend', blockSafariGesture);
    };
  }, []);

  // Screen Wake Lock + iOS standalone foreground AudioContext resume
  useEffect(() => {
    let active = true;

    const acquireWakeLock = async () => {
      if (!active || !isPlaying) return;
      const wl = (
        navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        }
      ).wakeLock;
      if (!wl) return;
      try {
        if (!wakeLockRef.current) {
          wakeLockRef.current = await wl.request('screen');
        }
      } catch {
        // Wake Lock unavailable or low-power mode active
      }
    };

    const releaseWakeLock = async () => {
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (lock) {
        try {
          await lock.release();
        } catch {
          // Ignore already released lock
        }
      }
    };

    if (isPlaying) {
      void acquireWakeLock();
    } else {
      void releaseWakeLock();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        engineRef.current?.unlockAudio(true);
        if (isPlaying) void acquireWakeLock();
      } else {
        void releaseWakeLock();
      }
    };

    const onPageShow = () => {
      engineRef.current?.unlockAudio(true);
      if (isPlaying) void acquireWakeLock();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      void releaseWakeLock();
    };
  }, [isPlaying]);

  const handleLoadUploadedFiles = useCallback(
    async (files: File[], mode: 'replace' | 'append' = 'replace') => {
      const engine = engineRef.current;
      if (!engine || files.length === 0) return;
      try {
        const snap = await engine.loadPlaylistFiles(files, mode, true);
        setAudioSourceUrl(snap.isCustom ? snap.currentName : snap.currentUrl);
        setPlaylistCount(snap.count);
        setPlaylistIndex(snap.index);
        setIsCustomPlaylist(snap.isCustom);
        if (mode === 'replace') {
          setLookOverride(null);
          setComposition('auto');
        }
        setIsPlaying(true);
      } catch {
        // Ignore unsupported file drops
      }
    },
    []
  );

  const openAudioUploadPicker = useCallback((mode: 'replace' | 'append' = 'replace') => {
    uploadModeRef.current = mode;
    fileInputRef.current?.click();
  }, []);

  // Invisible drag-and-drop anywhere on the stage (supports single or multi-file playlist replace)
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const dropped = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      if (dropped.length > 0) void handleLoadUploadedFiles(dropped, 'replace');
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleLoadUploadedFiles]);

  const handleTogglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.getIsPlaying()) {
      engine.pause();
      setIsPlaying(false);
    } else {
      try {
        await engine.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  }, []);

  const resolveBaseCursor = useCallback((): number => {
    if (compModeRef.current === 'auto') {
      const idx = SWIPE_COMPOSITIONS.indexOf(renderedCompRef.current);
      return idx >= 0 ? idx : 0;
    }
    return viewCursorRef.current;
  }, []);

  const applyManualCursor = useCallback((nextCursor: number) => {
    const resolved = resolveContinuumCursor(SWIPE_COMPOSITIONS, nextCursor);
    viewCursorRef.current = resolved.cursor;
    compModeRef.current = resolved.fromView;
    setViewCursor(resolved.cursor);
    setComposition(resolved.fromView);
  }, []);

  const handleStepComposition = useCallback(
    (deltaSteps: number) => {
      const base = resolveBaseCursor();
      const next = stepContinuumCursor(
        base,
        deltaSteps,
        SWIPE_COMPOSITIONS.length,
        MORPH_STEPS_PER_VIEW
      );
      applyManualCursor(next);
    },
    [applyManualCursor, resolveBaseCursor]
  );

  const handleScrubComposition = useCallback(
    (deltaViews: number) => {
      if (!Number.isFinite(deltaViews) || deltaViews === 0) return;
      const base = resolveBaseCursor();
      applyManualCursor(base + deltaViews);
    },
    [applyManualCursor, resolveBaseCursor]
  );

  const handleToggleAutoProgramme = useCallback(() => {
    if (compModeRef.current === 'auto') {
      const idx = SWIPE_COMPOSITIONS.indexOf(renderedCompRef.current);
      applyManualCursor(idx >= 0 ? idx : 0);
    } else {
      compModeRef.current = 'auto';
      setComposition('auto');
    }
  }, [applyManualCursor]);

  const handleCycleLook = useCallback(() => {
    setLookOverride('void');
    setRenderedLook('void');
  }, []);

  const handleCycleComposition = useCallback(() => {
    const idx = COMPOSITION_MODES.findIndex((m) => m.id === composition);
    const next = COMPOSITION_MODES[(idx + 1) % COMPOSITION_MODES.length].id;
    setComposition(next);
    if (next !== 'auto') {
      const sIdx = SWIPE_COMPOSITIONS.indexOf(next);
      if (sIdx >= 0) {
        viewCursorRef.current = sIdx;
        setViewCursor(sIdx);
      }
    }
  }, [composition]);

  const handleCycleCollection = useCallback((delta: 1 | -1 = 1) => {
    setActiveCollection((prev) => {
      const idx = ARCHIVE_COLLECTIONS.findIndex((c) => c.id === prev);
      const baseIdx = idx >= 0 ? idx : 0;
      const nextIdx =
        (baseIdx + delta + ARCHIVE_COLLECTIONS.length) % ARCHIVE_COLLECTIONS.length;
      return ARCHIVE_COLLECTIONS[nextIdx].id;
    });
  }, []);

  const handleToggleRecord = useCallback(async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const canvas = canvasElRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine || typeof MediaRecorder === 'undefined') return;

    try {
      if (!engine.getIsPlaying()) {
        await engine.play();
        setIsPlaying(true);
      }
      const videoStream = canvas.captureStream(30);
      const audioStream = engine.getMediaStream();
      const tracks = [
        ...videoStream.getVideoTracks(),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ];
      const combined = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 6_000_000 })
        : new MediaRecorder(combined);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `glyf-${activeTrack.id}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      };
      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  }, [activeTrack.id, isRecording]);

  const pan3HStateRef = useRef({ lineagePan, reactivityScale, stereoWidth });
  pan3HStateRef.current = { lineagePan, reactivityScale, stereoWidth };
  const pan3VStateRef = useRef({ carvingScale, sonicTilt, masterVolume });
  pan3VStateRef.current = { carvingScale, sonicTilt, masterVolume };

  const applyThreeFingerHorizontalDelta = useCallback((deltaNormX: number) => {
    const next = adjustThreeFingerHorizontal(pan3HStateRef.current, deltaNormX);
    pan3HStateRef.current = next;
    setLineagePan(next.lineagePan);
    setReactivityScale(next.reactivityScale);
    setStereoWidth(next.stereoWidth);
  }, []);

  const applyThreeFingerVerticalDelta = useCallback((deltaNormY: number) => {
    const next = adjustThreeFingerVertical(pan3VStateRef.current, deltaNormY);
    pan3VStateRef.current = next;
    setCarvingScale(next.carvingScale);
    setSonicTilt(next.sonicTilt);
    setMasterVolume(next.masterVolume);
    engineRef.current?.setVolume(next.masterVolume);
  }, []);

  const handleStageThreeFingerPan = useCallback(
    (deltaNormX: number, deltaNormY: number) => {
      if (deltaNormX !== 0) {
        setLastGesture('pan3-horizontal');
        applyThreeFingerHorizontalDelta(deltaNormX);
      }
      if (deltaNormY !== 0) {
        setLastGesture('pan3-vertical');
        applyThreeFingerVerticalDelta(deltaNormY);
      }
    },
    [applyThreeFingerHorizontalDelta, applyThreeFingerVerticalDelta]
  );

  // Execute zero-UI iPhone / iOS gestures (including 2-finger & 3-finger vertical/horizontal pan)
  const handleIosGestureAction = useCallback(
    (action: IosGestureAction) => {
      setLastGesture(action.type);
      switch (action.type) {
        case 'upload-playlist':
          openAudioUploadPicker('replace');
          break;
        case 'toggle-play':
          void handleTogglePlay();
          break;
        case 'seek-delta':
          if (engineRef.current) {
            const target = engineRef.current.getCurrentTime() + action.deltaSec;
            engineRef.current.seek(target);
          }
          break;
        case 'pan2-horizontal':
          engineRef.current?.scratch(action.deltaNormX);
          break;
        case 'pan2-horizontal-end':
          engineRef.current?.endScratch();
          break;
        case 'pan2-vertical':
          setSoundSeparation(s=>adjustSoundSeparation(s,action.deltaNormY));
          break;
        case 'pan3-horizontal':
          // 3-finger horizontal pan -> continuous archive carving lineage morph + M/S stereo width + reactivity
          applyThreeFingerHorizontalDelta(action.deltaNormX);
          break;
        case 'pan3-vertical':
          // 3-finger vertical pan -> continuous carving calibre/relief + harmonic warmth tilt + master volume
          applyThreeFingerVerticalDelta(action.deltaNormY);
          break;
        case 'toggle-auto-scene':
          // 3-finger tap toggles ON/OFF for Auto-Composite / Programme
          handleToggleAutoProgramme();
          break;
        case 'next-track':
          void engineRef.current?.nextTrack().catch(() => {});
          break;
        case 'prev-track':
          void engineRef.current?.prevTrack().catch(() => {});
          break;
        case 'next-composition':
          handleStepComposition(1);
          break;
        case 'prev-composition':
          handleStepComposition(-1);
          break;
        case 'scrub-composition':
          handleScrubComposition(action.deltaViews);
          break;
        case 'reseed-glyphs':
          setGestureSeedBump((n) => n + 1);
          setSoundSeparation(DEFAULT_SOUND_SEPARATION);
          setReactivityScale(1.15);
          setLineagePan(0);
          setCarvingScale(1);
          setStereoWidth(100);
          setSonicTilt(0);
          break;
        case 'toggle-record':
          void handleToggleRecord();
          break;
      }
    },
    [
      applyThreeFingerHorizontalDelta,
      applyThreeFingerVerticalDelta,
      handleScrubComposition,
      handleStepComposition,
      handleToggleAutoProgramme,
      handleTogglePlay,
      handleToggleRecord,
      openAudioUploadPicker,
    ]
  );

  const gestureActionRef = useRef(handleIosGestureAction);
  gestureActionRef.current = handleIosGestureAction;

  const gestureCtrlRef = useRef<IosStageGestureController | null>(null);
  if (!gestureCtrlRef.current) {
    gestureCtrlRef.current = new IosStageGestureController({
      onAction: (action) => gestureActionRef.current(action),
      onAudioUnlock: () => engineRef.current?.unlockAudio(),
      getRect: () => {
        const el = canvasElRef.current;
        if (el) return el.getBoundingClientRect();
        return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      },
    });
  }

  useEffect(() => {
    return () => gestureCtrlRef.current?.dispose();
  }, []);

  const handleStageTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    gestureCtrlRef.current?.handleTouchStart(extractTouchPoints(e.touches));
  }, []);

  const handleStageTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    gestureCtrlRef.current?.handleTouchMove(extractTouchPoints(e.touches));
  }, []);

  const handleStageTouchEnd = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    gestureCtrlRef.current?.handleTouchEnd(e.touches.length);
  }, []);

  const handleStageTouchCancel = useCallback(() => {
    gestureCtrlRef.current?.handleTouchEnd(0);
  }, []);

  // Desktop click handler (guarded against synthetic post-touch click events on iOS Safari)
  const handleStageTap = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const ctrl = gestureCtrlRef.current;
      if (ctrl && performance.now() - ctrl.lastTouchEndMs < 480) {
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      if (isBottomCornerPoint(e.clientX, e.clientY, rect)) {
        openAudioUploadPicker('replace');
        return;
      }
      void handleTogglePlay();
    },
    [handleTogglePlay, openAudioUploadPicker]
  );

  // Native iOS Lock Screen, Control Center, Dynamic Island, and AirPods Media Session integration
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const syncPosition = () => {
      if (!engineRef.current || typeof ms.setPositionState !== 'function') return;
      const duration = engineRef.current.getDurationSec();
      const position = engineRef.current.getCurrentTime();
      if (Number.isFinite(duration) && duration > 0) {
        try {
          ms.setPositionState({
            duration,
            playbackRate: 1,
            position: clamp(position, 0, duration),
          });
        } catch {
          // Ignore transient metadata timing errors
        }
      }
    };

    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: activeTrack.title,
          artist: 'Auralis Suite',
          album: activeTrack.subtitle,
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
      ms.playbackState = isPlaying ? 'playing' : 'paused';
      syncPosition();

      ms.setActionHandler('play', () => {
        void engineRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
      });
      ms.setActionHandler('pause', () => {
        engineRef.current?.pause();
        setIsPlaying(false);
      });
      ms.setActionHandler('previoustrack', () => {
        void engineRef.current?.prevTrack().catch(() => {});
      });
      ms.setActionHandler('nexttrack', () => {
        void engineRef.current?.nextTrack().catch(() => {});
      });
      ms.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset ?? 15;
        if (engineRef.current) {
          engineRef.current.seek(engineRef.current.getCurrentTime() - offset);
          syncPosition();
        }
      });
      ms.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset ?? 15;
        if (engineRef.current) {
          engineRef.current.seek(engineRef.current.getCurrentTime() + offset);
          syncPosition();
        }
      });
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && engineRef.current) {
          engineRef.current.seek(details.seekTime);
          syncPosition();
        }
      });
    } catch {
      // Ignore unsupported MediaSession actions
    }

    const posTimer = isPlaying ? window.setInterval(syncPosition, 1000) : null;
    return () => {
      if (posTimer !== null) window.clearInterval(posTimer);
    };
  }, [activeTrack.subtitle, activeTrack.title, isPlaying]);

  // Invisible keyboard shortcuts (Space, Arrows/[/], N/P playlist, L, 0, V, R, F, O / Shift+O)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.key === '0') {
        setLookOverride(null);
        setComposition('auto');
        setActiveCollection('all');
        setSoundSeparation(DEFAULT_SOUND_SEPARATION);
        setReactivityScale(1.15);
        setLineagePan(0);
        setCarvingScale(1);
        setStereoWidth(100);
        setSonicTilt(0);
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleCycleCollection(e.shiftKey ? -1 : 1);
      } else if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        const v4Keys: ArchiveCollectionId[] = [
          'new_global',
          'entire_corpus_highlight',
          'animals',
          'ships',
          'humans',
          'symbols',
          'hands_feet',
          'cross_corpus_matches',
          'world',
        ];
        const picked = v4Keys[Number(e.key) - 1];
        if (picked) setActiveCollection(picked);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setLastGesture('toggle-auto-scene');
        handleToggleAutoProgramme();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleCycleLook();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        handleCycleComposition();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.altKey) {
          handleStageThreeFingerPan(0, 0.08);
        } else {
          handleStepComposition(e.shiftKey ? MORPH_STEPS_PER_VIEW : 1);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.altKey) {
          handleStageThreeFingerPan(0, -0.08);
        } else {
          handleStepComposition(e.shiftKey ? -MORPH_STEPS_PER_VIEW : -1);
        }
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        openAudioUploadPicker(e.shiftKey ? 'append' : 'replace');
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        void engineRef.current?.nextTrack().catch(() => {});
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        void engineRef.current?.prevTrack().catch(() => {});
      } else if (e.key === '[' || e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.altKey && e.key === 'ArrowLeft') {
          handleStageThreeFingerPan(-0.08, 0);
        } else if (e.shiftKey) {
          void engineRef.current?.prevTrack().catch(() => {});
        } else if (engineRef.current) {
          engineRef.current.seek(engineRef.current.getCurrentTime() - 10);
        }
      } else if (e.key === ']' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.altKey && e.key === 'ArrowRight') {
          handleStageThreeFingerPan(0.08, 0);
        } else if (e.shiftKey) {
          void engineRef.current?.nextTrack().catch(() => {});
        } else if (engineRef.current) {
          engineRef.current.seek(engineRef.current.getCurrentTime() + 10);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        void handleToggleRecord();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCycleCollection,
    handleCycleComposition,
    handleCycleLook,
    handleStageThreeFingerPan,
    handleStepComposition,
    handleToggleAutoProgramme,
    handleTogglePlay,
    handleToggleRecord,
    openAudioUploadPicker,
  ]);

  const readTelemetry = useCallback((timeSec: number) => {
    return engineRef.current!.readTelemetry(timeSec);
  }, []);

  const getPlaybackTime = useCallback(() => {
    return engineRef.current ? engineRef.current.getCurrentTime() : 0;
  }, []);

  const getDurationSec = useCallback(() => {
    return engineRef.current ? engineRef.current.getDurationSec() : activeTrack.durationSec;
  }, [activeTrack.durationSec]);

  const handleCanvasReady = useCallback((el: HTMLCanvasElement | null) => {
    canvasElRef.current = el;
  }, []);

  return (
    <main
      ref={stageRef}
      className="ios-touch-stage relative h-dvh w-full overflow-hidden bg-black select-none"
      data-playback-state={isPlaying ? 'playing' : 'paused'}
      data-active-track={activeTrack.id}
      data-audio-source={audioSourceUrl}
      data-playlist-count={playlistCount}
      data-playlist-index={playlistIndex}
      data-active-look={renderedLook}
      data-active-composition={renderedComp}
      data-active-collection={activeCollection}
      data-composition-mode={composition}
      data-auto-programme={composition === 'auto' ? 'on' : 'off'}
      data-morph-from={composition === 'auto' ? renderedComp : continuum.fromView}
      data-morph-to={composition === 'auto' ? renderedComp : continuum.toView}
      data-morph-blend={composition === 'auto' ? '0.000' : continuum.blend.toFixed(3)}
      data-sound-separation={soundSeparation.toFixed(2)}
      data-reactivity-scale={reactivityScale.toFixed(2)}
      data-master-volume={masterVolume.toFixed(2)}
      data-lineage-pan={lineagePan.toFixed(2)}
      data-carving-scale={carvingScale.toFixed(2)}
      data-stereo-width={String(Math.round(stereoWidth))}
      data-sonic-tilt={sonicTilt.toFixed(2)}
      data-last-gesture={lastGesture}
    >
      {/* Hidden multi-file audio picker (activated via invisible bottom-left/bottom-right taps, 'O', or drag-and-drop) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.opus,.ogg,.m4a,.aac,.flac"
        data-testid="audio-upload-input"
        hidden
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          if (picked.length > 0) {
            void handleLoadUploadedFiles(picked, uploadModeRef.current);
          }
          e.target.value = '';
        }}
      />

      {/* Pure 100% Full-Bleed Petroglyph Stage — Zero Visible UI Everywhere */}
      <PetroglyphCanvas
        track={activeTrack}
        trackSourceKey={isCustomPlaylist ? `custom:${playlistIndex}:${audioSourceUrl}` : activeTrack.id}
        scoredTrack={!isCustomPlaylist}
        lookOverride={lookOverride}
        composition={composition === 'auto' ? 'auto' : continuum.fromView}
        morphTargetComposition={composition === 'auto' ? undefined : continuum.toView}
        morphBlend={composition === 'auto' ? 0 : continuum.blend}
        activeCollection={activeCollection}
        params={sculptedMasteringParams}
        bypassed={false}
        isPlaying={isPlaying}
        isRecording={isRecording}
        soundSeparation={soundSeparation}
        reactivityScale={reactivityScale}
        lineagePan={lineagePan}
        carvingScale={carvingScale}
        gestureSeedBump={gestureSeedBump}
        readTelemetry={readTelemetry}
        getPlaybackTime={getPlaybackTime}
        getDurationSec={getDurationSec}
        onStageClick={handleStageTap}
        onStageWheelScrub={handleScrubComposition}
        onStageThreeFingerPan={handleStageThreeFingerPan}
        onStageTouchStart={handleStageTouchStart}
        onStageTouchMove={handleStageTouchMove}
        onStageTouchEnd={handleStageTouchEnd}
        onStageTouchCancel={handleStageTouchCancel}
        onCanvasReady={handleCanvasReady}
        onActiveLookChange={setRenderedLook}
        onActiveCompositionChange={setRenderedComp}
      />
    </main>
  );
}
