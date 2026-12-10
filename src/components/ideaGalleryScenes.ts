import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import { clamp } from '../audio/dspMath';
import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
} from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';

export type GalleryIdeaSceneId =
  | 'idea_spoken_dialogue'
  | 'idea_chamber_solo'
  | 'idea_twin_gyres'
  | 'idea_butterfly_portal'
  | 'idea_shadow_zig_zag'
  | 'idea_oculus_ring_dance'
  | 'idea_chevron_pyramid'
  | 'idea_void_chasm'
  | 'idea_hourglass_monolith'
  | 'idea_poetic_relics'
  | 'idea_quad_tree_tapestry'
  | 'idea_brick_ship_frieze'
  | 'idea_twin_migration';

export const GALLERY_IDEA_SCENES: ReadonlyArray<{ id: GalleryIdeaSceneId; label: string }> = [
  { id: 'idea_spoken_dialogue', label: 'Prosodic Storyteller & Utterance Tablet' },
  { id: 'idea_chamber_solo', label: 'Intimate Soloist & Harmonic Reflection' },
  { id: 'idea_twin_gyres', label: 'Twin Solar S-Curve Gyres' },
  { id: 'idea_butterfly_portal', label: 'Butterfly Wing & Footprint Sanctuary' },
  { id: 'idea_shadow_zig_zag', label: 'Shadow-Double Dancer Descent' },
  { id: 'idea_oculus_ring_dance', label: 'Open Oculus Ring-Dance' },
  { id: 'idea_chevron_pyramid', label: 'Cascading Chevron Pyramid' },
  { id: 'idea_void_chasm', label: 'Diagonal Void Chasm & Mirrored Altar' },
  { id: 'idea_hourglass_monolith', label: 'Hourglass Matrix & Solitary Giant' },
  { id: 'idea_poetic_relics', label: 'Sparse Poetic Relics Void' },
  { id: 'idea_quad_tree_tapestry', label: 'Four-Vortex Tree-of-Life Tapestry' },
  { id: 'idea_brick_ship_frieze', label: 'Woven Longship & Warrior Brick Frieze' },
  { id: 'idea_twin_migration', label: 'Twin Diagonal Migration Ribbons' },
] as const;

export interface GalleryIdeaPools {
  ships: number[];
  wheels: number[];
  dots: number[];
  rays: number[];
  stags: number[];
  tallShamans: number[];
  adorants: number[];
  verticalSpokes: number[];
  footprints: number[];
  trees: number[];
  cleanAll: number[];
}

export interface GallerySceneContext {
  w: number;
  h: number;
  archive: PetroglyphArchive;
  pools: GalleryIdeaPools;
  directive: AdaptiveAudioDirective;
  playing: boolean;
  activeCollection: ArchiveCollectionId;
  pickFromPool: (
    archive: PetroglyphArchive,
    pool: readonly number[],
    index: number,
    activeCollection: ArchiveCollectionId
  ) => BuiltGlyph;
  hash01: (seed: number) => number;
  stemShade: (playing: boolean, stemEnergy: number, spotlight?: number, floor?: number) => number;
  stereoBoost: (directive: AdaptiveAudioDirective, side: -1 | 0 | 1) => number;
  circularSpotlight: (slotNorm: number, headNorm: number, width: number) => number;
}

// ============================================================================
// 1. Twin Solar S-Curve Gyres (IMG_7362)
// ============================================================================

function buildTwinGyres(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const isWide = w >= h * 1.08;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const highMel = directive.ranges?.highMelodic ?? voice * 0.7;

  const wheelStep = playing ? Math.floor(directive.kickWalk * 0.5) : 0;
  const voiceStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const shipStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const percStep = playing ? Math.floor(directive.percWalk * 0.5) : 0;
  const spin = playing ? directive.tempoClock * 0.2 + directive.melodicFlow * 0.08 : 0;

  const gyreCenters: ReadonlyArray<[number, number, -1 | 1, number]> = isWide
    ? [
        [w * 0.29, h * 0.37, -1, 1],
        [w * 0.71, h * 0.63, 1, -1],
      ]
    : [
        [w * 0.36, h * 0.27, -1, 1],
        [w * 0.64, h * 0.73, 1, -1],
      ];

  const gyreR = isWide ? minDim * 0.34 : minDim * 0.38;

  gyreCenters.forEach(([gx, gy, side, dirSign], gi) => {
    const stBoost = playing ? stereoBoost(directive, side) * 0.42 : 0;
    const localSpin = spin * dirSign;

    // Central bold solar wheel hub
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.wheels, wheelStep + gi * 7 + 2, activeCollection),
      x: gx,
      y: gy,
      size: gyreR * 0.42,
      rot: localSpin * 0.85,
      flip: gi === 1,
      shade: stemShade(playing, clamp(Math.max(kick, harmony * 0.8) + stBoost, 0, 1), directive.tempoBeatPulse, 132),
      freeRot: true,
    });

    // Inner ring of radially standing adorants
    const innerCount = 9;
    const innerR = gyreR * 0.44;
    const innerHead = playing ? (((directive.tempoClock * 0.35 + gi * 0.5) % 1) + 1) % 1 : 0;
    for (let i = 0; i < innerCount; i++) {
      const slot = i / innerCount;
      const ang = slot * Math.PI * 2 + localSpin * 0.55 + gi * 0.35;
      const spot = playing ? circularSpotlight(slot, innerHead, 0.24) : 0;
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pools.adorants, voiceStep + gi * 11 + i * 3, activeCollection),
        x: gx + Math.cos(ang) * innerR,
        y: gy + Math.sin(ang) * innerR,
        size: gyreR * 0.21,
        rot: ang + Math.PI * 0.5,
        flip: i % 2 === 1,
        shade: stemShade(playing, clamp(voice * 0.92 + stBoost, 0, 1), spot, 108),
        freeRot: true,
      });
    }

    // Middle orbital ring of ships, stags, and rosettes
    const midCount = 12;
    const midR = gyreR * 0.74;
    const midHead = playing ? (((directive.melodicFlow * 0.22 + gi * 0.5) % 1) + 1) % 1 : 0;
    for (let i = 0; i < midCount; i++) {
      const slot = i / midCount;
      const ang = slot * Math.PI * 2 - localSpin * 0.42 + gi * 0.2;
      const px = gx + Math.cos(ang) * midR;
      const py = gy + Math.sin(ang) * midR;
      // Avoid intruding into twin gyre core
      const other = gyreCenters[1 - gi];
      if (Math.hypot(px - other[0], py - other[1]) < gyreR * 0.62) continue;

      const roleMod = i % 3;
      const pool = roleMod === 0 ? pools.ships : roleMod === 1 ? pools.stags : pools.wheels;
      const spot = playing ? circularSpotlight(slot, midHead, 0.22) : 0;
      const stem = roleMod === 0 ? bass : roleMod === 1 ? voice : perc;
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pool, shipStep + gi * 13 + i * 5, activeCollection),
        x: px,
        y: py,
        size: gyreR * (roleMod === 0 ? 0.28 : 0.22),
        rot: ang + Math.PI * 0.5,
        flip: dirSign < 0,
        shade: stemShade(playing, clamp(stem + stBoost * 0.8, 0, 1), spot, 104),
        freeRot: true,
      });
    }

    // Outer corner fan arc embracing the full viewport edges
    const outerCount = 11;
    const outerArcStart = gi === 0 ? Math.PI * 0.58 : -Math.PI * 0.42;
    const outerArcSpan = Math.PI * 1.28;
    for (let i = 0; i < outerCount; i++) {
      const u = i / Math.max(1, outerCount - 1);
      const ang = outerArcStart + u * outerArcSpan;
      const radX = gyreR * (isWide ? 1.18 : 1.02);
      const radY = gyreR * (isWide ? 1.02 : 1.14);
      const px = clamp(gx + Math.cos(ang) * radX, minDim * 0.06, w - minDim * 0.06);
      const py = clamp(gy + Math.sin(ang) * radY, minDim * 0.06, h - minDim * 0.06);
      const other = gyreCenters[1 - gi];
      if (Math.hypot(px - other[0], py - other[1]) < gyreR * 0.82) continue;

      const pool = i % 3 === 0 ? pools.tallShamans : i % 3 === 1 ? pools.ships : pools.footprints;
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pool, percStep + gi * 17 + i * 4, activeCollection),
        x: px,
        y: py,
        size: gyreR * 0.22,
        rot: ang + Math.PI * 0.5,
        flip: (i + gi) % 2 === 1,
        shade: stemShade(playing, clamp(Math.max(harmony, perc * 0.85) + stBoost * 0.7, 0, 1), 0, 100),
        freeRot: true,
      });
    }
  });

  // Sweeping S-curve river of pinpoint cup-mark constellations weaving between both gyres
  const riverDots = 34;
  const riverHead = playing ? ((directive.melodicFlow * 0.32) % 1 + 1) % 1 : 0;
  for (let i = 0; i < riverDots; i++) {
    const t = i / (riverDots - 1);
    const omt = 1 - t;
    // Cubic Bezier from upper-right -> around G1 -> center inflection -> around G2 -> lower-left
    const p0x = w * 0.91;
    const p0y = h * 0.1;
    const p1x = w * 0.04;
    const p1y = h * 0.14;
    const p2x = w * 0.96;
    const p2y = h * 0.86;
    const p3x = w * 0.09;
    const p3y = h * 0.9;

    const bx =
      omt * omt * omt * p0x +
      3 * omt * omt * t * p1x +
      3 * omt * t * t * p2x +
      t * t * t * p3x;
    const by =
      omt * omt * omt * p0y +
      3 * omt * omt * t * p1y +
      3 * omt * t * t * p2y +
      t * t * t * p3y;

    const lateral = ((i % 3) - 1) * minDim * 0.018;
    const spot = playing ? circularSpotlight(t, riverHead, 0.2) : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.dots, i * 3 + percStep, activeCollection),
      x: clamp(bx + lateral, minDim * 0.04, w - minDim * 0.04),
      y: clamp(by - lateral * 0.6, minDim * 0.04, h - minDim * 0.04),
      size: minDim * (0.016 + (i % 3) * 0.004),
      rot: 0,
      flip: false,
      shade: stemShade(playing, Math.max(air, highMel * 0.9), spot, 96),
      freeRot: true,
    });
  }

  return out;
}

