#!/usr/bin/env node
// Checks that every law pack is complete and sourced.
// Usage:
//   node scripts/validate-laws.mjs             validate, exit 1 on any error
//   node scripts/validate-laws.mjs --coverage  also print the coverage table
//   node scripts/validate-laws.mjs --only EG   validate one country pack
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Everything the installed skill needs lives in one folder, so it can be copied on its own.
export const SKILL = join(ROOT, 'skills', 'dpokit');
export const LAWS = join(SKILL, 'laws');

export const ARAB_LEAGUE = [
  'DZ', 'BH', 'KM', 'DJ', 'EG', 'IQ', 'JO', 'KW', 'LB', 'LY', 'MR',
  'MA', 'OM', 'PS', 'QA', 'SA', 'SO', 'SD', 'SY', 'TN', 'AE', 'YE',
];
const INDEX_STATUSES = ['covered', 'not_covered', 'no_comprehensive_law'];
const INSTRUMENT_STATUSES = ['in_force', 'enacted_not_in_force', 'status_unclear'];
const SOURCE_KINDS = [
  'official_gazette',
  'regulator',
  'ministry',
  'official_translation',
  'official_text_third_party_host',
];
const OBLIGATION_STATUSES = ['found', 'not_addressed', 'unknown'];
const VERIFICATION = ['unverified', 'verified'];
// Why a rule whose wording was matched to the text is still unverified.
const UNVERIFIED_REASONS = ['text_unclear'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function readJson(path, errors) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${rel(path)}: cannot read or parse (${e.message})`);
    return null;
  }
}
const rel = (p) => p.replace(ROOT, '').replace(/^[\\/]/, '').replaceAll('\\', '/');
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

export function loadCategories() {
  const data = JSON.parse(readFileSync(join(SKILL, 'schema', 'categories.json'), 'utf8'));
  return data.categories.map((c) => c.id);
}

export function validatePack(code, errors) {
  const dir = join(LAWS, code.toLowerCase());
  const lawPath = join(dir, 'law.json');
  const oblPath = join(dir, 'obligations.json');
  const stats = { found: 0, not_addressed: 0, unknown: 0, verified: 0, text_unclear: 0 };

  if (!existsSync(lawPath)) errors.push(`${code}: missing ${rel(lawPath)}`);
  if (!existsSync(oblPath)) errors.push(`${code}: missing ${rel(oblPath)}`);
  if (!existsSync(lawPath) || !existsSync(oblPath)) return stats;

  const law = readJson(lawPath, errors);
  const obl = readJson(oblPath, errors);
  if (!law || !obl) return stats;

  const where = rel(lawPath);
  if (law.country !== code) errors.push(`${where}: country must be "${code}"`);
  for (const f of ['name_ar', 'name_en']) if (!isText(law[f])) errors.push(`${where}: ${f} is required`);
  if (!law.regulator || !isText(law.regulator.name_en) || !isText(law.regulator.name_ar)) {
    errors.push(`${where}: regulator.name_ar and regulator.name_en are required (use "none" text if the law names no regulator)`);
  }

  const instruments = new Map();
  if (!Array.isArray(law.instruments) || law.instruments.length === 0) {
    errors.push(`${where}: at least one instrument is required`);
  } else {
    for (const ins of law.instruments) {
      const at = `${where} instrument "${ins.id ?? '?'}"`;
      if (!isText(ins.id)) errors.push(`${at}: id is required`);
      if (instruments.has(ins.id)) errors.push(`${at}: duplicate id`);
      instruments.set(ins.id, ins);
      for (const f of ['title_ar', 'title_en']) if (!isText(ins[f])) errors.push(`${at}: ${f} is required`);
      if (!INSTRUMENT_STATUSES.includes(ins.status)) errors.push(`${at}: status must be one of ${INSTRUMENT_STATUSES.join(', ')}`);
      if (ins.in_force_since != null && !/^\d{4}-\d{2}-\d{2}$/.test(ins.in_force_since)) errors.push(`${at}: in_force_since must be YYYY-MM-DD or null`);
      if (ins.in_force_since != null && ins.status !== 'in_force') errors.push(`${at}: in_force_since is only for an instrument whose status is in_force`);
      if ('in_force_since_computed' in ins && (ins.in_force_since_computed !== true || ins.in_force_since == null)) errors.push(`${at}: in_force_since_computed may only be true, and only beside a date`);
      const s = ins.source;
      if (!s) {
        errors.push(`${at}: source is required`);
        continue;
      }
      if (!isText(s.url) || !/^https?:\/\//.test(s.url)) errors.push(`${at}: source.url must be an http(s) link`);
      if (!isText(s.publisher)) errors.push(`${at}: source.publisher is required`);
      if (!SOURCE_KINDS.includes(s.kind)) errors.push(`${at}: source.kind must be one of ${SOURCE_KINDS.join(', ')}`);
      if (!isText(s.language)) errors.push(`${at}: source.language is required`);
      if (!ISO_DATE.test(s.retrieved ?? '')) errors.push(`${at}: source.retrieved must be YYYY-MM-DD`);
    }
  }

  // Questions a local lawyer has to settle. They are questions, never answers.
  if (law.lawyer_questions != null) {
    if (!Array.isArray(law.lawyer_questions) || law.lawyer_questions.length > 8) {
      errors.push(`${where}: lawyer_questions must be a list of at most 8 questions`);
    } else {
      law.lawyer_questions.forEach((q, n) => {
        const at = `${where} lawyer_questions[${n}]`;
        if (!isText(q.question_en) || !q.question_en.trim().endsWith('?')) errors.push(`${at}: question_en must be a question ending with "?"`);
        if (!isText(q.question_ar) || !q.question_ar.trim().endsWith('؟')) errors.push(`${at}: question_ar must be a question ending with "؟"`);
        if (!Array.isArray(q.articles) || q.articles.length === 0) errors.push(`${at}: articles must name at least one article`);
        else for (const a of q.articles) {
          if (!instruments.has(a.instrument)) errors.push(`${at}: unknown instrument "${a.instrument}"`);
          if (!isText(a.article)) errors.push(`${at}: article is required`);
        }
      });
    }
  }

  const owhere = rel(oblPath);
  if (obl.country !== code) errors.push(`${owhere}: country must be "${code}"`);
  const categories = loadCategories();
  const seen = new Set();
  if (!Array.isArray(obl.obligations)) {
    errors.push(`${owhere}: obligations must be an array`);
    return stats;
  }
  obl.obligations.forEach((o, i) => {
    const at = `${owhere} #${i + 1} (${o.category ?? '?'})`;
    if (!categories.includes(o.category)) {
      errors.push(`${at}: unknown category`);
      return;
    }
    seen.add(o.category);
    if (!OBLIGATION_STATUSES.includes(o.status)) {
      errors.push(`${at}: status must be one of ${OBLIGATION_STATUSES.join(', ')}`);
      return;
    }
    stats[o.status] += 1;
    if (o.review !== 'unreviewed' && o.review !== 'lawyer_reviewed') {
      errors.push(`${at}: review must be "unreviewed" or "lawyer_reviewed"`);
    }
    if (o.review === 'lawyer_reviewed' && !isText(o.reviewed_by)) {
      errors.push(`${at}: lawyer_reviewed needs reviewed_by`);
    }
    if (o.status === 'found') {
      for (const f of ['summary_ar', 'summary_en']) if (!isText(o[f])) errors.push(`${at}: ${f} is required`);
      if (!Array.isArray(o.articles) || o.articles.length === 0) {
        errors.push(`${at}: a found obligation needs at least one article reference`);
      } else {
        for (const a of o.articles) {
          if (!isText(a.article)) errors.push(`${at}: article number is required`);
          if (!instruments.has(a.instrument)) errors.push(`${at}: instrument "${a.instrument}" is not defined in law.json`);
        }
      }
      if (!VERIFICATION.includes(o.verification)) errors.push(`${at}: verification must be one of ${VERIFICATION.join(', ')}`);
      if (o.verification === 'verified') stats.verified += 1;
      if (o.unverified_reason !== undefined) {
        if (!UNVERIFIED_REASONS.includes(o.unverified_reason)) errors.push(`${at}: unverified_reason must be one of ${UNVERIFIED_REASONS.join(', ')}`);
        if (o.verification !== 'unverified') errors.push(`${at}: unverified_reason is only for an unverified rule`);
        else if (o.unverified_reason === 'text_unclear') stats.text_unclear += 1;
      }
    } else {
      for (const f of ['reason_ar', 'reason_en']) if (!isText(o[f])) errors.push(`${at}: ${f} is required when status is ${o.status}`);
      if (o.articles?.length) errors.push(`${at}: only a found obligation may cite articles`);
      if (o.unverified_reason !== undefined) errors.push(`${at}: unverified_reason is only for a found rule`);
    }
  });
  for (const c of categories) if (!seen.has(c)) errors.push(`${owhere}: category "${c}" has no entry`);
  return stats;
}

