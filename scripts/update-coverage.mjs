#!/usr/bin/env node
// Rewrites the coverage tables in README.md and README.ar.md from the law packs.
//   node scripts/update-coverage.mjs          write the tables
//   node scripts/update-coverage.mjs --check  fail if the READMEs are out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAll, LAWS } from './validate-laws.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const START = '<!-- coverage:start -->';
const END = '<!-- coverage:end -->';

const STATUS = {
  in_force: { en: 'in force', ar: 'سارٍ' },
  enacted_not_in_force: { en: 'enacted, not yet in force', ar: 'صدر ولم ينفذ بعد' },
  status_unclear: { en: 'status unclear', ar: 'وضعه غير محسوم' },
};

export function coverageMarkdown(lang) {
  const t = (ar, en) => (lang === 'ar' ? ar : en);
  const { rows } = validateAll();
  const name = (r) => t(r.name_ar, r.name_en);
  const covered = rows.filter((r) => r.status === 'covered');
  const out = [];

  out.push(`**${t('مغطاة', 'Covered')} (${covered.length})**`, '');
  if (covered.length) {
    out.push(
      `| ${t('الدولة', 'Country')} | ${t('النصوص', 'Instruments')} | ${t('الحالة', 'Status')} | ${t('قواعد', 'Rules')} | ${t('روجعت مرتين', 'Double-checked')} | ${t('مطابقة والنص غير حاسم', 'Matched, text unclear')} | ${t('لا يتناولها النص', 'Not addressed')} | ${t('غير معروف', 'Unknown')} | ${t('قُرئ في', 'Read on')} |`,
      '|---|---|---|---|---|---|---|---|---|',
    );
    for (const r of covered) {
      const law = JSON.parse(readFileSync(join(LAWS, r.code.toLowerCase(), 'law.json'), 'utf8'));
      const titles = law.instruments.map((i) => t(i.title_ar, i.title_en)).join('<br>');
      const statuses = [...new Set(law.instruments.map((i) => STATUS[i.status]?.[lang] ?? i.status))].join('<br>');
      const read = law.instruments.map((i) => i.source.retrieved).sort().at(-1);
      out.push(`| ${name(r)} | ${titles} | ${statuses} | ${r.found} | ${r.verified} | ${r.text_unclear} | ${r.not_addressed} | ${r.unknown} | ${read} |`);
    }
    out.push('');
    const sum = (key) => covered.reduce((n, r) => n + r[key], 0);
    const instruments = covered.reduce((n, r) => n + JSON.parse(readFileSync(join(LAWS, r.code.toLowerCase(), 'law.json'), 'utf8')).instruments.length, 0);
    out.push(t(
      `**الإجمالي:** ${covered.length} دولة، ${instruments} نصاً رسمياً، ${sum('found')} قاعدة. منها ${sum('verified')} روجعت مرتين على النص، و${sum('text_unclear')} صياغتها مطابقة للنص لكن النص نفسه لا يحسم نقطة فيها، و${sum('found') - sum('verified') - sum('text_unclear')} لم تُؤكَّد بعد. لم يراجع محامٍ أياً منها.`,
      `**Totals:** ${covered.length} countries, ${instruments} official texts, ${sum('found')} rules. Of these, ${sum('verified')} were double-checked against the text, ${sum('text_unclear')} match the text but the text itself leaves a point open, and ${sum('found') - sum('verified') - sum('text_unclear')} are not yet confirmed. None has been reviewed by a lawyer.`,
    ), '');
    const scoped = covered.filter((r) => r.scope_note_en);
    for (const r of scoped) out.push(`- ${name(r)}: ${t(r.scope_note_ar ?? r.scope_note_en, r.scope_note_en)}`);
    if (scoped.length) out.push('');
  }

  const list = (status) => rows.filter((r) => r.status === status).map(name).join(t('، ', ', ')) || t('لا يوجد', 'none');
  out.push(`**${t('غير مغطاة (لم يُسترجع النص الرسمي)', 'Not covered (official text not retrieved)')}:** ${list('not_covered')}`, '');
  out.push(`**${t('لم يُعثر على قانون شامل (وفق مصادر ثانوية)', 'No comprehensive law found (per secondary sources)')}:** ${list('no_comprehensive_law')}`);
  return out.join('\n');
}

function apply(file, lang) {
  const path = join(ROOT, file);
  const text = readFileSync(path, 'utf8');
  const a = text.indexOf(START);
  const b = text.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${file}: coverage markers not found`);
  return { path, text, next: `${text.slice(0, a + START.length)}\n${coverageMarkdown(lang)}\n${text.slice(b)}` };
}

/** The README files whose coverage table no longer matches the packs. */
export function staleCoverage() {
  return [['README.md', 'en'], ['README.ar.md', 'ar']].filter(([file, lang]) => {
    const { text, next } = apply(file, lang);
    return next !== text;
  }).map(([file]) => file);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  let stale = false;
  for (const [file, lang] of [['README.md', 'en'], ['README.ar.md', 'ar']]) {
    const { path, text, next } = apply(file, lang);
    if (next === text) continue;
    if (check) { stale = true; console.error(`${file}: coverage table is out of date. Run: npm run coverage:write`); }
    else { writeFileSync(path, next); console.log(`${file}: coverage table updated.`); }
  }
  if (stale) process.exit(1);
}
