import type { BuiltGlyph, PetroglyphArchive } from '../audio/petroglyphLib';
import { NN_WALK_FAMILIES } from '../audio/petroglyphLib';
import type { LiveTelemetry } from '../types/mastering';
import { clamp } from '../audio/dspMath';

export interface NnWalkMotionState {
  rhythm: LiveTelemetry['rhythm'];
  reactivity: number;
  /** Audio-gated walk cursor driven ONLY by Kick onsets & sub-kick rumble (freezes when kick stops) */
  kickWalk: number;
  /** Audio-gated walk cursor driven ONLY by Bassline energy & bass note onsets (freezes when bass stops) */
  bassWalk: number;
  /** Audio-gated walk cursor driven ONLY by Vocals & Lead Melody (freezes when melody stops) */
  melodyWalk: number;
  /** Audio-gated walk cursor driven ONLY by Snare/Clap onsets (freezes when snare stops) */
  snareWalk: number;
  /** Audio-gated walk cursor driven ONLY by Hi-Hat/Air ticks (freezes when hi-hats stop) */
  hatWalk: number;
  /** Strictly audio-gated groove clock (0 advance during silence/rhythm breaks!) */
  grooveClock: number;
  /** Audio-gated angular accumulator driven ONLY by Kick & Bass */
  kickSpin: number;
  /** Audio-gated snare accent accumulator */
  snareSnap: number;
  /** Audio-gated melodic harmonic phase accumulator */
  melodyPhase: number;
  /** Horizontal polarity flip triggered crisply ONLY on snare onsets */
  snareFlip: boolean;
  /** Musical hollow X-ray outline reveal (0..1) triggered on crisp snare cracks & drops */
  xrayReveal: number;
  /** Active morphological family anchor index (0..4: humans -> animals -> boats -> symbols -> hybrids) */
  familyIndex: number;
  /** Smooth stereo pan (-1..+1) for subtle spatial parallax */
  stereoPan: number;
  /** Smooth stereo width spread (0..1) for bilateral echo separation */
  stereoSpread: number;
  /** Smoothed bass pitch centroid (0..1) steering relief depth strata */
  bassPitch: number;
}

export type DrawSolidGlyphFn = (
  g: BuiltGlyph,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  rgb: string,
  strokeBoost?: number,
  flipX?: boolean,
  cutoutHalo?: boolean
) => void;

export type DrawHollowGlyphFn = (
  g: BuiltGlyph,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  rgb: string,
  flipX?: boolean
) => void;

function pickFamilyAnchor(archive: PetroglyphArchive, familyIndex: number): number {
  const len = NN_WALK_FAMILIES.length;
  const family = NN_WALK_FAMILIES[((familyIndex % len) + len) % len];
  return archive.getFamilyStart(family);
}

/**
 * Signature NN-Walk Scene 1: OBSIDIAN RELIEF MONOLITH (Zero Fake Drift!)
 * - Hero advances ONLY on real Kick onsets + vocal/melody movement — freezes dead still when rhythm stops!
 * - 6 linocut-cutout relief plates behind the hero shift strictly with Bass pitch & Stereo pan.
 * - Bilateral Rorschach twin shadows open symmetrically ONLY while vocals/stereo width sound.
 * - Snare cracks & drops momentarily reveal the hollow rock-engraving X-ray inside (ZERO scale pulse!).
 */
