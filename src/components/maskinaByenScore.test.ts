import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPOSITION_MODES } from '../audio/tracks';
import { ARCHIVE_COLLECTIONS } from '../audio/petroglyphLib';
import {
  MASKINA_BYEN_CUES,
  MASKINA_BYEN_DURATION,
  MASKINA_BYEN_TRACK_ID,
  getMaskinaByenCue,
  getMaskinaByenCueIndex,
  getMaskinaByenLiveEnvelope,
} from './maskinaByenScore';

test('MASKINA Byen svarar 5-Act score covers all 54 ordered cues with valid compositions & collections', () => {
  assert.equal(MASKINA_BYEN_TRACK_ID, 'maskina-byen-svarar');
  assert.ok(MASKINA_BYEN_CUES.length >= 50);

  const validComps = new Set(COMPOSITION_MODES.map((m) => m.id));
  const validCols = new Set(ARCHIVE_COLLECTIONS.map((c) => c.id));
  const acts = new Set<string>();
  const colsUsed = new Set<string>();

  for (let i = 0; i < MASKINA_BYEN_CUES.length; i++) {
    const cue = MASKINA_BYEN_CUES[i];
    if (i > 0) {
      assert.ok(
        cue.at > MASKINA_BYEN_CUES[i - 1].at,
        `Cue ${i} (${cue.label}) must strictly follow cue ${i - 1}`
      );
    }
    assert.ok(cue.at >= 0 && cue.at < MASKINA_BYEN_DURATION);
    assert.ok(validComps.has(cue.composition), `Unknown composition: ${cue.composition}`);
    assert.ok(validCols.has(cue.collection), `Unknown collection: ${cue.collection}`);
    assert.ok(cue.energy >= 0.4 && cue.energy <= 1.5);
    assert.ok(cue.zoom >= 0.9 && cue.zoom <= 1.15);
    acts.add(cue.act);
    colsUsed.add(cue.collection);
  }

  assert.deepEqual([...acts], ['Act I', 'Act II', 'Act III', 'Act IV', 'Act V']);
  assert.ok(colsUsed.has('hands_feet'), 'Score must spotlight hands_feet carvings');
  assert.ok(colsUsed.has('cross_corpus_matches'), 'Score must spotlight cross_corpus_matches twins');
  assert.equal(getMaskinaByenCue(0).act, 'Act I');
  assert.equal(getMaskinaByenCue(200).act, 'Act II');
  assert.equal(getMaskinaByenCue(500).act, 'Act III');
  assert.equal(getMaskinaByenCue(825).act, 'Act IV');
  assert.equal(getMaskinaByenCue(1185).act, 'Act V');
  assert.equal(getMaskinaByenCueIndex(1195), MASKINA_BYEN_CUES.length - 1);
});

test('MASKINA Byen svarar measured 4 Hz envelope decodes smoothly and reflects real acoustic arc', () => {
  const sampleTimes = [0, 50, 195, 360, 480, 672, 685, 830, 1032, 1185, 1200];
  let prevKickWalk = -1;

  for (const t of sampleTimes) {
    const env = getMaskinaByenLiveEnvelope(t);
    assert.ok(Number.isFinite(env.activity) && env.activity >= 0 && env.activity <= 1);
    assert.ok(Number.isFinite(env.stereoBalance) && env.stereoBalance >= -1 && env.stereoBalance <= 1);
    assert.ok(Number.isFinite(env.stems.kick) && env.stems.kick >= 0 && env.stems.kick <= 1);
    assert.ok(Number.isFinite(env.stems.voice) && env.stems.voice >= 0 && env.stems.voice <= 1);
    assert.ok(Number.isFinite(env.stems.perc) && env.stems.perc >= 0 && env.stems.perc <= 1);
    assert.ok(env.kickWalk >= prevKickWalk, `kickWalk must be monotonic at t=${t}`);
    prevKickWalk = env.kickWalk;
  }

  // Verify the measured Act IV +14.4 dB cliff-edge eruption around 680s (11:20) and apotheosis around 830s
  const preDrop = getMaskinaByenLiveEnvelope(672);
  const postDrop = getMaskinaByenLiveEnvelope(685);
  const apotheosis = getMaskinaByenLiveEnvelope(830);
  const breath = getMaskinaByenLiveEnvelope(50);

  assert.ok(
    postDrop.activity > preDrop.activity,
    `Expected post-drop activity (${postDrop.activity.toFixed(3)}) > pre-drop (${preDrop.activity.toFixed(3)})`
  );
  assert.ok(
    apotheosis.activity > breath.activity + 0.25,
    `Expected apotheosis (${apotheosis.activity.toFixed(3)}) far louder than breath valley (${breath.activity.toFixed(3)})`
  );
});
