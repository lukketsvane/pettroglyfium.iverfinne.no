import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE_COLLECTIONS } from '../audio/petroglyphLib';
import { COMPOSITION_MODES, PRELOADED_TRACKS } from '../audio/tracks';
import {
  COLLECTION_BLIND_SCENES,
  CONFLUENCE_CUES,
  CONFLUENCE_DURATION,
  CONFLUENCE_TRACK_ID,
  getConfluenceCue,
  getConfluenceShot,
} from './confluenceScore';
import { uprightRotation } from './vjScenes';

test('Confluence cues are ordered, span the song and use real scenes and collections', () => {
  const track = PRELOADED_TRACKS.find((t) => t.id === CONFLUENCE_TRACK_ID);
  assert.ok(track);
  const scenes = new Set<string>([...COMPOSITION_MODES.map((m) => m.id), ...COLLECTION_BLIND_SCENES]);
  const collections = new Set(ARCHIVE_COLLECTIONS.map((c) => c.id));
  assert.equal(CONFLUENCE_CUES[0].at, 0);
  for (let i = 0; i < CONFLUENCE_CUES.length; i++) {
    const cue = CONFLUENCE_CUES[i];
    if (i > 0) assert.ok(cue.at > CONFLUENCE_CUES[i - 1].at, `cue ${i} out of order`);
    assert.ok(cue.at < track.durationSec);
    assert.ok(scenes.has(cue.composition), `unknown scene ${cue.composition}`);
    assert.ok(collections.has(cue.collection), `unknown collection ${cue.collection}`);
    if (cue.blackout) continue;
    assert.ok((cue.energy ?? 1) >= 0.4 && (cue.energy ?? 1) <= 1.6, `energy ${cue.label}`);
    assert.ok((cue.zoom ?? 1) >= 0.8 && (cue.zoom ?? 1) <= 1.6, `zoom ${cue.label}`);
    assert.ok((cue.span ?? 0) >= 0 && (cue.span ?? 0) <= 0.9, `span ${cue.label}`);
    if (cue.split) {
      assert.ok(collections.has(cue.split.collection), `split collection ${cue.label}`);
      if (cue.split.composition) assert.ok(scenes.has(cue.split.composition), `split scene ${cue.label}`);
    }
    for (const z of cue.jump ?? []) assert.ok(z >= 0.8 && z <= 2, `jump ${cue.label}`);
  }
  assert.equal(track.durationSec, CONFLUENCE_DURATION);
  assert.ok(CONFLUENCE_CUES.at(-1)?.blackout);
});

test('getConfluenceCue picks the cue active at a given time', () => {
  assert.equal(getConfluenceCue(0).label, CONFLUENCE_CUES[0].label);
  assert.equal(getConfluenceCue(-5).label, CONFLUENCE_CUES[0].label);
  assert.equal(getConfluenceCue(160.6).blackout, true);
  assert.equal(getConfluenceCue(162.5).composition, 'nn_monolith');
  assert.equal(getConfluenceCue(10_000), CONFLUENCE_CUES.at(-1));
});

test('getConfluenceShot directs calm fades, irises, and steady poise without violent whiplash', () => {
  assert.equal(getConfluenceShot(0).iris, 0);
  assert.equal(getConfluenceShot(1).irisX, 0.5);
  assert.equal(getConfluenceShot(4).iris, 1);
  assert.equal(getConfluenceShot(4).black, 0);
  const fading = getConfluenceShot(11.5).black;
  assert.ok(fading > 0 && fading < 1);
  assert.equal(getConfluenceShot(13).black, 1);
  assert.equal(getConfluenceShot(67.43).flash, 0);
  assert.equal(getConfluenceShot(67.43).zoom, 1);
  assert.equal(getConfluenceShot(100).energy, 1.05);
  assert.equal(getConfluenceShot(220).energy, 0.72);
  const closing = getConfluenceShot(545);
  assert.ok(closing.iris > 0 && closing.iris < 1);
  assert.equal(closing.irisX, 0.5);
  assert.equal(getConfluenceShot(549).black, 1);
});

test('Confluence programme enforces calm, centered minimalist framing with zero strobes, jump zooms, or half-screen solo splits', () => {
  assert.equal(getConfluenceCue(0).composition, 'nn_monolith');
  assert.equal(getConfluenceCue(1).split, undefined);
  assert.equal(getConfluenceCue(20).split, undefined);
  assert.ok(CONFLUENCE_CUES.every((c) => !c.strobe), 'Confluence must have zero strobe cues');
  assert.ok(CONFLUENCE_CUES.every((c) => !c.jump), 'Confluence must have zero violent jump-zoom cues');
  assert.ok(CONFLUENCE_CUES.every((c) => !c.montage), 'Confluence must have zero rapid montage cuts');
  assert.ok(CONFLUENCE_CUES.every((c) => !c.split?.solo), 'Confluence must never clip glyphs into half-screen solo panels');
  assert.ok(CONFLUENCE_CUES.filter((c) => c.collection === 'world').length >= 10);
});