// ============================================================================
// 2. Butterfly Wing & Footprint Sanctuary (IMG_7351)
// ============================================================================

function buildButterflyPortal(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const isWide = w >= h * 1.08;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const shamanStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const wheelStep = playing ? Math.floor(directive.kickWalk * 0.5) : 0;
  const shipStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const footStep = playing ? Math.floor(directive.percWalk * 0.5) : 0;
  const spin = playing ? directive.tempoClock * 0.16 : 0;

  // 1. Central vertical obsidian clearing: Monumental Horned Shaman flanked by Twin Solar Spirals
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.tallShamans, shamanStep + 3, activeCollection),
    x: w * 0.5,
    y: h * 0.5,
    size: minDim * 0.22,
    rot: 0,
    flip: false,
    shade: stemShade(playing, Math.max(voice, kick * 0.65), directive.tempoBeatPulse * 0.8, 138),
    freeRot: false,
  });

  for (const [sy, dirSign, off] of [
    [0.27, 1, 1],
    [0.73, -1, 8],
  ] as const) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.wheels, wheelStep + off, activeCollection),
      x: w * 0.5,
      y: h * sy,
      size: minDim * 0.135,
      rot: spin * dirSign,
      flip: dirSign < 0,
      shade: stemShade(playing, Math.max(kick, harmony * 0.85), directive.tempoBeatPulse, 122),
      freeRot: true,
    });
  }

  // 2. Upper & Lower Ceremonial Footprint Portal Arches enclosing the sanctuary
  const archCount = 7;
  const archHalfSpanX = isWide ? w * 0.17 : w * 0.26;
  const footHead = playing ? ((directive.tempoClock * 0.5) % 1 + 1) % 1 : 0;
  for (let a = 0; a < 2; a++) {
    const isTop = a === 0;
    for (let i = 0; i < archCount; i++) {
      const u = (i / (archCount - 1)) * 2 - 1; // -1 .. +1
      const archLift = (1 - u * u) * (h * 0.065);
      const fx = w * 0.5 + u * archHalfSpanX;
      const fy = isTop ? h * 0.16 - archLift : h * 0.84 + archLift;
      const tilt = isTop ? u * 0.46 : Math.PI - u * 0.46;
      const spot = playing ? circularSpotlight(i / archCount, footHead, 0.25) : 0;
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pools.footprints, footStep + a * 9 + i * 2, activeCollection),
        x: fx,
        y: fy,
        size: minDim * 0.074,
        rot: tilt,
        flip: u > 0,
        shade: stemShade(playing, Math.max(perc, kick * 0.55), spot, 108),
        freeRot: true,
      });
    }
  }

  // 3. Bilateral Left & Right Butterfly Wings fanning outward to all 4 corners
  const wingRibs: ReadonlyArray<[number, number, number]> = [
    [-0.78, 0.44, 0.11], // upper outer wingtip
    [-0.42, 0.36, 0.095], // upper mid wing
    [0.0, 0.30, 0.088], // waist wing
    [0.42, 0.36, 0.095], // lower mid wing
    [0.78, 0.44, 0.11], // lower outer wingtip
  ];

  for (const side of [-1, 1] as const) {
    const flip = side < 0;
    const stBoost = playing ? stereoBoost(directive, side) * 0.45 : 0;

    wingRibs.forEach(([ribAngle, spanFrac, baseSizeFrac], rIdx) => {
      const stations = 3;
      for (let s = 0; s < stations; s++) {
        const depth = (s + 1) / stations; // 0.33 .. 1.0 outward
        const innerClearX = isWide ? w * 0.13 : w * 0.16;
        const reachX = innerClearX + depth * (w * spanFrac - innerClearX * 0.45);
        const reachY = Math.sin(ribAngle) * (h * 0.43) * (0.45 + 0.55 * depth);
        const px = clamp(w * 0.5 + side * reachX, minDim * 0.065, w - minDim * 0.065);
        const py = clamp(h * 0.5 + reachY, minDim * 0.065, h - minDim * 0.065);

        const role = (rIdx + s) % 3;
        const pool = role === 0 ? pools.ships : role === 1 ? pools.stags : pools.adorants;
        const tilt = side * ribAngle * 0.55;
        const stem = role === 0 ? bass : role === 1 ? harmony : voice;

        out.push({
          key: key++,
          glyph: pickFromPool(archive, pool, shipStep + rIdx * 7 + s * 3, activeCollection),
          x: px,
          y: py,
          size: minDim * baseSizeFrac * (0.85 + 0.25 * depth),
          rot: tilt,
          flip,
          shade: stemShade(playing, clamp(stem + stBoost, 0, 1), 0, 102),
          freeRot: true,
        });
      }

      // Delicate dotted cup-mark trail extending out to the wing margin
      for (let d = 0; d < 4; d++) {
        const dt = 0.72 + d * 0.1;
        const dx = clamp(w * 0.5 + side * (w * (spanFrac * dt + 0.05)), minDim * 0.035, w - minDim * 0.035);
        const dy = clamp(h * 0.5 + Math.sin(ribAngle) * h * 0.46 * dt, minDim * 0.035, h - minDim * 0.035);
        out.push({
          key: key++,
          glyph: pickFromPool(archive, pools.dots, rIdx * 5 + d + footStep, activeCollection),
          x: dx,
          y: dy,
          size: minDim * 0.017,
          rot: 0,
          flip: false,
          shade: stemShade(playing, clamp(air + stBoost * 0.6, 0, 1), 0, 94),
          freeRot: true,
        });
      }
    });
  }

  return out;
}

// ============================================================================
// 3. Shadow-Double Dancer Descent (9FD58030 — Solid Chalk + Hollow Twin!)
// ============================================================================

function buildShadowZigZag(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const isWide = w >= h * 1.08;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const harmony = directive.stems.harmony;
  const air = directive.stems.air;

  const dancerStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const dancerCount = 7;
  const dancerSize = isWide ? minDim * 0.165 : minDim * 0.21;
  const zigHead = playing ? ((directive.tempoClock * 0.25) % 1 + 1) % 1 : 0;

  // Zig-zag horizontal offsets alternating left/right down the stage, wide enough to embrace the frame
  const xNorms = isWide
    ? [0.22, 0.64, 0.31, 0.72, 0.28, 0.69, 0.36]
    : [0.26, 0.72, 0.28, 0.74, 0.27, 0.73, 0.38];

  for (let i = 0; i < dancerCount; i++) {
    const t = i / (dancerCount - 1);
    const ny = 0.11 + t * 0.78;
    const nx = xNorms[i];
    const facingRight = i % 2 === 0;
    const flip = !facingRight;
    const side: -1 | 1 = nx < 0.5 ? -1 : 1;
    const stBoost = playing ? stereoBoost(directive, side) * 0.42 : 0;
    const spot = playing ? circularSpotlight(t, zigHead, 0.24) : 0;

    const glyph = pickFromPool(archive, pools.tallShamans, dancerStep + i * 5 + 1, activeCollection);
    const fgX = w * nx;
    const fgY = h * ny;

    // Shadow-double offset directly behind the striding warrior's back
    const shadowDx = (facingRight ? -1 : 1) * dancerSize * 0.36;
    const shadowDy = -dancerSize * 0.025;

    // 1. Hollow outline twin (rendered behind/beside the solid chalk figure)
    out.push({
      key: key++,
      glyph,
      x: clamp(fgX + shadowDx, dancerSize * 0.32, w - dancerSize * 0.32),
      y: clamp(fgY + shadowDy, dancerSize * 0.32, h - dancerSize * 0.32),
      size: dancerSize,
      rot: 0,
      flip,
      shade: stemShade(playing, clamp(Math.max(harmony, perc * 0.85, air) + stBoost * 0.8, 0, 1), spot * 0.85, 92),
      freeRot: false,
      hollow: true,
      hollowWeight: 1.35,
    });

    // 2. Solid chalk foreground striding warrior/dancer
    out.push({
      key: key++,
      glyph,
      x: fgX,
      y: fgY,
      size: dancerSize,
      rot: 0,
      flip,
      shade: stemShade(playing, clamp(Math.max(voice, kick * 0.75) + stBoost, 0, 1), spot, 134),
      freeRot: false,
    });
  }

  // Subtle corner horizon solar ring & hollow twin anchors framing wide & tall stone slabs cleanly
  const anchorSize = minDim * 0.082;
  const topWheel = pickFromPool(archive, pools.wheels, dancerStep + 2, activeCollection);
  out.push({
    key: key++,
    glyph: topWheel,
    x: w * 0.86,
    y: h * 0.12,
    size: anchorSize,
    rot: 0,
    flip: false,
    shade: stemShade(playing, Math.max(air, harmony * 0.8), directive.tempoBeatPulse * 0.6, 102),
    freeRot: true,
    hollow: true,
    hollowWeight: 1.25,
  });
  const botWheel = pickFromPool(archive, pools.wheels, dancerStep + 9, activeCollection);
  out.push({
    key: key++,
    glyph: botWheel,
    x: w * 0.14,
    y: h * 0.88,
    size: anchorSize,
    rot: 0,
    flip: true,
    shade: stemShade(playing, Math.max(kick * 0.8, harmony), directive.tempoBeatPulse * 0.6, 102),
    freeRot: true,
    hollow: true,
    hollowWeight: 1.25,
  });

  return out;
}

