import test from 'node:test';
import assert from 'node:assert/strict';
import { getCard } from '../data/cards';
import { VisualEvent } from '../engine/types';
import {
  advanceActivationQueue,
  classifyActivationEvent,
  computeEquipmentStackLayout,
  computeSummonRipplePlan,
  createActivationQueue,
  enqueueActivations,
  getEffectiveActivationDurationMs,
  getEquipmentAbilityMeta,
  MAX_ACTIVATION_QUEUE,
} from './frente2Logic';

function makeEvent(partial: Partial<VisualEvent>): VisualEvent {
  return {
    eventId: partial.eventId ?? 'ev-1',
    eventType: partial.eventType ?? 'spell-activated',
    cardId: partial.cardId ?? 10,
    cardCategory: partial.cardCategory ?? 'spell',
    rarity: partial.rarity ?? 'common',
    archetype: partial.archetype ?? 'ferruneos',
    result: partial.result ?? 'Resolvido',
    timestamp: partial.timestamp ?? 1,
    ...partial,
  };
}

test('computeSummonRipplePlan ignores common/uncommon summons and scales rare < epic < hero', () => {
  const zones = [
    { zoneKey: 'player-monster-0', x: 100, y: 400 },
    { zoneKey: 'player-monster-1', x: 300, y: 400 },
    { zoneKey: 'player-monster-3', x: 700, y: 400 },
    { zoneKey: 'ai-spell-3', x: 700, y: 80 },
  ];
  const origin = { x: 100, y: 400 };

  const common = computeSummonRipplePlan('player-monster-0', origin, zones, 'common', false);
  assert.equal(common.tier, 'none');
  assert.equal(common.entries.length, 0);

  const uncommon = computeSummonRipplePlan('player-monster-0', origin, zones, 'uncommon', false);
  assert.equal(uncommon.tier, 'none');
  assert.equal(uncommon.entries.length, 0);

  const rare = computeSummonRipplePlan('player-monster-0', origin, zones, 'rare', false);
  const epic = computeSummonRipplePlan('player-monster-0', origin, zones, 'epic', false);
  const hero = computeSummonRipplePlan('player-monster-0', origin, zones, 'legendary', true);

  assert.equal(rare.tier, 'subtle');
  assert.equal(epic.tier, 'strong');
  assert.equal(hero.tier, 'hero');

  // Origin zone must NEVER be included
  assert.ok(hero.entries.every((e) => e.zoneKey !== 'player-monster-0'));
  assert.equal(hero.entries.length, 3);

  // Delays must increase strictly with Euclidean distance (no simultaneous jump!)
  assert.ok(hero.entries[0].distancePx < hero.entries[1].distancePx);
  assert.ok(hero.entries[1].distancePx < hero.entries[2].distancePx);
  assert.ok(hero.entries[0].delayMs < hero.entries[1].delayMs);
  assert.ok(hero.entries[1].delayMs < hero.entries[2].delayMs);

  // Intensity grows: |rare lift| < |epic lift| < |hero lift|
  assert.ok(Math.abs(rare.entries[0].liftPx) < Math.abs(epic.entries[0].liftPx));
  assert.ok(Math.abs(epic.entries[0].liftPx) < Math.abs(hero.entries[0].liftPx));
});

test('computeEquipmentStackLayout produces progressive distinct staircase slots without overlap collapse', () => {
  assert.deepEqual(computeEquipmentStackLayout(0), { hostShiftX: 0, slots: [] });

  for (const count of [1, 2, 3, 4, 5]) {
    const layout = computeEquipmentStackLayout(count);
    assert.equal(layout.slots.length, count);
    assert.ok(layout.hostShiftX < 0);
    for (let i = 1; i < count; i++) {
      assert.ok(layout.slots[i].offsetX > layout.slots[i - 1].offsetX, `offsetX grows at count=${count}, i=${i}`);
      assert.ok(layout.slots[i].offsetY > layout.slots[i - 1].offsetY, `offsetY grows at count=${count}, i=${i}`);
      assert.ok(layout.slots[i].zIndex > layout.slots[i - 1].zIndex);
    }
  }
});

