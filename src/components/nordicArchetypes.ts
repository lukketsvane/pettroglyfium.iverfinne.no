import type { BuiltGlyph, PetroglyphArchive } from '../audio/petroglyphLib';
import type { LiveTelemetry } from '../types/mastering';
import { clamp } from '../audio/dspMath';

export interface StarSpec {
  x: number;
  y: number;
  r: number;
  phase: number;
}

export interface SpiralGlyphSlot {
  arm: number;
  t: number; // 0 (center) .. 1 (outer)
  jitterR: number;
  jitterA: number;
  scale: number;
  offset: number;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildStarfield(count = 160): StarSpec[] {
  const rnd = seededRand(918273);
  const stars: StarSpec[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rnd(),
      y: rnd(),
      r: 0.45 + rnd() * 1.15,
      phase: rnd() * Math.PI * 2,
    });
  }
  return stars;
}

export function buildSpiralGalaxySlots(): SpiralGlyphSlot[] {
  const rnd = seededRand(4283657);
  const slots: SpiralGlyphSlot[] = [];
  const arms = 5;
  const perArm = 54;
  for (let arm = 0; arm < arms; arm++) {
    for (let i = 0; i < perArm; i++) {
      const u = (i + 0.35 + rnd() * 0.5) / perArm;
      const t = Math.pow(u, 1.18);
      slots.push({
        arm,
        t,
        jitterR: (rnd() - 0.5) * 0.14,
        jitterA: (rnd() - 0.5) * 0.24,
        scale: 0.011 + Math.pow(t, 1.55) * 0.072 * (0.75 + rnd() * 0.5),
        offset: arm * 97 + i * 13 + Math.floor(rnd() * 11),
      });
    }
  }
  return slots;
}

/**
 * Punches crisp tiny black archaeological cup-mark pinholes inside a solid-white hero glyph.
 */