export function drawNnMonolithScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    grooveClock,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    stereoSpread,
    bassPitch,
  } = walk;

  const anchor = pickFamilyAnchor(archive, familyIndex);
  // Kick & melody drive the primary stop-motion sequence — stops completely when both stop!
  const headPos = anchor + kickWalk + melodyWalk * 0.72;

  const cx = w * 0.5;
  const cy = h * 0.5;
  // Strictly architectural scale — ZERO pulsing!
  const heroSize = minDim * 0.78 * userScale;

  // 1. Bilateral vocal/stereo twin echoes — open ONLY when vocals or stereo spread are present
  const splitDrive = clamp(
    (r.vocalEnv * 0.68 + stereoSpread * 0.45 * r.audioActivity + r.bassEnv * 0.22) *
      clamp(reactivity, 0.5, 1.8),
    0,
    1.0
  );
  if (splitDrive > 0.04) {
    const splitOffset = minDim * (0.04 + splitDrive * 0.22) * userScale;
    const twinGlyph = archive.getWalkGlyph(
      archive.getFamilyStart('animals') + melodyWalk + snareWalk * 0.35
    );
    const twinSize = heroSize * 0.76;
    const twinLum = Math.round(clamp(76 + r.vocalEnv * 92 + r.melodyHit * 48, 76, 192));
    const twinRgb = `${twinLum},${twinLum + 2},${twinLum + 4}`;
    const twinYDrift = (r.melodyCentroid - 0.5) * minDim * 0.055 * splitDrive;

    drawSolid(
      twinGlyph,
      cx - splitOffset,
      cy + twinYDrift,
      twinSize,
      -0.05 * splitDrive,
      clamp(0.24 + splitDrive * 0.52, 0.2, 0.76),
      twinRgb,
      0.78,
      false,
      true
    );
    drawSolid(
      twinGlyph,
      cx + splitOffset,
      cy - twinYDrift,
      twinSize,
      0.05 * splitDrive,
      clamp(0.24 + splitDrive * 0.52, 0.2, 0.76),
      twinRgb,
      0.78,
      true,
      true
    );
  }

  // 2. Six crisp linocut-cutout relief plates steered by Bass energy, Bass pitch & Stereo pan
  const bassDepth = clamp((0.28 + r.bassEnv * 0.72 + r.kickHit * 0.35) * clamp(reactivity, 0.5, 1.8), 0.25, 1.45);
  const trailDx =
    (stereoPan * 0.062 + Math.sin(grooveClock * 0.55) * 0.022 * r.audioActivity) * minDim * bassDepth;
  const trailDy =
    ((0.46 - bassPitch) * 0.068 + (r.melodyCentroid - 0.5) * 0.024) * minDim * bassDepth;

  const echoOffsets = [15, 12, 9, 6, 4, 2];
  const echoGreys = [
    '64,66,70',
    '86,89,94',
    '110,114,120',
    '138,142,148',
    '170,174,180',
    '206,210,216',
  ];
  const echoAlphas = [0.42, 0.52, 0.62, 0.72, 0.82, 0.92];

  for (let i = 0; i < echoOffsets.length; i++) {
    const depth = echoOffsets.length - i; // 6 .. 1
    const echoGlyph = archive.getWalkGlyph(headPos - echoOffsets[i] - Math.floor(bassWalk * 0.15));
    const ex = cx - trailDx * depth * 0.46;
    const ey = cy - trailDy * depth * 0.42;
    const echoSize = heroSize * (1 - depth * 0.028);
    const echoRot = (stereoPan * 0.018 - depth * 0.008) * (snareFlip ? -1 : 1);

    drawSolid(
      echoGlyph,
      ex,
      ey,
      echoSize,
      echoRot,
      echoAlphas[i],
      echoGreys[i],
      0.8,
      snareFlip,
      true
    );
  }

  // 3. Blazing #FFFFFF foreground carving — hollow X-ray engraving on crisp snare/drop peaks!
  const heroGlyph = archive.getWalkGlyph(headPos);
  const gentleTilt = stereoPan * 0.04 * clamp(reactivity, 0.5, 1.6);

  if (xrayReveal > 0.36) {
    drawHollow(heroGlyph, cx, cy, heroSize, gentleTilt, 1.0, '255,255,255', snareFlip);
  } else {
    drawSolid(
      heroGlyph,
      cx,
      cy,
      heroSize,
      gentleTilt,
      1.0,
      '255,255,255',
      1.08,
      snareFlip,
      true
    );
  }
}

