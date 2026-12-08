import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE_COLLECTIONS } from '../audio/petroglyphLib';
import { COMPOSITION_MODES, PRELOADED_TRACKS } from '../audio/tracks';
import { CONFLUENCE_CUES, CONFLUENCE_TRACK_ID, getConfluenceCue } from './confluenceScore';
import { uprightRotation } from './vjScenes';

test('Confluence cues are ordered, span the song and use real scenes and collections', () => {
  const track = PRELOADED_TRACKS.find((t) => t.id === CONFLUENCE_TRACK_ID);
  assert.ok(track);
  const scenes = new Set(COMPOSITION_MODES.map((m) => m.id));
  const collections = new Set(ARCHIVE_COLLECTIONS.map((c) => c.id));
  assert.equal(CONFLUENCE_CUES[0].at, 0);
  for (let i = 0; i < CONFLUENCE_CUES.length; i++) {
    const cue = CONFLUENCE_CUES[i];
    if (i > 0) assert.ok(cue.at > CONFLUENCE_CUES[i - 1].at, `cue ${i} out of order`);
    assert.ok(cue.at < track.durationSec);
    assert.ok(scenes.has(cue.composition), `unknown scene ${cue.composition}`);
    assert.ok(collections.has(cue.collection), `unknown collection ${cue.collection}`);
  }
  assert.ok(CONFLUENCE_CUES.at(-1)?.blackout);
});

test('getConfluenceCue picks the cue active at a given time', () => {
  assert.equal(getConfluenceCue(0).label, CONFLUENCE_CUES[0].label);
  assert.equal(getConfluenceCue(-5).label, CONFLUENCE_CUES[0].label);
  assert.equal(getConfluenceCue(160.6).blackout, true);
  assert.equal(getConfluenceCue(161.6).composition, 'tunnel_mandala');
  assert.equal(getConfluenceCue(10_000), CONFLUENCE_CUES.at(-1));
});

test('uprightRotation keeps glyphs upright with at most a slight tilt', () => {
  assert.equal(uprightRotation(0), 0);
  assert.ok(Math.abs(uprightRotation(0.1) - 0.1) < 1e-9);
  assert.equal(uprightRotation(Math.PI / 2), 0.2);
  assert.ok(Math.abs(uprightRotation(Math.PI)) < 1e-9);
  assert.ok(Math.abs(uprightRotation(Math.PI + 0.05) - 0.05) < 1e-9);
  assert.equal(uprightRotation(-1.2), -0.2);
});