export function validateAll({ only } = {}) {
  const errors = [];
  const rows = [];
  const index = readJson(join(LAWS, '_index.json'), errors);
  if (!index) return { errors, rows };

  const codes = (index.countries ?? []).map((c) => c.code);
  for (const code of ARAB_LEAGUE) if (!codes.includes(code)) errors.push(`laws/_index.json: ${code} is missing`);
  for (const code of codes) if (!ARAB_LEAGUE.includes(code)) errors.push(`laws/_index.json: ${code} is not an Arab League state`);
  if (new Set(codes).size !== codes.length) errors.push('laws/_index.json: duplicate country codes');
  if (!ISO_DATE.test(index.checked ?? '')) errors.push('laws/_index.json: checked must be YYYY-MM-DD');

  for (const c of index.countries ?? []) {
    if (only && c.code !== only) continue;
    const at = `laws/_index.json ${c.code}`;
    if (!INDEX_STATUSES.includes(c.status)) errors.push(`${at}: status must be one of ${INDEX_STATUSES.join(', ')}`);
    for (const f of ['name_ar', 'name_en', 'note_en']) if (!isText(c[f])) errors.push(`${at}: ${f} is required`);
    const dir = join(LAWS, c.code.toLowerCase());
    const hasPack = existsSync(dir) && statSync(dir).isDirectory();
    if (c.status === 'covered') {
      const stats = validatePack(c.code, errors);
      rows.push({ ...c, ...stats });
    } else {
      if (hasPack && !only) errors.push(`${at}: has a pack folder but status is ${c.status}`);
      rows.push({ ...c });
    }
  }
  if (only) {
    const entry = (index.countries ?? []).find((c) => c.code === only);
    if (!entry) errors.push(`laws/_index.json: ${only} not found`);
    else if (entry.status !== 'covered') {
      // Lets an author check a pack before flipping its index status.
      const stats = validatePack(only, errors);
      rows.length = 0;
      rows.push({ ...entry, ...stats });
    }
  }
  const known = new Set(ARAB_LEAGUE.map((c) => c.toLowerCase()));
  for (const name of readdirSync(LAWS)) {
    if (name.startsWith('_')) continue;
    if (!known.has(name)) errors.push(`laws/${name}: unexpected folder`);
  }
  return { errors, rows };
}