/**
 * Signature NN-Walk Scene 2: SACRED LIVING MANDALA (100% Audio-Locked, Zero Fake Spin!)
 * - Outer ring rotates ONLY with Kick/Snare & morphs strictly on Hi-Hat ticks (freezes when hi-hats stop!).
 * - Inner ring rotates ONLY with Melody/Bass & morphs strictly on Kick/Bass onsets.
 * - Center keystone carving locks to Vocals + Kick and flashes hollow X-ray on snare/drops.
 */
export function drawNnKaleidoscopeScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    kickSpin,
    snareSnap,
    melodyPhase,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
  } = walk;

  const cx = w * 0.5 + stereoPan * minDim * 0.022 * reactivity;
  const cy = h * 0.5;

  const foldCount = Math.floor(r.kickCount / 16) % 2 === 0 ? 8 : 6;
  // ZERO timeSec drift — rotation stops dead still when rhythm & melody stop!
  const outerRot = kickSpin * 0.26 + snareSnap * 0.22;
  const innerRot = -melodyPhase * 0.22 - bassWalk * 0.045;
  const waveAngle = melodyPhase * 1.15 + snareSnap * 0.5;

  const outerR = minDim * 0.365 * userScale;
  const midR = minDim * 0.235 * userScale;
  const outerSize = minDim * (foldCount === 8 ? 0.185 : 0.215) * userScale;
  const innerSize = minDim * (foldCount === 8 ? 0.145 : 0.165) * userScale;
  const centerSize = minDim * 0.275 * userScale;

  // 1. Outer sacred ring: Boats & Symbols driven ONLY by Hi-Hats & Snare
  const outerAnchor = archive.getFamilyStart(familyIndex % 2 === 0 ? 'boats' : 'symbols');
  const outerWalkBase = outerAnchor + hatWalk + snareWalk * 0.5;
  const outerGlyphA = archive.getWalkGlyph(outerWalkBase);
  const outerGlyphB = archive.getWalkGlyph(outerWalkBase - 3);

  for (let k = 0; k < foldCount; k++) {
    const a = (k / foldCount) * Math.PI * 2 + outerRot;
    const gx = cx + Math.cos(a) * outerR;
    const gy = cy + Math.sin(a) * outerR;

    const wave = 0.5 + 0.5 * Math.cos(a - waveAngle);
    const lum = Math.round(clamp(124 + wave * 82 + r.hatHit * 75 + r.hatEnv * 36, 124, 255));
    const rgb = `${lum},${lum},${lum}`;
    const flip = (k % 2 === 1) !== snareFlip;

    drawSolid(
      outerGlyphB,
      cx + Math.cos(a - 0.07) * (outerR * 1.07),
      cy + Math.sin(a - 0.07) * (outerR * 1.07),
      outerSize * 0.88,
      a + Math.PI * 0.5,
      0.42,
      '100,104,110',
      0.75,
      flip,
      true
    );

    if (r.hatHit > 0.55 && (k + r.hatCount) % 2 === 0) {
      drawHollow(outerGlyphA, gx, gy, outerSize, a + Math.PI * 0.5, 0.98, '255,255,255', flip);
    } else {
      drawSolid(
        outerGlyphA,
        gx,
        gy,
        outerSize,
        a + Math.PI * 0.5,
        0.95,
        rgb,
        0.92,
        flip,
        true
      );
    }
  }

  // 2. Inner ring: Animals & Humans driven ONLY by Kick & Bass
  const innerAnchor = archive.getFamilyStart(familyIndex % 2 === 0 ? 'animals' : 'humans');
  const innerWalkBase = innerAnchor + kickWalk + bassWalk * 0.45;
  const innerGlyph = archive.getWalkGlyph(innerWalkBase);

  for (let k = 0; k < foldCount; k++) {
    const a = (k / foldCount) * Math.PI * 2 + innerRot + Math.PI / foldCount;
    const gx = cx + Math.cos(a) * midR;
    const gy = cy + Math.sin(a) * midR;
    const wave = 0.5 + 0.5 * Math.cos(a + waveAngle * 1.15);
    const lum = Math.round(clamp(158 + wave * 68 + r.kickHit * 58 + r.vocalEnv * 38, 158, 255));
    const flip = (k % 2 === 0) !== snareFlip;

    drawSolid(
      innerGlyph,
      gx,
      gy,
      innerSize,
      a + Math.PI * 0.5,
      0.98,
      `${lum},${lum},${lum}`,
      0.96,
      flip,
      true
    );
  }

  // 3. Blazing central #FFFFFF keystone carving
  const centerGlyph = archive.getWalkGlyph(
    pickFamilyAnchor(archive, familyIndex) + kickWalk + melodyWalk * 0.6
  );
  const centerRot = snareSnap * 0.28 + stereoPan * 0.08;
  if (xrayReveal > 0.38) {
    drawHollow(centerGlyph, cx, cy, centerSize, centerRot, 1.0, '255,255,255', snareFlip);
  } else {
    drawSolid(
      centerGlyph,
      cx,
      cy,
      centerSize,
      centerRot,
      1.0,
      '255,255,255',
      1.1,
      snareFlip,
      true
    );
  }
}