// ============================================================================
// 4. Open Oculus Ring-Dance (IMG_7336)
// ============================================================================

function buildOculusRingDance(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const highMel = directive.ranges?.highMelodic ?? voice * 0.7;

  const stepBase = playing ? Math.floor(directive.voiceWalk * 0.5 + directive.bassWalk * 0.25) : 0;
  const spin = playing ? directive.tempoClock * 0.15 + directive.melodicFlow * 0.06 : 0;

  // Ring 1: Delicate inner threshold ring around the pure empty obsidian oculus (r < 0.21 * minDim stays 100% open!)
  const innerCount = 14;
  const innerR = minDim * 0.245;
  const innerHead = playing ? ((directive.tempoClock * 0.4) % 1 + 1) % 1 : 0;
  for (let i = 0; i < innerCount; i++) {
    const slot = i / innerCount;
    const ang = slot * Math.PI * 2 + spin;
    const px = cx + Math.cos(ang) * innerR;
    const py = cy + Math.sin(ang) * innerR;
    const side: -1 | 0 | 1 = px < cx - minDim * 0.05 ? -1 : px > cx + minDim * 0.05 ? 1 : 0;
    const stBoost = playing ? stereoBoost(directive, side) * 0.35 : 0;
    const pool = i % 3 === 0 ? pools.wheels : i % 3 === 1 ? pools.adorants : pools.footprints;
    const spot = playing ? circularSpotlight(slot, innerHead, 0.2) : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pool, stepBase + i * 3 + 1, activeCollection),
      x: px,
      y: py,
      size: minDim * 0.066,
      rot: ang + Math.PI * 0.5,
      flip: i % 2 === 1,
      shade: stemShade(playing, clamp(Math.max(highMel, perc * 0.9) + stBoost, 0, 1), spot, 108),
      freeRot: true,
    });
  }

  // Ring 2: Monumental Hero Procession Ring (ships, horned shamans, antlered stags, solar targets)
  const midCount = 12;
  const midRx = Math.min(w * 0.33, minDim * 0.365);
  const midRy = Math.min(h * 0.33, minDim * 0.365);
  const midHead = playing ? (((1 - (directive.melodicFlow * 0.24) % 1) % 1) + 1) % 1 : 0;
  for (let i = 0; i < midCount; i++) {
    const slot = i / midCount;
    const ang = slot * Math.PI * 2 - spin * 0.72 + Math.PI / midCount;
    const px = cx + Math.cos(ang) * midRx;
    const py = cy + Math.sin(ang) * midRy;
    const side: -1 | 0 | 1 = px < cx - minDim * 0.06 ? -1 : px > cx + minDim * 0.06 ? 1 : 0;
    const stBoost = playing ? stereoBoost(directive, side) * 0.42 : 0;
    const role = i % 4;
    const pool =
      role === 0 ? pools.ships : role === 1 ? pools.tallShamans : role === 2 ? pools.stags : pools.wheels;
    const stem = role === 0 ? bass : role === 1 ? voice : role === 2 ? harmony : kick;
    const spot = playing ? circularSpotlight(slot, midHead, 0.22) : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pool, stepBase + i * 5 + 4, activeCollection),
      x: px,
      y: py,
      size: minDim * (role === 0 ? 0.142 : 0.124),
      rot: ang + Math.PI * 0.5,
      flip: false,
      shade: stemShade(playing, clamp(stem + stBoost, 0, 1), spot, 122),
      freeRot: true,
    });
  }

  // Ring 3: Aspect-filling Outer Horizon Ring embracing both desktop & mobile stone borders
  const outerCount = 20;
  const outerRx = w * 0.435;
  const outerRy = h * 0.435;
  for (let i = 0; i < outerCount; i++) {
    const slot = i / outerCount;
    const ang = slot * Math.PI * 2 + spin * 0.45;
    const px = cx + Math.cos(ang) * outerRx;
    const py = cy + Math.sin(ang) * outerRy;
    // Tangent angle of ellipse (-outerRx*sin, outerRy*cos)
    const tang = Math.atan2(outerRy * Math.cos(ang), -outerRx * Math.sin(ang)) + Math.PI;
    const side: -1 | 0 | 1 = px < cx - minDim * 0.08 ? -1 : px > cx + minDim * 0.08 ? 1 : 0;
    const stBoost = playing ? stereoBoost(directive, side) * 0.38 : 0;
    const role = i % 4;
    const pool =
      role === 0 ? pools.ships : role === 1 ? pools.adorants : role === 2 ? pools.stags : pools.dots;
    const stem = role === 0 ? harmony : role === 1 ? voice * 0.85 : role === 2 ? bass * 0.85 : perc;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pool, stepBase + i * 7 + 9, activeCollection),
      x: px,
      y: py,
      size: minDim * (role === 3 ? 0.032 : 0.082),
      rot: tang,
      flip: i % 2 === 0,
      shade: stemShade(playing, clamp(stem + stBoost, 0, 1), 0, 98),
      freeRot: true,
    });
  }

  return out;
}

// ============================================================================
// 5. Cascading Chevron Pyramid (IMG_7349 — Pure Carvings, Zero Text!)
// ============================================================================

function buildChevronPyramid(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost } = ctx;
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const halfSpanW = w * 0.43;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const wheelStep = playing ? Math.floor(directive.kickWalk * 0.5) : 0;
  const shipStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const stagStep = playing ? Math.floor(directive.harmonyWalk * 0.5) : 0;
  const voiceStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const percStep = playing ? Math.floor(directive.percWalk * 0.5) : 0;
  const spin = playing ? directive.tempoClock * 0.14 : 0;

  const pushMirrorPair = (
    glyph: BuiltGlyph,
    dx: number,
    yPos: number,
    size: number,
    leftRot: number,
    leftFlip: boolean,
    stemVal: number,
    spot: number,
    floor: number,
    freeRot: boolean
  ) => {
    const lBoost = playing ? stereoBoost(directive, -1) * 0.42 : 0;
    const rBoost = playing ? stereoBoost(directive, 1) * 0.42 : 0;
    out.push({
      key: key++,
      glyph,
      x: cx - dx,
      y: yPos,
      size,
      rot: leftRot,
      flip: leftFlip,
      shade: stemShade(playing, clamp(stemVal + lBoost, 0, 1), spot, floor),
      freeRot,
    });
    out.push({
      key: key++,
      glyph,
      x: cx + dx,
      y: yPos,
      size,
      rot: -leftRot,
      flip: !leftFlip,
      shade: stemShade(playing, clamp(stemVal + rBoost, 0, 1), spot, floor),
      freeRot,
    });
  };

  // 1. Crown Rayed Sun-Wheel + Flanking Horned Shamans + Sacred 6-Dot Cup-Mark Triangle
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.wheels, wheelStep + 1, activeCollection),
    x: cx,
    y: h * 0.12,
    size: minDim * 0.155,
    rot: spin,
    flip: false,
    shade: stemShade(playing, Math.max(kick, air * 0.8), directive.tempoBeatPulse, 138),
    freeRot: true,
  });

  pushMirrorPair(
    pickFromPool(archive, pools.tallShamans, voiceStep + 2, activeCollection),
    halfSpanW * 0.34,
    h * 0.14,
    minDim * 0.125,
    0,
    false,
    voice,
    directive.tempoBeatPulse * 0.5,
    120,
    false
  );

  // 6-cup-mark inverted triangle (3 + 2 + 1) directly under the solar wheel
  const dotSize = minDim * 0.019;
  const dotGap = minDim * 0.032;
  const dotGlyph = pickFromPool(archive, pools.dots, percStep + 1, activeCollection);
  out.push({
    key: key++,
    glyph: dotGlyph,
    x: cx,
    y: h * 0.215,
    size: dotSize,
    rot: 0,
    flip: false,
    shade: stemShade(playing, air, 0, 108),
    freeRot: true,
  });
  pushMirrorPair(dotGlyph, dotGap, h * 0.215, dotSize, 0, false, air, 0, 108, true);
  pushMirrorPair(dotGlyph, dotGap * 0.5, h * 0.245, dotSize, 0, false, air, 0, 108, true);
  out.push({
    key: key++,
    glyph: dotGlyph,
    x: cx,
    y: h * 0.275,
    size: dotSize,
    rot: 0,
    flip: false,
    shade: stemShade(playing, air, 0, 108),
    freeRot: true,
  });

  // 2. Two Nested +-38 deg Diagonal Crewed Longship V-Chevrons
  for (let tier = 0; tier < 2; tier++) {
    const shipGlyph = pickFromPool(archive, pools.ships, shipStep + tier * 5 + 3, activeCollection);
    for (let s = 0; s < 2; s++) {
      const frac = 0.34 + s * 0.44;
      const yPos = h * (0.24 + tier * 0.12 + (1 - frac) * 0.11);
      pushMirrorPair(
        shipGlyph,
        halfSpanW * frac,
        yPos,
        minDim * 0.135,
        0.62,
        false,
        tier === 0 ? bass : harmony,
        0,
        118,
        true
      );
    }
  }

  // 3. Facing Leaping-Stag V-Chevron
  for (let s = 0; s < 3; s++) {
    const frac = 0.22 + s * 0.34;
    const yPos = h * (0.55 - s * 0.045);
    pushMirrorPair(
      pickFromPool(archive, pools.stags, stagStep + s * 3 + 1, activeCollection),
      halfSpanW * frac,
      yPos,
      minDim * 0.105,
      0.34,
      false,
      Math.max(harmony, voice * 0.85),
      0,
      114,
      true
    );
  }

  // 4. Hand-in-Hand Adorant Choir V-Chevron + Central Axis Sanctuary Wheel
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.wheels, wheelStep + 6, activeCollection),
    x: cx,
    y: h * 0.64,
    size: minDim * 0.105,
    rot: -spin,
    flip: false,
    shade: stemShade(playing, Math.max(kick, perc), directive.tempoBeatPulse * 0.8, 124),
    freeRot: true,
  });

  for (let s = 0; s < 4; s++) {
    const frac = 0.16 + s * 0.26;
    const yPos = h * (0.74 - s * 0.042);
    pushMirrorPair(
      pickFromPool(archive, pools.adorants, voiceStep + s * 2 + 5, activeCollection),
      halfSpanW * frac,
      yPos,
      minDim * 0.088,
      0,
      false,
      voice,
      0,
      110,
      false
    );
  }

  // 5. Ceremonial Footprint V-Chevron + Bottom Corner Longships & Solar Wheels
  for (let s = 0; s < 3; s++) {
    const frac = 0.14 + s * 0.24;
    const yPos = h * (0.87 - s * 0.038);
    pushMirrorPair(
      pickFromPool(archive, pools.footprints, percStep + s * 3 + 2, activeCollection),
      halfSpanW * frac,
      yPos,
      minDim * 0.074,
      0.38,
      false,
      perc,
      0,
      106,
      true
    );
  }

  // Base corner anchors (exact bilateral mirror)
  pushMirrorPair(
    pickFromPool(archive, pools.ships, shipStep + 11, activeCollection),
    halfSpanW * 0.86,
    h * 0.88,
    minDim * 0.145,
    0,
    false,
    bass,
    0,
    114,
    false
  );
  pushMirrorPair(
    pickFromPool(archive, pools.wheels, wheelStep + 10, activeCollection),
    halfSpanW * 0.92,
    h * 0.75,
    minDim * 0.082,
    spin * 0.8,
    false,
    kick,
    directive.tempoBeatPulse * 0.6,
    108,
    true
  );

  return out;
}

