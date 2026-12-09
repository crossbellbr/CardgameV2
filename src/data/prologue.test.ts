import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_CARD_ART_COUNT,
  CARD_ART_MANIFEST,
  PROLOGUE_ART_MANIFEST,
  PROLOGUE_GENERATED_ASSETS,
} from './assets';
import { getPrologueArchetypeColor, PROLOGUE_SCENES } from './prologue';

test('PROLOGUE_SCENES covers 9 ordered scenes with contemplation delay, segment integrity, and external narration', () => {
  assert.equal(PROLOGUE_SCENES.length, 9);
  assert.deepEqual(
    PROLOGUE_SCENES.map((s) => s.index),
    [1, 2, 3, 4, 5, 6, 7, 8, 9]
  );

  for (const scene of PROLOGUE_SCENES) {
    assert.ok(scene.contemplationMs >= 1500, `${scene.id} must allow initial visual contemplation`);
    assert.ok(scene.narration.trim().length > 20, `${scene.id} must have narration text`);
    assert.equal(
      scene.narrationSegments.map((seg) => seg.text).join(''),
      scene.narration,
      `${scene.id} narrationSegments must concatenate cleanly to narration`
    );
    // Ensure Arauto never appears as a speaking/first-person narrator
    assert.ok(!scene.narration.includes('"'), `${scene.id} must not contain character dialogue quotes`);
    assert.ok(!scene.narration.includes('“'), `${scene.id} must not contain typographic dialogue quotes`);
  }
});

test('Cena 07 displays the 3 remaining factions as an image-only triptych (#71, #78, #100) and moves faction names with archetype styling into the narration text', () => {
  const cena7 = PROLOGUE_SCENES[6];
  assert.equal(cena7.id, 'cena-07');
  assert.equal(cena7.layout, 'triptych');
  assert.ok(cena7.panels && cena7.panels.length === 3);
  assert.deepEqual(
    cena7.panels.map((p) => p.cardId),
    [71, 78, 100]
  );
  assert.deepEqual(
    cena7.panels.map((p) => p.archetype),
    ['miriades', 'companhia', 'seiva']
  );

  const styledArchetypes = cena7.narrationSegments
    .filter((seg) => Boolean(seg.archetype))
    .map((seg) => ({ text: seg.text, archetype: seg.archetype }));

  assert.deepEqual(styledArchetypes, [
    { text: 'Miríades', archetype: 'miriades' },
    { text: 'Companhia do Elo', archetype: 'companhia' },
    { text: 'Círculo da Seiva', archetype: 'seiva' },
  ]);

  assert.equal(getPrologueArchetypeColor('seiva'), '#65B381');
  assert.notEqual(getPrologueArchetypeColor('seiva'), getPrologueArchetypeColor('miriades'));
  assert.notEqual(getPrologueArchetypeColor('seiva'), getPrologueArchetypeColor('companhia'));

  const cena8 = PROLOGUE_SCENES[7];
  const cena9 = PROLOGUE_SCENES[8];
  assert.equal(cena8.imagePath, PROLOGUE_GENERATED_ASSETS.factionsWar);
  assert.equal(cena9.imagePath, PROLOGUE_GENERATED_ASSETS.theChoice);
});

test('PROLOGUE_ART_MANIFEST tracks 8 dedicated generated scenes + Cena 07 triptych on disk without altering 150-card manifest', () => {
  assert.equal(CARD_ART_MANIFEST.length, 150);
  assert.equal(BUILTIN_CARD_ART_COUNT, 150);

  const generatedKeys = Object.keys(PROLOGUE_GENERATED_ASSETS);
  assert.equal(generatedKeys.length, 8);

  const generatedEntries = PROLOGUE_ART_MANIFEST.filter((e) => e.sourceKind === 'generated');
  assert.equal(generatedEntries.length, 8);

  for (const entry of PROLOGUE_ART_MANIFEST) {
    assert.ok(entry.assetPaths.length > 0, `${entry.sceneId} must list asset paths`);
    for (const relPath of entry.assetPaths) {
      const diskPath = path.join(process.cwd(), relPath.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing prologue asset on disk: ${relPath}`);
    }
  }
});