/**
 * Signature NN-Walk Scene 3: INFINITE SERPENT RIBBON (21-Frame Audio-Locked Spine)
 * - 21 consecutive carvings step forward ONLY when Kick/Melody sound — freezes dead still when rhythm stops!
 * - Ribbon geometry glides strictly with grooveClock & bassPitch.
 * - Luminous #FFFFFF crest travels down the spine ONLY while rhythmActivity > 0.05!
 */
export function drawNnEchoTrailScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    melodyWalk,
    grooveClock,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    bassPitch,
  } = walk;

  const anchor = pickFamilyAnchor(archive, familyIndex);
  const headPos = anchor + kickWalk + melodyWalk * 0.9;

  const steps = 21;
  const isPortrait = h >= w;
  const wavePos = r.barPhase; // Freezes automatically when rhythm stops!
  const waveStrength = r.rhythmActivity;

  for (let i = steps - 1; i >= 0; i--) {
    const t = i / (steps - 1);
    const persp = Math.pow(1 - t, 1.42);
    const frameGlyph = archive.getWalkGlyph(headPos - i);

    const ribbonA = t * Math.PI * 2.35 + grooveClock * 0.55 + (bassPitch - 0.4) * 1.1;
    const ribbonB = t * Math.PI * 1.45 - grooveClock * 0.38;

    const px = isPortrait
      ? w * (0.5 + Math.sin(ribbonA) * (0.28 - t * 0.08)) +
        stereoPan * minDim * 0.036 * (1 - t) * reactivity
      : w * (0.14 + t * 0.72) + Math.cos(ribbonB) * minDim * 0.045;
    const py = isPortrait
      ? h * (0.80 - t * 0.66) + Math.cos(ribbonB) * minDim * 0.03
      : h * (0.52 + Math.sin(ribbonA) * (0.28 - t * 0.06)) +
        stereoPan * minDim * 0.028 * (1 - t) * reactivity;

    const sz =
      i === 0
        ? minDim * 0.54 * userScale
        : minDim * (0.085 + persp * 0.34) * userScale;

    const distToWave = Math.min(Math.abs(t - wavePos), 1 - Math.abs(t - wavePos));
    const waveLit = Math.exp(-(distToWave * distToWave) / 0.015) * waveStrength;
    const isFront = i === 0;

    const lum = isFront
      ? 255
      : Math.round(clamp(104 + persp * 94 + waveLit * 88 + r.vocalEnv * 28, 104, 255));
    const alpha = isFront ? 1.0 : clamp(0.44 + persp * 0.48 + waveLit * 0.16, 0.44, 0.99);
    const rot = Math.cos(ribbonA) * 0.14 + stereoPan * 0.03;
    const flip = snareFlip && i % 2 === 1;

    if (isFront && xrayReveal > 0.38) {
      drawHollow(frameGlyph, px, py, sz, rot, 1.0, '255,255,255', flip);
    } else if (waveLit > 0.62 && r.hatHit > 0.52 && !isFront) {
      drawHollow(frameGlyph, px, py, sz, rot, alpha, '255,255,255', flip);
    } else {
      drawSolid(
        frameGlyph,
        px,
        py,
        sz,
        rot,
        alpha,
        `${lum},${lum},${lum}`,
        isFront ? 1.08 : 0.85,
        flip,
        true
      );
    }
  }
}

