import React, { useEffect, useRef, useState } from 'react';
import type {
  LiveTelemetry,
  MasteringParams,
  PetroglyphComposition,
  PetroglyphLookId,
  PetroglyphSceneComposition,
  TrackDefinition,
  TrackSceneCue,
} from '../types/mastering';
import { PETROGLYPH_LOOKS, type PetroglyphLookSpec } from '../audio/tracks';
import {
  NN_WALK_FAMILIES,
  loadPetroglyphArchive,
  type ArchiveCollectionId,
  type BuiltGlyph,
  type PetroglyphArchive,
} from '../audio/petroglyphLib';
import { clamp } from '../audio/dspMath';
import { drawGlyph, getGlyphBounds, drawVjScene, isVjScene, uprightRotation, VJ_SCENES } from './vjScenes';
import { applyFrame, buildConfluenceView, FIXED_VIEWS, frameFit, inflate, isConfluenceView, spaceOut } from './confluenceViews';
import type { FrameFit } from './confluenceViews';
import {
  COLLECTION_BLIND_SCENES,
  CONFLUENCE_CUES,
  CONFLUENCE_TRACK_ID,
  confluenceComposition,
  directPlacements,
  getConfluenceCue,
  getConfluenceShot,
} from './confluenceScore';
import type { ArchivePlacement } from './archiveViewMorph';
import {
  getConfluenceAudioFrame,
  getConfluenceLiveEnvelope,
  getConfluencePulseState,
} from '../audio/confluenceAnalysis';
import { computeEtchedPlacementShade } from './stageEnhancements';
import {
  BeatMorphBridgeTracker,
  synthesizeMorphologicalView,
} from './morphologicalContinuum';
import {
  applyPolyphonicChalkResonance,
  sculptPlacementsWithThreeFingerControls,
} from './acousticResonance';
import {
  computeConfluenceHaloStrength,
  computeConfluenceObsidianMistAlpha,
} from './confluenceBeauty';
import { ArchiveSequence, cameraPlacement, separationFrame, separateArchivePlacement } from './archiveSequence';
import { drawFraktalScore, getFraktalCue } from './fraktalScore';
import { getKammerCue, kammerPlacements } from './kammerkonsertScore';
import {
  counterweightPlacements,
  getCounterweightCue,
  getCounterweightEvent,
} from './counterweightScore';
import { buildInspoSceneFrame, isInspoScene } from './inspoScenes';
import {
  buildIdeaSceneFrame,
  IDEA_DENSE_SCENES,
  IDEA_FULL_FRAME_SCENES,
  isIdeaScene,
} from './ideaScenes';
import { DEFAULT_SOUND_SEPARATION, LiveSoundVoices, measuredSoundVoices, measuredSoundStructure, measuredSoundFrames } from './soundEmbodiment';
import { AdaptiveAudioDirector } from '../audio/adaptiveAudio';
import { drawAdaptiveEnsembleScene, type AdaptiveDirectiveCompat } from './adaptiveEnsemble';
import { makeSoundBodies } from './soundBodies';
import {
  buildSpiralGalaxySlots,
  drawFractalSpiralGalaxy,
  drawRadialAudioRing,
  drawTunnelMandala,
} from './nordicArchetypes';
import {
  drawNnCeremonialTapestryScene,
  drawNnContactSheetScene,
  drawNnCrossCorpusScene,
  drawNnEchoTrailScene,
  drawNnGlobalAtlasScene,
  drawNnKaleidoscopeScene,
  drawNnMonolithScene,
  drawNnQuadFamiliesScene,
  drawNnSacredClustersScene,
  drawNnTotemPillarScene,
  drawNnTwinVortexScene,
  type NnWalkMotionState,
} from './nnWalkScenes';

const DENSE_BY_DESIGN = new Set<string>([
  'vj_mirror',
  'mirror',
  'kaleidoscope',
  'view_warp',
  'view_rings',
  ...IDEA_DENSE_SCENES,
]);
const IDLE_VIEWS = [
  'idea_solar_wall',
  'idea_ship_medallion',
  'idea_diagonal_wave',
  'idea_hub_triskelion',
  'idea_checker_quilt',
  'idea_shaman_story',
  'idea_nebula_plume',
  'idea_funnel_vortex',
  'idea_three_registers',
  'idea_heraldic_totem',
  'view_globe',
  'view_bloom',
] as const;

const SQUARE_STAGE =
  typeof window !== 'undefined' && /[?&](square|ratio=1(:|%3a)1)(&|$)/i.test(window.location.search);
const SQUARE_STAGE_STYLE: React.CSSProperties = {
  inset: 'auto',
  top: '50%',
  left: '50%',
  width: 'min(100vw, 100vh)',
  height: 'min(100vw, 100vh)',
  transform: 'translate(-50%, -50%)',
};

function detectSoftwareCanvasEnv(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent)) return true;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl = probe.getContext('webgl') || probe.getContext('experimental-webgl');
    if (!gl || !('getParameter' in gl)) return false;
    const glCtx = gl as WebGLRenderingContext;
    const dbg = glCtx.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      dbg ? glCtx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : glCtx.getParameter(glCtx.RENDERER)
    );
    glCtx.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|Software Rasterizer/i.test(renderer);
  } catch {
    return false;
  }
}

interface PetroglyphCanvasProps {
  track: TrackDefinition;
  scoredTrack?: boolean;
  lookOverride: PetroglyphLookId | null;
  composition: PetroglyphComposition;
  morphTargetComposition?: PetroglyphSceneComposition;
  morphBlend?: number;
  activeCollection?: ArchiveCollectionId;
  params: MasteringParams;
  bypassed: boolean;
  isPlaying: boolean;
  isRecording: boolean;
  soundSeparation?: number;
  reactivityScale?: number;
  lineagePan?: number;
  carvingScale?: number;
  gestureSeedBump?: number;
  readTelemetry: (timeSec: number) => LiveTelemetry;
  getPlaybackTime: () => number;
  getDurationSec: () => number;
  onStageClick: (e: React.MouseEvent<HTMLCanvasElement>) => void;
  onStageWheelScrub?: (deltaViews: number) => void;
  onStageThreeFingerPan?: (deltaNormX: number, deltaNormY: number) => void;
  onStageTouchStart?: (e: React.TouchEvent<HTMLCanvasElement>) => void;
  onStageTouchMove?: (e: React.TouchEvent<HTMLCanvasElement>) => void;
  onStageTouchEnd?: (e: React.TouchEvent<HTMLCanvasElement>) => void;
  onStageTouchCancel?: (e: React.TouchEvent<HTMLCanvasElement>) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onActiveLookChange?: (look: PetroglyphLookId) => void;
  onActiveCompositionChange?: (comp: PetroglyphSceneComposition) => void;
}

interface MineralStrand {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  angle: number;
  curve: number;
  kind: 'hair' | 'shard' | 'dots';
  phase: number;
  weight: number;
}

interface GhostSlot {
  glyphOffset: number;
  xFrac: number;
  yFrac: number;
  scaleFrac: number;
  rot: number;
  driftPhase: number;
  driftSpeed: number;
  isDarkShadow: boolean;
  alpha: number;
}

interface ConstellationSlot {
  glyphOffset: number;
  xFrac: number;
  yFrac: number;
  scaleFrac: number;
  rot: number;
  isPrimary: boolean;
  isSageEcho: boolean;
  alpha: number;
}

interface MuralSlot {
  glyphOffset: number;
  xFrac: number;
  yFrac: number;
  scaleFrac: number;
  rot: number;
  layer: 'bg' | 'mid' | 'hero';
}

interface RiverSlot {
  along: number; // -0.75..0.75 along diagonal axis
  across: number; // -0.38..0.38 perpendicular to diagonal axis
  scaleFrac: number;
  rot: number;
  glyphOffset: number;
  speedMult: number;
  bright: boolean;
}

interface KaleidoSlot {
  xDist: number; // 0.08..0.46 distance from vertical center axis
  yFrac: number; // 0.08..0.92
  scaleFrac: number;
  rot: number;
  glyphOffset: number;
  bright: boolean;
}

interface GraphNode {
  x: number;
  y: number;
  scale: number;
  rot: number;
  zone: 0 | 1 | 2;
  glyphSeed: number;
  edges: number[];
}

interface SentinelCrowdSlot {
  x: number;
  y: number;
  scale: number;
  rot: number;
  offset: number;
}

interface SwarmSlot {
  x: number;
  y: number;
  scale: number;
  rot: number;
  offset: number;
  tier: 'dim' | 'mid' | 'focal';
}

/**
 * Normalized 14-chapter Obsidian-Chalk choreography mapped across 0%..100% of each track.
 * Pure pitch-black ground, crisp chalk-white focal carvings, matte stone-grey companions,
 * zero hazy grey bloom.
 */
const SUITE_TIMELINE: Array<{ atFrac: number; cue: TrackSceneCue }> = VJ_SCENES.map(({ id }, i) => ({
  atFrac: i / VJ_SCENES.length,
  cue: { look: 'void', composition: id },
}));

function getSuiteCueAtProgress(progressFrac: number): TrackSceneCue {
  const frac = ((progressFrac % 1) + 1) % 1;
  let active = SUITE_TIMELINE[0].cue;
  for (let i = 0; i < SUITE_TIMELINE.length; i++) {
    if (frac >= SUITE_TIMELINE[i].atFrac) active = SUITE_TIMELINE[i].cue;
    else break;
  }
  return active;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createGrainCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(256, 256);
  const d = img.data;
  const rnd = seededRand(841923);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.floor(rnd() * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 28;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function buildMineralStrands(count: number): MineralStrand[] {
  const rnd = seededRand(49102);
  const items: MineralStrand[] = [];
  for (let i = 0; i < count; i++) {
    const roll = rnd();
    const kind: MineralStrand['kind'] = roll < 0.48 ? 'hair' : roll < 0.86 ? 'shard' : 'dots';
    items.push({
      x: rnd(),
      y: rnd(),
      vx: (rnd() - 0.5) * 0.008,
      vy: (rnd() - 0.5) * 0.006,
      len: kind === 'hair' ? 24 + rnd() * 88 : kind === 'shard' ? 12 + rnd() * 42 : 16 + rnd() * 30,
      angle: rnd() * Math.PI * 2,
      curve: (rnd() - 0.5) * 0.9,
      kind,
      phase: rnd() * Math.PI * 2,
      weight: 0.55 + rnd() * 0.72,
    });
  }
  return items;
}

function buildGhostChorusSlots(): GhostSlot[] {
  const rnd = seededRand(71209);
  const slots: GhostSlot[] = [
    { glyphOffset: 3, xFrac: -0.25, yFrac: -0.18, scaleFrac: 0.44, rot: -0.06, driftPhase: 0.4, driftSpeed: 0.35, isDarkShadow: false, alpha: 0.48 },
    { glyphOffset: 7, xFrac: 0.27, yFrac: -0.16, scaleFrac: 0.42, rot: 0.08, driftPhase: 1.7, driftSpeed: 0.28, isDarkShadow: false, alpha: 0.46 },
    { glyphOffset: 12, xFrac: -0.34, yFrac: 0.14, scaleFrac: 0.38, rot: 0.05, driftPhase: 2.9, driftSpeed: 0.31, isDarkShadow: true, alpha: 0.36 },
    { glyphOffset: 17, xFrac: 0.32, yFrac: 0.18, scaleFrac: 0.4, rot: -0.09, driftPhase: 4.1, driftSpeed: 0.26, isDarkShadow: true, alpha: 0.34 },
    { glyphOffset: 24, xFrac: -0.15, yFrac: -0.31, scaleFrac: 0.28, rot: 0.11, driftPhase: 5.0, driftSpeed: 0.42, isDarkShadow: false, alpha: 0.32 },
    { glyphOffset: 31, xFrac: 0.17, yFrac: 0.3, scaleFrac: 0.3, rot: -0.04, driftPhase: 1.1, driftSpeed: 0.38, isDarkShadow: false, alpha: 0.3 },
    { glyphOffset: 43, xFrac: -0.4, yFrac: -0.02, scaleFrac: 0.31, rot: -0.12, driftPhase: 3.4, driftSpeed: 0.22, isDarkShadow: false, alpha: 0.28 },
    { glyphOffset: 56, xFrac: 0.41, yFrac: -0.04, scaleFrac: 0.29, rot: 0.14, driftPhase: 2.1, driftSpeed: 0.25, isDarkShadow: false, alpha: 0.27 },
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.24;
    const rad = 0.24 + (i % 3) * 0.1;
    slots.push({
      glyphOffset: 68 + i * 17,
      xFrac: Math.cos(a) * rad * 1.05,
      yFrac: Math.sin(a) * rad * 1.15,
      scaleFrac: 0.14 + rnd() * 0.13,
      rot: (rnd() - 0.5) * 0.28,
      driftPhase: rnd() * Math.PI * 2,
      driftSpeed: 0.18 + rnd() * 0.28,
      isDarkShadow: i % 2 === 0,
      alpha: i % 2 === 0 ? 0.46 : 0.36,
    });
  }
  return slots;
}

/**
 * Connects each node to its k nearest spatial neighbours (plus minimum spanning links)
 * to create authentic nearest-neighbour petroglyph constellation graphs.
 */
function wireNearestNeighbourEdges(nodes: GraphNode[], kPerNode = 2): GraphNode[] {
  for (let i = 0; i < nodes.length; i++) {
    const dists: Array<{ j: number; d: number }> = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const zonePenalty = nodes[i].zone === nodes[j].zone ? 1 : 1.75;
      dists.push({ j, d: Math.hypot(dx, dy) * zonePenalty });
    }
    dists.sort((a, b) => a.d - b.d);
    const chosen: number[] = [];
    for (let c = 0; c < Math.min(kPerNode, dists.length); c++) {
      if (dists[c].d < 0.28) chosen.push(dists[c].j);
    }
    if (chosen.length === 0 && dists.length > 0) chosen.push(dists[0].j);
    nodes[i].edges = chosen;
  }
  return nodes;
}

function buildEmberGraphNodes(): GraphNode[] {
  const rnd = seededRand(680109);
  const nodes: GraphNode[] = [];
  // 3 organic constellation lobes sweeping vertically across the crimson hearth (IMG_6801)
  const anchors: Array<{ cx: number; cy: number; rx: number; ry: number; count: number; zone: 0 | 1 | 2 }> = [
    { cx: 0.46, cy: 0.21, rx: 0.22, ry: 0.11, count: 9, zone: 0 },
    { cx: 0.58, cy: 0.5, rx: 0.28, ry: 0.15, count: 10, zone: 1 },
    { cx: 0.44, cy: 0.78, rx: 0.27, ry: 0.12, count: 9, zone: 2 },
  ];
  let idx = 0;
  for (const a of anchors) {
    for (let i = 0; i < a.count; i++) {
      const ang = (i / a.count) * Math.PI * 2 + rnd() * 0.55;
      const rad = 0.22 + rnd() * 0.78;
      nodes.push({
        x: clamp(a.cx + Math.cos(ang) * a.rx * rad, 0.1, 0.9),
        y: clamp(a.cy + Math.sin(ang) * a.ry * rad, 0.08, 0.92),
        scale: 0.068 + rnd() * 0.052,
        rot: (rnd() - 0.5) * 0.35,
        zone: a.zone,
        glyphSeed: idx++ * 19 + Math.floor(rnd() * 13),
        edges: [],
      });
    }
  }
  return wireNearestNeighbourEdges(nodes, 2);
}

function buildCosmosGraphNodes(): GraphNode[] {
  const rnd = seededRand(680217);
  const nodes: GraphNode[] = [];
  // 3 vertically stratified morphological zones: top magenta rings, mid emerald figures, bottom ice-blue vessels (IMG_6802)
  const zones: Array<{ yMin: number; yMax: number; count: number; zone: 0 | 1 | 2 }> = [
    { yMin: 0.08, yMax: 0.31, count: 18, zone: 0 },
    { yMin: 0.36, yMax: 0.63, count: 20, zone: 1 },
    { yMin: 0.68, yMax: 0.92, count: 20, zone: 2 },
  ];
  let idx = 0;
  for (const z of zones) {
    for (let i = 0; i < z.count; i++) {
      const spread = z.zone === 0 ? 0.32 : z.zone === 1 ? 0.38 : 0.42;
      const x = clamp(0.5 + ((rnd() + rnd()) / 2 - 0.5) * 2 * spread, 0.09, 0.91);
      const y = z.yMin + (i / Math.max(1, z.count - 1)) * (z.yMax - z.yMin) + (rnd() - 0.5) * 0.04;
      nodes.push({
        x,
        y: clamp(y, 0.07, 0.93),
        scale: 0.052 + rnd() * 0.036,
        rot: (rnd() - 0.5) * 0.3,
        zone: z.zone,
        glyphSeed: idx++,
        edges: [],
      });
    }
  }
  return wireNearestNeighbourEdges(nodes, 3);
}

function buildMonolithTreeNodes(): GraphNode[] {
  const rnd = seededRand(680541);
  const nodes: GraphNode[] = [];
  // Branching archive tree blooming inside the open right/center negative space of the monolith (IMG_6805)
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const spineX = 0.56 + Math.sin(t * Math.PI * 1.4) * 0.14;
    const x = clamp(spineX + (rnd() - 0.45) * 0.34, 0.36, 0.91);
    const y = clamp(0.12 + t * 0.78 + (rnd() - 0.5) * 0.05, 0.09, 0.92);
    nodes.push({
      x,
      y,
      scale: 0.055 + rnd() * 0.045,
      rot: (rnd() - 0.5) * 0.25,
      zone: t < 0.33 ? 0 : t < 0.66 ? 1 : 2,
      glyphSeed: i * 23 + Math.floor(rnd() * 11),
      edges: [],
    });
  }
  return wireNearestNeighbourEdges(nodes, 2);
}

const SENTINEL_CROWD_SLOTS: SentinelCrowdSlot[] = [
  // Distant top-right vanishing procession
  { x: 0.93, y: 0.075, scale: 0.036, rot: 0.03, offset: 3 },
  { x: 0.88, y: 0.115, scale: 0.044, rot: -0.04, offset: 11 },
  { x: 0.83, y: 0.145, scale: 0.052, rot: 0.05, offset: 19 },
  { x: 0.78, y: 0.18, scale: 0.06, rot: -0.02, offset: 29 },
  { x: 0.72, y: 0.215, scale: 0.068, rot: 0.04, offset: 41 },
  // Mid-upper drifting figures & vessels
  { x: 0.44, y: 0.19, scale: 0.105, rot: 0.02, offset: 53 },
  { x: 0.89, y: 0.245, scale: 0.125, rot: -0.03, offset: 67 },
  { x: 0.61, y: 0.28, scale: 0.082, rot: 0.04, offset: 79 },
  { x: 0.18, y: 0.39, scale: 0.092, rot: 0.02, offset: 97 },
  { x: 0.51, y: 0.33, scale: 0.108, rot: -0.04, offset: 109 },
  { x: 0.82, y: 0.36, scale: 0.112, rot: 0.02, offset: 127 },
  // Center-right companion figures
  { x: 0.38, y: 0.40, scale: 0.102, rot: -0.05, offset: 139 },
  { x: 0.69, y: 0.415, scale: 0.118, rot: 0.04, offset: 151 },
  { x: 0.88, y: 0.46, scale: 0.088, rot: -0.05, offset: 163 },
  { x: 0.56, y: 0.495, scale: 0.112, rot: 0.03, offset: 179 },
  { x: 0.49, y: 0.65, scale: 0.105, rot: -0.04, offset: 193 },
  { x: 0.85, y: 0.71, scale: 0.12, rot: 0.02, offset: 211 },
  { x: 0.71, y: 0.60, scale: 0.095, rot: -0.03, offset: 229 },
];

