import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAll, ARAB_LEAGUE, loadCategories } from '../scripts/validate-laws.mjs';

test('every law pack is complete and sourced', () => {
  const { errors } = validateAll();
  assert.deepEqual(errors, []);
});

test('the index lists all 22 Arab League states', () => {
  const { rows } = validateAll();
  assert.equal(ARAB_LEAGUE.length, 22);
  assert.equal(rows.length, 22);
});

test('there are 14 obligation categories', () => {
  assert.equal(loadCategories().length, 14);
});
