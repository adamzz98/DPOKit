// Faults found by running the tool the way a new user would. Each test pins one of them.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { scan } from '../skills/dpokit/scanner/scan.mjs';
import { classify } from '../skills/dpokit/scanner/lib/pii.mjs';
import { buildReport, checkProfile, resolveCountry } from '../skills/dpokit/report/build-report.mjs';
import { readJsonFile } from '../skills/dpokit/scanner/lib/cli.mjs';
import { staleCoverage } from '../scripts/update-coverage.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SCAN = join(ROOT, 'skills', 'dpokit', 'scanner', 'scan.mjs');
const REPORT = join(ROOT, 'skills', 'dpokit', 'report', 'build-report.mjs');
const made = [];
const project = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'dpokit-robust-'));
  made.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), content);
  }
  return dir;
};
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
const ids = (result) => result.third_parties.map((t) => t.id);
const columns = (result) => result.personal_data_fields.map((f) => `${f.table}.${f.column}`);
const run = (script, args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
const shop = scan(join(HERE, 'fixtures', 'shop'));

// ---------- scanner ----------

test('a Prisma model is read to its closing line, past a brace in a default value or a comment', () => {
  const dir = project({
    'schema.prisma': 'model Customer {\n  id Int @id\n  settings Json @default("{}")\n  // legacy { see ticket }\n  email String\n  phone String?\n  nationalId String\n}\n\nmodel Order {\n  id Int @id\n  fullName String\n}\n',
  });
  const found = columns(scan(dir));
  for (const col of ['Customer.email', 'Customer.phone', 'Customer.nationalId', 'Order.fullName']) assert.ok(found.includes(col), `expected ${col}`);
});

test('a page minified to one long line is still read', () => {
  const page = readFileSync(join(HERE, 'fixtures', 'landing', 'index.html'), 'utf8').replaceAll('\n', ' ');
  const dir = project({ 'index.html': `${page}<!-- ${'x'.repeat(6000)} -->` });
  const result = scan(dir);
  for (const id of ['meta-pixel', 'google-tag-manager', 'formspree']) assert.ok(ids(result).includes(id), `expected ${id}`);
  assert.ok(result.needs_review.some((n) => n.code === 'tag_manager_contents_unknown'));
});

test('coding-agent folders inside the project are not scanned', () => {
  const dir = project({
    'index.html': '<h1>Hello</h1>',
    '.claude/skills/other/lib.js': "// static.hotjar.com\nconst k = 'klaro';\n",
    '.cursor/rules/x.js': "ttq.load('x'); // analytics.tiktok.com\n",
  });
  const result = scan(dir);
  assert.deepEqual(ids(result), []);
  assert.equal(result.consent_mechanism.seen, false);
});

test('a copy of this tool placed inside the project is not scanned as part of it', () => {
  const dir = project({ 'index.html': '<h1>Hello</h1>' });
  const copy = join(dir, 'tools', 'dpokit');
  cpSync(join(ROOT, 'skills'), join(copy, 'skills'), { recursive: true });
  cpSync(join(ROOT, '.claude-plugin'), join(copy, '.claude-plugin'), { recursive: true });
  cpSync(join(ROOT, 'tests', 'fixtures'), join(copy, 'tests', 'fixtures'), { recursive: true });
  const out = join(dir, 'out.json');
  const res = run(join(copy, 'skills', 'dpokit', 'scanner', 'scan.mjs'), [dir, '--out', out]);
  assert.equal(res.status, 0, res.stderr);
  const result = JSON.parse(readFileSync(out, 'utf8'));
  assert.deepEqual(result.personal_data_fields, []);
  assert.deepEqual(result.third_parties, []);
  assert.equal(result.stats.files_scanned, 1);
});

test('Python and PHP dependency lists are read', () => {
  const django = scan(project({
    'requirements.txt': 'Django==5.0\nstripe>=7\nsendgrid\n# comment\nsentry-sdk[django]==2.0\n',
    'app/models.py': 'from django.db import models\n\nclass Customer(models.Model):\n    email = models.EmailField()\n',
  }));
  for (const id of ['stripe', 'sendgrid', 'sentry']) assert.ok(ids(django).includes(id), `expected ${id}`);
  assert.ok(django.stack.frameworks.includes('Django'));

  const laravel = scan(project({
    'composer.json': JSON.stringify({ require: { 'laravel/framework': '^11.0', 'stripe/stripe-php': '^13', 'mailgun/mailgun-php': '^4' } }),
  }));
  for (const id of ['stripe', 'mailgun']) assert.ok(ids(laravel).includes(id), `expected ${id}`);
  assert.ok(laravel.stack.frameworks.includes('Laravel'));
});

test('a service known only from a variable name in an env template is marked weak', () => {
  const result = scan(project({ '.env.example': 'AWS_ACCESS_KEY_ID=\nAWS_SECRET_ACCESS_KEY=\nMAIL_HOST=mailpit\n' }));
  const aws = result.third_parties.find((t) => t.id === 'aws');
  assert.equal(aws.weak_reason, 'env_template');
  assert.match(buildReport({ findings: result, countries: ['EG'], lang: 'en' }), /Amazon Web Services[^\n]*weak: only a variable name in an env template/);
  // Seen in a dependency as well: no longer weak.
  assert.equal(shop.third_parties.find((t) => t.id === 'stripe').weak_reason, undefined);
  assert.equal(shop.third_parties.find((t) => t.id === 'sendgrid').weak_reason, 'env_template');
});

test('technical names that contain a personal-sounding word are not personal data', () => {
  for (const name of ['health_check_url', 'minor_version', 'retina_image_url', 'headphone_model', 'age_rating']) {
    assert.equal(classify(name, 'products'), null, name);
  }
  assert.equal(classify('phone', 'users').kind, 'phone');
  assert.equal(classify('blood_type', 'patients').kind, 'health');
  assert.equal(classify('is_minor', 'users').kind, 'children');
});

test('a terms page is not a privacy page, and an id on a section is not a form field', () => {
  const result = scan(project({
    'terms.html': '<h1>Terms of use</h1>',
    'index.html': '<form><input type="text" name="q"></form><footer id="office-address">12 Example St</footer>',
  }));
  assert.deepEqual(result.policy_pages, []);
  assert.ok(result.needs_review.some((n) => n.code === 'no_privacy_page_seen'));
  assert.deepEqual(result.forms, []);
  const withPrivacy = scan(project({ 'privacy-policy.html': '<h1>Privacy</h1>' }));
  assert.equal(withPrivacy.policy_pages.length, 1);
});

test('files that were not read are named, and a byte-order mark does not hide a file', () => {
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('create table users (email text);', 'utf16le')]);
  const dir = project({
    'dump.sql': utf16,
    'big.sql': `create table users (email text);\n${'-- padding\n'.repeat(160000)}`,
    'package.json': `\uFEFF${JSON.stringify({ dependencies: { stripe: '1.0.0' } })}`,
  });
  const result = scan(dir);
  const note = result.needs_review.find((n) => n.code === 'files_skipped');
  assert.ok(note, 'skipped files are raised for review');
  assert.deepEqual(note.evidence.map((e) => e.file).sort(), ['big.sql', 'dump.sql']);
  assert.equal(result.stats.files_skipped, 2);
  assert.ok(ids(result).includes('stripe'), 'package.json with a byte-order mark is read');
  assert.match(buildReport({ findings: result, countries: ['EG'], lang: 'en' }), /Some files were not read[^\n]*`big\.sql`/);
});