function buildSwarmSlots(): SwarmSlot[] {
  const rnd = seededRand(743909);
  const slots: SwarmSlot[] = [];

  // 6 deliberate larger chalk-white focal anchors spaced cleanly through the upper-mid crown
  const focalAnchors: Array<{ x: number; y: number; scale: number; offset: number }> = [
    { x: 0.14, y: 0.10, scale: 0.115, offset: 5 },
    { x: 0.44, y: 0.23, scale: 0.125, offset: 23 },
    { x: 0.67, y: 0.22, scale: 0.108, offset: 47 },
    { x: 0.87, y: 0.14, scale: 0.118, offset: 71 },
    { x: 0.47, y: 0.40, scale: 0.106, offset: 97 },
    { x: 0.44, y: 0.33, scale: 0.095, offset: 131 },
  ];
  for (const fa of focalAnchors) {
    slots.push({
      x: fa.x,
      y: fa.y,
      scale: fa.scale,
      rot: (rnd() - 0.5) * 0.14,
      offset: fa.offset,
      tier: 'focal',
    });
  }

  // 145 tapered archival carvings: dense & wide across the top crown, narrowing cleanly downward with calm pitch-black void at bottom (Plate 7)
  for (let i = 0; i < 145; i++) {
    const t = Math.pow(rnd(), 1.78); // strongly top-heavy density!
    const y = 0.028 + t * 0.68;
    // Wide at the top (0.48 half-width), tapering smoothly inward as y descends
    const halfWidth = clamp(0.48 - Math.pow(Math.max(0, t - 0.1), 1.2) * 0.44, 0.09, 0.48);
    const x = clamp(0.5 + (rnd() * 2 - 1) * halfWidth, 0.035, 0.965);

    let tooClose = false;
    for (const fa of focalAnchors) {
      if (Math.hypot(x - fa.x, y - fa.y) < 0.068) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const scale = (0.030 + rnd() * 0.038) * (1 - t * 0.14);
    slots.push({
      x,
      y,
      scale,
      rot: (rnd() - 0.5) * 0.22,
      offset: 149 + i * 13,
      tier: rnd() > 0.38 ? 'mid' : 'dim',
    });
  }

  return slots;
}

function buildRiverSlots(count: number): RiverSlot[] {
  const rnd = seededRand(3986687);
  const items: RiverSlot[] = [];
  for (let i = 0; i < count; i++) {
    const along = (i / count) * 1.48 - 0.74 + (rnd() - 0.5) * 0.08;
    // Gaussian-ish clustering along the diagonal spine
    const across = ((rnd() + rnd() + rnd()) / 3 - 0.5) * 0.68;
    const distFromSpine = Math.abs(across);
    items.push({
      along,
      across,
      scaleFrac: 0.085 + rnd() * 0.135,
      rot: (rnd() - 0.5) * 0.75 + (rnd() < 0.22 ? Math.PI : 0),
      glyphOffset: i * 11 + Math.floor(rnd() * 9),
      speedMult: 0.7 + rnd() * 0.65,
      bright: distFromSpine < 0.145 && rnd() > 0.22,
    });
  }
  return items;
}

function buildKaleidoSlots(count: number): KaleidoSlot[] {
  const rnd = seededRand(622703);
  const items: KaleidoSlot[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const yFrac = 0.08 + t * 0.84 + (rnd() - 0.5) * 0.05;
    // Arc outward around a dramatic dark central void near y = 0.5
    const centerProximity = 1 - Math.min(1, Math.abs(yFrac - 0.5) * 2.1);
    const minVoidPush = 0.11 + centerProximity * 0.11;
    const xDist = minVoidPush + rnd() * (0.37 - centerProximity * 0.06);
    items.push({
      xDist,
      yFrac,
      scaleFrac: 0.095 + rnd() * 0.14,
      rot: (rnd() - 0.5) * 0.65,
      glyphOffset: i * 13 + Math.floor(rnd() * 7),
      bright: xDist < minVoidPush + 0.16 || rnd() < 0.45,
    });
  }
  return items;
}

const NESTED_PERIMETER_SLOTS = [
  { x: 0.31, y: 0.08, s: 0.11, rot: -0.06, o: 9 },
  { x: 0.16, y: 0.13, s: 0.09, rot: 0.1, o: 17 },
  { x: 0.68, y: 0.07, s: 0.1, rot: 0.08, o: 29 },
  { x: 0.13, y: 0.39, s: 0.11, rot: -0.05, o: 41 },
  { x: 0.86, y: 0.39, s: 0.1, rot: 0.05, o: 53 },
  { x: 0.91, y: 0.47, s: 0.09, rot: 0, o: 67 },
  { x: 0.12, y: 0.54, s: 0.15, rot: -0.1, o: 79 },
  { x: 0.82, y: 0.55, s: 0.11, rot: 0.04, o: 91 },
  { x: 0.89, y: 0.66, s: 0.12, rot: -0.04, o: 103 },
  { x: 0.09, y: 0.71, s: 0.08, rot: 0.08, o: 117 },
  { x: 0.09, y: 0.81, s: 0.1, rot: 0, o: 131 },
  { x: 0.9, y: 0.79, s: 0.1, rot: 0.07, o: 149 },
  { x: 0.88, y: 0.92, s: 0.11, rot: -0.08, o: 163 },
];

const CONSTELLATION_SLOTS: ConstellationSlot[] = [
  { glyphOffset: 0, xFrac: 0.22, yFrac: 0.24, scaleFrac: 0.28, rot: -0.04, isPrimary: true, isSageEcho: false, alpha: 0.92 },
  { glyphOffset: 5, xFrac: 0.5, yFrac: 0.22, scaleFrac: 0.26, rot: 0.03, isPrimary: true, isSageEcho: false, alpha: 0.88 },
  { glyphOffset: 11, xFrac: 0.78, yFrac: 0.26, scaleFrac: 0.24, rot: -0.07, isPrimary: true, isSageEcho: false, alpha: 0.86 },
  { glyphOffset: 19, xFrac: 0.2, yFrac: 0.52, scaleFrac: 0.27, rot: 0.05, isPrimary: true, isSageEcho: false, alpha: 0.9 },
  { glyphOffset: 29, xFrac: 0.53, yFrac: 0.48, scaleFrac: 0.24, rot: -0.02, isPrimary: false, isSageEcho: true, alpha: 0.76 },
  { glyphOffset: 37, xFrac: 0.81, yFrac: 0.54, scaleFrac: 0.22, rot: 0.09, isPrimary: true, isSageEcho: false, alpha: 0.84 },
  { glyphOffset: 47, xFrac: 0.17, yFrac: 0.78, scaleFrac: 0.25, rot: -0.06, isPrimary: true, isSageEcho: false, alpha: 0.88 },
  { glyphOffset: 59, xFrac: 0.47, yFrac: 0.77, scaleFrac: 0.28, rot: 0.04, isPrimary: true, isSageEcho: false, alpha: 0.92 },
  { glyphOffset: 71, xFrac: 0.79, yFrac: 0.76, scaleFrac: 0.29, rot: -0.05, isPrimary: true, isSageEcho: false, alpha: 0.9 },
  { glyphOffset: 83, xFrac: 0.36, yFrac: 0.38, scaleFrac: 0.17, rot: 0.12, isPrimary: false, isSageEcho: true, alpha: 0.62 },
  { glyphOffset: 97, xFrac: 0.66, yFrac: 0.64, scaleFrac: 0.18, rot: -0.1, isPrimary: false, isSageEcho: true, alpha: 0.58 },
];

const PAPER_SATELLITES = [
  { glyphOffset: 13, xFrac: 0.2, yFrac: 0.26, scaleFrac: 0.16, rot: -0.05, alpha: 0.52 },
  { glyphOffset: 29, xFrac: 0.14, yFrac: 0.44, scaleFrac: 0.14, rot: 0.07, alpha: 0.45 },
  { glyphOffset: 47, xFrac: 0.73, yFrac: 0.32, scaleFrac: 0.15, rot: -0.04, alpha: 0.5 },
  { glyphOffset: 61, xFrac: 0.78, yFrac: 0.54, scaleFrac: 0.17, rot: 0.06, alpha: 0.52 },
  { glyphOffset: 89, xFrac: 0.68, yFrac: 0.74, scaleFrac: 0.14, rot: -0.08, alpha: 0.46 },
  { glyphOffset: 109, xFrac: 0.23, yFrac: 0.76, scaleFrac: 0.13, rot: 0.05, alpha: 0.42 },
];

const MURAL_SLOTS: MuralSlot[] = [
  { glyphOffset: 18, xFrac: 0.14, yFrac: 0.4, scaleFrac: 0.16, rot: -0.03, layer: 'bg' },
  { glyphOffset: 31, xFrac: 0.28, yFrac: 0.37, scaleFrac: 0.17, rot: 0.02, layer: 'bg' },
  { glyphOffset: 49, xFrac: 0.84, yFrac: 0.33, scaleFrac: 0.16, rot: -0.05, layer: 'bg' },
  { glyphOffset: 67, xFrac: 0.26, yFrac: 0.78, scaleFrac: 0.28, rot: 0.04, layer: 'bg' },
  { glyphOffset: 83, xFrac: 0.66, yFrac: 0.76, scaleFrac: 0.26, rot: -0.02, layer: 'bg' },
  { glyphOffset: 101, xFrac: 0.54, yFrac: 0.87, scaleFrac: 0.34, rot: 0.01, layer: 'bg' },
  { glyphOffset: 115, xFrac: 0.85, yFrac: 0.68, scaleFrac: 0.2, rot: -0.04, layer: 'bg' },
  { glyphOffset: 9, xFrac: 0.16, yFrac: 0.55, scaleFrac: 0.19, rot: 0.02, layer: 'mid' },
  { glyphOffset: 23, xFrac: 0.32, yFrac: 0.61, scaleFrac: 0.22, rot: -0.03, layer: 'mid' },
  { glyphOffset: 41, xFrac: 0.5, yFrac: 0.57, scaleFrac: 0.18, rot: 0.04, layer: 'mid' },
  { glyphOffset: 57, xFrac: 0.7, yFrac: 0.6, scaleFrac: 0.21, rot: -0.02, layer: 'mid' },
  { glyphOffset: 73, xFrac: 0.84, yFrac: 0.44, scaleFrac: 0.15, rot: 0.06, layer: 'mid' },
  { glyphOffset: 89, xFrac: 0.44, yFrac: 0.68, scaleFrac: 0.14, rot: -0.05, layer: 'mid' },
  { glyphOffset: 0, xFrac: 0.62, yFrac: 0.46, scaleFrac: 0.39, rot: -0.02, layer: 'hero' },
  { glyphOffset: 4, xFrac: 0.84, yFrac: 0.49, scaleFrac: 0.22, rot: 0.03, layer: 'hero' },
];

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

export const PetroglyphCanvas: React.FC<PetroglyphCanvasProps> = ({
  track,
  scoredTrack = false,
  lookOverride,
  composition,
  morphTargetComposition,
  morphBlend = 0,
  activeCollection = 'all',
  params,
  bypassed,
  isPlaying,
  isRecording,
  soundSeparation = DEFAULT_SOUND_SEPARATION,
  reactivityScale = 1.15,
  lineagePan = 0,
  carvingScale = 1,
  gestureSeedBump = 0,
  readTelemetry,
  getPlaybackTime,
  getDurationSec,
  onStageClick,
  onStageWheelScrub,
  onStageThreeFingerPan,
  onStageTouchStart,
  onStageTouchMove,
  onStageTouchEnd,
  onStageTouchCancel,
  onCanvasReady,
  onActiveLookChange,
  onActiveCompositionChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const archiveRef = useRef<PetroglyphArchive | null>(null);
  const [archiveCount, setArchiveCount] = useState<number>(0);
  const [v4Count, setV4Count] = useState<number>(0);
  const [renderedLook, setRenderedLook] = useState<PetroglyphLookId>(
    lookOverride ?? track.defaultLook
  );
  const [renderedComp, setRenderedComp] = useState<PetroglyphSceneComposition>(
    composition === 'auto' ? track.defaultComposition : composition
  );

  const propsRef = useRef({
    track,
    scoredTrack,
    lookOverride,
    composition,
    morphTargetComposition,
    morphBlend,
    activeCollection,
    params,
    bypassed,
    isPlaying,
    isRecording,
    soundSeparation,
    reactivityScale,
    lineagePan,
    carvingScale,
    readTelemetry,
    getPlaybackTime,
    getDurationSec,
    onStageWheelScrub,
    onStageThreeFingerPan,
    onActiveLookChange,
    onActiveCompositionChange,
  });
  propsRef.current = {
    track,
    scoredTrack,
    lookOverride,
    composition,
    morphTargetComposition,
    morphBlend,
    activeCollection,
    params,
    bypassed,
    isPlaying,
    isRecording,
    soundSeparation,
    reactivityScale,
    lineagePan,
    carvingScale,
    readTelemetry,
    getPlaybackTime,
    getDurationSec,
    onStageWheelScrub,
    onStageThreeFingerPan,
    onActiveLookChange,
    onActiveCompositionChange,
  };

  const userScaleRef = useRef<number>(1.0);
  const cutDensityRef = useRef<number>(1.0);

  const stateRef = useRef({
    glyphIndex: Math.floor(track.glyphRegionStart * 9998),
    companionIndex: Math.floor(track.glyphRegionStart * 9998) + 41,
    lastOnsetTime: -10,
    lastSnareCutTime: -10,
    lastIdleStepTime: 0,
    energyEma: 0.12,
    prevSub: 0,
    beatPulse: 0,
    kickSpin: 0,
    snareSnap: 0,
    melodyPhase: 0,
    hatFlicker: 0,
    /** Five independent strictly audio-gated NN-Walk morphological cursors */
    kickWalkF: 0,
    bassWalkF: 0,
    melodyWalkF: 0,
    snareWalkF: 0,
    hatWalkF: 0,
    grooveClock: 0,
    snareFlip: false,
    snareWalkDir: 1,
    xrayReveal: 0,
    familyIndex: 0,
    prevKickHit: 0,
    prevSnareHit: 0,
    snareStep: 0,
    lastBeatCount: 0,
    chapterFade: 0,
    smoothSoundSeparation: soundSeparation,
    smoothReactivity: reactivityScale ?? 1.15,
    smoothLineagePan: lineagePan ?? 0,
    smoothCarvingScale: carvingScale ?? 1,
    smoothStereoPan: 0,
    smoothStereoSpread: 0.22,
    smoothBassPitch: 0.35,
    lastBridgeTrackId: track.id,
    autoSceneOffset: 0,
    confluenceCueAt: -1,
    confluenceKicks: 0,
    kickCount: 0,
    dissolveAt: -10,
    dissolveDur: 0,
    idleComp: '',
    confluenceBlinkUntil: 0,
    frames: [] as Array<FrameFit & { comp: string; fw: number; fh: number }>,
    lastAutoCutTime: 0,
    strands: buildMineralStrands(92),
    ghostSlots: buildGhostChorusSlots(),
    riverSlots: buildRiverSlots(38),
    kaleidoSlots: buildKaleidoSlots(22),
    emberGraph: buildEmberGraphNodes(),
    cosmosGraph: buildCosmosGraphNodes(),
    monolithTree: buildMonolithTreeNodes(),
    swarmSlots: buildSwarmSlots(),
    spiralSlots: buildSpiralGalaxySlots(),
    lineageStep: 0,
    lastLook: lookOverride ?? track.defaultLook,
    lastComp: (composition === 'auto'
      ? track.defaultComposition
      : composition) as PetroglyphSceneComposition,
  });

  // React to invisible iOS 2-finger tap re-seed gesture (shifts NN-Walk family cleanly)
  useEffect(() => {
    if (gestureSeedBump <= 0) return;
    const st = stateRef.current;
    st.lineageStep = (st.lineageStep + 1) % 10;
    st.familyIndex = (st.familyIndex + 1) % NN_WALK_FAMILIES.length;
    st.kickWalkF += 24;
    st.melodyWalkF += 32;
    const archive = archiveRef.current;
    if (archive) {
      st.glyphIndex = archive.stepIndex(st.glyphIndex, 7, propsRef.current.track.complexityTarget);
    } else {
      st.glyphIndex = (st.glyphIndex + 37) % 9998;
    }
  }, [gestureSeedBump]);

  useEffect(() => {
    let active = true;
    loadPetroglyphArchive()
      .then((archive) => {
        if (!active) return;
        archiveRef.current = archive;
        // Start on a richly detailed carving (deer/boat/figurative morphology) instead of a simple dot/ring
        const seedIdx = Math.floor(propsRef.current.track.glyphRegionStart * archive.count);
        stateRef.current.glyphIndex = archive.stepIndex(seedIdx, 2, 0.74);
        setArchiveCount(archive.count);
        setV4Count(archive.hasV4Collections ? Math.max(0, archive.count - archive.baseCount) : 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    onCanvasReady?.(canvasRef.current);
    return () => onCanvasReady?.(null);
  }, [onCanvasReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Pinch-zoom (Ctrl+wheel on trackpads) is intentionally disabled; stage auto-fills viewport
      if (e.ctrlKey || e.metaKey) return;
      const scale = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? 320 : 1;
      const normDx = e.deltaX * scale;
      const normDy = e.deltaY * scale;
      if (e.altKey) {
        const dx = Math.abs(normDx) > 0.2 ? clamp(normDx / 620, -0.25, 0.25) : 0;
        const dy = Math.abs(normDy) > 0.2 ? clamp(-normDy / 620, -0.25, 0.25) : 0;
        if (dx !== 0 || dy !== 0) {
          propsRef.current.onStageThreeFingerPan?.(dx, dy);
        }
        return;
      }
      if (e.shiftKey) {
        cutDensityRef.current = clamp(
          cutDensityRef.current + (e.deltaY > 0 ? -0.15 : 0.15),
          0.5,
          2.5
        );
        return;
      }
      if (Math.abs(normDy) > 0.25) {
        propsRef.current.onStageWheelScrub?.(clamp(normDy / 640, -0.35, 0.35));
      }
    };

    // Non-passive multi-touch guard prevents iOS Safari's native 3-finger Undo/Copy/Paste HUD from hijacking 3-finger pans
    const onNativeTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    const onNativeTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 1) {
        e.preventDefault();
      }
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onNativeTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onNativeTouchStart);
      canvas.removeEventListener('touchmove', onNativeTouchMove);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const isAutomated = detectSoftwareCanvasEnv();
    const ctxOpts: CanvasRenderingContext2DSettings | undefined = isAutomated
      ? { willReadFrequently: true }
      : undefined;
    const ctx = canvas.getContext('2d', ctxOpts);
    if (!ctx) return;

    const haloNear = document.createElement('canvas');
    const haloFar = document.createElement('canvas');
    const halo = (strength: number) => {
      if (strength <= 0.01) return;
      const W = canvas.width;
      const H = canvas.height;
      const nw = Math.max(1, Math.round(W / 4));
      const nh = Math.max(1, Math.round(H / 4));
      const fw = Math.max(1, Math.round(W / 14));
      const fh = Math.max(1, Math.round(H / 14));
      if (haloNear.width !== nw || haloNear.height !== nh) {
        haloNear.width = nw;
        haloNear.height = nh;
      }
      if (haloFar.width !== fw || haloFar.height !== fh) {
        haloFar.width = fw;
        haloFar.height = fh;
      }
      const near = haloNear.getContext('2d', ctxOpts);
      const far = haloFar.getContext('2d', ctxOpts);
      if (!near || !far) return;
      const quality: ImageSmoothingQuality = isAutomated ? 'low' : 'medium';
      near.imageSmoothingQuality = quality;
      far.imageSmoothingQuality = quality;
      near.clearRect(0, 0, nw, nh);
      near.drawImage(canvas, 0, 0, nw, nh);
      far.clearRect(0, 0, fw, fh);
      far.drawImage(haloNear, 0, 0, fw, fh);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingQuality = quality;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = strength * 0.42;
      ctx.drawImage(haloNear, 0, 0, W, H);
      ctx.globalAlpha = strength * 0.56;
      ctx.drawImage(haloFar, 0, 0, W, H);
      ctx.restore();
    };

    const grainCanvas = createGrainCanvas();
    const grainPattern = ctx.createPattern(grainCanvas, 'repeat');

    let rafId = 0;
    let timerId = 0;
    const startMs = performance.now();
    let prevMs = startMs;
    const sequence=new ArchiveSequence();
    const liveVoices=new LiveSoundVoices();
    const adaptiveDirector=new AdaptiveAudioDirector();
    const autoBridgeTracker=new BeatMorphBridgeTracker<PetroglyphSceneComposition>();
    let lastAttrSyncMs=0;
    let captured:ArchivePlacement[]=[];
    let captureScale=1;
    const emit=(placement:ArchivePlacement)=>captured.push(placement);

    const drawDoubleEtchedGlyph = (
      glyph: BuiltGlyph,
      cx: number,
      cy: number,
      size: number,
      rot: number,
      alpha: number,
      look: PetroglyphLookSpec,
      opts: {
        glowBlur: number;
        doubleOffset: number;
        isGhost?: boolean;
        isDarkGhost?: boolean;
        isSage?: boolean;
        customInkRgb?: string;
        customGlowRgb?: string;
        solidFill?: boolean;
        hollowOutline?: boolean;
        cutoutHalo?: boolean;
        flipX?: boolean;
        flipY?: boolean;
        scaleY?: number;
        bypassed: boolean;
        airSparkle: number;
        timeSec: number;
        strokeBoost?: number;
      }
    ) => {
      if (alpha <= 0.01 || size <= 2) return;
      const bounds=getGlyphBounds(glyph);
      if(bounds){
        const matrix=ctx.getTransform();
        const flip=!!opts.flipX!==!!opts.flipY;
        const rotation=rot+(opts.flipY?Math.PI:0);
        const k=size/100;
        const bx=(bounds[0]-50)*k*(opts.flipX?-1:1),by=(bounds[1]-50)*k*(opts.flipY?-1:1);
        const px=cx+bx*Math.cos(rot)-by*Math.sin(rot),py=cy+bx*Math.sin(rot)+by*Math.cos(rot);
        const shade=computeEtchedPlacementShade(alpha, Boolean(opts.isGhost || opts.isDarkGhost));
        emit({
          key:captured.length,
          glyph,
          x:(matrix.a*px+matrix.c*py+matrix.e)/captureScale,
          y:(matrix.b*px+matrix.d*py+matrix.f)/captureScale,
          size:bounds[2]*k,
          rot:rotation+Math.atan2(matrix.b,matrix.a),
          flip,
          shade,
          ...(opts.hollowOutline ? { hollow: true, hollowWeight: opts.strokeBoost ?? 1 } : {}),
        });
      }
    };

    const drawLookCompositedGlyph = (
      glyph: BuiltGlyph,
      x: number,
      y: number,
      size: number,
      rotation: number,
      flip: boolean,
      look: PetroglyphLookSpec,
      shade = 255,
      freeRot = false
    ) => {
      const bounds = getGlyphBounds(glyph);
      if (!bounds) return;
      const k = size / bounds[2];
      const shadeAlpha = clamp(shade / 255, 0.08, 1);
      const rotAng = freeRot ? rotation : uprightRotation(rotation);

      if (look.isLightPaper) {
        // Debossed museum cotton-rag letterpress relief (crisp white top-left highlight + warm graphite under-shadow)
        ctx.save();
        ctx.translate(x - 0.85, y - 0.85);
        ctx.rotate(rotAng);
        ctx.scale(flip ? -k : k, k);
        ctx.translate(-bounds[0], -bounds[1]);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * shadeAlpha})`;
        ctx.fill(glyph.path, 'evenodd');
        ctx.restore();

        ctx.save();
        ctx.translate(x + 1.15, y + 1.15);
        ctx.rotate(rotAng);
        ctx.scale(flip ? -k : k, k);
        ctx.translate(-bounds[0], -bounds[1]);
        ctx.fillStyle = `rgba(${look.ghost}, ${0.34 * shadeAlpha})`;
        ctx.fill(glyph.path, 'evenodd');
        ctx.restore();
      } else if (shade > 140) {
        // Deep dark under-etch bevel using look.fleck so light ink remains razor-sharp across bright horizon bands
        const offsets: ReadonlyArray<[number, number, number]> = [
          [1.4, 1.4, 0.82],
          [-1.1, -1.1, 0.62],
          [1.1, -1.1, 0.56],
          [-1.1, 1.1, 0.56],
        ];
        for (const [ox, oy, oa] of offsets) {
          ctx.save();
          ctx.translate(x + ox, y + oy);
          ctx.rotate(rotAng);
          ctx.scale(flip ? -k : k, k);
          ctx.translate(-bounds[0], -bounds[1]);
          ctx.fillStyle = `rgba(${look.fleck}, ${oa * shadeAlpha})`;
          ctx.fill(glyph.path, 'evenodd');
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotAng);
      ctx.scale(flip ? -k : k, k);
      ctx.translate(-bounds[0], -bounds[1]);
      ctx.fillStyle = shade >= 254 ? `rgb(${look.ink})` : `rgba(${look.ink}, ${shadeAlpha})`;
      ctx.fill(glyph.path, 'evenodd');
      ctx.restore();
    };

    const drawHollowCompositedGlyph = (
      glyph: BuiltGlyph,
      x: number,
      y: number,
      size: number,
      rotation: number,
      flip: boolean,
      shade: number,
      hollowWeight: number,
      activeLookId: PetroglyphLookId,
      look: PetroglyphLookSpec,
      freeRot = false
    ) => {
      const bounds = getGlyphBounds(glyph);
      if (!bounds) return;
      const k = size / bounds[2];
      const shadeAlpha = clamp(shade / 255, 0.08, 1);
      const lineW = Math.max(1.0, (1.75 * hollowWeight) / Math.max(0.15, k));
      const rotAng = freeRot ? rotation : uprightRotation(rotation);

      if (activeLookId !== 'void' && !look.isLightPaper && shade > 160) {
        const offsets: ReadonlyArray<[number, number]> = [
          [1.2, 1.2],
          [-1.0, -1.0],
        ];
        for (const [ox, oy] of offsets) {
          ctx.save();
          ctx.translate(x + ox, y + oy);
          ctx.rotate(rotAng);
          ctx.scale(flip ? -k : k, k);
          ctx.translate(-bounds[0], -bounds[1]);
          ctx.strokeStyle = `rgba(${look.fleck}, ${0.72 * shadeAlpha})`;
          ctx.lineWidth = lineW;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke(glyph.path);
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotAng);
      ctx.scale(flip ? -k : k, k);
      ctx.translate(-bounds[0], -bounds[1]);
      ctx.strokeStyle =
        activeLookId === 'void'
          ? `rgb(${shade},${shade},${shade})`
          : `rgba(${look.ink}, ${shadeAlpha})`;
      ctx.lineWidth = lineW;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(glyph.path);
      ctx.restore();
    };

    const drawBackground = (
      w: number,
      h: number,
      look: PetroglyphLookSpec,
      activeComp: PetroglyphSceneComposition,
      timeSec: number,
      sub: number,
      grNorm: number,
      eqSubNorm: number,
      isBypassed: boolean
    ) => {
      if (look.id === 'void') {
        // Pure pitch-black obsidian void (zero cloudy grey wash)
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, w, h);
        return;
      }
      if (isInspoScene(activeComp)) {
        // Inspiration plates render on the active atmospheric look (never forced to paper/void overrides)
      }
      if (look.verticalStops) {
        // Nordic Fjord sky-to-midnight-water horizon (3E9CFA2A.png)
        const [top, mist, waterMid, abyss] = look.verticalStops;
        const horizonY = 0.34 + Math.sin(timeSec * 0.25) * 0.012;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, lerpRgb(top, top, 0));
        grad.addColorStop(horizonY * 0.72, lerpRgb(mist, mist, 0));
        grad.addColorStop(horizonY + 0.12, lerpRgb(waterMid, waterMid, 0));
        grad.addColorStop(0.75, lerpRgb(waterMid, abyss, 0.76));
        grad.addColorStop(1, lerpRgb(abyss, abyss, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      } else if (look.bands) {
        const [outer, mid, core] = look.bands;
        const driftSpeed = 0.22 + sub * 0.35 + eqSubNorm * 0.14;
        const horizonShift = Math.sin(timeSec * driftSpeed) * 0.032;
        const bandSpread = clamp(0.24 - grNorm * 0.035 + (isBypassed ? 0.03 : 0), 0.16, 0.3);
        const center = 0.52 + horizonShift;

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, lerpRgb(outer, outer, 0));
        grad.addColorStop(clamp(center - bandSpread * 1.48, 0.06, 0.45), lerpRgb(outer, mid, 0.8));
        grad.addColorStop(clamp(center - bandSpread * 0.62, 0.14, 0.48), lerpRgb(mid, core, 0.66));
        grad.addColorStop(clamp(center, 0.36, 0.66), lerpRgb(core, core, 0));
        grad.addColorStop(clamp(center + bandSpread * 0.62, 0.54, 0.88), lerpRgb(mid, core, 0.58));
        grad.addColorStop(clamp(center + bandSpread * 1.48, 0.58, 0.95), lerpRgb(outer, mid, 0.76));
        grad.addColorStop(1, lerpRgb(outer, outer, 0));

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const mistGrad = ctx.createRadialGradient(
          w * (0.5 + Math.cos(timeSec * 0.17) * 0.03),
          h * center,
          h * 0.03,
          w * 0.5,
          h * center,
          Math.min(w, h) * 0.48
        );
        mistGrad.addColorStop(
          0,
          look.voidMist ?? `rgba(${look.shard}, ${isBypassed ? 0.08 : 0.2 + sub * 0.09})`
        );
        mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mistGrad;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = look.bg ?? '#000000';
        ctx.fillRect(0, 0, w, h);

        if (look.voidMist && activeComp !== 'quad' && activeComp !== 'mirror' && activeComp !== 'river' && activeComp !== 'kaleidoscope') {
          const rMax = Math.min(w, h) * (0.46 + sub * 0.08);
          const mist = ctx.createRadialGradient(w * 0.5, h * 0.5, rMax * 0.04, w * 0.5, h * 0.5, rMax);
          mist.addColorStop(0, look.voidMist);
          mist.addColorStop(1, look.isLightPaper ? 'rgba(255, 253, 248, 0)' : 'rgba(0,0,0,0)');
          ctx.fillStyle = mist;
          ctx.fillRect(0, 0, w, h);
        }
      }

      if (grainPattern && look.tex > 0) {
        ctx.save();
        ctx.globalAlpha = look.tex * (isBypassed ? 0.55 : 1);
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    };

    const drawMineralStrands = (
      w: number,
      h: number,
      look: PetroglyphLookSpec,
      dt: number,
      timeSec: number,
      airEnergy: number,
      eqAirNorm: number,
      sub: number,
      isBypassed: boolean,
      swirlCenter?: boolean
    ) => {
      const strands = stateRef.current.strands;
      const activeRatio = clamp(0.55 + airEnergy * 0.45 + eqAirNorm * 0.25, 0.35, 1);
      const activeCount = Math.floor(strands.length * activeRatio);
      const speedMult = 1 + sub * 1.8;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < activeCount; i++) {
        const s = strands[i];
        s.x = (s.x + s.vx * dt * speedMult + 1) % 1;
        s.y = (s.y + s.vy * dt * speedMult + 1) % 1;

        const px = s.x * w;
        const py = s.y * h;
        const ang = swirlCenter
          ? Math.atan2(py - h * 0.5, px - w * 0.5) + Math.PI * 0.52
          : s.angle + Math.sin(timeSec * 0.7 + s.phase) * 0.14;
        const ex = px + Math.cos(ang) * s.len;
        const ey = py + Math.sin(ang) * s.len;
        const mx = (px + ex) * 0.5 - Math.sin(ang) * s.len * s.curve * 0.35;
        const my = (py + ey) * 0.5 + Math.cos(ang) * s.len * s.curve * 0.35;

        if (s.kind === 'hair') {
          ctx.strokeStyle = `rgba(${look.fleck}, ${look.isLightPaper ? 0.26 : 0.46})`;
          ctx.lineWidth = s.weight * 0.95;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();
        } else if (s.kind === 'shard') {
          const shimmer = 0.28 + 0.48 * (0.5 + 0.5 * Math.sin(timeSec * 2.3 + s.phase));
          const shardAlpha = shimmer * (isBypassed ? 0.55 : 0.92 + airEnergy * 0.35);
          ctx.strokeStyle = `rgba(${look.shard}, ${clamp(shardAlpha, 0.12, 0.86)})`;
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(mx, my);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${look.fleck}, ${look.isLightPaper ? 0.3 : 0.46})`;
          for (let d = 0; d < 4; d++) {
            const t = d / 3;
            const dx = px + (ex - px) * t;
            const dy = py + (ey - py) * t;
            ctx.beginPath();
            ctx.arc(dx, dy, 0.9 + (d % 2) * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    };

    const draw = (nowMs: number) => {
      const dt = Math.min(0.08, Math.max(0.004, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      const timeSec = Math.max(0, (nowMs - startMs) / 1000);

      const {
        track: activeTrack,
        scoredTrack: useScore,
        lookOverride: manualLook,
        composition: compMode,
        morphTargetComposition: morphTargetProp,
        morphBlend: morphBlendProp,
        activeCollection: chosenCollection,
        params: mParams,
        bypassed: isBypassed,
        isPlaying: playing,
        isRecording: recording,
        soundSeparation: separationProp,
        reactivityScale: reactProp,
        lineagePan: lineagePanProp,
        carvingScale: carvingScaleProp,
        readTelemetry: sampleTel,
        getPlaybackTime: getTrackTime,
        getDurationSec: getTrackDuration,
        onActiveLookChange: notifyLook,
        onActiveCompositionChange: notifyComp,
      } = propsRef.current;

      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const dpr = isAutomated ? 1 : Math.min(window.devicePixelRatio || 1, 2.5);
      const pw = Math.floor(w * dpr);
      const ph = Math.floor(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }

      const tel = sampleTel(timeSec);
      const r = tel.rhythm;
      const st = stateRef.current;

      // Silky ProMotion-style spring damping for 2-finger separation, 3-finger sculpting, and binaural stereo parallax
      const smoothAlpha = 1 - Math.exp(-dt * 16);
      st.smoothSoundSeparation += ((separationProp??DEFAULT_SOUND_SEPARATION)-st.smoothSoundSeparation)*smoothAlpha;
      st.smoothReactivity += (clamp(reactProp ?? 1.15, 0.45, 2.4) - st.smoothReactivity) * smoothAlpha;
      st.smoothLineagePan += (clamp(lineagePanProp ?? 0, -16, 16) - st.smoothLineagePan) * smoothAlpha;
      st.smoothCarvingScale += (clamp(carvingScaleProp ?? 1, 0.68, 1.38) - st.smoothCarvingScale) * smoothAlpha;
      st.smoothStereoPan += (r.stereoPan - st.smoothStereoPan) * (1 - Math.exp(-dt * 11));
      st.smoothStereoSpread += (r.stereoSpread - st.smoothStereoSpread) * (1 - Math.exp(-dt * 8));
      st.smoothBassPitch += (r.bassPitch - st.smoothBassPitch) * (1 - Math.exp(-dt * 10));

      const sub = tel.bandEnergies.sub;
      const low = tel.bandEnergies.low;
      const mid = tel.bandEnergies.mid;
      const air = tel.bandEnergies.air;
      const grNorm = clamp(Math.abs(tel.gainReductionDb) / 8, 0, 1);

      const eqSubNorm = isBypassed ? 0 : mParams.eqSubDb / 6;
      const eqAirNorm = isBypassed ? 0 : mParams.eqAirDb / 6;
      const tapeNorm = isBypassed ? 0 : mParams.tapeDrive / 100;
      const widthNorm = isBypassed ? 0.92 : clamp(mParams.stereoWidth / 100, 0.3, 1.85);

      const archive = archiveRef.current;

      const trackTime = getTrackTime();
      const counterweightAuto =
        useScore && compMode === 'auto' && activeTrack.id === 'mosseveien-counterweight';
      const fraktalAuto = useScore && compMode === 'auto' && activeTrack.id === 'sprakmaskina-fraktal';
      const kammerAuto=useScore&&compMode==='auto'&&activeTrack.id==='sprakmaskina-kammerkonsert';
      const confluenceTrackActive = Boolean(
        useScore && activeTrack.id === CONFLUENCE_TRACK_ID && (playing || trackTime > 0.2)
      );
      const confluenceLiveEnv = confluenceTrackActive ? getConfluenceLiveEnvelope(trackTime) : null;
      const confluenceCue =
        useScore && compMode === 'auto' && activeTrack.id === CONFLUENCE_TRACK_ID ? getConfluenceCue(trackTime) : null;
      const confluenceBlackout = !!confluenceCue?.blackout;
      const confluenceLive = Boolean(confluenceCue && confluenceTrackActive);
      const currentCollection =
        confluenceLive && confluenceCue && (chosenCollection ?? 'all') === 'all'
          ? confluenceCue.collection
          : chosenCollection;
      const adaptiveAuto=!counterweightAuto&&!fraktalAuto&&!kammerAuto&&!confluenceCue&&compMode==='auto';
      const confluenceShot = confluenceLive ? getConfluenceShot(trackTime) : null;
      const confluencePulse = confluenceTrackActive
        ? getConfluencePulseState(trackTime, confluenceCue?.at ?? 0)
        : null;
      const effectiveConfluenceKicks = confluencePulse
        ? Math.max(st.confluenceKicks, confluencePulse.cueKicks)
        : st.confluenceKicks;
      const react = st.smoothReactivity * (confluenceShot?.energy ?? 1);
      const confluenceSplit = confluenceShot && confluenceCue?.split ? confluenceCue.split : null;
      const stacked = h > w * 1.1;
      if (confluenceCue && st.confluenceCueAt !== confluenceCue.at) {
        st.confluenceCueAt = confluenceCue.at;
        st.confluenceKicks = 0;
      }
      const rawAdaptiveDirective = adaptiveDirector.step(r, dt, playing, react, activeTrack.id);
      const envScale = clamp(react / 1.15, 0.45, 1.85);
      const liveStemSum =
        rawAdaptiveDirective.stems.kick +
        rawAdaptiveDirective.stems.voice +
        rawAdaptiveDirective.stems.perc +
        rawAdaptiveDirective.stems.harmony;
      const adaptiveDirective = confluenceLiveEnv
        ? {
            ...rawAdaptiveDirective,
            bpm: 117.4,
            tempoConfidence: Math.max(
              rawAdaptiveDirective.tempoConfidence,
              confluenceLiveEnv.activity > 0.06 ? 0.94 : 0.18
            ),
            regime:
              liveStemSum < 0.22 ? confluenceLiveEnv.regime : rawAdaptiveDirective.regime,
            dominantStem:
              rawAdaptiveDirective.dominantStem === 'stillness'
                ? confluenceLiveEnv.dominantStem
                : rawAdaptiveDirective.dominantStem,
            stems: {
              kick: clamp(Math.max(rawAdaptiveDirective.stems.kick, confluenceLiveEnv.stems.kick * envScale), 0, 1),
              bass: clamp(Math.max(rawAdaptiveDirective.stems.bass, confluenceLiveEnv.stems.bass * envScale), 0, 1),
              harmony: clamp(Math.max(rawAdaptiveDirective.stems.harmony, confluenceLiveEnv.stems.harmony * envScale), 0, 1),
              voice: clamp(Math.max(rawAdaptiveDirective.stems.voice, confluenceLiveEnv.stems.voice * envScale), 0, 1),
              perc: clamp(Math.max(rawAdaptiveDirective.stems.perc, confluenceLiveEnv.stems.perc * envScale), 0, 1),
              air: clamp(Math.max(rawAdaptiveDirective.stems.air, confluenceLiveEnv.stems.air * envScale), 0, 1),
              ambient: clamp(Math.max(rawAdaptiveDirective.stems.ambient, confluenceLiveEnv.stems.ambient), 0, 1),
            },
            ranges: {
              subBass: clamp(Math.max(rawAdaptiveDirective.ranges?.subBass ?? 0, confluenceLiveEnv.ranges.subBass * envScale), 0, 1),
              pitchedBass: clamp(Math.max(rawAdaptiveDirective.ranges?.pitchedBass ?? 0, confluenceLiveEnv.ranges.pitchedBass * envScale), 0, 1),
              lowHarmony: clamp(Math.max(rawAdaptiveDirective.ranges?.lowHarmony ?? 0, confluenceLiveEnv.ranges.lowHarmony * envScale), 0, 1),
              highHarmony: clamp(Math.max(rawAdaptiveDirective.ranges?.highHarmony ?? 0, confluenceLiveEnv.ranges.highHarmony * envScale), 0, 1),
              soloVoice: clamp(Math.max(rawAdaptiveDirective.ranges?.soloVoice ?? 0, confluenceLiveEnv.ranges.soloVoice * envScale), 0, 1),
              highMelodic: clamp(Math.max(rawAdaptiveDirective.ranges?.highMelodic ?? 0, confluenceLiveEnv.ranges.highMelodic * envScale), 0, 1),
              woodPerc: clamp(Math.max(rawAdaptiveDirective.ranges?.woodPerc ?? 0, confluenceLiveEnv.ranges.woodPerc * envScale), 0, 1),
              crackPerc: clamp(Math.max(rawAdaptiveDirective.ranges?.crackPerc ?? 0, confluenceLiveEnv.ranges.crackPerc * envScale), 0, 1),
              airShimmer: clamp(Math.max(rawAdaptiveDirective.ranges?.airShimmer ?? 0, confluenceLiveEnv.ranges.airShimmer * envScale), 0, 1),
            },
            beatPhase:
              confluenceLiveEnv.activity > 0.04
                ? confluenceLiveEnv.beatPhase
                : rawAdaptiveDirective.beatPhase,
            halfBeatPhase:
              confluenceLiveEnv.activity > 0.04
                ? confluenceLiveEnv.halfBeatPhase
                : rawAdaptiveDirective.halfBeatPhase,
            tempoBeatPulse: clamp(
              Math.max(rawAdaptiveDirective.tempoBeatPulse, confluenceLiveEnv.pulseAttack * envScale),
              0,
              1
            ),
            stereoPan:
              Math.abs(confluenceLiveEnv.stereoBalance) > Math.abs(rawAdaptiveDirective.stereoPan)
                ? confluenceLiveEnv.stereoBalance
                : rawAdaptiveDirective.stereoPan,
            transientPan:
              Math.abs(confluenceLiveEnv.stereoBalance) > Math.abs(rawAdaptiveDirective.transientPan ?? 0)
                ? confluenceLiveEnv.stereoBalance
                : rawAdaptiveDirective.transientPan,
            antiphonySide:
              confluenceLiveEnv.antiphonySide !== 0
                ? confluenceLiveEnv.antiphonySide
                : rawAdaptiveDirective.antiphonySide,
            kickWalk: Math.max(rawAdaptiveDirective.kickWalk, confluenceLiveEnv.frame.steps[0]),
            bassWalk: Math.max(rawAdaptiveDirective.bassWalk, confluenceLiveEnv.frame.steps[1]),
            harmonyWalk: Math.max(rawAdaptiveDirective.harmonyWalk, confluenceLiveEnv.frame.steps[2]),
            voiceWalk: Math.max(rawAdaptiveDirective.voiceWalk, confluenceLiveEnv.frame.steps[3]),
            percWalk: Math.max(rawAdaptiveDirective.percWalk, confluenceLiveEnv.frame.steps[4]),
            highMelodicWalk: Math.max(rawAdaptiveDirective.highMelodicWalk ?? 0, confluenceLiveEnv.frame.steps[5]),
            airWalk: Math.max(rawAdaptiveDirective.airWalk, confluenceLiveEnv.frame.steps[6]),
            tempoClock: Math.max(rawAdaptiveDirective.tempoClock, confluenceLiveEnv.tempoClock),
            melodicFlow: Math.max(rawAdaptiveDirective.melodicFlow, confluenceLiveEnv.melodicFlow),
          }
        : rawAdaptiveDirective;

      const totalDur = Math.max(30, getTrackDuration() || activeTrack.durationSec);
      const progressFrac = trackTime / totalDur;
      const baseCue = getSuiteCueAtProgress(progressFrac);
      const baseSceneIdx = SUITE_TIMELINE.findIndex(
        (entry) => entry.cue.composition === baseCue.composition
      );
      const shiftedIdx =
        ((baseSceneIdx >= 0 ? baseSceneIdx : 0) + st.autoSceneOffset) % SUITE_TIMELINE.length;
      const sceneCue = SUITE_TIMELINE[shiftedIdx]?.cue ?? baseCue;

      const activeLookId: PetroglyphLookId =
        manualLook !== null
          ? manualLook
          : confluenceCue
          ? confluenceCue.look ?? 'void'
          : counterweightAuto || fraktalAuto || kammerAuto || adaptiveAuto
          ? 'void'
          : playing || trackTime > 0.2
          ? sceneCue.look
          : activeTrack.defaultLook;

      const desiredComp: PetroglyphSceneComposition =
        counterweightAuto
          ? 'adaptive_ensemble'
          : confluenceCue
          ? playing || trackTime > 0.2
            ? confluenceComposition(confluenceCue, effectiveConfluenceKicks)
            : IDLE_VIEWS[0]
          : kammerAuto
          ? getKammerCue(trackTime).composition
          : fraktalAuto
          ? (getFraktalCue(trackTime).composition as PetroglyphSceneComposition)
          : adaptiveAuto
          ? playing || trackTime > 0.2
            ? adaptiveDirective.autoComposition
            : activeTrack.defaultComposition
          : compMode === 'auto'
          ? playing || trackTime > 0.2
            ? sceneCue.composition
            : activeTrack.defaultComposition
          : compMode;

      if (st.lastBridgeTrackId !== activeTrack.id) {
        st.lastBridgeTrackId = activeTrack.id;
        autoBridgeTracker.reset(desiredComp);
      }

      // Resolve gradual intermediate morphological view state (manual continuum OR beat-quantized auto bridge across ALL tracks)
      let activeComp: PetroglyphSceneComposition = desiredComp;
      let effectiveMorphTarget: PetroglyphSceneComposition | null = null;
      let effectiveMorphBlend = 0;
      let effectiveMorphCollection: ArchiveCollectionId = currentCollection;
      if (compMode !== 'auto') {
        autoBridgeTracker.reset(desiredComp);
        if (
          morphTargetProp &&
          morphTargetProp !== activeComp &&
          (morphBlendProp ?? 0) > 0.001
        ) {
          effectiveMorphTarget = morphTargetProp;
          effectiveMorphBlend = clamp(morphBlendProp ?? 0, 0, 1);
        }
      } else if (
        confluenceCue &&
        confluenceLiveEnv &&
        !confluenceBlackout &&
        !confluenceSplit &&
        !confluenceCue.montage?.length
      ) {
        autoBridgeTracker.reset(desiredComp);
        let nextCue = null;
        for (let ci = 0; ci < CONFLUENCE_CUES.length; ci++) {
          if (CONFLUENCE_CUES[ci].at > confluenceCue.at) {
            nextCue = CONFLUENCE_CUES[ci];
            break;
          }
        }
        if (
          nextCue &&
          !nextCue.blackout &&
          !nextCue.split &&
          !nextCue.hit &&
          !nextCue.flash &&
          !nextCue.strobe &&
          !nextCue.montage?.length &&
          nextCue.composition !== activeComp
        ) {
          const cueStartPulses = getConfluenceAudioFrame(confluenceCue.at).pulses;
          const nextPulses = getConfluenceAudioFrame(nextCue.at).pulses;
          const remPulses = nextPulses - confluenceLiveEnv.frame.pulses;
          if (nextPulses - cueStartPulses >= 8 && remPulses >= 1 && remPulses <= 4) {
            effectiveMorphTarget = nextCue.composition;
            effectiveMorphBlend = (5 - remPulses) / 5;
            effectiveMorphCollection =
              (chosenCollection ?? 'all') === 'all' ? nextCue.collection : currentCollection;
          }
        }
      } else if (!counterweightAuto && !fraktalAuto && !kammerAuto) {
        const hardCut =
          !playing ||
          trackTime <= 0.2 ||
          confluenceBlackout ||
          Boolean(confluenceSplit) ||
          Boolean(confluenceCue?.montage?.length) ||
          Boolean(confluenceCue?.hit) ||
          Boolean(confluenceCue?.flash) ||
          Boolean(confluenceCue?.strobe) ||
          r.dropImpact >= 0.48;
        const pulseToken =
          r.beatCount + r.kickCount + Math.floor(adaptiveDirective.tempoClock * 2);
        const bridge = autoBridgeTracker.update(desiredComp, pulseToken, playing, hardCut, 4);
        activeComp = bridge.fromView;
        effectiveMorphTarget = bridge.toView;
        effectiveMorphBlend = bridge.blend;
      }

      const displayPrimaryComp: PetroglyphSceneComposition =
        effectiveMorphTarget && effectiveMorphBlend >= 0.5 ? effectiveMorphTarget : activeComp;

      // Sync invisible live audio-adaptation & morphological attributes onto canvas (~5 Hz, zero React re-renders)
      if (nowMs - lastAttrSyncMs >= 180) {
        lastAttrSyncMs = nowMs;
        const adCompat = adaptiveDirective as AdaptiveDirectiveCompat;
        canvas.dataset.audioRegime = adaptiveDirective.regime;
        canvas.dataset.estimatedBpm = String(Math.round(adaptiveDirective.bpm));
        canvas.dataset.tempoConfidence = adaptiveDirective.tempoConfidence.toFixed(2);
        canvas.dataset.dominantStem = adaptiveDirective.dominantStem;
        canvas.dataset.registerSpan = (adCompat.registerSpan ?? 0).toFixed(2);
        canvas.dataset.antiphonySide = String(adCompat.antiphonySide ?? 0);
        canvas.dataset.highMelodic = (adCompat.ranges?.highMelodic ?? 0).toFixed(2);
        canvas.dataset.morphBlend = effectiveMorphBlend.toFixed(3);
        canvas.dataset.morphTarget = effectiveMorphTarget ?? activeComp;
        if (counterweightAuto) {
          const cwCue = getCounterweightCue(trackTime);
          const cwEvent = getCounterweightEvent(trackTime);
          canvas.dataset.counterweightCue = cwCue.label;
          canvas.dataset.counterweightShape = cwCue.shape;
          canvas.dataset.counterweightCueIndex = String(cwEvent.cue);
        }
        if (confluenceCue) canvas.dataset.confluenceCue = confluenceCue.label;
      }

      if (st.lastLook !== activeLookId || st.lastComp !== displayPrimaryComp) {
        st.chapterFade = 0.68;
      }
      if (st.lastLook !== activeLookId) {
        st.lastLook = activeLookId;
        canvas.dataset.activeLook = activeLookId;
        setRenderedLook(activeLookId);
        notifyLook?.(activeLookId);
      } else if (!canvas.dataset.activeLook) {
        canvas.dataset.activeLook = activeLookId;
      }
      if (st.lastComp !== displayPrimaryComp) {
        st.lastComp = displayPrimaryComp;
        canvas.dataset.activeComp = displayPrimaryComp;
        setRenderedComp(displayPrimaryComp);
        notifyComp?.(displayPrimaryComp);
      } else if (!canvas.dataset.activeComp) {
        canvas.dataset.activeComp = displayPrimaryComp;
      }

      // STRICTLY AUDIO-GATED 5-STREAM NN-WALK ENGINE:
      // Zero fake constant timeSec/dt drift! Every instrument stream advances ONLY when that
      // instrument actually sounds or strikes — and freezes DEAD STILL the instant rhythm or audio stops!
      if (playing) {
        const kickGate = Math.max(0, r.kickEnv - 0.16);
        const bassGate = Math.max(0, r.bassEnv - 0.09);
        const snareGate = Math.max(0, r.snareEnv - 0.16);
        const vocalGate = Math.max(0, r.vocalEnv - 0.08);
        const hatGate = Math.max(0, r.hatEnv - 0.14);

        // Groove & orbital clocks move ONLY when rhythm/instruments are sounding
        st.grooveClock += dt * (r.rhythmActivity * 0.92 + vocalGate * 0.65 + bassGate * 0.55) * react;
        st.kickSpin += dt * ((r.kickHit * 2.1 + bassGate * 1.15) * react);
        st.snareSnap += dt * (r.snareHit * 3.4 * react);
        st.melodyPhase += dt * ((vocalGate * 1.85 + r.melodyHit * 2.4) * react);
        st.hatFlicker += dt * ((r.hatHit * 4.8 + hatGate * 2.2) * react);

        // Continuous gated stream glides (strictly 0 when instrument stops!)
        st.kickWalkF += dt * kickGate * 2.4 * react;
        st.bassWalkF += dt * bassGate * 6.2 * react;
        st.snareWalkF += dt * snareGate * 2.6 * react * st.snareWalkDir;
        st.melodyWalkF += dt * (vocalGate * 10.2 + r.melodyHit * 4.5) * react;
        st.hatWalkF += dt * hatGate * 4.2 * react;

        const newBeat = r.beatCount > st.lastBeatCount;
        st.lastBeatCount = r.beatCount;

        // 1. EXACT KICK DRUM ONSET -> decisive stop-motion frame snap (+1 normal, +2 heavy, +4 drop)
        if (r.kickOnset) {
          st.lastOnsetTime = timeSec;
          st.kickCount += 1;
          st.lineageStep = (st.lineageStep + 1) % 16;
          const kickStride = r.dropImpact > 0.45 ? 4 : r.kickHit > 0.78 ? 2 : 1;
          st.kickWalkF += kickStride * clamp(cutDensityRef.current, 0.5, 2.0) * (confluenceShot?.energy ?? 1);
          if (confluenceCue) {
            st.confluenceKicks += 1;
            if (confluenceCue.strobe) st.confluenceBlinkUntil = timeSec + 0.07;
          }
          if (archive) {
            st.glyphIndex = archive.stepIndex(st.glyphIndex, kickStride, activeTrack.complexityTarget);
          }

          if (r.dropImpact > 0.48) {
            st.xrayReveal = 1.0;
          }

          // Shift morphological family across all 7 v4 families on drops or 16 kicks
          if (r.dropImpact > 0.52 || (r.kickCount > 0 && r.kickCount % 16 === 0)) {
            st.familyIndex = (st.familyIndex + 1) % NN_WALK_FAMILIES.length;
          }

          // Phrase-locked auto-choreography: advance chapter cleanly on drops or 32-beat phrases
          if (
            !fraktalAuto && !kammerAuto && !adaptiveAuto && compMode === 'auto' &&
            timeSec - st.lastAutoCutTime > 15 &&
            (r.dropImpact > 0.54 || (newBeat && r.beatCount > 0 && r.beatCount % 32 === 0))
          ) {
            st.lastAutoCutTime = timeSec;
            st.autoSceneOffset = (st.autoSceneOffset + 1) % SUITE_TIMELINE.length;
          }
        }

        // 2. EXACT BASS NOTE ONSET -> crisp bass walk advance
        if (r.bassOnset) {
          st.bassWalkF += 0.85;
        }

        // 3. EXACT SNARE / CLAP ONSET -> Boats stream stride + bilateral mirror polarity flip + sharp X-ray flash
        if (r.snareOnset) {
          st.lastSnareCutTime = timeSec;
          st.snareStep = (st.snareStep + 1) % 16;
          st.snareWalkF += 2.0 * st.snareWalkDir;
          st.snareFlip = !st.snareFlip;
          if (st.snareStep % 8 === 0) {
            st.snareWalkDir = st.snareWalkDir > 0 ? -1 : 1;
          }
          if (r.snareHit > 0.76) {
            st.xrayReveal = Math.max(st.xrayReveal, 0.82);
          }
          if (archive) {
            st.companionIndex = archive.stepIndex(st.companionIndex, 2, activeTrack.complexityTarget);
          }
        }

        // 4. EXACT VOCAL / MELODY NOTE ONSET -> crisp melodic carving step
        if (r.melodyOnset) {
          st.melodyWalkF += 1.0;
        }

        // 5. EXACT HI-HAT / PERCUSSIVE TICK ONSET -> 1-to-1 Swiss clockwork symbol frame step!
        if (r.hatOnset) {
          st.hatWalkF += 1.0;
        }
      }
      // When paused (!playing), ZERO increments — every sequence holds completely still!

      st.prevKickHit = r.kickHit;
      st.prevSnareHit = r.snareHit;
      st.prevSub = sub;
      st.beatPulse = 0;
      st.xrayReveal = Math.max(0, st.xrayReveal - dt * 2.8);
      st.chapterFade = Math.max(0, st.chapterFade - dt * 2.6);

      const motion = {
        rhythm: r,
        reactivity: react,
        grooveClock: st.grooveClock,
        kickSpin: st.kickSpin,
        snareSnap: st.snareSnap,
        melodyPhase: st.melodyPhase,
        hatFlicker: st.hatFlicker,
        kickWalk: st.kickWalkF,
        bassWalk: st.bassWalkF,
        melodyWalk: st.melodyWalkF,
        snareWalk: st.snareWalkF,
        hatWalk: st.hatWalkF,
        snareFlip: st.snareFlip,
        xrayReveal: st.xrayReveal,
      };

      const nnWalkState: NnWalkMotionState = {
        rhythm: r,
        reactivity: react,
        kickWalk: st.kickWalkF + adaptiveDirective.kickWalk * 0.45,
        bassWalk: st.bassWalkF + adaptiveDirective.bassWalk * 0.45,
        melodyWalk: st.melodyWalkF + adaptiveDirective.voiceWalk * 0.65,
        snareWalk: st.snareWalkF + adaptiveDirective.percWalk * 0.6,
        hatWalk: st.hatWalkF + adaptiveDirective.airWalk * 0.45,
        grooveClock: 0,
        kickSpin: 0,
        snareSnap: 0,
        melodyPhase: 0,
        snareFlip: st.snareFlip,
        xrayReveal: st.xrayReveal,
        familyIndex: st.familyIndex,
        stereoPan: 0,
        stereoSpread: 0.25,
        bassPitch: st.smoothBassPitch,
        activeCollection: currentCollection,
        adaptive: adaptiveDirective,
      };

      const look = PETROGLYPH_LOOKS[activeLookId];

      ctx.save();
      ctx.scale(dpr, dpr);
      captured=[];
      captureScale=dpr;
      let splitIndex = 0;
      let splitCount = 0;
      let morphSplitIndex = -1;

      // Backdrop & composited carvings are rendered once right before drawing final `forms`.

      // 3. All Bespoke Petroglyph Still-Frame / NN-Walk Compositions (ZERO pulse, ZERO added lines!)
      if (archive) {
        const minDim = Math.min(w, h);
        // Strictly 1.0 — ZERO scale pulsing or beat throbbing anywhere!
        const breath = 1;
        const effectiveUserScale = 1;
        const scaleMult = effectiveUserScale;
        const glowBlur = isBypassed ? 12 + mid * 12 : 20 + tapeNorm * 22 + mid * 16;
        const doubleOffset = 1.25 + widthNorm * 0.6;
        const airSparkle = clamp(air + eqAirNorm * 0.35 + (playing ? 0.16 : 0.08), 0, 1);

        // Subtle binaural stereo parallax drift for physical 3D depth across headphones & iPhone OLED
        ctx.save();

        const drawSolidArchival = (
          g: BuiltGlyph,
          x: number,
          y: number,
          sz: number,
          rot: number,
          alpha: number,
          rgb: string,
          strokeBoost = 0.85,
          flipX = false,
          cutoutHalo = false
        ) => {
          drawDoubleEtchedGlyph(g, x, y, sz, rot, alpha, look, {
            glowBlur: 0,
            doubleOffset: 0.65,
            solidFill: true,
            cutoutHalo,
            flipX,
            customInkRgb: rgb,
            bypassed: isBypassed,
            airSparkle: 0,
            timeSec,
            strokeBoost,
          });
        };

        const drawHollowArchival = (
          g: BuiltGlyph,
          x: number,
          y: number,
          sz: number,
          rot: number,
          alpha: number,
          rgb: string,
          flipX = false
        ) => {
          drawDoubleEtchedGlyph(g, x, y, sz, rot, alpha, look, {
            glowBlur: 0,
            doubleOffset: 0.7,
            hollowOutline: true,
            flipX,
            customInkRgb: rgb,
            bypassed: isBypassed,
            airSparkle: 0,
            timeSec,
            strokeBoost: 0.82,
          });
        };

        const nnWalkBase = nnWalkState;
        const runScene = (
          activeComp: PetroglyphSceneComposition,
          currentCollection: ArchiveCollectionId,
          w: number,
          h: number
        ) => {
        const minDim = Math.min(w, h);
        const nnWalkState: NnWalkMotionState = { ...nnWalkBase, activeCollection: currentCollection };
        const first = captured.length;
        if(counterweightAuto||fraktalAuto||kammerAuto||confluenceBlackout) {
        } else if (isConfluenceView(activeComp)) {
          const live = playing || trackTime > 0.2;
          const liveSince = playing && st.lastOnsetTime > 0 ? Math.max(0, timeSec - st.lastOnsetTime) : Infinity;
          const since = confluencePulse
            ? Math.min(liveSince, confluencePulse.sincePulse)
            : live
            ? Math.max(0, timeSec - st.lastOnsetTime)
            : ((timeSec * 0.8) % 1) / 0.8;
          const stepVal = confluencePulse
            ? Math.max(Math.floor(st.kickWalkF), confluencePulse.frame.steps[0] + Math.floor(confluencePulse.frame.steps[3] * 0.5))
            : live
            ? Math.floor(st.kickWalkF)
            : Math.floor(timeSec * 1.5);
          const beatVal = confluencePulse
            ? confluencePulse.smoothBeat
            : (live ? st.kickCount : Math.floor(timeSec * 0.8) + 1) - Math.pow(1 - clamp(since / 0.22, 0, 1), 3);
          for (const p of buildConfluenceView(
            activeComp,
            w,
            h,
            archive,
            live ? trackTime : timeSec,
            stepVal,
            currentCollection,
            react / 1.15,
            beatVal,
            since
          )) {
            emit(p);
          }
        } else if (activeComp === 'adaptive_ensemble') {
          drawAdaptiveEnsembleScene(
            w,
            h,
            minDim,
            archive,
            adaptiveDirective,
            r,
            effectiveUserScale,
            playing,
            currentCollection,
            drawSolidArchival
          );
        } else if (isIdeaScene(activeComp)) {
          const ideaCollection =
            (chosenCollection ?? 'all') === 'all' ? 'all' : currentCollection;
          for (const p of buildIdeaSceneFrame(
            activeComp,
            w,
            h,
            archive,
            adaptiveDirective,
            playing,
            ideaCollection
          )) {
            emit(p);
          }
        } else if (isInspoScene(activeComp)) {
          const inspo = buildInspoSceneFrame(
            activeComp,
            w,
            h,
            archive,
            adaptiveDirective,
            playing,
            effectiveUserScale,
            currentCollection
          );
          for (const p of inspo.placements) {
            emit(p);
          }
        } else if (isVjScene(activeComp)) {
          const vjClock = playing
            ? adaptiveDirective.tempoClock * 0.48 + adaptiveDirective.melodicFlow * 0.34
            : 0;
          const vjStep = Math.floor(
            adaptiveDirective.kickWalk + adaptiveDirective.voiceWalk * 0.5 + adaptiveDirective.percWalk * 0.5
          );
          drawVjScene(ctx, activeComp, w, h, archive, vjClock, vjStep, st.familyIndex, effectiveUserScale, emit, currentCollection);
        } else if (
          activeComp === 'nn_monolith' ||
          activeComp === 'ritual_halo' ||
          activeComp === 'fractal_cascade' ||
          activeComp === 'sun_wheel_hollow'
        ) {
          drawNnMonolithScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_kaleidoscope') {
          drawNnKaleidoscopeScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_echo_trail') {
          drawNnEchoTrailScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_contact_sheet') {
          drawNnContactSheetScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_totem_pillar') {
          drawNnTotemPillarScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_quad_families') {
          drawNnQuadFamiliesScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_sacred_clusters') {
          drawNnSacredClustersScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_twin_vortex') {
          drawNnTwinVortexScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_ceremonial_tapestry') {
          drawNnCeremonialTapestryScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_cross_corpus') {
          drawNnCrossCorpusScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'nn_global_atlas') {
          drawNnGlobalAtlasScene(
            w,
            h,
            minDim,
            archive,
            nnWalkState,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'fractal_spiral') {
          drawFractalSpiralGalaxy(
            w,
            h,
            minDim,
            archive,
            st.spiralSlots,
            motion,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'tunnel_mandala') {
          drawTunnelMandala(
            w,
            h,
            minDim,
            archive,
            motion,
            effectiveUserScale,
            drawSolidArchival
          );
        } else if (activeComp === 'radial_ring') {
          drawRadialAudioRing(
            w,
            h,
            minDim,
            archive,
            motion,
            effectiveUserScale,
            drawSolidArchival,
            drawHollowArchival
          );
        } else if (activeComp === 'dissolve') {
          // IMG_6765.JPG (Opening Default!) — Ember Hearth Halo + Radiant Glowing Carving + Swirling Shards + Dissolving Upper-Right Sparks
          const cx = w * 0.5;
          const cy = h * 0.5;
          const haloR = minDim * (0.33 + sub * 0.07 + st.beatPulse * 0.03);

          // Warm amber-gold hearth halo behind the carving (zero pale/grey wash)
          const halo = ctx.createRadialGradient(cx, cy, haloR * 0.08, cx, cy, haloR * 1.18);
          halo.addColorStop(0, `rgba(248, 194, 126, ${isBypassed ? 0.16 : 0.34 + sub * 0.12})`);
          halo.addColorStop(0.55, `rgba(208, 118, 56, ${isBypassed ? 0.08 : 0.2})`);
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, cy, haloR * 1.28, 0, Math.PI * 2);
          ctx.fill();

          // Subtle dark-umber rock-wall echoes tucked quietly inside the hearth glow
          const bgEchoes = [
            { x: 0.24, y: 0.54, s: 0.16, o: 19, a: 0.26 },
            { x: 0.74, y: 0.55, s: 0.14, o: 37, a: 0.22 },
            { x: 0.45, y: 0.52, s: 0.2, o: 53, a: 0.18 },
          ];
          for (const be of bgEchoes) {
            drawDoubleEtchedGlyph(
              archive.getGlyph(st.glyphIndex + be.o),
              be.x * w + Math.sin(timeSec * 0.25 + be.o) * 6,
              be.y * h + Math.cos(timeSec * 0.2 + be.o) * 4,
              minDim * be.s * userScaleRef.current,
              0,
              be.a,
              look,
              { glowBlur: 0, doubleOffset: 0.8, isDarkGhost: true, bypassed: isBypassed, airSparkle: 0, timeSec }
            );
          }

          const heroG = archive.getGlyph(st.glyphIndex);
          const heroSize = minDim * 0.56 * scaleMult;
          drawDoubleEtchedGlyph(heroG, cx, cy, heroSize, Math.sin(timeSec * 0.24) * 0.025, 0.99, look, {
            glowBlur: glowBlur * 1.35,
            doubleOffset,
            bypassed: isBypassed,
            airSparkle: clamp(airSparkle + 0.35, 0, 1),
            timeSec,
            strokeBoost: 1.24,
          });

          // Glowing vector ember sparks dissolving upward-right from the carving's contours
          if (heroG.segments.length > 0) {
            ctx.save();
            const scale = heroSize / 100;
            const sparkCount = Math.min(28, heroG.segments.length);
            for (let i = 0; i < sparkCount; i++) {
              const seg = heroG.segments[(i * 3) % heroG.segments.length];
              if (seg.length < 4) continue;
              const drift = (timeSec * (playing ? 0.58 : 0.26) + i * 0.13) % 1;
              const ox = cx + (seg[0] - 50) * scale + drift * minDim * (0.18 + air * 0.14);
              const oy = cy + (seg[1] - 50) * scale - drift * minDim * (0.14 + sub * 0.1);
              const a = (1 - drift) * 0.9;
              ctx.strokeStyle = `rgba(255, 250, 240, ${a.toFixed(3)})`;
              ctx.lineWidth = 1.65;
              ctx.beginPath();
              ctx.moveTo(ox, oy);
              ctx.lineTo(ox + (seg[2] - seg[0]) * scale * 0.85, oy + (seg[3] - seg[1]) * scale * 0.85);
              ctx.stroke();
            }
            ctx.restore();
          }
        } else if (activeComp === 'nested') {
          // 226C5070.png — Monumental Nested Matryoshka Recursive Echo on deep obsidian-violet
          const cx = w * 0.5;
          const cy = h * 0.5;

          // Archival dark-lavender perimeter petroglyphs
          for (const slot of NESTED_PERIMETER_SLOTS) {
            const g = archive.getGlyph(st.glyphIndex + slot.o);
            const sx = slot.x * w + Math.sin(timeSec * 0.25 + slot.o) * 4;
            const sy = slot.y * h + Math.cos(timeSec * 0.22 + slot.o) * 4;
            drawDoubleEtchedGlyph(g, sx, sy, minDim * slot.s * userScaleRef.current, slot.rot, 0.34, look, {
              glowBlur: 0,
              doubleOffset: 0.7,
              customInkRgb: '126,112,138',
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
            });
          }

          // 5 Recursive Nested Glowing Echoes shrinking smoothly inward
          const heroG = archive.getGlyph(st.glyphIndex);
          const scales = [0.8, 0.44, 0.24, 0.13, 0.065];
          const rotBase = Math.sin(timeSec * 0.28) * 0.025;
          for (let i = 0; i < scales.length; i++) {
            const pulseLag = Math.sin(timeSec * 2.2 - i * 0.65) * 0.022 * (playing ? 1.6 : 0.7);
            const s = minDim * (scales[i] + pulseLag) * scaleMult;
            const yShift = i === 0 ? 0 : minDim * (0.014 * i);
            drawDoubleEtchedGlyph(heroG, cx, cy + yShift, s, rotBase, 0.99 - i * 0.04, look, {
              glowBlur: glowBlur * (1.25 - i * 0.14),
              doubleOffset: i === 0 ? 1.4 : 0.85,
              customInkRgb: '255,252,255',
              customGlowRgb: '220,176,245',
              bypassed: isBypassed,
              airSparkle: i === 0 ? airSparkle * 0.6 : 0,
              timeSec,
              strokeBoost: i === 0 ? 1.55 : i === 1 ? 1.15 : 0.9,
            });
          }
        } else if (activeComp === 'river') {
          // 398C6687.png — Diagonal Cosmic River / Milky Way Petroglyph Stream on Pitch Black
          const angle = -0.54; // ~ -31 deg from bottom-left to top-right
          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const span = Math.hypot(w, h);
          const drift = timeSec * (playing ? 0.055 + sub * 0.045 : 0.015);

          // Two large ghostly sentinel carvings grazing left & bottom-right borders
          drawDoubleEtchedGlyph(
            archive.getGlyph(st.glyphIndex + 3),
            w * 0.05,
            h * 0.24,
            minDim * 0.34 * userScaleRef.current,
            0.05,
            0.34,
            look,
            { glowBlur: 0, doubleOffset: 1.0, customInkRgb: '82,102,106', bypassed: isBypassed, airSparkle: 0, timeSec }
          );
          drawDoubleEtchedGlyph(
            archive.getGlyph(st.glyphIndex + 17),
            w * 0.95,
            h * 0.76,
            minDim * 0.34 * userScaleRef.current,
            -0.06,
            0.34,
            look,
            { glowBlur: 0, doubleOffset: 1.0, customInkRgb: '82,102,106', bypassed: isBypassed, airSparkle: 0, timeSec }
          );

          for (const slot of st.riverSlots) {
            const wrappedAlong = (((slot.along + drift * slot.speedMult + 0.75) % 1.5) + 1.5) % 1.5 - 0.75;
            const alongPx = wrappedAlong * span * 0.72;
            const acrossPx = slot.across * minDim * clamp(0.88 + (widthNorm - 1) * 0.2, 0.7, 1.25);

            const gx = w * 0.5 + alongPx * cosA - acrossPx * sinA;
            const gy = h * 0.5 + alongPx * sinA + acrossPx * cosA;
            const g = archive.getGlyph(st.glyphIndex + slot.glyphOffset);
            const gSize = minDim * slot.scaleFrac * (slot.bright ? scaleMult : userScaleRef.current);

            if (slot.bright) {
              drawDoubleEtchedGlyph(g, gx, gy, gSize, slot.rot, 0.96, look, {
                glowBlur: glowBlur * 0.95,
                doubleOffset: 0.95,
                customInkRgb: '252,255,255',
                bypassed: isBypassed,
                airSparkle: airSparkle * 0.4,
                timeSec,
                strokeBoost: 1.15,
              });
            } else {
              drawDoubleEtchedGlyph(g, gx, gy, gSize, slot.rot, 0.52, look, {
                glowBlur: 0,
                doubleOffset: 0.8,
                customInkRgb: '98,128,130',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              });
            }
          }
        } else if (activeComp === 'kaleidoscope') {
          // 6227FB03.png — Bilateral Mirrored Rorschach Petroglyph Tapestry framing a dark central void
          const cx = w * 0.5;
          const voidBreath = 1 + sub * 0.14 + st.beatPulse * 0.06;

          for (const slot of st.kaleidoSlots) {
            const g = archive.getGlyph(st.glyphIndex + slot.glyphOffset);
            const dx = slot.xDist * w * 0.95 * voidBreath * clamp(0.86 + (widthNorm - 1) * 0.25, 0.72, 1.22);
            const gy = slot.yFrac * h + Math.sin(timeSec * 0.35 + slot.glyphOffset) * 7;
            const gSize = minDim * slot.scaleFrac * (slot.bright ? scaleMult : userScaleRef.current);
            const inkRgb = slot.bright ? '250,252,252' : '118,142,140';
            const alpha = slot.bright ? 0.95 : 0.52;
            const gBlur = slot.bright ? glowBlur * 0.85 : 0;

            // Left half
            drawDoubleEtchedGlyph(g, cx - dx, gy, gSize, slot.rot, alpha, look, {
              glowBlur: gBlur,
              doubleOffset: 0.9,
              customInkRgb: inkRgb,
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
              strokeBoost: slot.bright ? 1.12 : 0.9,
            });
            // Exact mirrored right half
            drawDoubleEtchedGlyph(g, cx + dx, gy, gSize, -slot.rot, alpha, look, {
              glowBlur: gBlur,
              doubleOffset: 0.9,
              flipX: true,
              customInkRgb: inkRgb,
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
              strokeBoost: slot.bright ? 1.12 : 0.9,
            });
          }
        } else if (activeComp === 'pentagram') {
          // BCC866FC.png — 5-Fold Ember Ritual Ring + Outer Terracotta Satellites + Faint Compass Arcs
          const cx = w * 0.5;
          const cy = h * 0.49;
          const innerR = minDim * 0.195 * breath;
          const outerR = minDim * 0.415 * clamp(0.92 + (widthNorm - 1) * 0.2, 0.8, 1.18);
          const rot = timeSec * 0.07;

          // Delicate broken circular terracotta arcs around the rosette
          ctx.save();
          ctx.strokeStyle = `rgba(214, 126, 86, ${0.28 + sub * 0.14})`;
          ctx.lineWidth = 1.0;
          for (let i = 0; i < 5; i++) {
            const aStart = (i / 5) * Math.PI * 2 - Math.PI * 0.5 + rot + 0.18;
            ctx.beginPath();
            ctx.arc(cx, cy, minDim * 0.34, aStart, aStart + 0.68);
            ctx.stroke();
          }
          ctx.restore();

          const coreGlyph = archive.getGlyph(st.glyphIndex);
          const satA = archive.getGlyph(st.glyphIndex + 13);
          const satB = archive.getGlyph(st.glyphIndex + 29);

          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5 + rot;
            // Inner 5-fold glowing warm peach-white petals
            drawDoubleEtchedGlyph(
              coreGlyph,
              cx + Math.cos(a) * innerR,
              cy + Math.sin(a) * innerR,
              minDim * 0.22 * scaleMult,
              a + Math.PI * 0.5,
              0.98,
              look,
              {
                glowBlur: glowBlur * 1.05,
                doubleOffset,
                customInkRgb: '255,232,208',
                customGlowRgb: '240,136,78',
                bypassed: isBypassed,
                airSparkle: airSparkle * 0.45,
                timeSec,
                strokeBoost: 1.15,
              }
            );

            // Outer 5 burnt-terracotta paired satellite clusters
            const ox = cx + Math.cos(a) * outerR;
            const oy = cy + Math.sin(a) * outerR;
            drawDoubleEtchedGlyph(
              satA,
              ox - minDim * 0.032,
              oy,
              minDim * 0.095 * userScaleRef.current,
              0,
              0.74,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.75,
                customInkRgb: '204,114,76',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              }
            );
            drawDoubleEtchedGlyph(
              satB,
              ox + minDim * 0.034,
              oy + minDim * 0.012,
              minDim * 0.08 * userScaleRef.current,
              0,
              0.68,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.7,
                customInkRgb: '188,96,62',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              }
            );
          }
        } else if (activeComp === 'quad') {
          // 99A871AC.png — Bold Solid Chalk-White 4-Fold Cardinal Cross + 4 Diagonal Muted Slate Echoes
          const cx = w * 0.5;
          const cy = h * 0.5;
          const g = archive.getGlyph(st.glyphIndex);
          const diagR = minDim * 0.29 * breath;
          const cardR = minDim * 0.255 * breath;

          // 4 Diagonal muted grey solid echoes (NE, SE, SW, NW)
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
            drawDoubleEtchedGlyph(
              g,
              cx + Math.cos(a) * diagR,
              cy + Math.sin(a) * diagR,
              minDim * 0.18 * userScaleRef.current,
              a + Math.PI * 0.5,
              0.56,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.8,
                solidFill: true,
                customInkRgb: '146,150,154',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              }
            );
          }

          // 4 Monumental solid chalk-white cardinal arms (N, E, S, W)
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 - Math.PI * 0.5;
            drawDoubleEtchedGlyph(
              g,
              cx + Math.cos(a) * cardR,
              cy + Math.sin(a) * cardR,
              minDim * 0.44 * scaleMult,
              a + Math.PI * 0.5,
              0.99,
              look,
              {
                glowBlur: 0,
                doubleOffset: 1.0,
                solidFill: true,
                customInkRgb: '255,255,255',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
                strokeBoost: 1.15,
              }
            );
          }
        } else if (activeComp === 'vortex') {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const portalR = minDim * (0.042 + sub * 0.015);

          const portalGrad = ctx.createRadialGradient(cx, cy, portalR * 0.7, cx, cy, portalR * 2.8);
          portalGrad.addColorStop(0, `rgba(${look.ink}, 0.55)`);
          portalGrad.addColorStop(0.5, `rgba(${look.shard}, 0.16)`);
          portalGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = portalGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, portalR * 2.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#0A0B0E';
          ctx.strokeStyle = `rgba(${look.ink}, 0.72)`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, portalR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          const ringsCount = 5;
          const itemsPerRing = 8;
          const travel = (timeSec * (playing ? 0.32 : 0.08)) % 1;

          for (let rIdx = 0; rIdx < ringsCount; rIdx++) {
            const depth = (rIdx + travel) / ringsCount;
            const rad = minDim * (0.08 + Math.pow(depth, 1.85) * 0.58);
            const gSize = minDim * (0.05 + Math.pow(depth, 1.9) * 0.34) * userScaleRef.current;
            const alpha = clamp(depth * 1.15, 0.18, 0.98);
            const twist = depth * 1.15 + timeSec * 0.12;

            for (let k = 0; k < itemsPerRing; k++) {
              const a = (k / itemsPerRing) * Math.PI * 2 + twist;
              const gx = cx + Math.cos(a) * rad * (w > h ? 1.18 : 0.94);
              const gy = cy + Math.sin(a) * rad * (h > w ? 1.18 : 0.94);
              const g = archive.getGlyph(st.glyphIndex + k * 7 + rIdx * 3);

              drawDoubleEtchedGlyph(g, gx, gy, gSize, a * 0.15, alpha, look, {
                glowBlur: depth > 0.55 ? glowBlur * depth : 0,
                doubleOffset: 0.7 + depth * 1.1,
                isGhost: depth < 0.35,
                bypassed: isBypassed,
                airSparkle: depth > 0.72 ? airSparkle * 0.6 : 0,
                timeSec,
              });
            }
          }
        } else if (activeComp === 'tapestry') {
          const rows = 9;
          const rowH = h / rows;
          const cols = Math.max(5, Math.ceil(w / (rowH * 1.05)) + 2);
          const colW = w / (cols - 2);
          const scrollBase = timeSec * (playing ? 34 + sub * 45 : 10);
          const motifs = [
            archive.getGlyph(st.glyphIndex),
            archive.getGlyph(st.glyphIndex + 17),
            archive.getGlyph(st.glyphIndex + 43),
          ];

          for (let r = 0; r < rows; r++) {
            const dir = r % 2 === 0 ? 1 : -1;
            const shift = ((scrollBase * dir) % colW + colW) % colW;
            const cy = (r + 0.5) * rowH;
            const centerDist = Math.abs(r - (rows - 1) / 2) / ((rows - 1) / 2);
            const rowAlpha = clamp(1 - centerDist * 0.34, 0.58, 1);

            for (let c = -1; c < cols; c++) {
              const cx = c * colW + shift;
              const glyph = motifs[(c + r + 99) % motifs.length];
              drawDoubleEtchedGlyph(
                glyph,
                cx,
                cy,
                rowH * 0.74 * userScaleRef.current,
                0,
                rowAlpha,
                look,
                {
                  glowBlur: centerDist < 0.35 ? glowBlur * 0.7 : 0,
                  doubleOffset: 0.95,
                  bypassed: isBypassed,
                  airSparkle: 0,
                  timeSec,
                  strokeBoost: 0.95,
                }
              );
            }
          }
        } else if (activeComp === 'mandala') {
          const g = archive.getGlyph(st.glyphIndex);
          const cx = w * 0.5;
          const cy = h * 0.5;
          const rInner = minDim * 0.25 * breath;
          const rMid = minDim * 0.42 * clamp(0.9 + (widthNorm - 1) * 0.22, 0.78, 1.22);
          const rOuter = minDim * 0.54;
          const spinA = timeSec * 0.12;
          const spinB = -timeSec * 0.08;

          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + spinA * 0.5;
            drawDoubleEtchedGlyph(
              g,
              cx + Math.cos(a) * rOuter,
              cy + Math.sin(a) * rOuter,
              minDim * 0.12 * userScaleRef.current,
              a + Math.PI * 0.5,
              0.16,
              look,
              { glowBlur: 0, doubleOffset: 0.7, isGhost: true, isSage: true, bypassed: isBypassed, airSparkle: 0, timeSec }
            );
          }

          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + spinB;
            drawDoubleEtchedGlyph(
              g,
              cx + Math.cos(a) * rMid,
              cy + Math.sin(a) * rMid,
              minDim * 0.11 * userScaleRef.current,
              a + Math.PI * 0.5,
              0.54,
              look,
              { glowBlur: 0, doubleOffset: 0.8, isGhost: true, isSage: true, bypassed: isBypassed, airSparkle: 0, timeSec }
            );
          }

          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 - Math.PI * 0.5 + spinA;
            drawDoubleEtchedGlyph(
              g,
              cx + Math.cos(a) * rInner,
              cy + Math.sin(a) * rInner,
              minDim * 0.25 * scaleMult,
              a + Math.PI * 0.5,
              0.98,
              look,
              { glowBlur: glowBlur * 0.8, doubleOffset, bypassed: isBypassed, airSparkle, timeSec, strokeBoost: 1.2 }
            );
          }
        } else if (activeComp === 'mirror') {
          const g = archive.getGlyph(st.glyphIndex);
          const tilt = -0.34;
          const echoes = [
            { x: 0.22, y: 0.1, s: 0.22, flip: false, a: 0.36 },
            { x: 0.42, y: 0.16, s: 0.19, flip: true, a: 0.34 },
            { x: 0.78, y: 0.42, s: 0.21, flip: false, a: 0.36 },
            { x: 0.22, y: 0.56, s: 0.2, flip: true, a: 0.34 },
            { x: 0.6, y: 0.86, s: 0.2, flip: false, a: 0.36 },
            { x: 0.82, y: 0.91, s: 0.22, flip: true, a: 0.34 },
          ];
          for (const e of echoes) {
            drawDoubleEtchedGlyph(
              g,
              e.x * w,
              e.y * h,
              minDim * e.s * userScaleRef.current,
              tilt + (e.flip ? Math.PI : 0),
              e.a,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.8,
                solidFill: true,
                customInkRgb: '185,188,185',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              }
            );
          }

          const drift = Math.sin(timeSec * 0.45) * minDim * 0.015;
          const heroSize = minDim * 0.58 * scaleMult;
          drawDoubleEtchedGlyph(g, w * 0.42 + drift, h * 0.3, heroSize, tilt, 0.98, look, {
            glowBlur: 0,
            doubleOffset: 1.0,
            solidFill: true,
            customInkRgb: '255,255,255',
            bypassed: isBypassed,
            airSparkle: 0,
            timeSec,
          });
          drawDoubleEtchedGlyph(
            g,
            w * 0.58 - drift,
            h * 0.7,
            heroSize,
            tilt + Math.PI,
            0.98,
            look,
            {
              glowBlur: 0,
              doubleOffset: 1.0,
              solidFill: true,
              customInkRgb: '255,255,255',
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
            }
          );
        } else if (activeComp === 'mural') {
          for (const slot of MURAL_SLOTS) {
            const g = archive.getGlyph(st.glyphIndex + slot.glyphOffset);
            const sx = slot.xFrac * w;
            const sy = slot.yFrac * h;
            const sz = minDim * slot.scaleFrac * (slot.layer === 'hero' ? scaleMult : userScaleRef.current);

            if (slot.layer === 'bg') {
              drawDoubleEtchedGlyph(g, sx, sy, sz, slot.rot, 0.36, look, {
                glowBlur: 0,
                doubleOffset: 1.0,
                customInkRgb: '120,76,42',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              });
            } else if (slot.layer === 'mid') {
              drawDoubleEtchedGlyph(g, sx, sy, sz, slot.rot, 0.74, look, {
                glowBlur: 0,
                doubleOffset: 1.1,
                customInkRgb: '238,166,94',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              });
            } else {
              drawDoubleEtchedGlyph(g, sx, sy, sz, slot.rot, 0.99, look, {
                glowBlur: glowBlur * 1.2,
                doubleOffset,
                customInkRgb: '255,252,240',
                bypassed: isBypassed,
                airSparkle,
                timeSec,
                strokeBoost: 1.18,
              });
            }
          }
        } else if (activeComp === 'hero') {
          const heroGlyph = archive.getGlyph(st.glyphIndex);
          const heroSize = minDim * 0.58 * scaleMult;
          const swayX = Math.sin(timeSec * 0.45) * minDim * 0.012;
          const swayY = Math.cos(timeSec * 0.38) * minDim * 0.014;
          const rot = Math.sin(timeSec * 0.25) * 0.04;

          drawDoubleEtchedGlyph(
            heroGlyph,
            w * 0.5 + swayX,
            h * 0.5 + swayY,
            heroSize,
            rot,
            0.98,
            look,
            { glowBlur, doubleOffset, bypassed: isBypassed, airSparkle, timeSec, strokeBoost: 1.15 }
          );
        } else if (activeComp === 'chorus') {
          const heroSize = minDim * 0.5 * scaleMult;
          const spreadFactor = clamp(0.65 + widthNorm * 0.45, 0.5, 1.55);

          for (const slot of st.ghostSlots) {
            const g = archive.getGlyph(st.glyphIndex + slot.glyphOffset);
            const gx =
              w * 0.5 +
              slot.xFrac * w * spreadFactor +
              Math.sin(timeSec * slot.driftSpeed + slot.driftPhase) * minDim * 0.024;
            const gy =
              h * 0.5 +
              slot.yFrac * h +
              Math.cos(timeSec * slot.driftSpeed * 0.8 + slot.driftPhase) * minDim * 0.022;
            const gSize = heroSize * slot.scaleFrac;

            drawDoubleEtchedGlyph(g, gx, gy, gSize, slot.rot, slot.alpha, look, {
              glowBlur: 0,
              doubleOffset: 1.0,
              isGhost: !slot.isDarkShadow,
              isDarkGhost: slot.isDarkShadow && !look.isLightPaper,
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
            });
          }

          const heroGlyph = archive.getGlyph(st.glyphIndex);
          drawDoubleEtchedGlyph(
            heroGlyph,
            w * 0.5,
            h * 0.5 + Math.sin(timeSec * 0.5) * minDim * 0.01,
            heroSize,
            Math.sin(timeSec * 0.28) * 0.035,
            0.98,
            look,
            { glowBlur, doubleOffset, bypassed: isBypassed, airSparkle, timeSec, strokeBoost: 1.12 }
          );
        } else if (activeComp === 'constellation') {
          if (look.isLightPaper) {
            for (const sat of PAPER_SATELLITES) {
              const g = archive.getGlyph(st.glyphIndex + sat.glyphOffset);
              const sx = sat.xFrac * w + Math.sin(timeSec * 0.35 + sat.glyphOffset) * 6;
              const sy = sat.yFrac * h + Math.cos(timeSec * 0.28 + sat.glyphOffset) * 5;
              drawDoubleEtchedGlyph(
                g,
                sx,
                sy,
                minDim * sat.scaleFrac * userScaleRef.current,
                sat.rot,
                sat.alpha,
                look,
                { glowBlur: 0, doubleOffset: 0.9, isGhost: true, bypassed: isBypassed, airSparkle: 0, timeSec }
              );
            }

            const monoGlyph = archive.getGlyph(st.glyphIndex);
            drawDoubleEtchedGlyph(
              monoGlyph,
              w * 0.44,
              h * 0.54,
              minDim * 0.72 * scaleMult,
              Math.sin(timeSec * 0.18) * 0.02,
              0.98,
              look,
              { glowBlur: 0, doubleOffset: 1.45, bypassed: isBypassed, airSparkle: 0, timeSec, strokeBoost: 1.18 }
            );
          } else {
            const spread = clamp(0.82 + (widthNorm - 1) * 0.22, 0.72, 1.14);
            for (let i = 0; i < CONSTELLATION_SLOTS.length; i++) {
              const slot = CONSTELLATION_SLOTS[i];
              const g = archive.getGlyph(st.glyphIndex + slot.glyphOffset);
              const nx = 0.5 + (slot.xFrac - 0.5) * spread;
              const ny = slot.yFrac;
              const cx = nx * w + Math.sin(timeSec * 0.32 + i * 1.4) * minDim * 0.014;
              const cy = ny * h + Math.cos(timeSec * 0.27 + i * 1.1) * minDim * 0.012;
              const gSize = minDim * slot.scaleFrac * scaleMult;

              drawDoubleEtchedGlyph(g, cx, cy, gSize, slot.rot, slot.alpha, look, {
                glowBlur: slot.isPrimary ? glowBlur * 0.55 : 0,
                doubleOffset: slot.isPrimary ? doubleOffset : 1.0,
                isGhost: !slot.isPrimary,
                isSage: slot.isSageEcho,
                bypassed: isBypassed,
                airSparkle: slot.isPrimary ? airSparkle * 0.7 : 0,
                timeSec,
              });
            }
          }
        } else if (activeComp === 'procession') {
          const steps = 8;
          for (let i = steps - 1; i >= 0; i--) {
            const t = i / (steps - 1);
            const perspective = Math.pow(1 - t, 1.55);
            const px = w * (0.19 + t * 0.65) + Math.sin(timeSec * 0.4 + i) * minDim * 0.008;
            const py = h * (0.8 - t * 0.56) + Math.cos(timeSec * 0.35 + i) * minDim * 0.008;
            const gSize = minDim * (0.11 + perspective * 0.42) * scaleMult;
            const alpha = clamp(0.32 + perspective * 0.66, 0.25, 0.98);
            const g = archive.getGlyph(st.glyphIndex + i * 4);

            drawDoubleEtchedGlyph(g, px, py, gSize, -0.08 + t * 0.14, alpha, look, {
              glowBlur: i <= 2 ? glowBlur * (1 - i * 0.28) : 0,
              doubleOffset: 0.9 + perspective * 0.9,
              isGhost: i >= 5,
              isSage: i === 4 || i === 6,
              bypassed: isBypassed,
              airSparkle: i === 0 ? airSparkle : 0,
              timeSec,
              strokeBoost: i === 0 ? 1.15 : 0.95,
            });
          }
        } else if (activeComp === 'graph_ember') {
          // IMG_6801 — Nearest-Neighbour Ember Constellation Graph (ZERO text/UI)
          const nodes = st.emberGraph;
          const driftAmt = minDim * 0.012;

          // Ultra-faint dark-ink rock sketches floating quietly behind the crimson hearth
          for (let i = 0; i < 6; i++) {
            const bx = (0.14 + (i % 3) * 0.36) * w;
            const by = (0.24 + Math.floor(i / 3) * 0.48) * h;
            drawDoubleEtchedGlyph(
              archive.getGlyph(st.glyphIndex + 300 + i * 29),
              bx,
              by,
              minDim * 0.19 * userScaleRef.current,
              (i - 2.5) * 0.08,
              0.24,
              look,
              { glowBlur: 0, doubleOffset: 0.8, isDarkGhost: true, bypassed: isBypassed, airSparkle: 0, timeSec }
            );
          }

          // Compute live node coordinates
          const coords = nodes.map((n, idx) => ({
            x: n.x * w + Math.sin(timeSec * 0.42 + idx * 1.3) * driftAmt,
            y: n.y * h + Math.cos(timeSec * 0.36 + idx * 0.9) * driftAmt,
          }));

          // Draw crisp white primary & dashed crimson secondary nearest-neighbour filaments
          ctx.save();
          for (let i = 0; i < nodes.length; i++) {
            const p0 = coords[i];
            const edges = nodes[i].edges;
            for (let eIdx = 0; eIdx < edges.length; eIdx++) {
              const j = edges[eIdx];
              const p1 = coords[j];
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              if (eIdx === 0) {
                ctx.setLineDash([]);
                ctx.strokeStyle = `rgba(255, 250, 246, ${(0.34 + mid * 0.24).toFixed(3)})`;
                ctx.lineWidth = 0.95;
              } else {
                ctx.setLineDash([3, 4]);
                ctx.strokeStyle = `rgba(238, 124, 108, ${(0.36 + sub * 0.25).toFixed(3)})`;
                ctx.lineWidth = 0.85;
              }
              ctx.stroke();
            }
          }
          ctx.setLineDash([]);
          ctx.restore();

          // Render crisp solid-white petroglyph nodes + subtle hub dots
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const p = coords[i];
            const isHub = i % 5 === 0;
            const g = archive.getGlyph(st.glyphIndex + n.glyphSeed);
            const gSize = minDim * n.scale * (isHub ? scaleMult * 1.18 : userScaleRef.current);

            drawDoubleEtchedGlyph(g, p.x, p.y, gSize, n.rot, isHub ? 0.99 : 0.9, look, {
              glowBlur: 0,
              doubleOffset: 0.8,
              solidFill: true,
              customInkRgb: '255,253,250',
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
              strokeBoost: 0.72,
            });

            if (isHub) {
              ctx.fillStyle = `rgba(255, 232, 220, ${(0.75 + st.beatPulse * 0.25).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(p.x, p.y, 2.2 + sub * 1.6, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (activeComp === 'graph_cosmos') {
          // IMG_6802 — Pitch-Black Chromatic Nearest-Neighbour Galaxy (Magenta / Emerald / Ice-Blue zones)
          const nodes = st.cosmosGraph;
          const sorted = archive.sortedByComplexity;
          const total = sorted.length;
          const zoneColors: [string, string, string] = [
            '236, 98, 174', // Top: warm magenta-rose (simple sun-wheels/rings)
            '74, 218, 156', // Mid: soft emerald-mint (figures/animals)
            '88, 192, 255', // Bottom: electric ice-blue (complex vessels)
          ];
          const zoneEnergies: [number, number, number] = [air, mid, sub];
          const driftAmt = minDim * 0.009;

          const coords = nodes.map((n, idx) => ({
            x: n.x * w + Math.sin(timeSec * 0.35 + idx * 1.1) * driftAmt,
            y: n.y * h + Math.cos(timeSec * 0.29 + idx * 0.8) * driftAmt,
          }));

          // Draw color-coded nearest-neighbour filaments
          ctx.save();
          ctx.lineCap = 'round';
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const p0 = coords[i];
            const rgb = zoneColors[n.zone];
            const energy = zoneEnergies[n.zone];
            for (const j of n.edges) {
              const p1 = coords[j];
              const sameZone = nodes[j].zone === n.zone;
              ctx.strokeStyle = `rgba(${rgb}, ${(sameZone ? 0.34 + energy * 0.32 : 0.16).toFixed(3)})`;
              ctx.lineWidth = sameZone ? 0.9 + energy * 0.55 : 0.6;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
          }
          ctx.restore();

          // Draw real complexity-stratified crisp white petroglyphs
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const p = coords[i];
            const bandLo = n.zone === 0 ? 0.03 : n.zone === 1 ? 0.38 : 0.74;
            const bandHi = n.zone === 0 ? 0.24 : n.zone === 1 ? 0.66 : 0.97;
            const frac = bandLo + ((n.glyphSeed * 0.067 + (st.glyphIndex % 97) * 0.003) % 1) * (bandHi - bandLo);
            const sortedPos = Math.min(total - 1, Math.max(0, Math.floor(frac * total)));
            const g = archive.getGlyph(sorted[sortedPos]);
            const pulseBoost = 1 + zoneEnergies[n.zone] * 0.14;

            drawDoubleEtchedGlyph(
              g,
              p.x,
              p.y,
              minDim * n.scale * userScaleRef.current * pulseBoost,
              n.rot,
              0.94,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.7,
                solidFill: true,
                customInkRgb: '252,254,255',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
                strokeBoost: 0.65,
              }
            );
          }
        } else if (activeComp === 'matrix') {
          // IMG_6804 — Pure Archival White 5x10 Morphological Evolution Matrix + Vermilion-Red Lineage Thread
          const cols = 5;
          const rows = 10;
          const sorted = archive.sortedByComplexity;
          const total = sorted.length;
          const padX = w * 0.09;
          const padY = h * 0.065;
          const cellW = (w - padX * 2) / cols;
          const cellH = (h - padY * 2) / rows;
          const glyphSz = Math.min(cellW, cellH) * 0.68 * userScaleRef.current;

          // Deterministic weaving column index per row for the red morphological lineage path
          const lineageCols = [2, 1, 2, 3, 2, 1, 2, 3, 4, 2];
          const activeRow = st.lineageStep % rows;
          const offsetShift = (st.glyphIndex % 41) * 3;

          // 1. Draw the 50 complexity-ordered carvings in stark black archival ink
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const cellIdx = r * cols + c;
              const frac = 0.03 + (cellIdx / (rows * cols - 1)) * 0.94;
              const sortedPos = Math.min(total - 1, Math.max(0, Math.floor(frac * total) + offsetShift) % total);
              const g = archive.getGlyph(sorted[sortedPos]);
              const cx = padX + (c + 0.5) * cellW;
              const cy = padY + (r + 0.5) * cellH;
              const isSelected = r === activeRow && c === lineageCols[r];

              drawDoubleEtchedGlyph(
                g,
                cx,
                cy,
                glyphSz * (isSelected ? 1.12 + st.beatPulse * 0.08 : 1),
                0,
                isSelected ? 1 : 0.92,
                look,
                {
                  glowBlur: 0,
                  doubleOffset: 0.7,
                  solidFill: true,
                  customInkRgb: isSelected ? '200,56,42' : '20,20,24',
                  bypassed: isBypassed,
                  airSparkle: 0,
                  timeSec,
                  strokeBoost: 0.68,
                }
              );
            }
          }

          // 2. Draw razor-thin vermilion-red connecting lineage path + tiny red vertex dots
          ctx.save();
          ctx.strokeStyle = 'rgba(204, 62, 46, 0.86)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          for (let r = 0; r < rows; r++) {
            const vx = padX + (lineageCols[r] + 0.5) * cellW;
            const vy = padY + (r + 0.5) * cellH;
            if (r === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.stroke();

          for (let r = 0; r < rows; r++) {
            const vx = padX + (lineageCols[r] + 0.5) * cellW;
            const vy = padY + (r + 0.5) * cellH;
            const isNow = r === activeRow;
            ctx.fillStyle = '#CC3E2E';
            ctx.beginPath();
            ctx.arc(vx, vy, isNow ? 3.8 + st.beatPulse * 1.8 : 2.3, 0, Math.PI * 2);
            ctx.fill();
            if (isNow) {
              ctx.strokeStyle = 'rgba(204, 62, 46, 0.45)';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(vx, vy, 9 + sub * 6, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          ctx.restore();
        } else if (activeComp === 'monolith_tree') {
          // IMG_6805 — Crisp Archival Paper Monumental Black Silhouette Embracing a Branching Archive Tree
          const heroG = archive.getGlyph(st.glyphIndex);
          // Colossal stark black monolith framing the left/top edge
          drawDoubleEtchedGlyph(
            heroG,
            w * 0.24,
            h * 0.52,
            minDim * 0.94 * scaleMult,
            -0.06 + Math.sin(timeSec * 0.2) * 0.015,
            0.98,
            look,
            {
              glowBlur: 0,
              doubleOffset: 0.9,
              solidFill: true,
              customInkRgb: '14,14,18',
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
              strokeBoost: 1.05,
            }
          );

          // Delicate nearest-neighbour archive tree blooming in the right negative space
          const nodes = st.monolithTree;
          const driftAmt = minDim * 0.008;
          const coords = nodes.map((n, idx) => ({
            x: n.x * w + Math.sin(timeSec * 0.34 + idx) * driftAmt,
            y: n.y * h + Math.cos(timeSec * 0.28 + idx * 0.9) * driftAmt,
          }));

          ctx.save();
          ctx.strokeStyle = `rgba(22, 22, 28, ${(0.34 + mid * 0.22).toFixed(3)})`;
          ctx.lineWidth = 0.85;
          for (let i = 0; i < nodes.length; i++) {
            const p0 = coords[i];
            for (const j of nodes[i].edges) {
              const p1 = coords[j];
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
          }
          ctx.restore();

          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const p = coords[i];
            const g = archive.getGlyph(st.glyphIndex + 40 + n.glyphSeed);
            drawDoubleEtchedGlyph(g, p.x, p.y, minDim * n.scale * userScaleRef.current, n.rot, 0.94, look, {
              glowBlur: 0,
              doubleOffset: 0.6,
              solidFill: true,
              customInkRgb: '18,18,22',
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
              strokeBoost: 0.65,
            });
          }
        } else if (activeComp === 'frame_tunnel') {
          // IMG_6725 — Recursive Concentric Dark Architectural Frames + Orbiting Kinetic White Carving Shards
          const cx = w * 0.5;
          const cy = h * 0.52;
          const baseW = minDim * 0.9;
          const baseH = minDim * 0.68;

          // 6 nested receding charcoal architectural bevel frames (zero cloudy bloom)
          ctx.save();
          for (let i = 0; i < 6; i++) {
            const ratio = Math.pow(0.68, i) * (1 + sub * 0.03 * (6 - i) * 0.2);
            const fw = baseW * ratio;
            const fh = baseH * ratio;
            const x0 = cx - fw * 0.5;
            const y0 = cy - fh * 0.5;

            ctx.strokeStyle = `rgba(38, 40, 44, ${(0.72 - i * 0.06).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.2, (7 - i) * 1.45);
            ctx.strokeRect(x0, y0, fw, fh);

            ctx.strokeStyle = `rgba(74, 78, 84, ${(0.34 - i * 0.03).toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.strokeRect(x0 + 3, y0 + 3, Math.max(2, fw - 6), Math.max(2, fh - 6));
          }
          ctx.restore();

          // Tiny razor-sharp centered petroglyph inside the innermost portal
          const coreG = archive.getGlyph(st.glyphIndex);
          drawDoubleEtchedGlyph(coreG, cx, cy, minDim * 0.095 * breath, 0, 0.96, look, {
            glowBlur: 0,
            doubleOffset: 0.65,
            customInkRgb: '240,244,246',
            bypassed: isBypassed,
            airSparkle: airSparkle * 0.6,
            timeSec,
            strokeBoost: 0.92,
          });

          // Kinetic orbiting ring of crisp white & dashed carving stroke-segments pulled from real carvings
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const shardGlyphCount = 6;
          for (let gIdx = 0; gIdx < shardGlyphCount; gIdx++) {
            const sg = archive.getGlyph(st.glyphIndex + gIdx * 13);
            const segs = sg.segments;
            const segLimit = Math.min(8, segs.length);
            for (let s = 0; s < segLimit; s++) {
              const seg = segs[(s * 2) % segs.length];
              if (seg.length < 4) continue;
              const slotIndex = gIdx * 8 + s;
              const ang = (slotIndex / (shardGlyphCount * 8)) * Math.PI * 2 + timeSec * (playing ? 0.14 : 0.04) * (slotIndex % 2 === 0 ? 1 : -0.7);
              const rx = baseW * (0.24 + (slotIndex % 4) * 0.055) * breath;
              const ry = baseH * (0.24 + ((slotIndex + 2) % 4) * 0.055) * breath;
              const sx = cx + Math.cos(ang) * rx;
              const sy = cy + Math.sin(ang) * ry;
              const sc = (minDim * 0.0046) * (0.85 + (slotIndex % 3) * 0.25);
              const isDashed = slotIndex % 5 === 0;
              const isBright = slotIndex % 3 !== 2;

              ctx.save();
              ctx.translate(sx, sy);
              ctx.rotate(ang + Math.PI * 0.5);
              ctx.strokeStyle = isBright
                ? `rgba(255, 255, 255, ${(0.88 + st.beatPulse * 0.12).toFixed(3)})`
                : 'rgba(130, 146, 148, 0.52)';
              ctx.lineWidth = isBright ? 1.85 : 1.05;
              ctx.setLineDash(isDashed ? [3, 4] : []);
              ctx.beginPath();
              ctx.moveTo((seg[0] - 50) * sc, (seg[1] - 50) * sc);
              for (let k = 2; k < seg.length; k += 2) {
                ctx.lineTo((seg[k] - 50) * sc, (seg[k + 1] - 50) * sc);
              }
              ctx.stroke();
              ctx.restore();
            }
          }
          ctx.setLineDash([]);
          ctx.restore();

          // Two sparse pale-slate sentinel carvings drifting outside the outer frame
          drawDoubleEtchedGlyph(
            archive.getGlyph(st.glyphIndex + 41),
            w * 0.94,
            h * 0.53,
            minDim * 0.12,
            0.18,
            0.66,
            look,
            { glowBlur: 0, doubleOffset: 0.7, customInkRgb: '146,166,168', bypassed: isBypassed, airSparkle: 0, timeSec }
          );
          drawDoubleEtchedGlyph(
            archive.getGlyph(st.glyphIndex + 73),
            w * 0.5,
            h * 0.76,
            minDim * 0.1,
            0,
            0.62,
            look,
            { glowBlur: 0, doubleOffset: 0.7, customInkRgb: '146,166,168', bypassed: isBypassed, airSparkle: 0, timeSec }
          );
        } else if (activeComp === 'sentinel') {
          // 100% Real-Archive NN-Walk Sentinel surrounded by morphing companions — ZERO clipart, ZERO drift, ZERO pulse!
          const panDx = st.smoothStereoPan * minDim * 0.026 * react;

          for (let i = 0; i < SENTINEL_CROWD_SLOTS.length; i++) {
            const s = SENTINEL_CROWD_SLOTS[i];
            const bin = tel.postBins[Math.floor((i / SENTINEL_CROWD_SLOTS.length) * tel.postBins.length)] ?? 0;
            const streamMod = i % 3;
            const stemLum =
              streamMod === 0
                ? clamp(r.bassEnv * 0.75 + r.bassHit * 0.55, 0, 1)
                : streamMod === 1
                ? clamp(r.melodyHit * 0.75 + r.vocalEnv * 0.55, 0, 1)
                : clamp(r.snareHit * 0.7 + r.hatHit * 0.65 + bin * 0.3, 0, 1);
            const sx = s.x * w + panDx * (0.4 + s.y * 0.4);
            const sy = s.y * h;
            const depthAlpha = clamp(0.46 + (1 - s.y * 0.25) * 0.34 + stemLum * 0.22, 0.46, 0.98);
            const rgbVal = Math.round(clamp(146 + stemLum * 104, 146, 255));
            const sz = minDim * s.scale * effectiveUserScale;

            const walkPos =
              streamMod === 0
                ? archive.getFamilyStart('boats') + st.bassWalkF - i * 2
                : streamMod === 1
                ? archive.getFamilyStart('animals') + st.melodyWalkF - i * 2
                : archive.getFamilyStart('symbols') + st.hatWalkF - i * 2;
            const g = archive.getWalkGlyph(walkPos);
            drawSolidArchival(g, sx, sy, sz, s.rot, depthAlpha, `${rgbVal},${rgbVal},${rgbVal}`, 0.8, false, false);
          }

          // Colossal foreground chalk-white NN-Walk sentinel with linocut cutout halo — freezes when kick stops!
          const heroG = archive.getWalkGlyph(archive.getFamilyStart('humans') + st.kickWalkF);
          const heroX = w * 0.23 - panDx * 0.4;
          const heroY = h * 0.77;
          const heroSz = Math.max(minDim * 0.94, h * 0.56) * effectiveUserScale;
          const heroRot = -0.04 + st.smoothStereoPan * 0.03;
          if (st.xrayReveal > 0.38) {
            drawHollowArchival(heroG, heroX, heroY, heroSz, heroRot, 1.0, '255,255,255', st.snareFlip);
          } else {
            drawSolidArchival(heroG, heroX, heroY, heroSz, heroRot, 0.99, '255,255,255', 1.15, st.snareFlip, true);
          }
        } else if (activeComp === 'outline_river') {
          // Hollow Outlined NN-Walk Diagonal Procession — 100% real carvings, ZERO drift, ZERO pulse!
          const steps = 12;
          const headPos = archive.getFamilyStart('humans') + st.kickWalkF + st.melodyWalkF * 0.65;

          for (let i = steps - 1; i >= 0; i--) {
            const t = i / (steps - 1);
            const persp = Math.pow(1 - t, 1.65);
            const bin = tel.postBins[Math.floor(t * (tel.postBins.length - 1))] ?? 0.08;
            const sCurve = Math.sin(t * Math.PI * 2.2 + st.melodyPhase * 0.55) * w * 0.055;
            const px = w * (0.17 + t * 0.78) + sCurve + st.smoothStereoPan * minDim * 0.024 * react;
            const py = h * (0.83 - t * 0.75);
            const gSize =
              (i === 0 ? Math.max(minDim * 0.62, h * 0.35) : minDim * (0.055 + persp * 0.30)) *
              effectiveUserScale;
            const g = archive.getWalkGlyph(headPos - i * 2);
            const isNear = i <= 3;
            const rimRgb = isNear || bin > 0.52 ? '255,255,255' : '152,158,162';
            const alpha = clamp(0.32 + persp * 0.65 + bin * 0.18, 0.28, 1.0);

            drawDoubleEtchedGlyph(g, px, py, gSize, -0.06 + t * 0.14, alpha, look, {
              glowBlur: 0,
              doubleOffset: 0.8,
              hollowOutline: true,
              flipX: st.snareFlip && i % 2 === 1,
              customInkRgb: rimRgb,
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
              strokeBoost: i === 0 ? 1.42 : isNear ? 1.05 : 0.78,
            });
          }
        } else if (activeComp === 'diagonal_ascent') {
          // Perspective Chalk NN-Walk Diagonal Ascent — ZERO pulse, ZERO lines!
          const steps = 12;
          const beaconIdx = 2 + (r.kickCount % 6);
          const headPos = archive.getFamilyStart('humans') + st.kickWalkF + st.melodyWalkF * 0.5;

          for (let i = steps - 1; i >= 0; i--) {
            const t = i / (steps - 1);
            const persp = Math.pow(1 - t, 1.72);
            const isHero = i === 0;
            const isBeacon = i === beaconIdx;
            const px =
              w * (0.23 + t * 0.72) +
              Math.sin(t * Math.PI * 1.6) * w * 0.025 +
              (i === 5 ? w * 0.055 : 0) +
              st.smoothStereoPan * minDim * 0.02 * react;
            const py = h * (0.80 - t * 0.735);
            const baseSz = isHero
              ? Math.max(minDim * 0.56, h * 0.31)
              : minDim * (0.045 + persp * 0.25) * (isBeacon ? 1.24 : 1);
            const gSize = baseSz * effectiveUserScale;
            const g = archive.getWalkGlyph(headPos - i * 2);

            drawSolidArchival(
              g,
              px,
              py,
              gSize,
              -0.05 + t * 0.08,
              isHero || isBeacon ? 0.99 : clamp(0.45 + persp * 0.4, 0.42, 0.92),
              isHero || isBeacon ? '255,255,255' : '136,140,146',
              isHero ? 1.15 : isBeacon ? 1.05 : 0.74,
              st.snareFlip && i % 2 === 1,
              isHero || isBeacon
            );
          }
        } else if (activeComp === 'vertical_twin') {
          // Monumental Mirrored Chalk-White NN-Walk Totem — strictly audio-gated!
          const cx = w * 0.5 + st.smoothStereoPan * minDim * 0.024 * react;
          const cy = h * 0.5;
          const twinSize = Math.min(w * 0.66, h * 0.44) * effectiveUserScale;
          const halfOffset = twinSize * 0.46;
          const heroG = archive.getWalkGlyph(archive.getFamilyStart('humans') + st.kickWalkF + st.melodyWalkF * 0.35);
          const stereoTilt = st.smoothStereoPan * 0.07 * react;

          drawSolidArchival(
            archive.getWalkGlyph(archive.getFamilyStart('animals') + st.snareWalkF),
            w * 0.89,
            h * 0.12,
            minDim * 0.115 * effectiveUserScale,
            0.03,
            clamp(0.72 + r.snareHit * 0.28, 0.72, 1.0),
            r.snareHit > 0.4 ? '235,238,242' : '126,130,136',
            0.74
          );
          drawSolidArchival(
            archive.getWalkGlyph(archive.getFamilyStart('symbols') + st.hatWalkF),
            w * 0.11,
            h * 0.89,
            minDim * 0.115 * effectiveUserScale,
            -0.04,
            clamp(0.72 + r.hatHit * 0.28, 0.72, 1.0),
            r.hatHit > 0.4 ? '235,238,242' : '126,130,136',
            0.74
          );

          drawDoubleEtchedGlyph(heroG, cx, cy - halfOffset * 0.92, twinSize * 1.06, stereoTilt, 0.99, look, {
            glowBlur: 0,
            doubleOffset: 0.9,
            solidFill: true,
            cutoutHalo: true,
            flipX: st.snareFlip,
            customInkRgb: '255,255,255',
            bypassed: isBypassed,
            airSparkle: 0,
            timeSec,
            strokeBoost: 1.15,
          });
          drawDoubleEtchedGlyph(heroG, cx, cy + halfOffset * 0.92, twinSize * 1.06, -stereoTilt, 0.99, look, {
            glowBlur: 0,
            doubleOffset: 0.9,
            solidFill: true,
            cutoutHalo: true,
            flipY: true,
            flipX: !st.snareFlip,
            customInkRgb: '255,255,255',
            bypassed: isBypassed,
            airSparkle: 0,
            timeSec,
            strokeBoost: 1.15,
          });
        } else if (activeComp === 'cross_rosette') {
          // 100% Real-Archive 4-Fold Rosette — ZERO drawn fans, ZERO fake drift!
          const cx = w * 0.5;
          const cy = h * 0.5;
          const rotSnap = st.snareSnap * 0.22 + st.smoothStereoPan * 0.06 * react;
          const cardR = minDim * 0.22 * effectiveUserScale;
          const diagR = minDim * 0.40 * effectiveUserScale;

          const diagG = archive.getWalkGlyph(archive.getFamilyStart('symbols') + st.hatWalkF);
          const cardG = archive.getWalkGlyph(archive.getFamilyStart('humans') + st.kickWalkF + st.melodyWalkF * 0.4);

          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25 - rotSnap * 0.5;
            const lum = Math.round(clamp(140 + r.hatHit * 110 + r.melodyHit * 60, 140, 255));
            drawSolidArchival(
              diagG,
              cx + Math.cos(a) * diagR,
              cy + Math.sin(a) * diagR,
              minDim * 0.17 * effectiveUserScale,
              a + Math.PI * 0.5,
              0.88,
              `${lum},${lum},${lum}`,
              0.86,
              i % 2 === 1,
              true
            );
          }

          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 - Math.PI * 0.5 + rotSnap;
            if (st.xrayReveal > 0.42) {
              drawHollowArchival(
                cardG,
                cx + Math.cos(a) * cardR,
                cy + Math.sin(a) * cardR,
                minDim * 0.34 * effectiveUserScale,
                a + Math.PI * 0.5,
                1.0,
                '255,255,255',
                (i % 2 === 0) !== st.snareFlip
              );
            } else {
              drawSolidArchival(
                cardG,
                cx + Math.cos(a) * cardR,
                cy + Math.sin(a) * cardR,
                minDim * 0.34 * effectiveUserScale,
                a + Math.PI * 0.5,
                0.99,
                '255,255,255',
                1.05,
                (i % 2 === 0) !== st.snareFlip,
                true
              );
            }
          }
        } else if (activeComp === 'triskelion') {
          // 100% Real-Archive 3-Fold Sacred Triskelion — ZERO fake totems, ZERO fake drift!
          const cx = w * 0.5;
          const cy = h * 0.5;
          const rot = st.kickSpin * 0.28 + st.snareSnap * 0.24;
          const armR = minDim * 0.22 * effectiveUserScale;

          const armGlyph = archive.getWalkGlyph(archive.getFamilyStart('humans') + st.kickWalkF + st.melodyWalkF * 0.4);
          const satA = archive.getWalkGlyph(archive.getFamilyStart('animals') + st.melodyWalkF);
          const satB = archive.getWalkGlyph(archive.getFamilyStart('boats') + st.snareWalkF);
          const satC = archive.getWalkGlyph(archive.getFamilyStart('symbols') + st.hatWalkF);

          drawSolidArchival(satA, cx - minDim * 0.29, cy - minDim * 0.18, minDim * 0.14 * effectiveUserScale, 0, clamp(0.75 + r.vocalEnv * 0.25, 0.75, 1), r.melodyHit > 0.4 ? '245,248,255' : '146,150,156', 0.82);
          drawSolidArchival(satB, cx + minDim * 0.31, cy - minDim * 0.05, minDim * 0.14 * effectiveUserScale, 0, clamp(0.75 + r.snareHit * 0.25, 0.75, 1), r.snareHit > 0.4 ? '245,248,255' : '146,150,156', 0.82, st.snareFlip);
          drawSolidArchival(satC, cx + minDim * 0.12 + st.smoothStereoPan * 14 * react, cy + minDim * 0.31, minDim * 0.14 * effectiveUserScale, 0, clamp(0.75 + r.hatHit * 0.25, 0.75, 1), r.hatHit > 0.4 ? '245,248,255' : '146,150,156', 0.82);

          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 - Math.PI * 0.5 + rot;
            if (st.xrayReveal > 0.42) {
              drawHollowArchival(
                armGlyph,
                cx + Math.cos(a) * armR,
                cy + Math.sin(a) * armR,
                minDim * 0.34 * effectiveUserScale,
                a + Math.PI * 0.5,
                1.0,
                '255,255,255',
                st.snareFlip
              );
            } else {
              drawSolidArchival(
                armGlyph,
                cx + Math.cos(a) * armR,
                cy + Math.sin(a) * armR,
                minDim * 0.34 * effectiveUserScale,
                a + Math.PI * 0.5,
                0.99,
                '255,255,255',
                1.08,
                st.snareFlip,
                true
              );
            }
          }
        } else if (activeComp === 'cosmogram_swarm') {
          // 100% Real-Archive Dense Tapered Swarm — ZERO clipart, ZERO fake drift!
          const slots = st.swarmSlots;
          for (let i = 0; i < slots.length; i++) {
            const slot = slots[i];
            const bin = tel.postBins[Math.floor(slot.x * (tel.postBins.length - 1))] ?? 0.08;
            const sx = slot.x * w + st.smoothStereoPan * minDim * 0.015 * react;
            const sy = slot.y * h;
            const isFocal = slot.tier === 'focal';
            const gSize = minDim * slot.scale * effectiveUserScale;
            const alpha = clamp((isFocal ? 0.98 : slot.tier === 'mid' ? 0.82 : 0.56) + bin * 0.2, 0.52, 1.0);
            const rgb = isFocal || bin > 0.54 ? '255,255,255' : slot.tier === 'mid' ? '210,214,218' : '142,146,152';

            const stream = i % 4;
            const walkPos =
              stream === 0
                ? archive.getFamilyStart('humans') + st.kickWalkF
                : stream === 1
                ? archive.getFamilyStart('animals') + st.melodyWalkF
                : stream === 2
                ? archive.getFamilyStart('boats') + st.snareWalkF
                : archive.getFamilyStart('symbols') + st.hatWalkF;
            const g = archive.getWalkGlyph(walkPos - (i % 16));
            drawSolidArchival(g, sx, sy, gSize, slot.rot, alpha, rgb, isFocal ? 0.95 : 0.68, false, isFocal);
          }
        } else if (activeComp === 'chorus_clash') {
          // 6 Monumental Solid Chalk-White NN-Walk Giants mapped 1-to-1 to Kick, Bass, Snare, Vocals, Melody, Hi-Hat — 100% real carvings!
          const innerCompanions = [
            { x: 0.69, y: 0.09, s: 0.085, o: 1 },
            { x: 0.84, y: 0.145, s: 0.115, o: 2 },
            { x: 0.46, y: 0.24, s: 0.095, o: 3 },
            { x: 0.23, y: 0.39, s: 0.095, o: 4 },
            { x: 0.48, y: 0.50, s: 0.105, o: 5 },
            { x: 0.64, y: 0.48, s: 0.10, o: 6 },
            { x: 0.37, y: 0.56, s: 0.095, o: 7 },
            { x: 0.60, y: 0.57, s: 0.09, o: 8 },
            { x: 0.34, y: 0.63, s: 0.085, o: 9 },
            { x: 0.80, y: 0.78, s: 0.09, o: 10 },
          ];
          for (let i = 0; i < innerCompanions.length; i++) {
            const ic = innerCompanions[i];
            const sx = ic.x * w + st.smoothStereoPan * minDim * 0.016 * react;
            const sy = ic.y * h;
            const sz = minDim * ic.s * effectiveUserScale;
            const g = archive.getWalkGlyph(archive.getFamilyStart('symbols') + st.hatWalkF - ic.o * 2);
            drawSolidArchival(g, sx, sy, sz, (i % 2 === 0 ? 1 : -1) * 0.04, 0.78, '142,146,152', 0.74);
          }

          // 6 monumental NN-Walk giants — each walking at its own instrument's cadence, ZERO scale pulse!
          const giants = [
            { x: 0.25, y: 0.21, s: 0.43, rot: -0.08, walk: archive.getFamilyStart('boats') + st.snareWalkF, lum: clamp(r.snareHit * 0.6 + r.snareEnv * 0.4, 0, 1) },
            { x: 0.76, y: 0.32, s: 0.43, rot: 0.06, walk: archive.getFamilyStart('symbols') + st.hatWalkF, lum: clamp(r.hatHit * 0.6 + r.hatEnv * 0.4, 0, 1) },
            { x: 0.48, y: 0.37, s: 0.27, rot: -0.03, walk: archive.getFamilyStart('animals') + st.melodyWalkF, lum: clamp(r.vocalEnv * 0.7 + r.melodyHit * 0.4, 0, 1) },
            { x: 0.18, y: 0.61, s: 0.43, rot: 0.04, walk: archive.getFamilyStart('hybrids') + st.kickWalkF * 0.85, lum: clamp(r.bassEnv * 0.7 + r.bassHit * 0.4, 0, 1) },
            { x: 0.79, y: 0.65, s: 0.43, rot: -0.07, walk: archive.getFamilyStart('animals') + st.melodyWalkF * 0.9 - 6, lum: clamp(r.melodyHit * 0.7 + r.snareHit * 0.4, 0, 1) },
            { x: 0.46, y: 0.89, s: 0.54, rot: 0.0, walk: archive.getFamilyStart('humans') + st.kickWalkF, lum: clamp(r.kickHit * 0.7 + r.kickEnv * 0.4, 0, 1) },
          ];
          for (let i = 0; i < giants.length; i++) {
            const gi = giants[i];
            const g = archive.getWalkGlyph(gi.walk);
            const lumVal = Math.round(clamp(225 + gi.lum * 30, 225, 255));
            drawDoubleEtchedGlyph(
              g,
              gi.x * w,
              gi.y * h,
              minDim * gi.s * effectiveUserScale,
              gi.rot,
              0.99,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.9,
                solidFill: true,
                flipX: i === 0 ? st.snareFlip : false,
                customInkRgb: `${lumVal},${lumVal},${lumVal}`,
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
                strokeBoost: 1.12,
              }
            );
          }
        } else if (activeComp === 'lattice') {
          // 8C073347.png — Staggered 2-3-2-3-2-3-2 Dusk Ochre Sun-Wheel Lattice with blazing center glyph
          const rowDefs = [2, 3, 2, 3, 2, 3, 2];
          const rowsCount = rowDefs.length;
          const cyCenter = h * 0.5;
          const cxCenter = w * 0.5;
          const stepY = h * 0.122;
          const stepX = minDim * 0.285 * clamp(0.88 + (widthNorm - 1) * 0.22, 0.78, 1.18);
          const baseGlyph = archive.getGlyph(st.glyphIndex);
          const altGlyph = archive.getGlyph(st.glyphIndex + 11);

          for (let r = 0; r < rowsCount; r++) {
            const count = rowDefs[r];
            const y = cyCenter + (r - (rowsCount - 1) / 2) * stepY;
            for (let c = 0; c < count; c++) {
              const x = cxCenter + (c - (count - 1) / 2) * stepX;
              const isCore = r === 3 && c === 1;
              const distNorm = Math.hypot((x - cxCenter) / (minDim * 0.45), (y - cyCenter) / (h * 0.42));
              const radialBrightness = clamp(1 - distNorm * 0.72, 0.24, 1);
              const g = isCore ? baseGlyph : (r + c) % 4 === 0 ? altGlyph : baseGlyph;
              const sz = minDim * (isCore ? 0.24 * scaleMult : 0.195 * userScaleRef.current);

              const inkRgb = isCore
                ? '255,254,248'
                : radialBrightness > 0.6
                ? '242,204,142'
                : '148,124,94';

              drawDoubleEtchedGlyph(
                g,
                x,
                y,
                sz,
                Math.sin(timeSec * 0.22 + r * 0.4) * 0.028,
                isCore ? 0.99 : clamp(radialBrightness + 0.12, 0.28, 0.92),
                look,
                {
                  glowBlur: isCore ? glowBlur * 1.1 : 0,
                  doubleOffset: isCore ? 1.4 : 0.95,
                  customInkRgb: inkRgb,
                  customGlowRgb: isCore ? '246,184,96' : undefined,
                  bypassed: isBypassed,
                  airSparkle: isCore ? airSparkle * 0.75 : 0,
                  timeSec,
                  strokeBoost: isCore ? 1.28 : 0.94,
                }
              );
            }
          }
        } else if (activeComp === 'quartet') {
          // 6E01316B.png — 4-Fold Twilight Rotational Quartet + 4 Huge Ultra-Faint Perimeter Ghosts
          const cx = w * 0.5;
          const cy = h * 0.5;
          const g = archive.getGlyph(st.glyphIndex);
          const outerG = archive.getGlyph(st.glyphIndex + 17);
          const sway = Math.sin(timeSec * 0.35) * 0.04;

          // 4 monumental faint perimeter ghosts in the twilight plum corners
          const cornerOffsets = [
            { dx: -0.34, dy: -0.32, rot: -0.15 },
            { dx: 0.34, dy: -0.32, rot: 0.15 },
            { dx: 0.34, dy: 0.32, rot: 0.12 },
            { dx: -0.34, dy: 0.32, rot: -0.12 },
          ];
          for (const co of cornerOffsets) {
            drawDoubleEtchedGlyph(
              outerG,
              cx + co.dx * w,
              cy + co.dy * h,
              minDim * 0.44 * userScaleRef.current,
              co.rot,
              0.16,
              look,
              {
                glowBlur: 0,
                doubleOffset: 1.0,
                isGhost: true,
                customInkRgb: '216,198,236',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              }
            );
          }

          // Tight 2x2 90-degree rotational quartet dead-center
          const qRad = minDim * 0.16 * breath;
          for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
            const qx = cx + Math.cos(ang) * qRad;
            const qy = cy + Math.sin(ang) * qRad;
            drawDoubleEtchedGlyph(
              g,
              qx,
              qy,
              minDim * 0.27 * scaleMult,
              i * (Math.PI * 0.5) + sway,
              0.98,
              look,
              {
                glowBlur: glowBlur * 0.85,
                doubleOffset,
                customInkRgb: '255,253,255',
                customGlowRgb: '204,174,234',
                bypassed: isBypassed,
                airSparkle: airSparkle * 0.55,
                timeSec,
                strokeBoost: 1.15,
              }
            );
          }
        } else if (activeComp === 'zigzag') {
          // 1F2275B9.png — Staggered 7-Step Zig-Zag Echoing Dancers on Twilight Plum
          const steps = 7;
          const g = archive.getGlyph(st.glyphIndex);
          const satG = archive.getGlyph(st.glyphIndex + 23);
          const zigzagAmp = minDim * 0.155 * clamp(0.88 + (widthNorm - 1) * 0.24, 0.75, 1.22);
          const scrollPhase = Math.sin(timeSec * (playing ? 1.1 : 0.35)) * minDim * 0.014;

          // Subtle diagonal flanking miniature vessels
          const flanks = [
            { x: 0.14, y: 0.34, rot: -0.2 },
            { x: 0.86, y: 0.42, rot: 0.2 },
            { x: 0.16, y: 0.68, rot: 0.18 },
            { x: 0.84, y: 0.72, rot: -0.18 },
          ];
          for (const fl of flanks) {
            drawDoubleEtchedGlyph(satG, fl.x * w, fl.y * h, minDim * 0.11, fl.rot, 0.26, look, {
              glowBlur: 0,
              doubleOffset: 0.7,
              isGhost: true,
              customInkRgb: '214,200,236',
              bypassed: isBypassed,
              airSparkle: 0,
              timeSec,
            });
          }

          for (let i = 0; i < steps; i++) {
            const t = i / (steps - 1);
            const side = i % 2 === 0 ? -1 : 1;
            const px = w * 0.5 + side * zigzagAmp + side * scrollPhase;
            const py = h * (0.12 + t * 0.76);
            const centerFocus = 1 - Math.abs(t - 0.5) * 1.15;
            const sz = minDim * (0.165 + centerFocus * 0.045) * scaleMult;

            // Translucent offset motion-echo slightly behind each figure
            drawDoubleEtchedGlyph(
              g,
              px - side * minDim * 0.036,
              py - minDim * 0.012,
              sz * 0.96,
              side * 0.06,
              0.32,
              look,
              {
                glowBlur: 0,
                doubleOffset: 0.75,
                isGhost: true,
                customInkRgb: '216,198,240',
                bypassed: isBypassed,
                airSparkle: 0,
                timeSec,
              }
            );

            // Crisp luminous foreground dancer
            drawDoubleEtchedGlyph(
              g,
              px,
              py,
              sz,
              side * 0.04,
              clamp(0.68 + centerFocus * 0.32, 0.58, 0.99),
              look,
              {
                glowBlur: centerFocus > 0.45 ? glowBlur * 0.75 : 0,
                doubleOffset: 1.1,
                customInkRgb: '255,253,255',
                customGlowRgb: centerFocus > 0.45 ? '198,170,232' : undefined,
                bypassed: isBypassed,
                airSparkle: centerFocus > 0.6 ? airSparkle * 0.5 : 0,
                timeSec,
                strokeBoost: 1.08,
              }
            );
          }
        }
        if (confluenceCue && currentCollection !== 'all' && COLLECTION_BLIND_SCENES.has(activeComp)) {
          for (let i = first; i < captured.length; i++) {
            const n = captured[i];
            captured[i] = {
              ...n,
              glyph: archive.getGlyph(archive.resolveInCollection(n.glyph.archiveIndex ?? i, currentCollection)),
            };
          }
        }
        };
        if (confluenceSplit) {
          const rightCollection =
            (chosenCollection ?? 'all') === 'all' ? confluenceSplit.collection : currentCollection;
          const pw = stacked ? w : w / 2;
          const ph = stacked ? h / 2 : h;
          if (confluenceSplit.solo !== 'right') runScene(activeComp, currentCollection, pw, ph);
          splitIndex = captured.length;
          if (!confluenceSplit.mirror && confluenceSplit.solo !== 'left') {
            runScene(confluenceSplit.composition ?? activeComp, rightCollection, pw, ph);
          }
        } else {
          runScene(activeComp, currentCollection, w, h);
          if (effectiveMorphTarget && effectiveMorphBlend > 0.001) {
            morphSplitIndex = captured.length;
            runScene(effectiveMorphTarget, effectiveMorphCollection, w, h);
          }
        }
        ctx.restore(); // End stereo binaural parallax layer
      }

      if (activeLookId === 'void') {
        const echo = confluenceShot?.echo ?? 0;
        ctx.fillStyle = echo > 0 ? `rgba(0,0,0,${(1 - echo).toFixed(3)})` : '#000000';
        ctx.fillRect(0, 0, w, h);
        if ((confluenceCue || confluenceTrackActive) && !confluenceBlackout) {
          const mistAlpha = computeConfluenceObsidianMistAlpha({
            playing,
            trackTime,
            sincePulse:
              confluencePulse?.sincePulse ??
              (playing && st.lastOnsetTime > 0 ? Math.max(0, timeSec - st.lastOnsetTime) : 0.8),
            energy: confluenceShot?.energy ?? (0.75 + adaptiveDirective.stems.kick * 0.45),
            lowEnergy: Math.max(low, adaptiveDirective.stems.bass * 0.65),
            midEnergy: Math.max(mid, adaptiveDirective.stems.voice * 0.6),
            blackout: confluenceBlackout,
          });
          if (mistAlpha > 0.004) {
            const mistRadius = Math.min(w, h) * 0.54;
            const mistGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, mistRadius);
            mistGrad.addColorStop(0, `rgba(210, 224, 242, ${mistAlpha})`);
            mistGrad.addColorStop(0.55, `rgba(182, 200, 224, ${(mistAlpha * 0.36).toFixed(4)})`);
            mistGrad.addColorStop(1, 'rgba(182, 200, 224, 0)');
            ctx.fillStyle = mistGrad;
            ctx.fillRect(0, 0, w, h);
          }
        }
      } else {
        drawBackground(w, h, look, displayPrimaryComp, timeSec, sub, grNorm, eqSubNorm, isBypassed);
      }
      const layout=separationFrame(separationProp??DEFAULT_SOUND_SEPARATION);
      const jumpSteps=confluenceShot?confluenceCue?.jump:undefined;
      const jumpZoom=jumpSteps?jumpSteps[Math.floor(effectiveConfluenceKicks/(confluenceCue?.jumpEvery??2))%jumpSteps.length]:1;
      const zoom=(confluenceShot?.zoom??1)*jumpZoom;
      liveVoices.read(r,dt,playing,activeTrack.id);
      const cursors=fraktalAuto?measuredSoundFrames(trackTime):liveVoices.frames;
      const silence=(fraktalAuto&&getFraktalCue(trackTime).shape==='void')||confluenceBlackout;
      const bestScreenFit = (
        list: readonly ArchivePlacement[],
        fw: number,
        fh: number,
        comp: string
      ): FrameFit => {
        if (FIXED_VIEWS.has(comp) || IDEA_FULL_FRAME_SCENES.has(comp)) {
          return { s: 1, cx: fw / 2, cy: fh / 2 };
        }
        const live = list.filter((f) => f.size > 0);
        if (live.length < 2) {
          if (live.length === 1) {
            const only = live[0];
            const targetSpan = Math.min(fw, fh) * 0.78;
            const s = clamp(targetSpan / Math.max(12, only.size), 0.9, 2.2);
            return { s, cx: only.x, cy: only.y };
          }
          return { s: 1, cx: fw / 2, cy: fh / 2 };
        }
        if (comp === 'view_warp') {
          return frameFit(list, fw, fh, 0, 0.024, 2.2);
        }
        const base = frameFit(list, fw, fh, 0.088, 0.025, 2.25);
        const lefts = live.map((f) => f.x - f.size * 0.48).sort((a, b) => a - b);
        const rights = live.map((f) => f.x + f.size * 0.48).sort((a, b) => a - b);
        const tops = live.map((f) => f.y - f.size * 0.48).sort((a, b) => a - b);
        const bots = live.map((f) => f.y + f.size * 0.48).sort((a, b) => a - b);
        const q = (arr: number[], p: number) => arr[Math.round(p * (arr.length - 1))];
        const trim = live.length >= 24 ? 0.02 : 0;
        const x0 = q(lefts, trim);
        const x1 = q(rights, 1 - trim);
        const y0 = q(tops, trim);
        const y1 = q(bots, 1 - trim);
        const spanX = Math.max(1, x1 - x0);
        const spanY = Math.max(1, y1 - y0);
        const fillScale = Math.min((fw * 0.95) / spanX, (fh * 0.95) / spanY);
        const s = clamp(Math.max(base.s, Math.min(2.25, fillScale)), 0.88, Math.max(1.0, fillScale * 1.05));
        const cx = (x0 + x1) * 0.5;
        const cy = (y0 + y1) * 0.5;
        const recenter = clamp(Math.abs(s - 1) * 3.2 + 0.65, 0, 1);
        return {
          s,
          cx: fw / 2 + (cx - fw / 2) * recenter,
          cy: fh / 2 + (cy - fh / 2) * recenter,
        };
      };

      let forms:ArchivePlacement[]=[];
      if(archive&&counterweightAuto){
        forms=counterweightPlacements(archive,trackTime,w,h,layout,currentCollection).map(n=>cameraPlacement(n,w,h,zoom));
      }else if(archive&&kammerAuto){
        forms=kammerPlacements(archive,trackTime,w,h,layout).map((n,idx)=>{
          const mapped=currentCollection!=='all'&&typeof archive.resolveInCollection==='function'
            ? {...n,glyph:archive.getGlyph(archive.resolveInCollection(n.glyph.archiveIndex??idx,currentCollection))}
            : n;
          return cameraPlacement(mapped,w,h,zoom);
        });
      }else if(archive&&fraktalAuto&&!silence){
        const scope='fraktal:'+currentCollection+':'+activeTrack.id+':'+w+':'+h;
        forms=sequence.frame(archive,scope,cursors,layout,true,at=>{
          const scored:ArchivePlacement[]=[];
          drawFraktalScore(ctx,w,h,archive,at,1,react,n=>scored.push(n));
          const proposal=makeSoundBodies(archive,scored,measuredSoundStructure(at),measuredSoundVoices(at),w,h,0,1,react,true,currentCollection);
          return proposal.map(n=>separateArchivePlacement(n,w,h,layout));
        },currentCollection).map(n=>cameraPlacement(n,w,h,zoom));
      }else if(archive&&!silence){
        // Live universal adaptive rendering + full-bodied intermediate morphological continuum (ZERO timed shrink/dissolve transitions)
        const spaced=(list:ArchivePlacement[],comp:string)=>DENSE_BY_DESIGN.has(comp)||FIXED_VIEWS.has(comp)||IDEA_FULL_FRAME_SCENES.has(comp)?list:spaceOut(isConfluenceView(comp)?list:inflate(list,w,h));
        const framed=(list:ArchivePlacement[],slot:number,fw:number,fh:number,comp:string)=>{
          const target=bestScreenFit(list,fw,fh,comp);
          const prev=st.frames[slot];
          const sameViewport = Boolean(prev && prev.fw === fw && prev.fh === fh);
          const k=!sameViewport||prev.comp!==comp?1:1-Math.exp(-dt/0.8);
          const next={
            s:(sameViewport?prev.s:target.s)+(target.s-(sameViewport?prev.s:target.s))*k,
            cx:(sameViewport?prev.cx:target.cx)+(target.cx-(sameViewport?prev.cx:target.cx))*k,
            cy:(sameViewport?prev.cy:target.cy)+(target.cy-(sameViewport?prev.cy:target.cy))*k,
            comp,
            fw,
            fh,
          };
          st.frames[slot]=next;
          return applyFrame(list,fw,fh,next);
        };
        if(confluenceSplit&&confluenceShot){
          const pw=stacked?w:w/2,ph=stacked?h/2:h;
          const travel=confluenceSplit.merge?confluenceShot.progress/2:0;
          const converge=confluenceCue?.camera==='converge';
          const panel=(list:ArchivePlacement[],index:number)=>{
            const sign=index===0?1:-1;
            return directPlacements(
              list.map(n=>cameraPlacement(separateArchivePlacement(n,pw,ph,layout),pw,ph,zoom)),pw,ph,{
                angle:confluenceShot.angle*(stacked?1:sign),
                depth:confluenceShot.depth,
                dx:stacked&&converge?0:confluenceShot.panX*pw*sign,
                dy:stacked&&converge?confluenceShot.panX*ph*sign:confluenceShot.panY*ph,
                offX:stacked?0:index===0?travel*pw:pw-travel*pw,
                offY:stacked?(index===0?travel*ph:ph-travel*ph):0,
              });
          };
          const first=panel(framed(spaced(captured.slice(0,splitIndex),activeComp),1,pw,ph,activeComp),0);
          const second=confluenceSplit.mirror
            ? first.map(f=>({...f,key:f.key+100000,x:w-f.x,y:stacked?f.y+ph-2*travel*ph:f.y,rot:-f.rot,flip:!f.flip}))
            : panel(framed(spaced(captured.slice(splitIndex),confluenceSplit.composition??activeComp),2,pw,ph,confluenceSplit.composition??activeComp),1);
          splitCount=first.length;
          forms=[...first,...second];
        }else{
          if(morphSplitIndex>=0&&effectiveMorphTarget&&effectiveMorphBlend>0.001){
            const rawA=captured.slice(0,morphSplitIndex);
            const rawB=captured.slice(morphSplitIndex);
            const formsA=framed(spaced(rawA,activeComp),0,w,h,activeComp).map(n=>cameraPlacement(separateArchivePlacement(n,w,h,layout),w,h,zoom));
            const formsB=framed(spaced(rawB,effectiveMorphTarget),3,w,h,effectiveMorphTarget).map(n=>cameraPlacement(separateArchivePlacement(n,w,h,layout),w,h,zoom));
            forms=synthesizeMorphologicalView(
              archive,
              formsA,
              formsB,
              effectiveMorphBlend,
              w,
              h,
              currentCollection
            );
          }else{
            forms=framed(spaced(captured,activeComp),0,w,h,activeComp).map(n=>cameraPlacement(separateArchivePlacement(n,w,h,layout),w,h,zoom));
          }
          if(confluenceShot)forms=directPlacements(forms,w,h,{
            angle:confluenceShot.angle,
            depth:confluenceShot.depth,
            dx:confluenceShot.panX*w,
            dy:confluenceShot.panY*h,
          });
        }
      }else if(silence)sequence.clear();

      // Apply universal polyphonic pitch-register, binaural L/R stereo & 147-D timbre chalk articulation on non-idea views
      if (
        forms.length > 0 &&
        playing &&
        (!isIdeaScene(activeComp) || (effectiveMorphTarget !== null && !isIdeaScene(effectiveMorphTarget)))
      ) {
        forms = applyPolyphonicChalkResonance(
          forms,
          w,
          h,
          adaptiveDirective,
          playing,
          clamp(st.smoothReactivity / 1.15, 0.5, 1.4)
        );
      }

      // Apply tactile 3-finger horizontal (archive lineage walk) and 3-finger vertical (carving calibre/relief) controls
      if (forms.length > 0) {
        forms = sculptPlacementsWithThreeFingerControls(
          forms,
          archive,
          st.smoothLineagePan,
          st.smoothCarvingScale,
          w,
          h,
          currentCollection
        );
      }

      const confluenceOverlaySince =
        confluencePulse?.sincePulse ??
        (playing && st.lastOnsetTime > 0
          ? Math.max(0, timeSec - st.lastOnsetTime)
          : 0.8);

      const onScreen = (n: ArchivePlacement) =>
        n.size >= 0.35 &&
        n.x + n.size >= 0 &&
        n.x - n.size <= w &&
        n.y + n.size >= 0 &&
        n.y - n.size <= h;

      // Render pure archive carvings ONLY — ZERO synthetic lines, overlays, borders, rings, or dividers anywhere
      const giantAt = 0.5 * Math.min(w, h);
      const isDenseDisplay = DENSE_BY_DESIGN.has(displayPrimaryComp);
      const drawForm = (n: ArchivePlacement, bx = 0, by = 0, bw = w, bh = h) => {
        const half = n.size / 2;
        const seen = n.size > giantAt && !isDenseDisplay
          ? (Math.max(0, Math.min(bx + bw, n.x + half) - Math.max(bx, n.x - half)) * Math.max(0, Math.min(by + bh, n.y + half) - Math.max(by, n.y - half))) / (n.size * n.size)
          : 1;
        const shade = seen < 0.7 ? Math.round((n.shade ?? 255) * Math.pow(clamp((seen - 0.3) / 0.4, 0, 1), 1.5)) : n.shade ?? 255;
        const freeRot = Boolean(n.freeRot);
        if (n.hollow) {
          drawHollowCompositedGlyph(
            n.glyph,
            n.x,
            n.y,
            n.size,
            n.rot,
            n.flip,
            shade,
            n.hollowWeight ?? 1,
            activeLookId,
            look,
            freeRot
          );
        } else if (activeLookId === 'void') {
          drawGlyph(ctx, n.glyph, n.x, n.y, n.size, n.rot, n.flip, shade, freeRot);
        } else {
          drawLookCompositedGlyph(n.glyph, n.x, n.y, n.size, n.rot, n.flip, look, shade, freeRot);
        }
      };
      if (confluenceSplit && !confluenceSplit.merge) {
        const gap = Math.max(2, Math.min(w, h) * 0.006);
        const panes = stacked
          ? [
              [0, 0, w, h / 2 - gap / 2],
              [0, h / 2 + gap / 2, w, h / 2 - gap / 2],
            ]
          : [
              [0, 0, w / 2 - gap / 2, h],
              [w / 2 + gap / 2, 0, w / 2 - gap / 2, h],
            ];
        panes.forEach(([px, py, pw, ph], pane) => {
          ctx.save();
          ctx.beginPath();
          ctx.rect(px, py, pw, ph);
          ctx.clip();
          const from = pane === 0 ? 0 : splitCount;
          const to = pane === 0 ? splitCount : forms.length;
          for (let i = from; i < to; i++) if (onScreen(forms[i])) drawForm(forms[i], px, py, pw, ph);
          ctx.restore();
        });
      } else {
        for (const n of forms) if (onScreen(n)) drawForm(n);
      }
      if (activeLookId === 'void') {
        const reliefBoost = clamp(0.82 + (st.smoothCarvingScale - 1) * 0.55, 0.62, 1.28);
        const haloStrength =
          (confluenceCue || confluenceTrackActive
            ? computeConfluenceHaloStrength({
                isDense: isDenseDisplay,
                echo: confluenceShot?.echo ?? 0,
                sincePulse: confluenceOverlaySince,
                energy: confluenceShot?.energy ?? (0.85 + adaptiveDirective.stems.kick * 0.45),
                subEnergy: Math.max(sub, adaptiveDirective.stems.kick * 0.75),
                midEnergy: Math.max(mid, adaptiveDirective.stems.voice * 0.65),
              })
            : (isDenseDisplay ? 0.25 : 0.55) * (1 - (confluenceShot?.echo ?? 0))) * reliefBoost;
        halo(haloStrength);
      }
      const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.56);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, activeLookId === 'void' ? 'rgba(0,0,0,0.5)' : look.isLightPaper ? 'rgba(56,48,38,0.085)' : 'rgba(40,30,20,0.14)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      if (confluenceShot) {
        if (confluenceShot.flash > 0.004) {
          ctx.fillStyle = `rgba(${look.isLightPaper ? '0,0,0' : '255,255,255'},${confluenceShot.flash.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }
        const black = timeSec < st.confluenceBlinkUntil ? 1 : confluenceShot.black;
        if (black > 0.004) {
          ctx.fillStyle = `rgba(0,0,0,${black.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }
        if (confluenceShot.iris < 0.999) {
          const solo = stacked && confluenceSplit?.solo;
          const cx = (solo ? 0.5 : confluenceShot.irisX) * w;
          const cy = (solo ? confluenceShot.irisX : confluenceShot.irisY) * h;
          const reach = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          ctx.arc(cx, cy, Math.max(0, confluenceShot.iris * reach), 0, Math.PI * 2, true);
          ctx.fill('evenodd');
        }
      }

      // 6. Subtle red recording dot in top-right ONLY while actively recording video
      if (recording) {
        const pulse = 0.72 + 0.28 * Math.sin(timeSec * 4.5);
        ctx.save();
        ctx.fillStyle = `rgba(214, 61, 46, ${pulse.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(w - 22, 22, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      if (isAutomated) {
        try {
          ctx.getImageData(0, 0, 1, 1);
        } catch {
          // Ignore canvas readback errors
        }
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(draw);
        }, 120);
      } else {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onClick={onStageClick}
      onTouchStart={onStageTouchStart}
      onTouchMove={onStageTouchMove}
      onTouchEnd={onStageTouchEnd}
      onTouchCancel={onStageTouchCancel}
      data-testid="petroglyph-canvas"
      data-archive-loaded={archiveCount > 0 ? 'true' : 'false'}
      data-carving-count={archiveCount}
      data-v4-loaded={v4Count > 0 ? 'true' : 'false'}
      data-v4-count={v4Count}
      data-active-collection={activeCollection}
      data-look={renderedLook}
      data-composition={renderedComp}
      className="ios-touch-stage fixed inset-0 block h-full w-full cursor-pointer select-none"
      style={SQUARE_STAGE ? SQUARE_STAGE_STYLE : undefined}
      aria-label={`Petroglyph visualizer stage displaying ${PETROGLYPH_LOOKS[renderedLook].label} in ${renderedComp} composition (${activeCollection} collection)`}
    />
  );
};
