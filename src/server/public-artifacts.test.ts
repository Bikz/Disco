import assert from 'node:assert/strict';
import test from 'node:test';

import { buildWidgetLoaderScript } from './public-artifacts';

test('buildWidgetLoaderScript matches the published widget payload shape without innerHTML injection', () => {
  const script = buildWidgetLoaderScript('https://disco.example');

  assert.match(script, /payload\.project\+' updates'/);
  assert.match(script, /payload\.latest\?\.\[0\]\?\.summary/);
  assert.doesNotMatch(script, /innerHTML/);
});