/**
 * Signature NN-Walk Scene 4: LIVING ARCHIVAL SPECIMEN WALL (Kick-Stepped Matrix)
 * - 15 (portrait 3x5) or 18 (landscape 6x3) consecutive real archival carvings on pure #000000.
 * - Blazing #FFFFFF spotlight cell jumps strictly on every Kick onset (`r.kickCount % total`)!
 * - Diagonal melodic luminance wave moves ONLY with `melodyPhase` + `melodyCentroid`!
 * - Hi-Hat ticks snap individual cells into crisp hollow X-ray engravings!
 */
export function drawNnContactSheetScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    melodyWalk,
    melodyPhase,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
  } = walk;

  const isPortrait = h >= w;
  const cols = isPortrait ? 3 : 6;
  const rows = isPortrait ? 5 : 3;
  const total = cols * rows;

  const anchor = pickFamilyAnchor(archive, familyIndex);
  const headPos = anchor + kickWalk + melodyWalk * 0.75;

  const padX = w * (isPortrait ? 0.11 : 0.08);
  const padY = h * (isPortrait ? 0.095 : 0.12);
  const usableW = w - padX * 2;
  const usableH = h - padY * 2;
  const cellW = usableW / cols;
  const cellH = usableH / rows;
  const glyphSize = Math.min(cellW, cellH) * 0.82 * clamp(userScale, 0.72, 1.32);

  // Advances strictly on real kick drum hits (holds still when kicks stop!)
  const activeCell = r.kickCount % total;
  const sweepPhase = melodyPhase * 1.45 + r.melodyCentroid * 3.2;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const frameGlyph = archive.getWalkGlyph(headPos - idx * 2);

      const cx =
        padX + (col + 0.5) * cellW + stereoPan * minDim * 0.014 * (row % 2 === 0 ? 1 : -1) * reactivity;
      const cy = padY + (row + 0.5) * cellH;

      const diagWave = 0.5 + 0.5 * Math.sin(col * 0.85 + row * 0.65 - sweepPhase);
      const isBeatCell = idx === activeCell;
      const isNeighbor = Math.abs(idx - activeCell) === 1;

      const lum = isBeatCell
        ? 255
        : Math.round(
            clamp(
              112 + diagWave * 74 * (0.35 + r.audioActivity * 0.65) + (isNeighbor ? 34 : 0) + r.vocalEnv * 44 * reactivity,
              112,
              250
            )
          );
      const alpha = isBeatCell ? 1.0 : clamp(0.54 + diagWave * 0.34 + (isNeighbor ? 0.12 : 0), 0.54, 0.98);
      const flip = snareFlip && (row + col) % 2 === 1;

      const showHollow =
        (isBeatCell && xrayReveal > 0.34) ||
        (!isBeatCell && r.hatHit > 0.52 && (idx + r.hatCount) % 5 === 0);

      if (showHollow) {
        drawHollow(frameGlyph, cx, cy, glyphSize, 0, alpha, '255,255,255', flip);
      } else {
        drawSolid(
          frameGlyph,
          cx,
          cy,
          glyphSize,
          0,
          alpha,
          `${lum},${lum},${lum}`,
          isBeatCell ? 1.06 : 0.86,
          flip,
          false
        );
      }
    }
  }
}

/**
 * Signature NN-Walk Scene 5: ENDLESS ANCESTRAL TOTEM COLUMN (Kick & Bass Climb)
 * - 9 interlocking real archival carvings climb vertically ONLY when Kick & Bass play!
 * - The instant rhythm stops, the column locks frozen in vertical monument stillness.
 * - Snare flips alternating tiers; drops reveal hollow X-ray engraving on the central heart figure.
 */