test('getEquipmentAbilityMeta distinguishes passive vs auto_trigger with zero manual fake buttons', () => {
  const lamina = getEquipmentAbilityMeta(7);
  const placa = getEquipmentAbilityMeta(8);
  const muralha = getEquipmentAbilityMeta(34);
  const sela = getEquipmentAbilityMeta(117);

  assert.equal(lamina.kind, 'passive');
  assert.equal(sela.kind, 'passive');
  assert.equal(placa.kind, 'auto_trigger');
  assert.equal(muralha.kind, 'auto_trigger');

  for (const meta of [lamina, placa, muralha, sela]) {
    assert.equal(meta.manualActivatable, false);
    assert.ok(meta.condition.length > 10);
  }
});

test('Activation queue preserves exact FIFO VisualEvent order, deduplicates IDs, and routes tiers cleanly', () => {
  const heroEv = makeEvent({
    eventId: 'e-hero',
    eventType: 'hero-summoned',
    cardId: 1,
    cardCategory: 'monster',
    rarity: 'legendary',
    source: { player: 'player', zone: 'hand' },
    result: 'Invocação Normal',
  });
  const respEv = makeEvent({
    eventId: 'e-resp',
    eventType: 'response-activated',
    cardId: 55,
    cardCategory: 'response',
    rarity: 'epic',
    responseVisual: 'cancel',
    source: { player: 'ai', zone: 'hand' },
    result: 'Mover cancelado',
  });
  const equipEv = makeEvent({
    eventId: 'e-eq',
    eventType: 'equipment-attached',
    cardId: 7,
    cardCategory: 'spell',
    rarity: 'rare',
    source: { player: 'player', zone: 'hand' },
    result: 'Anexado a Aprendiz da Forja',
  });
  const noisyDraw = makeEvent({
    eventId: 'e-draw',
    eventType: 'card-drawn',
    cardId: 5,
  });

  const cHero = classifyActivationEvent(heroEv, getCard(1), 'Você', 'IA');
  const cResp = classifyActivationEvent(respEv, getCard(55), 'Você', 'IA');
  const cEquip = classifyActivationEvent(equipEv, getCard(7), 'Você', 'IA');
  const cDraw = classifyActivationEvent(noisyDraw, getCard(5), 'Você', 'IA');

  assert.equal(cHero?.tier, 'center');
  assert.equal(cResp?.tier, 'center');
  assert.equal(cEquip?.tier, 'side');
  assert.equal(cDraw, null);

  let q = createActivationQueue();
  q = enqueueActivations(q, [cHero!, cResp!, cEquip!, cResp!]); // duplicate e-resp ignored!
  assert.equal(q.active?.id, 'e-hero');
  assert.deepEqual(
    q.pending.map((p) => p.id),
    ['e-resp', 'e-eq']
  );

  // Backlog accelerates duration vs empty queue
  const soloDur = getEffectiveActivationDurationMs(cHero!, 0, 1, false);
  const chainDur = getEffectiveActivationDurationMs(cHero!, 2, 1, false);
  assert.ok(chainDur < soloDur);

  // Fast mode shorter than cinematic
  const fastDur = getEffectiveActivationDurationMs(cHero!, 0, 0.68, false);
  const cinDur = getEffectiveActivationDurationMs(cHero!, 0, 1.35, false);
  assert.ok(fastDur < soloDur && soloDur < cinDur);

  q = advanceActivationQueue(q);
  assert.equal(q.active?.id, 'e-resp');
  q = advanceActivationQueue(q);
  assert.equal(q.active?.id, 'e-eq');
  q = advanceActivationQueue(q);
  assert.equal(q.active, null);

  // Queue caps strictly at MAX_ACTIVATION_QUEUE pending items
  const flood = Array.from({ length: 14 }, (_, i) => ({
    ...cEquip!,
    id: `flood-${i}`,
  }));
  const qFlood = enqueueActivations(createActivationQueue(), flood);
  assert.equal(qFlood.pending.length, MAX_ACTIVATION_QUEUE);
});