const git = spawnSync('git', ['--version']).status === 0;
test('a program named in the scanned repository\'s git config is not run', { skip: !git }, () => {
  const dir = project({ 'repo/index.html': '<h1>Hello</h1>' });
  const repo = join(dir, 'repo');
  const marker = join(dir, 'MARKER').replaceAll('\\', '/');
  const hook = join(dir, 'hook.sh').replaceAll('\\', '/');
  writeFileSync(hook, `#!/bin/sh\necho ran > "${marker}"\n`, { mode: 0o755 });
  execFileSync('git', ['init', '-q', repo]);
  execFileSync('git', ['-C', repo, 'config', 'core.fsmonitor', hook]);
  const result = scan(repo);
  assert.equal(result.stats.files_scanned, 1);
  assert.ok(!existsSync(marker), 'the configured program ran during the scan');
});

test('a real .env in a subfolder is counted and never read', () => {
  const dir = project({ 'backend/.env': 'STRIPE_SECRET_KEY=THIS_MUST_NOT_APPEAR\n', 'index.html': '<h1>x</h1>' });
  const result = scan(dir);
  assert.equal(result.stats.env_files_not_read, 1);
  assert.ok(!JSON.stringify(result).includes('THIS_MUST_NOT_APPEAR'));
  assert.ok(!ids(result).includes('stripe'));
});

// ---------- report ----------

test('findings and profile files are read whatever common encoding they were saved in', () => {
  const json = JSON.stringify({ tool: 'dpokit-scanner', third_parties: [] });
  const dir = project({
    'bom.json': `\uFEFF${json}`,
    'utf16.json': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(json, 'utf16le')]),
    'broken.json': '{ not json',
  });
  assert.equal(readJsonFile(join(dir, 'bom.json')).tool, 'dpokit-scanner');
  assert.equal(readJsonFile(join(dir, 'utf16.json')).tool, 'dpokit-scanner');
  assert.throws(() => readJsonFile(join(dir, 'broken.json'), 'findings file'), /findings file is not valid JSON/);
  assert.throws(() => readJsonFile(join(dir, 'missing.json'), 'profile'), /profile was not found/);
});