// ============================================================================
// 6. Diagonal Void Chasm & Mirrored Altar (IMG_7333)
// ============================================================================

function buildVoidChasm(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost } = ctx;
  const minDim = Math.min(w, h);
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const stepA = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const stepB = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const spin = playing ? directive.tempoClock * 0.15 : 0;

  // Upper-Left Continent blueprints (nx, ny in 0..1 where nx * 0.72 + ny < 0.74 leaves a bold diagonal void chasm!)
  const continentSlots: ReadonlyArray<{
    nx: number;
    ny: number;
    sizeFrac: number;
    role: 'ship' | 'wheel' | 'shaman' | 'stag' | 'adorant' | 'foot' | 'dot';
    rot: number;
  }> = [
    // Monumental ceremonial ship-and-sun altar in upper-left continent
    { nx: 0.24, ny: 0.20, sizeFrac: 0.22, role: 'ship', rot: -0.18 },
    { nx: 0.23, ny: 0.09, sizeFrac: 0.115, role: 'wheel', rot: 0 },
    { nx: 0.44, ny: 0.13, sizeFrac: 0.135, role: 'shaman', rot: 0.08 },
    { nx: 0.63, ny: 0.11, sizeFrac: 0.13, role: 'ship', rot: -0.32 },
    { nx: 0.80, ny: 0.10, sizeFrac: 0.095, role: 'wheel', rot: 0 },
    { nx: 0.11, ny: 0.34, sizeFrac: 0.125, role: 'stag', rot: -0.24 },
    { nx: 0.33, ny: 0.33, sizeFrac: 0.11, role: 'adorant', rot: -0.15 },
    { nx: 0.50, ny: 0.26, sizeFrac: 0.105, role: 'stag', rot: -0.35 },
    { nx: 0.12, ny: 0.51, sizeFrac: 0.13, role: 'ship', rot: -0.45 },
    { nx: 0.27, ny: 0.46, sizeFrac: 0.088, role: 'foot', rot: -0.52 },
    { nx: 0.10, ny: 0.68, sizeFrac: 0.098, role: 'adorant', rot: -0.35 },
    // Rim cup-mark beads lining the upper chasm cliff edge
    { nx: 0.18, ny: 0.62, sizeFrac: 0.022, role: 'dot', rot: 0 },
    { nx: 0.26, ny: 0.56, sizeFrac: 0.020, role: 'dot', rot: 0 },
    { nx: 0.36, ny: 0.46, sizeFrac: 0.024, role: 'dot', rot: 0 },
    { nx: 0.46, ny: 0.38, sizeFrac: 0.020, role: 'dot', rot: 0 },
    { nx: 0.58, ny: 0.28, sizeFrac: 0.022, role: 'dot', rot: 0 },
    { nx: 0.70, ny: 0.20, sizeFrac: 0.020, role: 'dot', rot: 0 },
    { nx: 0.84, ny: 0.17, sizeFrac: 0.018, role: 'dot', rot: 0 },
  ];

  const poolFor = (role: (typeof continentSlots)[number]['role']) => {
    switch (role) {
      case 'ship':
        return pools.ships;
      case 'wheel':
        return pools.wheels;
      case 'shaman':
        return pools.tallShamans;
      case 'stag':
        return pools.stags;
      case 'adorant':
        return pools.adorants;
      case 'foot':
        return pools.footprints;
      case 'dot':
        return pools.dots;
    }
  };

  const westBoost = playing ? stereoBoost(directive, -1) * 0.45 : 0;
  const eastBoost = playing ? stereoBoost(directive, 1) * 0.45 : 0;

  continentSlots.forEach((slot, idx) => {
    const pool = poolFor(slot.role);
    const gUpper = pickFromPool(archive, pool, stepA + idx * 3 + 1, activeCollection);
    const gLower = pickFromPool(archive, pool, stepB + idx * 3 + 2, activeCollection);
    const rotSpin = slot.role === 'wheel' ? spin : 0;

    const upperStem =
      slot.role === 'dot' ? air : slot.role === 'ship' ? harmony : Math.max(voice, perc * 0.75);
    const lowerStem =
      slot.role === 'dot' ? perc : slot.role === 'ship' ? bass : Math.max(kick, harmony * 0.85);

    // Continent A: Upper-Left Altar
    out.push({
      key: key++,
      glyph: gUpper,
      x: w * slot.nx,
      y: h * slot.ny,
      size: minDim * slot.sizeFrac,
      rot: slot.rot + rotSpin,
      flip: false,
      shade: stemShade(playing, clamp(upperStem + westBoost, 0, 1), idx === 0 ? directive.tempoBeatPulse * 0.7 : 0, 108),
      freeRot: true,
    });

    // Continent B: Point-reflected (1 - nx, 1 - ny) inverted Lower-Right Twin Altar across the diagonal chasm!
    out.push({
      key: key++,
      glyph: gLower,
      x: w * (1 - slot.nx),
      y: h * (1 - slot.ny),
      size: minDim * slot.sizeFrac,
      rot: slot.rot + Math.PI - rotSpin,
      flip: false,
      shade: stemShade(playing, clamp(lowerStem + eastBoost, 0, 1), idx === 0 ? directive.tempoBeatPulse * 0.7 : 0, 104),
      freeRot: true,
    });
  });

  return out;
}

// ============================================================================
// 7. Hourglass Matrix & Solitary Giant (IMG_7334)
// ============================================================================