function printCoverage(rows) {
  const covered = rows.filter((r) => r.status === 'covered');
  console.log('\nCoverage');
  console.log('code  country                 found  not-addressed  unknown  verified  text-unclear');
  for (const r of covered) {
    console.log(
      `${r.code.padEnd(5)} ${r.name_en.padEnd(23)} ${String(r.found).padStart(5)}  ${String(r.not_addressed).padStart(13)}  ${String(r.unknown).padStart(7)}  ${String(r.verified).padStart(8)}  ${String(r.text_unclear).padStart(12)}`,
    );
  }
  const list = (s) => rows.filter((r) => r.status === s).map((r) => r.code).join(', ') || '-';
  console.log(`\ncovered (${covered.length}): ${list('covered')}`);
  console.log(`not covered: ${list('not_covered')}`);
  console.log(`no comprehensive law: ${list('no_comprehensive_law')}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const onlyAt = args.indexOf('--only');
  const only = onlyAt >= 0 ? (args[onlyAt + 1] ?? '').toUpperCase() : undefined;
  const { errors, rows } = validateAll({ only });
  if (args.includes('--coverage') || only) printCoverage(rows);
  if (errors.length) {
    console.error(`\n${errors.length} problem(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(only ? `\n${only}: pack is valid.` : '\nAll law packs are valid.');
}