export function drawCupMarksOnGlyph(
  ctx: CanvasRenderingContext2D,
  glyph: BuiltGlyph,
  cx: number,
  cy: number,
  size: number,
  rot: number,
  count: number
): void {
  if (size < 90 || glyph.contours.length === 0) return;
  const pts = glyph.contours[0];
  if (pts.length < 16) return;

  let sx = 0;
  let sy = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    sx += pts[i * 2];
    sy += pts[i * 2 + 1];
  }
  const mx = sx / n;
  const my = sy / n;

  const scale = size / 100;
  const dotR = clamp(size * 0.011, 2.2, 5.2);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = '#000000';

  for (let k = 0; k < count; k++) {
    const idx = Math.floor(((k + 0.35) / count) * n) % n;
    const vx = pts[idx * 2];
    const vy = pts[idx * 2 + 1];
    const gx = (mx * 0.58 + vx * 0.42 - 50) * scale;
    const gy = (my * 0.58 + vy * 0.42 - 50) * scale;
    ctx.beginPath();
    ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export interface InstrumentVisualMotion {
  rhythm: LiveTelemetry['rhythm'];
  reactivity: number;
  grooveClock: number;
  kickSpin: number;
  snareSnap: number;
  melodyPhase: number;
  hatFlicker: number;
  kickWalk: number;
  bassWalk: number;
  melodyWalk: number;
  snareWalk: number;
  hatWalk: number;
  snareFlip: boolean;
  xrayReveal: number;
}

type ArchivalDrawFn = (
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

type HollowDrawFn = (
  g: BuiltGlyph,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  rgb: string,
  flipX?: boolean
) => void;

/**
 * 100% REAL-ARCHIVE FRACTAL SPIRAL GALAXY (ZERO fake clipart, ZERO fake time drift, ZERO pulse!)
 * 5 sweeping arms of real 9,998-archive carvings — each arm locked to its own instrument stream
 * (Kick=Humans, Bass=Boats, Vocals=Animals, Snare=Hybrids, Hi-Hat=Symbols).
 * Freezes dead still the instant rhythm & audio stop!
 */
export function drawFractalSpiralGalaxy(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  slots: SpiralGlyphSlot[],
  motion: InstrumentVisualMotion,
  userScale: number,
  drawArchival: ArchivalDrawFn,
  drawHollow: HollowDrawFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickSpin,
    snareSnap,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    xrayReveal,
  } = motion;

  const panShift = r.stereoPan * minDim * 0.032 * reactivity;
  const eyeX = w * 0.46 + panShift;
  const eyeY = h * 0.37;
  const maxR = Math.hypot(w, h) * 0.68;

  // Strictly audio-gated rotation & radial flow — stops completely when rhythm & bass stop!
  const spin = kickSpin * 0.28 + snareSnap * 0.14;
  const radialFlow = (kickWalk * 0.008 + bassWalk * 0.01) % 1;

  const armWalks = [
    archive.getFamilyStart('humans') + kickWalk,
    archive.getFamilyStart('boats') + bassWalk,
    archive.getFamilyStart('animals') + melodyWalk,
    archive.getFamilyStart('hybrids') + snareWalk,
    archive.getFamilyStart('symbols') + hatWalk,
  ];
  const armEnergy = [
    clamp(r.kickHit * 0.8 + r.kickEnv * 0.45, 0, 1),
    clamp(r.bassEnv * 0.85 + r.bassHit * 0.55, 0, 1),
    clamp(r.vocalEnv * 0.85 + r.melodyHit * 0.6, 0, 1),
    clamp(r.snareHit * 0.85 + r.snareEnv * 0.45, 0, 1),
    clamp(r.hatHit * 0.9 + r.hatEnv * 0.5, 0, 1),
  ];

  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    const armIdx = sl.arm % 5;
    const armE = armEnergy[armIdx];
    const tLive = (sl.t + radialFlow) % 1;
    const rad = Math.pow(tLive, 1.82) * maxR * (1 + sl.jitterR) * userScale;
    if (rad < 6) continue;

    const armBase = (sl.arm / 5) * Math.PI * 2;
    const spiralTwist = Math.log(1 + tLive * 16) * 2.55;
    const angle = armBase + spiralTwist + sl.jitterA + spin;
    const px = eyeX + Math.cos(angle) * rad;
    const py = eyeY + Math.sin(angle) * rad;
    if (px < -80 || px > w + 80 || py < -80 || py > h + 80) continue;

    const sz = minDim * (0.014 + Math.pow(tLive, 1.56) * 0.088) * userScale;
    const alpha = clamp(0.4 + tLive * 0.44 + armE * 0.22, 0.38, 1.0);
    const lum = Math.round(clamp(165 + tLive * 50 + armE * 65, 165, 255));
    const g = archive.getWalkGlyph(armWalks[armIdx] - Math.floor(tLive * 24) - (i % 4));
    drawArchival(g, px, py, sz, (sl.arm - 2) * 0.08, alpha, `${lum},${lum},${lum}`, 0.82, false, false);
  }

  // Three colossal foreground real-archive NN-Walk monoliths with crisp linocut black separation halos!
  const heroTopLeft = archive.getWalkGlyph(archive.getFamilyStart('animals') + melodyWalk);
  const heroMain = archive.getWalkGlyph(archive.getFamilyStart('humans') + kickWalk);
  const heroRight = archive.getWalkGlyph(archive.getFamilyStart('boats') + snareWalk);

  drawArchival(
    heroTopLeft,
    w * 0.20 - panShift * 0.25,
    h * 0.14,
    minDim * 0.26 * userScale,
    -0.04,
    0.98,
    '255,255,255',
    1.08,
    false,
    true
  );
  if (xrayReveal > 0.4) {
    drawHollow(
      heroMain,
      w * 0.20 - panShift * 0.36,
      h * 0.74,
      Math.max(minDim * 0.48, h * 0.34) * userScale,
      0.04 + r.stereoPan * 0.04,
      1.0,
      '255,255,255',
      snareFlip
    );
  } else {
    drawArchival(
      heroMain,
      w * 0.20 - panShift * 0.36,
      h * 0.74,
      Math.max(minDim * 0.48, h * 0.34) * userScale,
      0.04 + r.stereoPan * 0.04,
      0.99,
      '255,255,255',
      1.15,
      snareFlip,
      true
    );
  }
  drawArchival(
    heroRight,
    w * 0.76 + panShift * 0.35,
    h * 0.84,
    minDim * 0.32 * userScale,
    -0.06,
    0.98,
    '255,255,255',
    1.08,
    snareFlip,
    true
  );
}

/**
 * 100% REAL-ARCHIVE CONCENTRIC SACRED TUNNEL MANDALA (ZERO fake clipart, ZERO fake spin!)
 * 6 counter-rotating rings of authentic archival carvings mapped Kick -> Bass -> Snare -> Vocal -> Melody -> Hi-Hat,
 * framed by mirrored real archival guardian carvings. Freezes dead still when music pauses!
 */
