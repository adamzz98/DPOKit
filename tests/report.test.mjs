import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from '../skills/dpokit/scanner/scan.mjs';
import { buildReport, loadPack } from '../skills/dpokit/report/build-report.mjs';
import { loadCategories } from '../scripts/validate-laws.mjs';
import { staleSamples } from '../scripts/update-sample.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const findings = scan(join(HERE, 'fixtures', 'shop'));

// A made-up country, used only to test rendering. It is not a real law.
const fakePack = {
  code: 'ZZ', name_ar: 'دولة اختبار', name_en: 'Testland', status: 'covered',
  law: {
    country: 'ZZ',
    instruments: [{ id: 'law-1', title_ar: 'قانون اختبار', title_en: 'Test Law', source: { url: 'https://example.test/law', publisher: 'Test Gazette', retrieved: '2026-01-01' } }],
    regulator: { name_ar: 'جهة اختبار', name_en: 'Test Authority' },
  },
  obligations: loadCategories().map((category) =>
    category === 'breach_notification'
      ? { category, status: 'found', summary_ar: 'إخطار الجهة بالخرق.', summary_en: 'Notify the authority of a breach.', articles: [{ instrument: 'law-1', article: '7' }], deadline: '72 hours', review: 'unreviewed', verification: 'verified' }
      : category === 'children_data'
        ? { category, status: 'not_addressed', reason_ar: 'لا يوجد حكم خاص.', reason_en: 'No specific provision.', review: 'unreviewed' }
        : { category, status: 'unknown', reason_ar: 'لم يُحدَّد.', reason_en: 'Not determined.', review: 'unreviewed' },
  ),
};

test('Arabic report ties a found obligation to its article and source', () => {
  const md = buildReport({ findings, packs: [fakePack], lang: 'ar' });
  assert.match(md, /^<div dir="rtl">/);
  assert.match(md, /إخطار الجهة بالخرق\./);
  assert.match(md, /المرجع: المادة 7 — قانون اختبار/);
  assert.match(md, /المهلة: <span dir="ltr">72 hours<\/span>/);
  assert.match(md, /https:\/\/example\.test\/law/);
  assert.match(md, /لم يراجعها محامٍ/);
});

test('report shows unknown and not-addressed categories instead of hiding them', () => {
  const md = buildReport({ findings, packs: [fakePack], lang: 'en' });
  assert.match(md, /_The text does not address this:_ No specific provision\./);
  assert.match(md, /_Unknown:_ Not determined\./);
  for (const heading of ['Breach notification', 'Cross-border transfer', 'Penalties']) assert.ok(md.includes(`### ${heading}`));
});

test('report lists inventory and relates it to categories', () => {
  const md = buildReport({ findings, packs: [fakePack], lang: 'en' });
  assert.match(md, /`users` \| `email` \| Email/);
  assert.match(md, /`users\.religion` — Religion/);
  assert.match(md, /Stripe \(Payments\)/);
  assert.match(md, /Draft record of processing activities/);
});

test('report states when a law is not clearly in force or was read in translation', () => {
  const pack = structuredClone(fakePack);
  pack.law.instruments[0].status = 'status_unclear';
  pack.law.instruments[0].source.kind = 'official_translation';
  pack.law.notes_en = 'Applies to telecom licensees only.';
  const md = buildReport({ findings, packs: [pack], lang: 'en' });
  assert.match(md, /Test Law \(current status unclear\)/);
  assert.match(md, /\*\*Test Law\*\* — current status unclear · read in an official translation/);
  assert.match(md, /<details>\n<summary>Notes on the sources[^\n]*<\/summary>\n\nApplies to telecom licensees only\.\n\n<\/details>/);
  const inForce = structuredClone(fakePack);
  inForce.law.instruments[0].status = 'in_force';
  inForce.law.instruments[0].in_force_since = '2020-01-01';
  assert.match(buildReport({ findings, packs: [inForce], lang: 'en' }), /in force since 2020-01-01/);
  inForce.law.instruments[0].in_force_since = null;
  assert.match(buildReport({ findings, packs: [inForce], lang: 'en' }), /in force, start date not printed in the text/);
});