function buildHourglassMonolith(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, hash01, stemShade, stereoBoost } = ctx;
  const minDim = Math.min(w, h);
  const isWide = w >= h * 1.08;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const heroStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const matrixStep = playing ? Math.floor(directive.harmonyWalk * 0.35 + directive.percWalk * 0.25) : 0;

  // 1. Key 0: Solitary Monumental Center Horned Shaman standing inside the empty obsidian oval sanctum
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.tallShamans, heroStep + 4, activeCollection),
    x: cx,
    y: cy,
    size: minDim * 0.38,
    rot: 0,
    flip: false,
    shade: stemShade(playing, Math.max(voice, kick * 0.72), directive.tempoBeatPulse, 146),
    freeRot: false,
  });

  // 2. Hourglass Specimen Matrix framing the central oval waist (~8.5:1 scale contrast against the giant!)
  const cols = isWide ? 19 : 13;
  const rows = isWide ? 14 : 21;
  const padX = w * 0.058;
  const padY = h * 0.055;
  const cellW = (w - padX * 2) / Math.max(1, cols - 1);
  const cellH = (h - padY * 2) / Math.max(1, rows - 1);
  const cellSize = Math.min(cellW, cellH) * 0.72;

  // Oval sanctum exclusion radii around (cx, cy) creating the curved hourglass waist
  const ovalRx = Math.max(minDim * 0.25, w * (isWide ? 0.195 : 0.30));
  const ovalRy = h * 0.31;

  const pitchHorizonY = 0.8 - clamp(directive.leadPitchNorm ?? 0.5, 0, 1) * 0.62;

  for (let r = 0; r < rows; r++) {
    const ny = rows > 1 ? r / (rows - 1) : 0.5;
    const py = padY + r * cellH;
    for (let c = 0; c < cols; c++) {
      const px = padX + c * cellW;
      const dxNorm = (px - cx) / ovalRx;
      const dyNorm = (py - cy) / ovalRy;
      if (dxNorm * dxNorm + dyNorm * dyNorm < 1.0) continue;

      const seed = r * 31 + c * 17;
      const hVal = hash01(seed);
      const pool =
        hVal < 0.22
          ? pools.ships
          : hVal < 0.44
          ? pools.adorants
          : hVal < 0.64
          ? pools.stags
          : hVal < 0.82
          ? pools.wheels
          : pools.footprints;

      const side: -1 | 0 | 1 = px < cx - w * 0.06 ? -1 : px > cx + w * 0.06 ? 1 : 0;
      const stBoost = playing ? stereoBoost(directive, side) * 0.38 : 0;
      const pitchBand = Math.exp(-Math.pow((ny - pitchHorizonY) / 0.25, 2));
      const zoneStem = ny < 0.32 ? Math.max(air, perc) : ny > 0.68 ? Math.max(bass, kick * 0.8) : harmony;
      const drive = clamp(zoneStem * 0.75 + pitchBand * voice * 0.65 + stBoost, 0, 1);

      out.push({
        key: key++,
        glyph: pickFromPool(archive, pool, matrixStep + seed, activeCollection),
        x: px,
        y: py,
        size: cellSize,
        rot: 0,
        flip: hVal > 0.5,
        shade: stemShade(playing, drive, 0, 96),
        freeRot: false,
      });
    }
  }

  return out;
}

// ============================================================================
// 8. Sparse Poetic Relics Void (IMG_7338 & IMG_7342)
// ============================================================================

function buildPoeticRelics(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost } = ctx;
  const minDim = Math.min(w, h);
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const highMel = directive.ranges?.highMelodic ?? voice * 0.75;

  const isSpoken = (directive.speechConfidence ?? 0) >= 0.42 || directive.scaleTier === 'spoken_word';
  const syllStep = playing ? Math.floor(directive.syllableWalk ?? directive.voiceWalk * 0.5) : 0;
  const kickStep = playing ? Math.floor(directive.kickWalk * 0.5) : 0;
  const bassStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const voiceStep = isSpoken ? syllStep : playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const harmStep = playing ? Math.floor(directive.harmonyWalk * 0.5) : 0;
  const percStep = isSpoken ? syllStep : playing ? Math.floor(directive.percWalk * 0.5) : 0;
  const spin = playing ? directive.tempoClock * 0.12 : 0;

  const lBoost = playing ? stereoBoost(directive, -1) * 0.45 : 0;
  const rBoost = playing ? stereoBoost(directive, 1) * 0.45 : 0;

  // 1. Upper-right serene crewed longship (Bass)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.ships, bassStep + 2, activeCollection),
    x: w * 0.77,
    y: h * 0.16,
    size: minDim * 0.21,
    rot: 0,
    flip: true,
    shade: stemShade(playing, clamp(bass + rBoost, 0, 1), 0, isSpoken ? 82 : 114),
    ...(isSpoken && bass < 0.2 ? { hollow: true, hollowWeight: 1.15 } : {}),
    freeRot: false,
  });

  // 2. Upper-left weathered solar ring (Kick / Punctuation)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.wheels, (isSpoken ? Math.floor(directive.utteranceIndex ?? 0) : kickStep) + 1, activeCollection),
    x: w * 0.18,
    y: h * 0.15,
    size: minDim * 0.135,
    rot: spin,
    flip: false,
    shade: stemShade(playing, clamp((isSpoken ? (directive.consonantCrispness ?? 0) : kick) + lBoost, 0, 1), directive.tempoBeatPulse, 120),
    freeRot: true,
  });

  // 3. Center-left solitary adorant (Lead Voice / Prosodic Speaker)
  const oratorPitchShift = playing && isSpoken ? (0.5 - clamp(directive.leadPitchNorm, 0, 1)) * h * 0.14 : 0;
  out.push({
    key: key++,
    glyph: pickFromPool(
      archive,
      isSpoken && (directive.vowelOpenness ?? 0.5) < 0.42 ? pools.adorants : pools.tallShamans,
      voiceStep + 3,
      activeCollection
    ),
    x: w * 0.25,
    y: clamp(h * 0.48 + oratorPitchShift, h * 0.28, h * 0.68),
    size: minDim * 0.165,
    rot: 0,
    flip: false,
    shade: stemShade(playing, clamp(voice + lBoost, 0, 1), directive.syllablePulse ?? 0, 146),
    freeRot: false,
  });

  // 4. Upper-center leaping stag (Harmony)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.stags, harmStep + 4, activeCollection),
    x: w * 0.48,
    y: h * 0.27,
    size: minDim * 0.125,
    rot: 0,
    flip: false,
    shade: stemShade(playing, harmony, 0, 110),
    freeRot: false,
  });

  // 5 & 6. Lower-center Twin Bare Footprints side-by-side (Left / Right Percussion step!)
  const footGlyph = pickFromPool(archive, pools.footprints, percStep + 2, activeCollection);
  out.push({
    key: key++,
    glyph: footGlyph,
    x: w * 0.46 - minDim * 0.036,
    y: h * 0.67,
    size: minDim * 0.095,
    rot: -0.06,
    flip: false,
    shade: stemShade(playing, clamp(perc + lBoost * 0.6, 0, 1), directive.tempoBeatPulse * 0.7, 108),
    freeRot: true,
  });
  out.push({
    key: key++,
    glyph: footGlyph,
    x: w * 0.46 + minDim * 0.036,
    y: h * 0.685,
    size: minDim * 0.095,
    rot: 0.06,
    flip: true,
    shade: stemShade(playing, clamp(perc + rBoost * 0.6, 0, 1), directive.tempoBeatPulse * 0.7, 108),
    freeRot: true,
  });

  // 7. Lower-right antlered stag (High Melodic)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.stags, voiceStep + 8, activeCollection),
    x: w * 0.80,
    y: h * 0.81,
    size: minDim * 0.165,
    rot: 0,
    flip: true,
    shade: stemShade(playing, clamp(highMel + rBoost, 0, 1), 0, 118),
    freeRot: false,
  });

  // 8. Lower-left horizon skiff (Harmony / Bass)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.ships, harmStep + 9, activeCollection),
    x: w * 0.18,
    y: h * 0.85,
    size: minDim * 0.145,
    rot: 0,
    flip: false,
    shade: stemShade(playing, clamp(Math.max(harmony, bass * 0.8) + lBoost, 0, 1), 0, 108),
    freeRot: false,
  });

  // 9. Mid-right dancing archer/adorant (Voice response)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.adorants, voiceStep + 11, activeCollection),
    x: w * 0.83,
    y: h * 0.49,
    size: minDim * 0.13,
    rot: 0,
    flip: true,
    shade: stemShade(playing, clamp(voice * 0.9 + rBoost, 0, 1), 0, 112),
    freeRot: false,
  });

  // 10..15. Two delicate 3-dot cup-mark triads breathing in pure obsidian space (Air shimmer)
  const triads: ReadonlyArray<[number, number]> = [
    [0.64, 0.40],
    [0.67, 0.38],
    [0.655, 0.43],
    [0.14, 0.63],
    [0.17, 0.615],
    [0.155, 0.66],
  ];
  triads.forEach(([tx, ty], idx) => {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.dots, percStep + idx * 2, activeCollection),
      x: w * tx,
      y: h * ty,
      size: minDim * 0.021,
      rot: 0,
      flip: false,
      shade: stemShade(playing, air, 0, 96),
      freeRot: true,
    });
  });

  return out;
}

// ============================================================================
// 9. Four-Vortex Tree-of-Life Tapestry (IMG_7353)
// ============================================================================