export function drawTunnelMandala(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  motion: InstrumentVisualMotion,
  userScale: number,
  drawArchival: ArchivalDrawFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickSpin,
    snareSnap,
    melodyPhase,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
  } = motion;

  const cx = w * 0.5 + r.stereoPan * minDim * 0.022 * reactivity;
  const cy = h * 0.5;
  const spinSlow = kickSpin * 0.22;

  const ringConfigs = [
    { r: 0.065, count: 12, size: 0.024, dir: 1, walk: archive.getFamilyStart('humans') + kickWalk, lum: clamp(r.kickHit * 0.85 + r.kickEnv * 0.4, 0, 1) },
    { r: 0.105, count: 14, size: 0.032, dir: -1, walk: archive.getFamilyStart('animals') + bassWalk, lum: clamp(r.bassEnv * 0.85 + r.bassHit * 0.55, 0, 1) },
    { r: 0.152, count: 14, size: 0.044, dir: 1, walk: archive.getFamilyStart('boats') + snareWalk, lum: clamp(r.snareHit * 0.9 + r.snareEnv * 0.45, 0, 1) },
    { r: 0.208, count: 14, size: 0.056, dir: -1, walk: archive.getFamilyStart('hybrids') + melodyWalk, lum: clamp(r.vocalEnv * 0.85 + r.melodyHit * 0.55, 0, 1) },
    { r: 0.272, count: 12, size: 0.072, dir: 1, walk: archive.getFamilyStart('humans') + kickWalk * 0.7, lum: clamp(r.melodyHit * 0.75 + r.bassEnv * 0.45, 0, 1) },
    { r: 0.348, count: 12, size: 0.088, dir: -1, walk: archive.getFamilyStart('symbols') + hatWalk, lum: clamp(r.hatHit * 0.9 + r.hatEnv * 0.5, 0, 1) },
  ];

  for (let rIdx = 0; rIdx < ringConfigs.length; rIdx++) {
    const rc = ringConfigs[rIdx];
    const rad = minDim * rc.r * userScale;
    const sz = minDim * rc.size * userScale;
    const ringRot =
      spinSlow * rc.dir * (1.2 - rIdx * 0.1) +
      (rIdx % 2 === 0 ? snareSnap * 0.2 : -melodyPhase * 0.16);
    const alpha = clamp(0.58 + rIdx * 0.05 + rc.lum * 0.26, 0.58, 1.0);
    const lumVal = Math.round(clamp(165 + rIdx * 10 + rc.lum * 75, 165, 255));

    for (let k = 0; k < rc.count; k++) {
      const a = (k / rc.count) * Math.PI * 2 - Math.PI * 0.5 + ringRot;
      const gx = cx + Math.cos(a) * rad;
      const gy = cy + Math.sin(a) * rad;
      const g = archive.getWalkGlyph(rc.walk - (k % 5));
      drawArchival(g, gx, gy, sz, a + Math.PI * 0.5, alpha, `${lumVal},${lumVal},${lumVal}`, 0.86, snareFlip && k % 2 === 1, false);
    }
  }

  // Clean pitch-black tunnel center
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(cx, cy, minDim * 0.042 * userScale, 0, Math.PI * 2);
  ctx.fill();

  // Four symmetrical real-archive guardian monoliths flanking top, bottom, left, right
  const rxOuter = Math.min(w * 0.42, minDim * 0.44) * userScale;
  const ryOuter = Math.min(h * 0.40, minDim * 0.54) * userScale;

  const guardLR = archive.getWalkGlyph(archive.getFamilyStart('humans') + kickWalk);
  const guardTB = archive.getWalkGlyph(archive.getFamilyStart('boats') + snareWalk);
  const leftLum = Math.round(clamp(198 + clamp(-r.stereoPan, 0, 1) * 57, 198, 255));
  const rightLum = Math.round(clamp(198 + clamp(r.stereoPan, 0, 1) * 57, 198, 255));

  drawArchival(guardLR, cx - rxOuter * 0.92, cy, minDim * 0.24 * userScale, -0.04, 0.99, `${leftLum},${leftLum},${leftLum}`, 1.1, false, true);
  drawArchival(guardLR, cx + rxOuter * 0.92, cy, minDim * 0.24 * userScale, 0.04, 0.99, `${rightLum},${rightLum},${rightLum}`, 1.1, true, true);
  drawArchival(guardTB, cx, cy - ryOuter * 0.9, minDim * 0.24 * userScale, 0, 0.98, '255,255,255', 1.05, snareFlip, true);
  drawArchival(guardTB, cx, cy + ryOuter * 0.9, minDim * 0.24 * userScale, Math.PI, 0.98, '255,255,255', 1.05, !snareFlip, true);
}

