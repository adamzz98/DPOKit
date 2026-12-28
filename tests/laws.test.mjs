import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAll, ARAB_LEAGUE, loadCategories } from '../scripts/validate-laws.mjs';
import { coverageMarkdown } from '../scripts/update-coverage.mjs';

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

test('the coverage table counts rules that were matched but whose text is unclear', () => {
  const { rows } = validateAll();
  for (const r of rows.filter((x) => x.status === 'covered')) {
    assert.ok(r.verified + r.text_unclear <= r.found, `${r.code}: verified + text_unclear exceeds found`);
  }
  assert.match(coverageMarkdown('en'), /\| Double-checked \| Matched, text unclear \|/);
  assert.match(coverageMarkdown('ar'), /مطابقة والنص غير حاسم/);
});