function buildQuadTreeTapestry(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const stepBase = playing ? Math.floor(directive.harmonyWalk * 0.4 + directive.voiceWalk * 0.3) : 0;
  const spin = playing ? directive.tempoClock * 0.16 : 0;

  // 1. Central Diamond Shrine: Solar Heart + Twin Horizontal Longships + Vertical Branched Trees-of-Life
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.wheels, stepBase + 1, activeCollection),
    x: cx,
    y: cy,
    size: minDim * 0.13,
    rot: spin,
    flip: false,
    shade: stemShade(playing, Math.max(kick, voice * 0.7), directive.tempoBeatPulse, 138),
    freeRot: true,
  });

  for (const [sy, flip, off] of [
    [0.39, false, 2],
    [0.61, true, 7],
  ] as const) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.ships, stepBase + off, activeCollection),
      x: cx,
      y: h * sy,
      size: minDim * 0.185,
      rot: 0,
      flip,
      shade: stemShade(playing, Math.max(bass, harmony), 0, 122),
      freeRot: false,
    });
  }

  // Twin vertical Tree-of-Life / Branched Axis Poles at top-center & bottom-center
  for (const [ty, rot, off] of [
    [0.17, 0, 3],
    [0.83, Math.PI, 8],
  ] as const) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.trees, stepBase + off, activeCollection),
      x: cx,
      y: h * ty,
      size: minDim * 0.155,
      rot,
      flip: false,
      shade: stemShade(playing, Math.max(voice, air * 0.8), 0, 120),
      freeRot: true,
    });
  }

  // Opposing West / East Horned Shamans guarding the central diamond
  for (const side of [-1, 1] as const) {
    const stBoost = playing ? stereoBoost(directive, side) * 0.42 : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.tallShamans, stepBase + 5, activeCollection),
      x: cx + side * w * 0.16,
      y: cy,
      size: minDim * 0.135,
      rot: 0,
      flip: side > 0,
      shade: stemShade(playing, clamp(voice + stBoost, 0, 1), 0, 122),
      freeRot: false,
    });
  }

  // 2. Four Quadrant Logarithmic Spiral Vortices spinning symmetrically into all 4 corners
  const vortexHead = playing ? ((directive.melodicFlow * 0.28) % 1 + 1) % 1 : 0;
  for (const qx of [-1, 1] as const) {
    const stBoost = playing ? stereoBoost(directive, qx) * 0.4 : 0;
    for (const qy of [-1, 1] as const) {
      const vx = cx + qx * w * 0.29;
      const vy = cy + qy * h * 0.27;
      const dirSign = qx * qy;

      // Vortex hub solar wheel
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pools.wheels, stepBase + (qy > 0 ? 11 : 4), activeCollection),
        x: vx,
        y: vy,
        size: minDim * 0.115,
        rot: spin * dirSign,
        flip: qx < 0,
        shade: stemShade(playing, clamp(Math.max(kick, perc) + stBoost, 0, 1), directive.tempoBeatPulse * 0.7, 120),
        freeRot: true,
      });

      // 11 logarithmic spiral stations fanning into each quadrant
      const spiralCount = 11;
      const maxRx = w * 0.175;
      const maxRy = h * 0.185;
      for (let s = 0; s < spiralCount; s++) {
        const u = (s + 1) / spiralCount;
        const theta = u * Math.PI * 2.35 * dirSign + (qx < 0 ? Math.PI : 0) + spin * 0.35 * dirSign;
        const rFrac = 0.38 + 0.64 * u;
        const px = clamp(vx + Math.cos(theta) * maxRx * rFrac, minDim * 0.055, w - minDim * 0.055);
        const py = clamp(vy + Math.sin(theta) * maxRy * rFrac, minDim * 0.055, h - minDim * 0.055);
        // Keep central diamond shrine uncrowded
        if (Math.abs(px - cx) < w * 0.12 && Math.abs(py - cy) < h * 0.16) continue;

        const role = s % 4;
        const pool =
          role === 0 ? pools.stags : role === 1 ? pools.ships : role === 2 ? pools.adorants : pools.dots;
        const spot = playing ? circularSpotlight(u, vortexHead, 0.25) : 0;
        const stem = qy < 0 ? Math.max(air, harmony) : Math.max(bass, perc);
        out.push({
          key: key++,
          glyph: pickFromPool(archive, pool, stepBase + s * 3 + (qy > 0 ? 6 : 0), activeCollection),
          x: px,
          y: py,
          size: minDim * (role === 3 ? 0.022 : 0.074 * (0.85 + 0.25 * u)),
          rot: theta + Math.PI * 0.5 * dirSign,
          flip: qx < 0,
          shade: stemShade(playing, clamp(stem + stBoost, 0, 1), spot, 100),
          freeRot: true,
        });
      }
    }
  }

  return out;
}

// ============================================================================
// 10. Woven Longship & Warrior Brick Frieze (IMG_7332)
// ============================================================================

function buildBrickShipFrieze(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const isWide = w >= h * 1.08;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const shipStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const figStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;

  const rowCount = isWide ? 9 : 11;
  const padX = w * 0.075;
  const padY = h * 0.068;
  const usableW = w - padX * 2;
  const rowStepY = (h - padY * 2) / Math.max(1, rowCount - 1);
  const waveHead = playing ? ((directive.tempoClock * 0.25) % 1 + 1) % 1 : 0;

  for (let r = 0; r < rowCount; r++) {
    const isShipRow = r % 2 === 0;
    const ny = rowCount > 1 ? r / (rowCount - 1) : 0.5;
    const py = padY + r * rowStepY;
    const spot = playing ? circularSpotlight(ny, waveHead, 0.22) : 0;

    if (isShipRow) {
      const baseCols = isWide ? 6 : 4;
      const brickShift = (r / 2) % 2 === 1;
      const count = brickShift ? baseCols - 1 : baseCols;
      const stepX = usableW / Math.max(1, baseCols - 1);
      const startX = brickShift ? padX + stepX * 0.5 : padX;
      const shipSize = Math.min(stepX * 0.78, rowStepY * 1.32);

      for (let c = 0; c < count; c++) {
        const px = startX + c * stepX;
        const side: -1 | 0 | 1 = px < w * 0.42 ? -1 : px > w * 0.58 ? 1 : 0;
        const stBoost = playing ? stereoBoost(directive, side) * 0.38 : 0;
        const stem = ny > 0.55 ? Math.max(bass, kick * 0.8) : Math.max(harmony, bass * 0.75);
        out.push({
          key: key++,
          glyph: pickFromPool(archive, pools.ships, shipStep + r * 5 + c * 2, activeCollection),
          x: px,
          y: py,
          size: shipSize,
          rot: 0,
          flip: (r + c) % 2 === 1,
          shade: stemShade(playing, clamp(stem + stBoost, 0, 1), spot, 106),
          freeRot: false,
        });
      }
    } else {
      const figCols = isWide ? 11 : 7;
      const stepX = usableW / Math.max(1, figCols - 1);
      const figSize = Math.min(stepX * 0.74, rowStepY * 0.92);

      for (let c = 0; c < figCols; c++) {
        const px = padX + c * stepX;
        const side: -1 | 0 | 1 = px < w * 0.42 ? -1 : px > w * 0.58 ? 1 : 0;
        const stBoost = playing ? stereoBoost(directive, side) * 0.38 : 0;
        const role = (r + c) % 4;
        const pool =
          role === 0 ? pools.tallShamans : role === 1 ? pools.adorants : role === 2 ? pools.stags : pools.wheels;
        const stem = ny < 0.35 ? Math.max(voice, air * 0.85) : Math.max(voice, perc * 0.85);
        out.push({
          key: key++,
          glyph: pickFromPool(archive, pool, figStep + r * 7 + c * 3, activeCollection),
          x: px,
          y: py,
          size: figSize,
          rot: 0,
          flip: c % 2 === 1,
          shade: stemShade(playing, clamp(stem + stBoost, 0, 1), spot, 104),
          freeRot: false,
        });
      }
    }
  }

  return out;
}

// ============================================================================
// 11. Twin Diagonal Migration Ribbons (IMG_7341)
// ============================================================================

function buildTwinMigration(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const out: ArchivePlacement[] = [];
  let key = 0;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;

  const stepA = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const stepB = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const flowHead = playing ? ((directive.melodicFlow * 0.25 + directive.tempoClock * 0.12) % 1 + 1) % 1 : 0;

  // Base diagonal vector from lower-left (0.08w, 0.90h) to upper-right (0.92w, 0.10h)
  const dx = w * 0.84;
  const dy = -h * 0.80;
  const diagLen = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / diagLen;
  const uy = dy / diagLen;
  // Unit normal perpendicular to the diagonal stream
  const nxVec = -uy;
  const nyVec = ux;

  const ribbons: ReadonlyArray<{ normalFrac: number; side: -1 | 1; stepOff: number }> = [
    { normalFrac: -0.21, side: -1, stepOff: stepA },
    { normalFrac: 0.21, side: 1, stepOff: stepB + 11 },
  ];

  ribbons.forEach(({ normalFrac, side, stepOff }, rIdx) => {
    const stBoost = playing ? stereoBoost(directive, side) * 0.45 : 0;
    const heroCount = 11;

    for (let i = 0; i < heroCount; i++) {
      const t = i / (heroCount - 1);
      const wave = Math.sin(t * Math.PI * 2 + rIdx * 0.7) * minDim * 0.045;
      const waveDeriv = (Math.cos(t * Math.PI * 2 + rIdx * 0.7) * Math.PI * 2 * minDim * 0.045) / diagLen;
      const baseX = w * 0.08 + dx * t + nxVec * (minDim * normalFrac + wave);
      const baseY = h * 0.90 + dy * t + nyVec * (minDim * normalFrac + wave);

      const px = clamp(baseX, minDim * 0.065, w - minDim * 0.065);
      const py = clamp(baseY, minDim * 0.065, h - minDim * 0.065);
      const streamAngle = Math.atan2(uy + nyVec * waveDeriv, ux + nxVec * waveDeriv);

      const role = (i + rIdx) % 4;
      const pool =
        role === 0 ? pools.stags : role === 1 ? pools.ships : role === 2 ? pools.tallShamans : pools.wheels;
      const spot = playing ? circularSpotlight(t, flowHead, 0.22) : 0;
      const stem = rIdx === 0 ? Math.max(voice, harmony * 0.85) : Math.max(bass, kick * 0.85);

      out.push({
        key: key++,
        glyph: pickFromPool(archive, pool, stepOff + i * 3, activeCollection),
        x: px,
        y: py,
        size: minDim * (role === 1 ? 0.138 : 0.115),
        rot: streamAngle,
        flip: false,
        shade: stemShade(playing, clamp(stem + stBoost, 0, 1), spot, 118),
        freeRot: true,
      });

      // Flanking companion adorants / footprints marching along the riverbanks
      if (i > 0 && i < heroCount - 1) {
        const bankSign = i % 2 === 0 ? 1 : -1;
        const bx = clamp(px + nxVec * bankSign * minDim * 0.082, minDim * 0.05, w - minDim * 0.05);
        const by = clamp(py + nyVec * bankSign * minDim * 0.082, minDim * 0.05, h - minDim * 0.05);
        out.push({
          key: key++,
          glyph: pickFromPool(
            archive,
            i % 2 === 0 ? pools.adorants : pools.footprints,
            stepOff + i * 5 + 2,
            activeCollection
          ),
          x: bx,
          y: by,
          size: minDim * 0.064,
          rot: streamAngle,
          flip: bankSign < 0,
          shade: stemShade(playing, clamp(perc * 0.9 + stBoost * 0.8, 0, 1), spot * 0.8, 102),
          freeRot: true,
        });
      }
    }
  });

  // Three whisper-scale void channel cup-mark dustings (center channel + outer top-left & bottom-right corners)
  const channelNormals = [-0.46, 0.0, 0.46];
  channelNormals.forEach((cn, cIdx) => {
    const dotCount = 8;
    for (let d = 0; d < dotCount; d++) {
      const t = (d + 0.5) / dotCount;
      const px = clamp(w * 0.08 + dx * t + nxVec * (minDim * cn), minDim * 0.04, w - minDim * 0.04);
      const py = clamp(h * 0.90 + dy * t + nyVec * (minDim * cn), minDim * 0.04, h - minDim * 0.04);
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pools.dots, stepA + cIdx * 9 + d * 2, activeCollection),
        x: px,
        y: py,
        size: minDim * 0.017,
        rot: 0,
        flip: false,
        shade: stemShade(playing, air, 0, 94),
        freeRot: true,
      });
    }
  });

  return out;
}