/**
 * 100% REAL-ARCHIVE CELESTIAL NN ORBIT (ZERO lines, ZERO fake clipart, ZERO fake spin!)
 * Central NN-Walk carving surrounded by 3 audio-locked orbiting rings of real archival carvings
 * (Kick/Bass inner, Snare/Boats mid, Hi-Hat/Symbols outer). Freezes dead still when rhythm stops!
 */
export function drawRadialAudioRing(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  stars: StarSpec[],
  motion: InstrumentVisualMotion,
  userScale: number,
  drawArchival: ArchivalDrawFn,
  drawHollow: HollowDrawFn
): void {
  const {
    rhythm: r,
    reactivity,
    grooveClock,
    kickSpin,
    snareSnap,
    melodyPhase,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    xrayReveal,
  } = motion;

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Starfield shimmers strictly with grooveClock + Hi-Hat air
  ctx.save();
  const hatSpark = r.hatHit * 0.55 * reactivity;
  for (let i = 0; i < stars.length; i++) {
    const st = stars[i];
    const twinkle = clamp(
      0.16 + 0.32 * (0.5 + 0.5 * Math.sin(grooveClock * 1.4 + st.phase)) + (i % 3 === 0 ? hatSpark : hatSpark * 0.35),
      0.14,
      1.0
    );
    ctx.fillStyle = `rgba(255,255,255,${twinkle.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Melodic spotlight sweeps strictly with melodyPhase, snareSnap & stereoPan
  const spotAngle = melodyPhase * 0.55 + snareSnap * 0.35 + r.stereoPan * 0.65 * reactivity;
  const angleWeight = (a: number): number => {
    let diff = ((a - spotAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    diff = Math.abs(diff);
    return Math.exp(-(diff * diff) / 1.45);
  };

  // Central NN-Walk carving
  const centerGlyph = archive.getWalkGlyph(archive.getFamilyStart('humans') + kickWalk + melodyWalk * 0.5);
  if (xrayReveal > 0.38) {
    drawHollow(centerGlyph, cx, cy, minDim * 0.36 * userScale, r.stereoPan * 0.04, 1.0, '255,255,255', snareFlip);
  } else {
    drawArchival(centerGlyph, cx, cy, minDim * 0.36 * userScale, r.stereoPan * 0.04, 1.0, '255,255,255', 1.1, snareFlip, true);
  }

  // Three strictly audio-driven rings of 100% real archival carvings
  const rings = [
    {
      rad: minDim * 0.30 * userScale,
      count: 24,
      size: 0.048,
      walk: archive.getFamilyStart('animals') + kickWalk + bassWalk * 0.35,
      lumBoost: r.bassEnv * 0.5 + r.kickHit * 0.55,
      spin: kickSpin * 0.22,
    },
    {
      rad: minDim * 0.41 * userScale,
      count: 30,
      size: 0.052,
      walk: archive.getFamilyStart('boats') + snareWalk,
      lumBoost: r.vocalEnv * 0.5 + r.snareHit * 0.55,
      spin: -snareSnap * 0.22,
    },
    {
      rad: minDim * 0.52 * userScale,
      count: 36,
      size: 0.056,
      walk: archive.getFamilyStart('symbols') + hatWalk,
      lumBoost: r.hatHit * 0.65 + r.hatEnv * 0.45,
      spin: melodyPhase * 0.18,
    },
  ];

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    const sz = minDim * ring.size * userScale;

    for (let k = 0; k < ring.count; k++) {
      const a = (k / ring.count) * Math.PI * 2 + ring.spin;
      const gx = cx + Math.cos(a) * ring.rad;
      const gy = cy + Math.sin(a) * ring.rad;
      if (gx < -sz || gx > w + sz || gy < -sz || gy > h + sz) continue;

      const lit = angleWeight(a);
      const alpha = clamp(0.28 + lit * 0.58 + ring.lumBoost * 0.22, 0.28, 1);
      const rgb = lit > 0.36 || ring.lumBoost > 0.55 ? '255,255,255' : '152,158,164';
      const g = archive.getWalkGlyph(ring.walk - k);
      drawArchival(g, gx, gy, sz, a + Math.PI * 0.5, alpha, rgb, lit > 0.5 ? 0.96 : 0.78, snareFlip && k % 2 === 1, false);
    }
  }
}