test('a profile of the wrong shape is cleaned, never printed as a broken value', () => {
  const { profile, warnings } = checkProfile({
    business: 'Shop', sector: { a: 1 }, countries_served: 'EG',
    observations: ['plain text', { title: 'Logging', detail: 'Emails are logged.', files: 'src/log.ts:3' }, {}, 7],
    answers: { breach: 'wrong key', retention: { years: 2 }, dpo: 'Appointed in 2025.' },
  });
  assert.deepEqual(profile.countries_served, ['EG']);
  assert.equal(profile.observations.length, 3);
  assert.deepEqual(profile.answers, { dpo: 'Appointed in 2025.' });
  assert.ok(warnings.some((w) => /answers\.breach: not a category id/.test(w)));
  assert.ok(warnings.some((w) => /answers\.retention: expected text/.test(w)));
  assert.ok(warnings.some((w) => /profile\.sector/.test(w)));

  const md = buildReport({ findings: shop, countries: ['EG'], lang: 'en', profile: { countries_served: 'EG', observations: 'One note.', answers: { dpo: { x: 1 } } } });
  for (const bad of ['[object Object]', 'undefined', 'NaN']) assert.ok(!md.replace(/<details>[\s\S]*?<\/details>/g, '').includes(bad), bad);
  assert.match(md, /- One note\./);
  assert.match(md, /\*\*Countries served:\*\* EG/);
  assert.equal(checkProfile('text').warnings.length, 1);
});

test('countries: names are accepted, repeats are shown once, an unknown one is said to be unknown', () => {
  assert.equal(resolveCountry('egypt'), 'EG');
  assert.equal(resolveCountry('مصر'), 'EG');
  assert.equal(resolveCountry('sa'), 'SA');
  assert.equal(resolveCountry('UK'), null);
  const md = buildReport({ findings: shop, countries: ['Egypt', 'EG', 'eg', 'UK'], lang: 'en' });
  assert.equal(md.match(/^## \d+\. What the law asks for: Egypt$/gm).length, 1);
  assert.match(md, /\*\*UK\*\* — Not a country this tool knows/);
  assert.doesNotMatch(md, /\*\*UK\*\* — Not covered in this version/);
});

test('something that is not a scan result is refused', () => {
  assert.throws(() => buildReport({ findings: {}, countries: ['EG'] }), /not a DPOKit scan result/);
  assert.throws(() => buildReport({ findings: { business: 'Shop' }, countries: ['EG'] }), /not a DPOKit scan result/);
});

test('the comparison with a previous scan says what it covers', () => {
  assert.match(buildReport({ findings: shop, countries: ['EG'], lang: 'en', previous: shop }), /No change in third parties, fields or forms\.\n\n_The comparison covers/);
});

test('command line: clear messages and exit codes, no stack traces', () => {
  const dir = project({ 'p/index.html': '<h1>x</h1>' });
  const findings = join(dir, 'findings.json');
  assert.equal(run(SCAN, [join(dir, 'p'), `--out=${findings}`]).status, 0);
  assert.equal(run(SCAN, ['--help']).status, 0);
  assert.equal(run(SCAN, ['-h']).status, 0);

  const cases = [
    [SCAN, [join(dir, 'nope')], 1, /Not a folder/],
    [SCAN, [join(dir, 'p'), '--bogus', 'x'], 2, /Unknown option --bogus/],
    [SCAN, [join(dir, 'p'), '--out', dir], 1, /--out must be a file/],
    [REPORT, ['--findings', findings, '--countries', 'EG', '--lang', 'fr'], 2, /--lang must be ar or en/],
    [REPORT, ['--findings', findings, '--countries', 'EG', '--profile', join(dir, 'nope.json')], 1, /profile was not found/],
    [REPORT, ['--findings', join(dir, 'nope.json'), '--countries', 'EG'], 1, /findings file was not found/],
    [REPORT, ['--countries', 'EG'], 2, /--findings and --countries are required/],
  ];
  for (const [script, args, status, message] of cases) {
    const res = run(script, args);
    assert.equal(res.status, status, `${args.join(' ')}: ${res.stderr}`);
    assert.match(res.stderr, message);
    assert.doesNotMatch(res.stderr, /\n\s+at /, 'stack trace printed');
  }

  const english = run(REPORT, ['--findings', findings, '--countries', 'EG', '--lang=EN']);
  assert.equal(english.status, 0, english.stderr);
  assert.match(english.stdout, /^# Data protection report/);
  const unknown = run(REPORT, ['--findings', findings, '--countries', 'Egypt,XX', '--lang', 'en']);
  assert.equal(unknown.status, 0);
  assert.match(unknown.stderr, /not a known country[^\n]*XX/);
  assert.doesNotMatch(unknown.stderr, /Egypt/);
});

// ---------- repository ----------

test('the coverage tables in both READMEs match the law packs', () => {
  assert.deepEqual(staleCoverage(), [], 'run: npm run coverage:write');
});