test('a pack limit is shown above the rules, and each instrument title is printed once per rule', () => {
  const pack = structuredClone(fakePack);
  pack.scope_note_en = 'the telecom regulation only.';
  const breach = pack.obligations.find((o) => o.category === 'breach_notification');
  breach.articles = [{ instrument: 'law-1', article: '7' }, { instrument: 'law-1', article: '9', note: 'as amended' }];
  breach.threshold = 'serious harm';
  breach.verification = 'unverified';
  const md = buildReport({ findings, packs: [pack], lang: 'en' });
  assert.match(md, /\*\*Limits of this pack:\*\* the telecom regulation only\./);
  assert.match(md, /Reference: Arts\. 7, 9 \(as amended\) — Test Law/);
  assert.match(md, /Threshold: serious harm/);
  assert.match(md, /not confirmed: the rule was not matched/);
  breach.unverified_reason = 'text_unclear';
  const md2 = buildReport({ findings, packs: [pack], lang: 'en' });
  assert.match(md2, /wording matched to the text, but the text itself leaves a point open/);
  assert.doesNotMatch(md2, /not confirmed: the rule was not matched/);
  pack.law.lawyer_questions = [{ question_ar: 'من يُخطَر أولاً؟', question_en: 'Who is notified first?', articles: [{ instrument: 'law-1', article: '7' }, { instrument: 'law-1', article: '9' }] }];
  assert.match(buildReport({ findings, packs: [pack], lang: 'en' }), /### Questions for a lawyer in this country\n\n_Raised[^\n]+\n\n- Who is notified first\? \(Arts\. 7, 9 — Test Law\)/);
});

test('every covered country renders in both languages with no broken value', () => {
  const index = JSON.parse(readFileSync(join(HERE, '..', 'skills', 'dpokit', 'laws', '_index.json'), 'utf8'));
  const covered = index.countries.filter((c) => c.status === 'covered').map((c) => c.code);
  assert.ok(covered.length > 0);
  for (const code of covered) {
    for (const lang of ['ar', 'en']) {
      // The pack notes are free prose and may use these words; everything else is built from fields.
      const md = buildReport({ findings, countries: [code], lang }).replace(/<details>[\s\S]*?<\/details>/g, '');
      for (const bad of ['[object Object]', 'NaN']) assert.ok(!md.includes(bad), `${code} ${lang}: report contains ${bad}`);
      // A missing field shows up where a value is expected (after a label or bracket), not in the middle of a sentence.
      for (const bad of ['undefined', 'null']) {
        const slot = new RegExp(`(^|[:(—*\`|] ?)${bad}([)*\`|.:؛;,]|$| —)`, 'm');
        assert.ok(!slot.test(md), `${code} ${lang}: report contains ${bad}`);
      }
      assert.ok(md.includes(lang === 'ar' ? '### العقوبات' : '### Penalties'), `${code} ${lang}: last category missing`);
    }
  }
});

test('report never gives a compliance verdict', () => {
  for (const lang of ['ar', 'en']) {
    const md = buildReport({ findings, packs: [fakePack], lang });
    assert.doesNotMatch(md, /non-compliant|is compliant|are compliant|غير متوافق|مخالف للقانون|متوافق مع القانون/i);
  }
});

test('uncovered countries are named as uncovered, with no legal content', () => {
  const md = buildReport({ findings, countries: ['IQ'], lang: 'en' });
  assert.match(md, /Iraq.*No comprehensive data-protection law found/);
  assert.doesNotMatch(md, /What the law asks for/);
  assert.equal(loadPack('IQ').status, 'no_comprehensive_law');
});

test('report shows changes since a previous scan', () => {
  const previous = structuredClone(findings);
  previous.third_parties = previous.third_parties.filter((t) => t.id !== 'stripe');
  previous.personal_data_fields.push({ table: 'old', column: 'email', kind: 'email' });
  const md = buildReport({ findings, packs: [], lang: 'en', previous });
  assert.match(md, /Third parties — new:\*\* `Stripe`/);
  assert.match(md, /Personal-data fields — no longer present:\*\* `old\.email`/);
});

test('the sample reports in docs/sample match what the tool produces today', () => {
  assert.deepEqual(staleSamples(), [], 'run: npm run sample:write');
});
