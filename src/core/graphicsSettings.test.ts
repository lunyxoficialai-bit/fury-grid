import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAPHICS_PRESETS,
  getGraphicsPreset,
  isValidGraphicsQuality,
} from './graphicsSettings';

test('isValidGraphicsQuality accepts only low, high, ultra', () => {
  assert.equal(isValidGraphicsQuality('low'), true);
  assert.equal(isValidGraphicsQuality('high'), true);
  assert.equal(isValidGraphicsQuality('ultra'), true);
  assert.equal(isValidGraphicsQuality('medium'), false);
  assert.equal(isValidGraphicsQuality(null), false);
  assert.equal(isValidGraphicsQuality(undefined), false);
});

test('graphics presets scale progressively from low to high to ultra', () => {
  const low = GRAPHICS_PRESETS.low;
  const high = GRAPHICS_PRESETS.high;
  const ultra = GRAPHICS_PRESETS.ultra;

  assert.ok(low.vegetationScale < high.vegetationScale);
  assert.ok(high.vegetationScale < ultra.vegetationScale);

  assert.equal(low.enableShadows, false);
  assert.equal(high.enableShadows, true);
  assert.equal(ultra.enableShadows, true);
  assert.ok(high.shadowMapSize < ultra.shadowMapSize);

  assert.equal(low.enablePostBloom, false);
  assert.equal(high.enablePostBloom, false);
  assert.equal(ultra.enablePostBloom, true);

  assert.ok(low.pixelRatioCap <= high.pixelRatioCap);
  assert.ok(high.pixelRatioCap <= ultra.pixelRatioCap);
});

test('getGraphicsPreset safely falls back to high for unexpected input', () => {
  // @ts-expect-error testing runtime safety with invalid key
  assert.equal(getGraphicsPreset('invalid').id, 'high');
  assert.equal(getGraphicsPreset('ultra').id, 'ultra');
});
