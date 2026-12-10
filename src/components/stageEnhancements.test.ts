import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptOverlayInkForPaper,
  computeEtchedPlacementShade,
  projectSceneOverlays,
  shouldMorphSceneTransition,
} from './stageEnhancements';
import {
  CONFLUENCE_ANALYSIS,
  CONFLUENCE_AUDIO_FRAMES,
  getConfluenceAudioFrame,
  getConfluenceLiveEnvelope,
  getConfluencePulseState,
} from '../audio/confluenceAnalysis';
import type { ArchivePlacement } from './archiveViewMorph';

test('computeEtchedPlacementShade preserves 255 pure white foreground and restores 3D depth planes', () => {
  assert.equal(computeEtchedPlacementShade(0, false), 0);
  assert.equal(computeEtchedPlacementShade(-0.5, false), 0);
  assert.equal(computeEtchedPlacementShade(Number.NaN, false), 0);
  assert.equal(computeEtchedPlacementShade(1, false), 255);
  assert.equal(computeEtchedPlacementShade(0.997, false), 255);

  // Receding non-ghost depth tiers stay bounded in [36..254] and strictly increase with alpha
  const far = computeEtchedPlacementShade(0.22, false);
  const mid = computeEtchedPlacementShade(0.55, false);
  const near = computeEtchedPlacementShade(0.88, false);
  assert.ok(far >= 36 && far < mid, `expected far (${far}) < mid (${mid})`);
  assert.ok(mid < near && near <= 254, `expected mid (${mid}) < near (${near}) <= 254`);

  // Ghost echo layers never hit 255 pure foreground white
  const ghostFull = computeEtchedPlacementShade(1, true);
  assert.ok(ghostFull >= 36 && ghostFull <= 196, `expected ghost shade <= 196, got ${ghostFull}`);
});

test('adaptOverlayInkForPaper flips white/silver filaments to graphite and deepens chromatic inks on #FAFAFA', () => {
  assert.equal(adaptOverlayInkForPaper('255,255,255', false), '255,255,255');
  assert.equal(adaptOverlayInkForPaper('224,228,234', false), '224,228,234');

  assert.equal(adaptOverlayInkForPaper('255,255,255', true), '28,30,36');
  assert.equal(adaptOverlayInkForPaper('224,228,234', true), '28,30,36');

  // Chromatic rose/fjord-blue stratum inks retain hue while darkening for crisp contrast on white paper
  const darkenedBlue = adaptOverlayInkForPaper('124,180,235', true);
  const [r, g, b] = darkenedBlue.split(',').map(Number);
  assert.ok(b > g && g > r, `expected fjord blue hue order preserved, got ${darkenedBlue}`);
  assert.ok(b < 180, `expected darkened blue channel on paper, got ${darkenedBlue}`);
});

test('projectSceneOverlays trims filaments outside glyph radii, computes midpoint labels, and culls offscreen items', () => {
  const stubGlyph = {} as ArchivePlacement['glyph'];
  const forms: ArchivePlacement[] = [
    { key: 1, glyph: stubGlyph, x: 200, y: 300, size: 40, rot: 0, flip: false, shade: 255 },
    { key: 2, glyph: stubGlyph, x: 400, y: 300, size: 50, rot: 0, flip: false, shade: 255 },
    { key: 3, glyph: stubGlyph, x: -200, y: -200, size: 30, rot: 0, flip: false, shade: 200 },
    { key: 4, glyph: stubGlyph, x: -400, y: -200, size: 30, rot: 0, flip: false, shade: 200 },
  ];

  const projected = projectSceneOverlays(
    forms,
    {
      edges: [
        { fromKey: 1, toKey: 2, rgb: '255,255,255', alpha: 0.5, width: 1.25, label: '42' },
        { fromKey: 3, toKey: 4, rgb: '255,255,255', alpha: 0.5, width: 1.0 }, // offscreen
        { fromKey: 1, toKey: 999, rgb: '255,255,255', alpha: 0.5, width: 1.0 }, // missing key
      ],
      badges: [
        { key: 1, text: '07' },
        { key: 3, text: '99' }, // offscreen
      ],
    },
    1440,
    900,
    true
  );

  assert.equal(projected.edges.length, 1);
  const edge = projected.edges[0];
  // Endpoints must be trimmed outside each carving's center (200 + 40*0.52 = 220.8, 400 - 50*0.52 = 374)
  assert.ok(edge.x1 > 220 && edge.x1 < 222, `unexpected trimmed x1=${edge.x1}`);
  assert.ok(edge.x2 > 373 && edge.x2 < 375, `unexpected trimmed x2=${edge.x2}`);
  assert.equal(edge.rgb, '28,30,36');
  assert.equal(edge.label, '42');
  assert.ok(Math.abs((edge.labelX ?? 0) - (edge.x1 + edge.x2) * 0.5) < 1e-6);

  assert.equal(projected.badges.length, 1);
  assert.equal(projected.badges[0].text, '07');
  assert.equal(projected.badges[0].rgb, '28,30,36');
});

