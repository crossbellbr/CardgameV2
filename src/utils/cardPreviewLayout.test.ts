import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFieldPreviewPlacement,
  computeHandPreviewPlacement,
  computeScrollState,
  normalizeWheelDeltaY,
} from './cardPreviewLayout';

test('normalizeWheelDeltaY converts pixel, line, and page modes cleanly', () => {
  assert.equal(normalizeWheelDeltaY(60, 0, 120), 60);
  assert.equal(normalizeWheelDeltaY(3, 1, 120), 54);
  assert.equal(normalizeWheelDeltaY(1, 2, 200), 170);
  assert.equal(normalizeWheelDeltaY(-2, 1, 120), -36);
  assert.equal(normalizeWheelDeltaY(0, 0, 120), 0);
  assert.equal(normalizeWheelDeltaY(Number.NaN, 0, 120), 0);
});

test('computeScrollState reports overflow and boundaries with 2px tolerance', () => {
  assert.deepEqual(computeScrollState(0, 120, 120), {
    canScroll: false,
    atTop: true,
    atBottom: true,
  });
  assert.deepEqual(computeScrollState(0, 122, 120), {
    canScroll: false,
    atTop: true,
    atBottom: true,
  });
  assert.deepEqual(computeScrollState(0, 180, 120), {
    canScroll: true,
    atTop: true,
    atBottom: false,
  });
  assert.deepEqual(computeScrollState(30, 180, 120), {
    canScroll: true,
    atTop: false,
    atBottom: false,
  });
  assert.deepEqual(computeScrollState(59, 180, 120), {
    canScroll: true,
    atTop: false,
    atBottom: true,
  });
});

test('computeHandPreviewPlacement clamps inside viewport and flips callouts near right edge', () => {
  const leftCard = computeHandPreviewPlacement({
    anchorCenterX: 60,
    viewportWidth: 1440,
    rightRailWidth: 280,
    cardWidth: 244,
    calloutWidth: 196,
    hasCallouts: true,
  });
  assert.ok(leftCard.cardLeft >= 12);
  assert.equal(leftCard.calloutsSide, 'right');

  const rightCard = computeHandPreviewPlacement({
    anchorCenterX: 1300,
    viewportWidth: 1440,
    rightRailWidth: 0,
    cardWidth: 244,
    calloutWidth: 196,
    hasCallouts: true,
  });
  assert.ok(rightCard.cardLeft + 244 <= 1428);
  assert.equal(rightCard.calloutsSide, 'left');
});

test('computeFieldPreviewPlacement places preview beside hovered enemy/allied column without covering it', () => {
  const vw = 1440;
  const vh = 900;
  const cardW = 244;
  const cardH = 346;

  // Enemy column 0 (top-left): preview appears strictly to the right of the hovered zone
  const enemyCol0 = { left: 120, top: 190, width: 200, height: 150 };
  const p0 = computeFieldPreviewPlacement({
    anchorRect: enemyCol0,
    col: 0,
    viewportWidth: vw,
    viewportHeight: vh,
    rightRailWidth: 280,
    cardWidth: cardW,
    cardHeight: cardH,
    calloutWidth: 196,
    hasCallouts: true,
  });
  assert.ok(p0.cardLeft >= enemyCol0.left + enemyCol0.width, 'Must not cover col 0');
  assert.ok(p0.cardTop >= 52 && p0.cardTop + cardH <= vh - 158, 'Must stay between HUD and dock');
  assert.equal(p0.calloutsSide, 'right');

  // Enemy column 3 (top-right): preview appears strictly to the left of the hovered zone
  const enemyCol3 = { left: 860, top: 60, width: 200, height: 150 };
  const p3 = computeFieldPreviewPlacement({
    anchorRect: enemyCol3,
    col: 3,
    viewportWidth: vw,
    viewportHeight: vh,
    rightRailWidth: 280,
    cardWidth: cardW,
    cardHeight: cardH,
    calloutWidth: 196,
    hasCallouts: true,
  });
  assert.ok(p3.cardLeft + cardW <= enemyCol3.left, 'Must not cover col 3');
  assert.ok(p3.cardTop >= 52 && p3.cardTop + cardH <= vh - 158, 'Must stay vertically clamped');
  assert.equal(p3.calloutsSide, 'left');
});
