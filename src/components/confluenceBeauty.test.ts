import test from 'node:test';
import assert from 'node:assert/strict';
import { PETROGLYPH_LOOKS } from '../audio/tracks';
import { CONFLUENCE_CUES, getConfluenceCue } from './confluenceScore';
import { buildConfluenceView } from './confluenceViews';
import { projectSceneOverlays } from './stageEnhancements';
import {
  buildConfluenceViewOverlay,
  computeConfluenceHaloStrength,
  computeConfluenceObsidianMistAlpha,
} from './confluenceBeauty';

const mockArchive = {
  getCollectionGlyph: (_c: string, i: number) => ({ archiveIndex: i, contours: [] }),
} as unknown as Parameters<typeof buildConfluenceView>[3];

test('buildConfluenceViewOverlay produces valid trimmed celestial & survey filaments across signature views', () => {
  const signatureViews = [
    'view_globe',
    'view_helix',
    'view_atom',
    'view_bloom',
    'view_pendulum',
    'view_rings',
    'view_carousel',
    'view_stack',
    'view_grid',
  ] as const;

  for (const viewId of signatureViews) {
    const forms = buildConfluenceView(viewId, 1440, 900, mockArchive, 14.5, 18, 'world', 1, 9.2, 0.08);
    const keySet = new Set(forms.map((f) => f.key));
    const overlay = buildConfluenceViewOverlay(viewId, forms, 1440, 900, 9.2, 0.08);

    assert.ok(overlay.edges.length >= 4, `expected filaments on ${viewId}, got ${overlay.edges.length}`);
    for (const edge of overlay.edges) {
      assert.ok(keySet.has(edge.fromKey), `${viewId} missing fromKey ${edge.fromKey}`);
      assert.ok(keySet.has(edge.toKey), `${viewId} missing toKey ${edge.toKey}`);
      assert.notEqual(edge.fromKey, edge.toKey, `${viewId} self-loop edge`);
      assert.ok(edge.alpha > 0.04 && edge.alpha <= 0.5, `${viewId} edge alpha ${edge.alpha}`);
      assert.ok(edge.width > 0.5 && edge.width <= 1.5, `${viewId} edge width ${edge.width}`);
    }

    const projected = projectSceneOverlays(forms, overlay, 1440, 900, false);
    assert.ok(projected.edges.length > 0, `expected projected trimmed segments on ${viewId}`);
  }

  // view_grid includes an active specimen beat badge
  const gridForms = buildConfluenceView('view_grid', 1440, 900, mockArchive, 10, 4, 'humans', 1, 5, 0.1);
  const gridOverlay = buildConfluenceViewOverlay('view_grid', gridForms, 1440, 900, 5, 0.1);
  assert.equal(gridOverlay.badges?.length, 1);
  assert.equal(gridOverlay.badges?.[0]?.text, '06');
});

test('hollow-intaglio vs solid-chalk depth crystallization in warp, rings, and burst', () => {
  const warp = buildConfluenceView('view_warp', 1440, 900, mockArchive, 18.2, 12, 'world', 1, 8.4, 0.1);
  assert.ok(warp.some((p) => p.hollow === true), 'distant warp glyphs should emerge as hollow intaglio');
  assert.ok(warp.some((p) => !p.hollow), 'near-camera warp glyphs should crystallize into solid chalk');

  const rings = buildConfluenceView('view_rings', 1440, 900, mockArchive, 22.0, 15, 'all', 1, 12.1, 0.12);
  assert.ok(rings.some((p) => p.hollow === true), 'outer alternating rings should render hollow');
  assert.ok(rings.some((p) => !p.hollow), 'core and primary rings should render solid');

  const burst = buildConfluenceView('view_burst', 1440, 900, mockArchive, 30.0, 20, 'ships', 1, 16.0, 0.04);
  const burstCore = burst.find((p) => p.key === -1);
  assert.ok(burstCore && !burstCore.hollow, 'burst center emblem should stay solid');
  assert.ok(burst.some((p) => p.hollow === true), 'outer shockwave ring should expand as hollow intaglio');
});

test('computeConfluenceHaloStrength breathes with pulse onsets and respects echo damping', () => {
  const calm = computeConfluenceHaloStrength({
    isDense: false,
    echo: 0,
    sincePulse: 1.4,
    energy: 0.85,
    subEnergy: 0.1,
    midEnergy: 0.1,
  });
  const onKick = computeConfluenceHaloStrength({
    isDense: false,
    echo: 0,
    sincePulse: 0.01,
    energy: 1.35,
    subEnergy: 0.75,
    midEnergy: 0.65,
  });
  const echoed = computeConfluenceHaloStrength({
    isDense: false,
    echo: 0.35,
    sincePulse: 0.01,
    energy: 1.35,
    subEnergy: 0.75,
    midEnergy: 0.65,
  });
  const dense = computeConfluenceHaloStrength({
    isDense: true,
    echo: 0,
    sincePulse: 0.5,
    energy: 1.0,
    subEnergy: 0.3,
    midEnergy: 0.3,
  });

  assert.ok(onKick > calm + 0.2, `expected kick bloom (${onKick}) > calm (${calm})`);
  assert.ok(echoed < onKick, `expected echo damping (${echoed}) < un-echoed (${onKick})`);
  assert.ok(dense < calm, `expected dense scene halo (${dense}) < sparse calm (${calm})`);
  assert.ok(onKick <= 0.92 && calm >= 0);
});

test('computeConfluenceObsidianMistAlpha stays zero on blackouts and subtly backlights void scenes', () => {
  assert.equal(
    computeConfluenceObsidianMistAlpha({
      playing: true,
      trackTime: 160.6,
      sincePulse: 0,
      energy: 1.2,
      lowEnergy: 0.8,
      midEnergy: 0.8,
      blackout: true,
    }),
    0
  );

  const idleArrival = computeConfluenceObsidianMistAlpha({
    playing: false,
    trackTime: 0,
    sincePulse: 1,
    energy: 0.85,
    lowEnergy: 0,
    midEnergy: 0,
    blackout: false,
  });
  assert.equal(idleArrival, 0.028);

  const livePeak = computeConfluenceObsidianMistAlpha({
    playing: true,
    trackTime: 180,
    sincePulse: 0.02,
    energy: 1.4,
    lowEnergy: 0.85,
    midEnergy: 0.8,
    blackout: false,
  });
  assert.ok(livePeak > idleArrival && livePeak <= 0.075);
});

test('Confluence spans museum cotton-rag Archival Paper and curated Nordic mineral atmospheres', () => {
  assert.equal(PETROGLYPH_LOOKS.paper.bg, '#F8F5EE');
  assert.equal(PETROGLYPH_LOOKS.paper.isLightPaper, true);

  const usedLooks = new Set(CONFLUENCE_CUES.map((c) => c.look ?? 'void'));
  for (const expected of ['void', 'paper', 'water', 'plum', 'ochre', 'ember'] as const) {
    assert.ok(usedLooks.has(expected), `expected Confluence score to visit ${expected} atmosphere`);
  }

  assert.equal(getConfluenceCue(226).look, 'paper');
  assert.equal(getConfluenceCue(300).look, 'water');
  assert.equal(getConfluenceCue(436).look, 'plum');
  assert.equal(getConfluenceCue(444).look, 'ochre');
  assert.equal(getConfluenceCue(452).look, 'ember');
});