test('shouldMorphSceneTransition morphs smooth/manual/idle scenes and hard-cuts impacts or architectural suites', () => {
  const base = {
    isManualComp: false,
    isIdleGallery: false,
    isSplit: false,
    isSilence: false,
    isCounterweight: false,
    isFraktal: false,
    isKammer: false,
    hasHardImpact: false,
    targetCount: 48,
  };

  assert.equal(shouldMorphSceneTransition(base), true);
  assert.equal(shouldMorphSceneTransition({ ...base, isManualComp: true, hasHardImpact: true }), true);
  assert.equal(shouldMorphSceneTransition({ ...base, isIdleGallery: true }), true);
  assert.equal(shouldMorphSceneTransition({ ...base, hasHardImpact: true }), false);
  assert.equal(shouldMorphSceneTransition({ ...base, isSilence: true, isManualComp: true }), false);
  assert.equal(shouldMorphSceneTransition({ ...base, isSplit: true, isManualComp: true }), false);
  assert.equal(shouldMorphSceneTransition({ ...base, isCounterweight: true }), false);
  assert.equal(shouldMorphSceneTransition({ ...base, targetCount: 240 }), false);
});

test('CONFLUENCE_ANALYSIS decodes full 9-minute 7-stem transient timeline deterministically and seek-proof', () => {
  assert.equal(CONFLUENCE_AUDIO_FRAMES.length, CONFLUENCE_ANALYSIS.eventCount + 1);
  const last = CONFLUENCE_AUDIO_FRAMES[CONFLUENCE_AUDIO_FRAMES.length - 1];
  assert.deepEqual(last.steps.slice(0, 5), [...CONFLUENCE_ANALYSIS.counts]);
  assert.deepEqual(last.steps.slice(5, 7), [...CONFLUENCE_ANALYSIS.extendedCounts]);
  assert.ok(last.at > 540 && last.at <= CONFLUENCE_ANALYSIS.duration);

  // Monotonic timestamps & cumulative pulse counters
  for (let i = 1; i < CONFLUENCE_AUDIO_FRAMES.length; i++) {
    assert.ok(CONFLUENCE_AUDIO_FRAMES[i].at >= CONFLUENCE_AUDIO_FRAMES[i - 1].at);
    assert.ok(CONFLUENCE_AUDIO_FRAMES[i].pulses >= CONFLUENCE_AUDIO_FRAMES[i - 1].pulses);
  }

  // Seek-proof pulse state: evaluating directly at t=180s produces identical cueKicks regardless of prior history
  const pulseA = getConfluencePulseState(180.25, 161.94);
  const pulseB = getConfluencePulseState(180.25, 161.94);
  assert.deepEqual(pulseA, pulseB);
  assert.ok(pulseA.cueKicks > 15, `expected active kicks after 161.94s drop, got ${pulseA.cueKicks}`);
  assert.ok(pulseA.sincePulse >= 0);
  assert.equal(getConfluenceAudioFrame(-5).at, 0);
});

test('getConfluenceLiveEnvelope settles cleanly during silent breaks and articulates stems during active grooves', () => {
  // Silent break around t = 15.5s..17.5s (Act I blackout between 12.31 and 18.62)
  const silentA = getConfluenceLiveEnvelope(16.2);
  const silentB = getConfluenceLiveEnvelope(17.1);
  assert.equal(silentA.pulseAttack, 0);
  assert.equal(silentB.pulseAttack, 0);
  assert.equal(silentA.beatPhase, 0);
  assert.equal(silentA.tempoClock, silentB.tempoClock, 'tempoClock must freeze completely during silent breaks');

  // Active Act IV / Act VIII groove & climax sections
  let peakKick = 0;
  let peakVoiceOrHarm = 0;
  for (let t = 94.0; t <= 104.0; t += 0.05) {
    const env = getConfluenceLiveEnvelope(t);
    peakKick = Math.max(peakKick, env.stems.kick);
    peakVoiceOrHarm = Math.max(peakVoiceOrHarm, env.stems.voice, env.stems.harmony);
    assert.ok(env.activity >= 0 && env.activity <= 1);
  }
  assert.ok(peakKick > 0.65, `expected strong kick stem peaks in Act IV groove, got ${peakKick}`);
  assert.ok(peakVoiceOrHarm > 0.4, `expected active melodic/harmonic stems in Act IV, got ${peakVoiceOrHarm}`);
});