// ============================================================================
// 12. Prosodic Storyteller & Utterance Tablet (Spoken Word & Intimate Dialogue)
// ============================================================================

function buildSpokenDialogue(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost } = ctx;
  const minDim = Math.min(w, h);
  const isWide = w >= h * 1.05;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const voice = directive.stems.voice;
  const harmony = directive.stems.harmony;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const syllPulse = playing ? clamp(directive.syllablePulse ?? voice * 0.85, 0, 1) : 0;
  const vowelOpen = directive.vowelOpenness ?? directive.formantBrightness ?? 0.5;
  const consonantCrisp = playing ? clamp(directive.consonantCrispness ?? perc * 0.6, 0, 1) : 0;
  const syllStep = playing ? Math.floor(directive.syllableWalk ?? directive.voiceWalk * 0.75) : 0;
  const utteranceIdx = Math.max(0, Math.floor(directive.utteranceIndex ?? directive.phraseChapter ?? 0));
  const pitchNorm = clamp(directive.leadPitchNorm ?? 0.48, 0, 1);
  const inPause = playing && (directive.phrasePauseSec ?? 0) > 0.22;

  const lBoost = playing ? stereoBoost(directive, -1) * 0.35 : 0;
  const rBoost = playing ? stereoBoost(directive, 1) * 0.35 : 0;
  const rightDialogueActive =
    playing && ((directive.antiphonySide ?? 0) === 1 || directive.stereoPan > 0.15);

  // 1. Western Human Orator (human-proportioned ~0.195 * minDim, pitch-inflected stance, vowel-formant morphology)
  const oratorX = isWide ? w * 0.14 : w * 0.18;
  const oratorY = clamp(h * (0.56 - (pitchNorm - 0.48) * 0.24), h * 0.32, h * 0.68);
  const oratorPool = vowelOpen >= 0.46 ? pools.tallShamans : pools.adorants;
  out.push({
    key: key++,
    glyph: pickFromPool(archive, oratorPool, syllStep + utteranceIdx * 3 + 1, activeCollection),
    x: oratorX,
    y: oratorY,
    size: minDim * (isWide ? 0.20 : 0.185),
    rot: 0,
    flip: false,
    shade: stemShade(playing, clamp(voice + lBoost, 0, 1), syllPulse, 178),
    freeRot: false,
  });

  // 2. Eastern Listener / Respondent Twin (hollow contour witness during solo speech; solid chalk when dialogue answers!)
  const listenerX = isWide ? w * 0.86 : w * 0.82;
  const listenerHistPitch = directive.pitchHistory[0] ?? 0.48;
  const listenerY = clamp(h * (0.54 - (listenerHistPitch - 0.48) * 0.2), h * 0.32, h * 0.68);
  const respStep = playing
    ? Math.floor(directive.rightChoirWalk ?? Math.max(0, syllStep - 2))
    : 2;
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.adorants, respStep + utteranceIdx * 5 + 4, activeCollection),
    x: listenerX,
    y: listenerY,
    size: minDim * (isWide ? 0.172 : 0.16),
    rot: 0,
    flip: true,
    shade: rightDialogueActive
      ? stemShade(playing, clamp(Math.max(voice, harmony) + rBoost, 0, 1), syllPulse * 0.8, 168)
      : stemShade(playing, voice * 0.55, 0, 126),
    hollow: !rightDialogueActive,
    hollowWeight: 1.25,
    freeRot: false,
  });

  // 3. Central Living Utterance Verse: horizontal carved syllable frieze tracing live prosodic pitch history
  const verseSlots = isWide ? 6 : 4;
  const verseStartX = isWide ? w * 0.28 : w * 0.33;
  const verseEndX = isWide ? w * 0.72 : w * 0.67;
  const verseSpan = verseEndX - verseStartX;
  const history = directive.pitchHistory;

  for (let s = 0; s < verseSlots; s++) {
    const age = verseSlots - 1 - s; // 0 = newest syllable at right reading head
    const wordToken = Math.max(0, syllStep - age);
    const u = verseSlots > 1 ? s / (verseSlots - 1) : 0.5;
    const vx = verseStartX + u * verseSpan;
    const histIdx = Math.max(0, history.length - 1 - age * 2);
    const slotPitch = clamp(history[histIdx] ?? pitchNorm, 0, 1);
    const vy = h * (0.58 - (slotPitch - 0.45) * 0.22);

    const isPunctuation =
      (age === 0 && (directive.consonantCrispness ?? 0) > 0.42) ||
      (wordToken + utteranceIdx) % 5 === 4;
    const slotPool = isPunctuation
      ? pools.rays
      : slotPitch > 0.56
      ? pools.adorants
      : slotPitch < 0.36
      ? pools.footprints
      : pools.stags;

    const headGlow = age === 0 && !inPause ? syllPulse : age === 1 ? syllPulse * 0.45 : 0;
    const ageFade = 1 - age * 0.08;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, slotPool, wordToken * 3 + utteranceIdx * 7 + s, activeCollection),
      x: vx,
      y: vy,
      size: minDim * (isWide ? 0.086 : 0.08),
      rot: 0,
      flip: wordToken % 2 === 1 && !isPunctuation,
      shade: Math.round(
        stemShade(playing, clamp(voice * ageFade + (age === 0 ? consonantCrisp * 0.35 : 0), 0, 1), headGlow, 142)
      ),
      freeRot: false,
    });
  }

  // 4. Upper Hollow Palimpsest Memory Frieze (frozen echo of the prior spoken sentence / utteranceIndex)
  const memSlots = 4;
  for (let m = 0; m < memSlots; m++) {
    const mu = m / (memSlots - 1);
    const mx = w * (0.22 + mu * 0.56);
    const my = h * (0.14 + (m % 2 === 0 ? 0 : 0.025));
    const memPool = m % 2 === 0 ? pools.adorants : pools.wheels;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, memPool, utteranceIdx * 9 + m * 5 + 3, activeCollection),
      x: mx,
      y: my,
      size: minDim * 0.074,
      rot: 0,
      flip: m >= 2,
      shade: stemShade(playing, clamp(voice * 0.45 + harmony * 0.35, 0, 1), 0, 118),
      hollow: true,
      hollowWeight: 1.15,
      freeRot: false,
    });
  }

  // 5 & 6. Lower Speaker Stance Twin Footprints (step cleanly on new utterances / syllables)
  const footG = pickFromPool(archive, pools.footprints, utteranceIdx * 3 + Math.floor(syllStep * 0.5), activeCollection);
  out.push({
    key: key++,
    glyph: footG,
    x: w * 0.46,
    y: h * 0.85,
    size: minDim * 0.082,
    rot: -0.04,
    flip: false,
    shade: stemShade(playing, clamp(voice * 0.7 + perc * 0.5, 0, 1), syllPulse * 0.5, 118),
    freeRot: true,
  });
  out.push({
    key: key++,
    glyph: footG,
    x: w * 0.54,
    y: h * 0.86,
    size: minDim * 0.082,
    rot: 0.04,
    flip: true,
    shade: stemShade(playing, clamp(voice * 0.7 + perc * 0.5, 0, 1), syllPulse * 0.5, 118),
    freeRot: true,
  });

  // 7..10. Four Delicate Corner Caesura Cup-Marks (articulate plosives & sibilants p/t/k/s/sh)
  const caesuraCorners: ReadonlyArray<[number, number]> = [
    [0.11, 0.13],
    [0.89, 0.13],
    [0.11, 0.87],
    [0.89, 0.87],
  ];
  caesuraCorners.forEach(([cxFrac, cyFrac], ci) => {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.dots, syllStep + ci * 7 + 2, activeCollection),
      x: w * cxFrac,
      y: h * cyFrac,
      size: minDim * 0.032,
      rot: 0,
      flip: false,
      shade: stemShade(playing, clamp(consonantCrisp * 0.95 + air * 0.55, 0, 1), syllPulse * 0.6, 108),
      freeRot: true,
    });
  });

  return out;
}