export function drawNnTotemPillarScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    grooveClock,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
  } = walk;

  const anchor = pickFamilyAnchor(archive, familyIndex);
  const headPos = anchor + kickWalk + melodyWalk * 0.55;
  // Strictly driven by Kick & Bass — stops climbing the instant rhythm stops!
  const climbOffset = (kickWalk * 0.08 + bassWalk * 0.12) % 1;

  const isWide = w > h * 1.08;
  const columns = isWide
    ? [
        { x: w * 0.22, scale: 0.72, walkShift: archive.getFamilyStart('boats') - anchor + snareWalk, dir: -1, baseLum: 158 },
        { x: w * 0.5, scale: 1.0, walkShift: 0, dir: 1, baseLum: 255 },
        { x: w * 0.78, scale: 0.72, walkShift: archive.getFamilyStart('symbols') - anchor + hatWalk, dir: -1, baseLum: 158 },
      ]
    : [{ x: w * 0.5, scale: 1.0, walkShift: 0, dir: 1, baseLum: 255 }];

  const tiers = 9;
  const spacing = h / (tiers - 2);

  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    const isCenter = col.scale === 1.0;
    const glyphSize = Math.min(w * (isWide ? 0.26 : 0.48), spacing * 1.24) * col.scale * userScale;

    for (let i = 0; i < tiers; i++) {
      const flow = col.dir > 0 ? climbOffset : 1 - climbOffset;
      const y = (i - 1 + flow) * spacing;
      const distCenter = Math.abs(y - h * 0.5) / (h * 0.5);
      const centerFocus = Math.exp(-(distCenter * distCenter) * 1.4);

      const frameGlyph = archive.getWalkGlyph(headPos + col.walkShift - i * 2);
      const swayX =
        Math.sin(i * 0.9 + grooveClock * 0.8) * minDim * 0.012 * r.audioActivity +
        stereoPan * minDim * 0.025 * reactivity;
      const flip = (i % 2 === 1) !== snareFlip;

      const lum = Math.round(
        clamp(
          col.baseLum * (0.48 + centerFocus * 0.52) +
            (isCenter ? r.kickHit * 42 + r.vocalEnv * 36 : r.hatHit * 65 + r.snareHit * 50),
          94,
          255
        )
      );
      const alpha = clamp(0.44 + centerFocus * 0.56, 0.44, 1.0);

      if (isCenter && centerFocus > 0.72 && xrayReveal > 0.36) {
        drawHollow(frameGlyph, col.x + swayX, y, glyphSize, 0, alpha, '255,255,255', flip);
      } else {
        drawSolid(
          frameGlyph,
          col.x + swayX,
          y,
          glyphSize,
          0,
          alpha,
          `${lum},${lum},${lum}`,
          isCenter ? 1.04 : 0.84,
          flip,
          true
        );
      }
    }
  }
}

/**
 * Signature NN-Walk Scene 6: 4-FAMILY PURE INSTRUMENT QUARTET
 * Each of the 4 quadrants is EXCLUSIVELY locked to its own real musical instrument —
 * if an instrument stops playing, its quadrant freezes completely still while the active
 * instruments dance in crisp stop-motion right beside it!
 * - Top-Left:     Humans  -> Kick & Bass ONLY
 * - Top-Right:    Animals -> Vocals & Melody ONLY
 * - Bottom-Left:  Boats   -> Snare & Clap ONLY (+ crisp polarity flip & X-ray flash)
 * - Bottom-Right: Symbols -> Hi-Hats & Air ONLY (+ crisp hollow tick shimmer)
 */
export function drawNnQuadFamiliesScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    stereoPan,
  } = walk;

  const isPortrait = h >= w;
  const dx = isPortrait ? w * 0.25 : Math.min(w * 0.24, minDim * 0.34);
  const dy = isPortrait ? Math.min(h * 0.22, minDim * 0.34) : h * 0.25;
  const cx = w * 0.5 + stereoPan * minDim * 0.018 * reactivity;
  const cy = h * 0.5;

  const cellSize = minDim * (isPortrait ? 0.36 : 0.38) * userScale;

  const panels = [
    {
      x: cx - dx,
      y: cy - dy,
      walkPos: archive.getFamilyStart('humans') + kickWalk + bassWalk * 0.35,
      energy: clamp(r.kickHit * 0.85 + r.bassEnv * 0.6, 0, 1),
      flashHollow: r.dropImpact > 0.5,
      flip: false,
      echoDx: -minDim * 0.018,
      echoDy: -minDim * 0.012,
    },
    {
      x: cx + dx,
      y: cy - dy,
      walkPos: archive.getFamilyStart('animals') + melodyWalk,
      energy: clamp(r.vocalEnv * 0.85 + r.melodyHit * 0.75, 0, 1),
      flashHollow: false,
      flip: false,
      echoDx: minDim * 0.018,
      echoDy: -minDim * 0.012,
    },
    {
      x: cx - dx,
      y: cy + dy,
      walkPos: archive.getFamilyStart('boats') + snareWalk,
      energy: clamp(r.snareHit * 0.95 + r.snareEnv * 0.55, 0, 1),
      flashHollow: r.snareHit > 0.62,
      flip: snareFlip,
      echoDx: -minDim * 0.018,
      echoDy: minDim * 0.012,
    },
    {
      x: cx + dx,
      y: cy + dy,
      walkPos: archive.getFamilyStart('symbols') + hatWalk,
      energy: clamp(r.hatHit * 0.95 + r.hatEnv * 0.6, 0, 1),
      flashHollow: r.hatHit > 0.65,
      flip: false,
      echoDx: minDim * 0.018,
      echoDy: minDim * 0.012,
    },
  ];

  // Quiet hollow ghost of the currently loudest instrument hovering behind the center void
  let loudestIdx = 0;
  for (let i = 1; i < panels.length; i++) {
    if (panels[i].energy > panels[loudestIdx].energy) loudestIdx = i;
  }
  const spotPanel = panels[loudestIdx];
  if (spotPanel.energy > 0.14) {
    const spotGlyph = archive.getWalkGlyph(spotPanel.walkPos - 4);
    drawHollow(
      spotGlyph,
      cx,
      cy,
      minDim * 0.44 * userScale,
      stereoPan * 0.04,
      clamp(0.14 + spotPanel.energy * 0.24, 0.14, 0.38),
      '162,166,172',
      spotPanel.flip
    );
  }

  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const gFar = archive.getWalkGlyph(p.walkPos - 7);
    const gPrev = archive.getWalkGlyph(p.walkPos - 3);
    const gCurr = archive.getWalkGlyph(p.walkPos);

    // 2 stepped linocut relief echoes expand slightly only when this instrument is active
    const spread = 0.72 + p.energy * 0.68;
    drawSolid(
      gFar,
      p.x + p.echoDx * 2.0 * spread,
      p.y + p.echoDy * 2.0 * spread,
      cellSize * 0.9,
      0,
      0.26 + p.energy * 0.18,
      '88,92,98',
      0.72,
      p.flip,
      true
    );
    drawSolid(
      gPrev,
      p.x + p.echoDx * spread,
      p.y + p.echoDy * spread,
      cellSize * 0.95,
      0,
      0.46 + p.energy * 0.24,
      '136,140,146',
      0.78,
      p.flip,
      true
    );

    // Rests in crisp silver when silent; blazes pure #FFFFFF the instant its instrument strikes!
    const lum = Math.round(clamp(198 + p.energy * 57 * clamp(reactivity, 0.5, 1.5), 198, 255));
    const alpha = clamp(0.86 + p.energy * 0.14, 0.86, 1.0);

    if (p.flashHollow) {
      drawHollow(gCurr, p.x, p.y, cellSize, 0, 1.0, '255,255,255', p.flip);
    } else {
      drawSolid(
        gCurr,
        p.x,
        p.y,
        cellSize,
        0,
        alpha,
        `${lum},${lum},${lum}`,
        1.0,
        p.flip,
        true
      );
    }
  }
}
