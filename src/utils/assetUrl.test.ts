import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAssetUrl } from './assetUrl';

test('resolves /src/assets/ paths relative to Vite BASE_URL', () => {
  assert.equal(
    resolveAssetUrl('/src/assets/images/hero.jpg', './'),
    './src/assets/images/hero.jpg',
  );
  assert.equal(
    resolveAssetUrl('/src/assets/images/hero.jpg', '/'),
    '/src/assets/images/hero.jpg',
  );
  assert.equal(
    resolveAssetUrl('/src/assets/images/hero.jpg', '/roomie'),
    '/roomie/src/assets/images/hero.jpg',
  );
  assert.equal(
    resolveAssetUrl('/src/assets/images/hero.jpg', '/roomie/'),
    '/roomie/src/assets/images/hero.jpg',
  );
});

test('leaves external, data, blob, API, and empty URLs unchanged', () => {
  assert.equal(resolveAssetUrl('', './'), '');
  assert.equal(resolveAssetUrl('https://example.com/a.jpg', './'), 'https://example.com/a.jpg');
  assert.equal(resolveAssetUrl('http://example.com/a.jpg', './'), 'http://example.com/a.jpg');
  assert.equal(resolveAssetUrl('data:image/png;base64,abc', './'), 'data:image/png;base64,abc');
  assert.equal(resolveAssetUrl('blob:https://example.com/123', './'), 'blob:https://example.com/123');
  assert.equal(resolveAssetUrl('/api/uploads/img_1', './'), '/api/uploads/img_1');
});