// ============================================================================
// 13. Intimate Soloist & Harmonic Reflection (10x Dynamic Range Solo -> Chamber)
// ============================================================================

function buildChamberSolo(ctx: GallerySceneContext): ArchivePlacement[] {
  const { w, h, archive, pools, directive, playing, activeCollection, pickFromPool, stemShade, stereoBoost, circularSpotlight } = ctx;
  const minDim = Math.min(w, h);
  const isWide = w >= h * 1.05;
  const out: ArchivePlacement[] = [];
  let key = 0;

  const voice = directive.stems.voice;
  const harmony = directive.stems.harmony;
  const bass = directive.stems.bass;
  const kick = directive.stems.kick;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const highMel = directive.ranges?.highMelodic ?? 0.35;
  const density = clamp(directive.acousticDensity ?? 0.22, 0, 1);

  const pitchNorm = clamp(directive.leadPitchNorm ?? 0.5, 0, 1);
  const voiceStep = playing ? Math.floor((directive.syllableWalk ?? directive.voiceWalk) * 0.6) : 0;
  const harmStep = playing ? Math.floor(directive.harmonyWalk * 0.5) : 0;
  const bassStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  const spin = playing ? directive.melodicFlow * 0.1 + directive.tempoClock * 0.14 : 0;

  // 1. Central Poised Soloist gliding along the vertical pitch horizon
  const soloY = clamp(h * (0.58 - (pitchNorm - 0.48) * 0.26), h * 0.28, h * 0.66);
  const soloPool =
    directive.dominantStem === 'harmony' || directive.regime === 'harmony_bed'
      ? pools.trees
      : (directive.formantBrightness ?? 0.5) > 0.52
      ? pools.tallShamans
      : pools.adorants;
  const soloGlyph = pickFromPool(archive, soloPool, voiceStep + 3, activeCollection);
  out.push({
    key: key++,
    glyph: soloGlyph,
    x: w * 0.5,
    y: soloY,
    size: minDim * 0.215,
    rot: 0,
    flip: false,
    shade: stemShade(playing, clamp(Math.max(voice, harmony), 0, 1), directive.tempoBeatPulse, 176),
    freeRot: false,
  });

  // 2. Lower Obsidian Water-Mirror Hollow Reflection
  out.push({
    key: key++,
    glyph: soloGlyph,
    x: w * 0.5,
    y: h * 0.86,
    size: minDim * 0.145,
    rot: 0,
    flip: true,
    shade: stemShade(playing, clamp(Math.max(bass, harmony * 0.75, voice * 0.45), 0, 1), 0, 118),
    hollow: true,
    hollowWeight: 1.2,
    freeRot: false,
  });

  // 3. Upper Celestial Overtone Star
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.rays, voiceStep + harmStep + 5, activeCollection),
    x: w * 0.5,
    y: h * 0.13,
    size: minDim * 0.095,
    rot: spin * 0.6,
    flip: false,
    shade: stemShade(playing, clamp(Math.max(highMel * 0.6, air, voice * 0.5), 0, 1), 0, 134),
    freeRot: true,
  });

  // 4. Primary 6-Carving Harmonic Overtone Wings (3 west, 3 east — hollow in solo intimacy, solid as harmony blooms)
  const wingAngles = [-0.62, 0, 0.62];
  const rx = isWide ? w * 0.37 : w * 0.38;
  const ry = h * 0.31;
  const flowHead = playing ? (((directive.melodicFlow * 0.22) % 1) + 1) % 1 : 0;

  for (const side of [-1, 1] as const) {
    const stBoost = playing ? stereoBoost(directive, side) * 0.4 : 0;
    wingAngles.forEach((ang, idx) => {
      const wx = w * 0.5 + side * rx * Math.cos(ang * 0.72);
      const wy = h * 0.5 + ry * Math.sin(ang * 1.18);
      const slotNorm = (side < 0 ? idx : idx + 3) / 6;
      const spot = playing ? circularSpotlight(slotNorm, flowHead, 0.28) : 0;
      const isSolidOvertone = density >= 0.34 || spot > 0.45;
      out.push({
        key: key++,
        glyph: pickFromPool(
          archive,
          idx === 1 ? pools.stags : pools.adorants,
          harmStep + idx * 5 + (side > 0 ? 7 : 2),
          activeCollection
        ),
        x: wx,
        y: wy,
        size: minDim * 0.088,
        rot: 0,
        flip: side > 0,
        shade: stemShade(playing, clamp(Math.max(harmony, voice * 0.65) + stBoost, 0, 1), spot, 128),
        hollow: !isSolidOvertone,
        hollowWeight: 1.15,
        freeRot: false,
      });
    });
  }

  // 5. Four Corner Constellation Cup-Marks (frame the negative space gracefully)
  const soloCorners: ReadonlyArray<[number, number]> = [
    [0.11, 0.14],
    [0.89, 0.14],
    [0.11, 0.86],
    [0.89, 0.86],
  ];
  soloCorners.forEach(([cxF, cyF], ci) => {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.dots, voiceStep + ci * 5 + 1, activeCollection),
      x: w * cxF,
      y: h * cyF,
      size: minDim * 0.03,
      rot: 0,
      flip: false,
      shade: stemShade(playing, clamp(air + highMel * 0.6, 0, 1), 0, 108),
      freeRot: true,
    });
  });

  // 6. Dynamic Range Expansion Tier A (Chamber Groove >= 0.36): Paired Horizon Vessels & Rhythm Wheels
  if (density >= 0.36) {
    for (const side of [-1, 1] as const) {
      const stBoost = playing ? stereoBoost(directive, side) * 0.38 : 0;
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pools.ships, bassStep + (side > 0 ? 6 : 1), activeCollection),
        x: w * (0.5 + side * 0.22),
        y: h * 0.73,
        size: minDim * 0.115,
        rot: 0,
        flip: side > 0,
        shade: stemShade(playing, clamp(Math.max(bass, harmony) + stBoost, 0, 1), directive.tempoBeatPulse * 0.7, 132),
        freeRot: false,
      });
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pools.wheels, harmStep + (side > 0 ? 9 : 4), activeCollection),
        x: w * (0.5 + side * 0.22),
        y: h * 0.27,
        size: minDim * 0.082,
        rot: spin * side,
        flip: side > 0,
        shade: stemShade(playing, clamp(Math.max(perc, kick, highMel) + stBoost, 0, 1), directive.tempoBeatPulse, 126),
        freeRot: true,
      });
    }
  }

  // 7. Dynamic Range Expansion Tier B (Full Ensemble >= 0.66): Outer Antiphonal Procession Arc
  if (density >= 0.66) {
    const outerCount = 8;
    for (let i = 0; i < outerCount; i++) {
      const ang = (i / outerCount) * Math.PI * 2 + spin * 0.35;
      const ox = clamp(w * 0.5 + Math.cos(ang) * (w * 0.43), minDim * 0.06, w - minDim * 0.06);
      const oy = clamp(h * 0.5 + Math.sin(ang) * (h * 0.4), minDim * 0.06, h - minDim * 0.06);
      out.push({
        key: key++,
        glyph: pickFromPool(archive, i % 2 === 0 ? pools.adorants : pools.footprints, voiceStep + i * 3, activeCollection),
        x: ox,
        y: oy,
        size: minDim * 0.068,
        rot: 0,
        flip: Math.cos(ang) > 0,
        shade: stemShade(playing, clamp(Math.max(kick, perc, voice), 0, 1), directive.tempoBeatPulse, 136),
        freeRot: false,
      });
    }
  }

  return out;
}

// ============================================================================
// Gallery Scene Dispatcher
// ============================================================================

export function buildGalleryIdeaSceneFrame(
  sceneId: GalleryIdeaSceneId,
  ctx: GallerySceneContext
): ArchivePlacement[] {
  switch (sceneId) {
    case 'idea_spoken_dialogue':
      return buildSpokenDialogue(ctx);
    case 'idea_chamber_solo':
      return buildChamberSolo(ctx);
    case 'idea_twin_gyres':
      return buildTwinGyres(ctx);
    case 'idea_butterfly_portal':
      return buildButterflyPortal(ctx);
    case 'idea_shadow_zig_zag':
      return buildShadowZigZag(ctx);
    case 'idea_oculus_ring_dance':
      return buildOculusRingDance(ctx);
    case 'idea_chevron_pyramid':
      return buildChevronPyramid(ctx);
    case 'idea_void_chasm':
      return buildVoidChasm(ctx);
    case 'idea_hourglass_monolith':
      return buildHourglassMonolith(ctx);
    case 'idea_poetic_relics':
      return buildPoeticRelics(ctx);
    case 'idea_quad_tree_tapestry':
      return buildQuadTreeTapestry(ctx);
    case 'idea_brick_ship_frieze':
      return buildBrickShipFrieze(ctx);
    case 'idea_twin_migration':
      return buildTwinMigration(ctx);
  }
}