test('uprightRotation keeps glyphs upright with at most a slight tilt', () => {
  assert.equal(uprightRotation(0), 0);
  assert.ok(Math.abs(uprightRotation(0.1) - 0.1) < 1e-9);
  assert.equal(uprightRotation(Math.PI / 2), 0.2);
  assert.ok(Math.abs(uprightRotation(Math.PI)) < 1e-9);
  assert.ok(Math.abs(uprightRotation(Math.PI + 0.05) - 0.05) < 1e-9);
  assert.equal(uprightRotation(-1.2), -0.2);
});

test('montage, orbit and spacing helpers behave', async () => {
  const { confluenceComposition, directPlacements } = await import('./confluenceScore');
  const { spaceOut } = await import('./confluenceViews');
  const syntheticMontage = { ...CONFLUENCE_CUES[0], montage: ['view_grid', 'view_sea'] as const, montageEvery: 1 };
  assert.equal(confluenceComposition(syntheticMontage, 0), 'view_grid');
  assert.equal(confluenceComposition(syntheticMontage, 1), 'view_sea');
  assert.equal(confluenceComposition(getConfluenceCue(100), 7), 'view_grid');
  const pts = [
    { x: 150, y: 100, size: 10 },
    { x: 100, y: 150, size: 10 },
  ];
  const turned = directPlacements(pts, 200, 200, { angle: Math.PI / 2, depth: 0, dx: 0, dy: 0 });
  assert.ok(Math.abs(turned[0].x - 100) < 1e-9 && Math.abs(turned[0].y - 150) < 1e-9);
  const spaced = spaceOut([
    { x: 0, y: 0, size: 100 },
    { x: 50, y: 0, size: 100 },
    { x: 500, y: 0, size: 100 },
  ]);
  assert.ok(spaced[0].size < 100 && spaced[1].size < 100);
  assert.equal(spaced[2].size, 100);
  const hero = spaceOut([
    { x: 0, y: 0, size: 300 },
    { x: 10, y: 0, size: 20 },
  ]);
  assert.equal(hero[0].size, 300);
  assert.equal(hero[1].size, 0);
});

test('frameFit zooms a small centred cluster to fill the frame and leaves full layouts alone', async () => {
  const { frameFit } = await import('./confluenceViews');
  const cluster = Array.from({ length: 12 }, (_, i) => ({ x: 180 + (i % 4) * 10, y: 400 + Math.floor(i / 4) * 10, size: 8 }));
  const tight = frameFit(cluster, 390, 844);
  assert.equal(tight.s, 1.8);
  assert.ok(Math.abs(tight.cx - 195) < 1 && Math.abs(tight.cy - 410) < 1);
  const full = Array.from({ length: 20 }, (_, i) => ({ x: 20 + (i % 5) * 87, y: 40 + Math.floor(i / 5) * 250, size: 60 }));
  assert.equal(frameFit(full, 390, 844).s, 1);
  const dense = Array.from({ length: 400 }, (_, i) => ({ x: (i % 20) * 20 + 5, y: Math.floor(i / 20) * 43 + 10, size: 18 }));
  const zoomed = frameFit(dense, 390, 844);
  assert.ok(zoomed.s > 1.5 && Math.abs(zoomed.cx - 195) < 30);
  assert.equal(frameFit(dense, 390, 844, 0).s < 1.2, true);
});

test('inflate grows small glyphs up to twice their size and keeps their order', async () => {
  const { inflate } = await import('./confluenceViews');
  const out = inflate([{ size: 5 }, { size: 12 }, { size: 20 }, { size: 40 }, { size: 0 }], 390, 844);
  assert.equal(out[0].size, 10);
  assert.ok(out[1].size > 20 && out[1].size < out[2].size && out[2].size < 26);
  assert.equal(out[3].size, 40);
  assert.equal(out[4].size, 0);
});

test('globe draws back to front and stack centres the current glyph', async () => {
  const { buildConfluenceView } = await import('./confluenceViews');
  const archive = { getCollectionGlyph: (_c: string, i: number) => ({ archiveIndex: i }) } as unknown as Parameters<typeof buildConfluenceView>[3];
  const globe = buildConfluenceView('view_globe', 390, 844, archive, 3, 0, 'world');
  assert.equal(globe.length, 72);
  assert.ok(globe[0].flip && !globe[71].flip && globe[0].shade < globe[71].shade);
  const stack = buildConfluenceView('view_stack', 390, 844, archive, 0, 0, 'humans', 1, 5);
  const front = stack.find((p) => p.key === 5);
  assert.ok(front && front.size === 195 && Math.abs(front.x - 195) < 1e-9 && front.shade === 255);
  assert.ok(stack.every((p) => p.key <= 5));
});

test('every view builds finite placements on phone and square frames', async () => {
  const { buildConfluenceView, CONFLUENCE_VIEWS } = await import('./confluenceViews');
  const archive = { getCollectionGlyph: (_c: string, i: number) => ({ archiveIndex: i }) } as unknown as Parameters<typeof buildConfluenceView>[3];
  for (const id of CONFLUENCE_VIEWS) {
    for (const [w, h] of [[390, 844], [540, 540], [1440, 900]]) {
      const list = buildConfluenceView(id, w, h, archive, 37.5, 41, 'world', 1, 12.4, 0.3);
      assert.ok(list.length >= 6, `${id} ${w}x${h}`);
      assert.ok(list.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.size >= 0 && p.size < Math.max(w, h)), `${id} ${w}x${h}`);
    }
  }
});
