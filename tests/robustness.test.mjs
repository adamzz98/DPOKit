// Faults found by running the tool the way a new user would. Each test pins one of them.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync, statSync, symlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { scan } from '../skills/dpokit/scanner/scan.mjs';
import { classify } from '../skills/dpokit/scanner/lib/pii.mjs';
import { buildReport, checkProfile, resolveCountry } from '../skills/dpokit/report/build-report.mjs';
import { readJsonFile, parseArgs } from '../skills/dpokit/scanner/lib/cli.mjs';
import { pythonDependencies } from '../skills/dpokit/scanner/lib/detectors.mjs';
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

// ---------- second round: faults found when the fixes above were re-tested ----------

const copyTool = (dir, at) => {
  const copy = join(dir, ...at.split('/'));
  cpSync(join(ROOT, 'skills'), join(copy, 'skills'), { recursive: true });
  cpSync(join(ROOT, '.claude-plugin'), join(copy, '.claude-plugin'), { recursive: true });
  cpSync(join(ROOT, 'tests', 'fixtures'), join(copy, 'tests', 'fixtures'), { recursive: true });
  return join(copy, 'skills', 'dpokit', 'scanner', 'scan.mjs');
};
const scanTo = (script, target, dir) => {
  const out = join(dir, `out-${Math.random().toString(36).slice(2)}.json`);
  const res = run(script, [target, '--out', out]);
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(readFileSync(out, 'utf8'));
};

test('the tool\'s own copy is left out whatever letter case the paths are typed in', { skip: process.platform !== 'win32' }, () => {
  const dir = project({ 'app/index.html': '<h1>Hello</h1>' });
  const app = join(dir, 'app');
  const script = copyTool(app, 'tools/dpokit');
  const flip = (path) => path[0] === path[0].toUpperCase() ? path[0].toLowerCase() + path.slice(1) : path[0].toUpperCase() + path.slice(1);
  for (const [tool, target] of [[script, flip(app)], [flip(script), app], [script, app.toUpperCase()]]) {
    const result = scanTo(tool, target, dir);
    assert.equal(result.stats.files_scanned, 1, `${tool} on ${target}`);
    assert.deepEqual(result.third_parties, []);
  }
});

test('scanning the tool itself leaves nothing out', () => {
  const whole = scan(ROOT).stats.files_scanned;
  const skill = scan(join(ROOT, 'skills', 'dpokit')).stats.files_scanned;
  assert.ok(skill > 10);
  assert.ok(whole >= skill + 10, `repository: ${whole} files, skill folder alone: ${skill}`);
});

test('both commands run when started through a linked folder', () => {
  const dir = project({ 'p/index.html': '<form><input name="email"></form>' });
  const link = join(dir, 'link');
  try {
    symlinkSync(join(ROOT, 'skills'), link, 'junction');
  } catch {
    return; // links are not allowed on this machine
  }
  const out = join(dir, 'f.json');
  const scanRes = run(join(link, 'dpokit', 'scanner', 'scan.mjs'), [join(dir, 'p'), '--out', out]);
  assert.equal(scanRes.status, 0, scanRes.stderr);
  assert.ok(existsSync(out), 'the scan wrote nothing');
  const rep = run(join(link, 'dpokit', 'report', 'build-report.mjs'), ['--findings', out, '--countries', 'EG', '--lang', 'en']);
  assert.match(rep.stdout, /^# Data protection report/);
});

test('an id on a field is read past an arrow function, a comparison or a long class list', () => {
  const fieldsOf = (markup) => scan(project({ 'Form.tsx': markup })).forms[0]?.fields.map((f) => f.name) ?? [];
  assert.deepEqual(fieldsOf('<form><Input onChange={(e) => setPhone(e.target.value)} id="phone" /></form>'), ['phone']);
  assert.deepEqual(fieldsOf('<form><input value={a > b ? a : b} id="email" /></form>'), ['email']);
  assert.deepEqual(fieldsOf(`<form><input className="${'px-4 py-2 rounded '.repeat(30)}" id="email" /></form>`), ['email']);
  assert.deepEqual(fieldsOf('<form><input name="q"><fieldset id="billing-address"></fieldset><footer id="office-address"></footer></form>'), []);
  assert.deepEqual(fieldsOf('<form><Input prefix={<Icon />} suffix={ok ? <Check /> : null} id="phone" /></form>'), ['phone']);
  assert.deepEqual(fieldsOf('<form><label htmlFor="email">Email</label><input id="email" /><input name="q" /> <div id="home-address"></div></form>'), ['email']);
  assert.deepEqual(fieldsOf('<form>{show && <TextField id="nationalId" />}</form>'), ['nationalId']);
});

test('Python dependency lists: only real dependencies are read, in the common layouts', () => {
  const names = (file, text) => [...pythonDependencies(file, text)].sort();
  assert.deepEqual(names('pyproject.toml', [
    '[project]', 'name = "shop"', 'keywords = [', '  "stripe",', '  "openai",', ']', 'dependencies = ["django>=5", "stripe>=7", "sendgrid"]',
    '[project.scripts]', 'resend = "shop.cli:resend"', 'mixpanel = "shop.cli:mp"',
    '[project.optional-dependencies]', 'dev = [', '  "sentry-sdk[django]>=2",', ']',
    '[tool.ruff]', 'exclude = [ "twilio" ]',
  ].join('\n')), ['django', 'sendgrid', 'sentry-sdk', 'stripe']);
  assert.deepEqual(names('pyproject.toml', '[tool.poetry.dependencies]\npython = "^3.12"\nboto3 = "^1.34"\n[tool.poetry.scripts]\nstripe = "x:y"\n'), ['boto3']);
  assert.deepEqual(names('Pipfile', '[packages]\ndjango = "*"\nstripe = "*"\n[scripts]\nresend = "python manage.py resend"\n'), ['django', 'stripe']);
  assert.deepEqual(names('requirements.txt', 'Stripe was considered for payments.\nOpenAI integration is out of scope.\nDjango==5.0\nsendgrid\nsentry-sdk[django]>=2 ; python_version > "3.8"\n-r base.txt\ntwilio # sms\n'),
    ['django', 'sendgrid', 'sentry-sdk', 'twilio']);

  const split = scan(project({ 'requirements/base.txt': 'Django==5.0\nstripe\n', 'requirements/prod.txt': 'sendgrid\n', 'notes/readme.txt': 'stripe\n' }));
  assert.deepEqual(ids(split).sort(), ['sendgrid', 'stripe']);
  assert.ok(split.stack.frameworks.includes('Django'));
});

test('a manifest that holds null does not stop the scan', () => {
  const result = scan(project({ 'package.json': 'null', 'api/composer.json': 'null', 'index.html': '<h1>x</h1>' }));
  assert.equal(result.stats.files_scanned, 3);
});

test('health and biometric names are kept on tables about people', () => {
  assert.equal(classify('retina_image_url', 'patients').kind, 'biometric');
  assert.equal(classify('health_check_date', 'users').kind, 'health');
  assert.equal(classify('last_health_checkup', 'visits').kind, 'health');
  assert.equal(classify('retina_image_url', 'products'), null);
  assert.equal(classify('health_check_url', 'services'), null);
});

test('a very long line of letters and digits does not slow the scan down', () => {
  const dir = project({ 'src/blob.js': `var blob="${'0123456789abcdef'.repeat(20000)}";\n` });
  const start = Date.now();
  scan(dir);
  assert.ok(Date.now() - start < 5000, `took ${Date.now() - start} ms`);
  const real = scan(project({ 'a.js': `const url = "https://${'abcdefghij0123456789'}.supabase.co";\n` }));
  assert.deepEqual(ids(real), ['supabase']);
});

test('findings printed to the screen are plain ASCII, so a console cannot damage the Arabic', () => {
  const res = spawnSync(process.execPath, [SCAN, join(HERE, 'fixtures', 'shop')]);
  assert.equal(res.status, 0);
  assert.ok(res.stdout.every((byte) => byte < 0x80), 'non-ASCII bytes on stdout');
  const printed = JSON.parse(res.stdout.toString('ascii'));
  assert.match(printed.needs_review[0].message_ar, /[\u0600-\u06ff]/);
});

test('when more files were skipped than are named, the report says how many more', () => {
  const files = { 'index.html': '<h1>x</h1>' };
  for (let i = 1; i <= 7; i += 1) files[`exports/part${i}.sql`] = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('create table t (a int);', 'utf16le')]);
  const result = scan(project(files));
  assert.equal(result.needs_review.find((n) => n.code === 'files_skipped').evidence_total, 7);
  assert.match(buildReport({ findings: result, countries: ['EG'], lang: 'en' }), /Some files were not read[^\n]*`exports\/part3\.sql` \(and 4 more\)/);
});

test('an allow-list entry plus an env-template name is still weak evidence', () => {
  const result = scan(project({
    '.env.example': 'HOTJAR_ID=\n',
    'public/_headers.conf': "Content-Security-Policy: script-src 'self' static.hotjar.com\n",
  }));
  assert.equal(result.third_parties.find((t) => t.id === 'hotjar').weak_reason, 'allowlist_and_env_template');
  assert.match(buildReport({ findings: result, countries: ['EG'], lang: 'en' }), /Hotjar[^\n]*weak: only allow-listed and a variable name/);
});

test('a repository nested inside the scanned repository is scanned too', { skip: !git }, () => {
  const dir = project({
    'repo/index.html': '<h1>x</h1>',
    'repo/backend/package.json': JSON.stringify({ dependencies: { stripe: '1.0.0' } }),
    'repo/backend/db/schema.sql': 'create table users (email text, phone text);',
    'repo/backend/.env': 'SECRET=THIS_MUST_NOT_APPEAR\n',
  });
  const repo = join(dir, 'repo');
  const inner = join(repo, 'backend');
  const gitIn = (where, ...args) => execFileSync('git', ['-C', where, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { stdio: 'pipe' });
  execFileSync('git', ['init', '-q', repo]);
  execFileSync('git', ['init', '-q', inner]);
  gitIn(inner, 'add', 'package.json', 'db/schema.sql');
  gitIn(inner, 'commit', '-q', '-m', 'inner');
  // Untracked nested repository: git lists it as one folder entry.
  let result = scan(repo);
  assert.ok(ids(result).includes('stripe'), 'untracked nested repository');
  assert.deepEqual(columns(result), ['users.email', 'users.phone']);
  // Committed as a link to that repository (what a submodule is): git lists the folder name alone.
  gitIn(repo, 'add', 'index.html', 'backend');
  gitIn(repo, 'commit', '-q', '-m', 'outer');
  assert.match(execFileSync('git', ['-C', repo, 'ls-files', '-s', 'backend'], { encoding: 'utf8' }), /^160000 /);
  result = scan(repo);
  assert.ok(ids(result).includes('stripe'), 'nested repository committed as a link');
  assert.deepEqual(columns(result), ['users.email', 'users.phone']);
  assert.ok(result.personal_data_fields.every((f) => f.file === 'backend/db/schema.sql'));
  assert.equal(result.stats.env_files_not_read, 1);
  assert.ok(!JSON.stringify(result).includes('THIS_MUST_NOT_APPEAR'));
});

test('Prisma: one-line closings, unclosed blocks, type and view blocks, and line numbers', () => {
  const schema = [
    'model Customer { id Int @id',      // 1
    '  phone String }',                  // 2
    'model Lead {',                      // 3
    '',                                  // 4
    '  email String',                    // 5
    '',                                  // 6
    'type Address {',                    // 7
    '  street String',                   // 8
    '}',                                 // 9
    'view UserInfo {',                   // 10
    '  fullName String',                 // 11
    '}',                                 // 12
  ];
  for (const eol of ['\n', '\r\n']) {
    const result = scan(project({ 'schema.prisma': schema.join(eol) }));
    const at = Object.fromEntries(result.personal_data_fields.map((f) => [`${f.table}.${f.column}`, f.line]));
    assert.deepEqual(at, { 'Address.street': 8, 'Customer.phone': 2, 'Lead.email': 5, 'UserInfo.fullName': 11 }, JSON.stringify(eol));
  }
});

test('the earlier scan given for comparison must be a scan result too', () => {
  assert.throws(() => buildReport({ findings: shop, countries: ['EG'], previous: { business: 'Shop' } }), /previous findings are not a DPOKit scan result/);
  assert.throws(() => buildReport({ findings: { tool: 'dpokit-scanner', third_parties: [] }, countries: ['EG'] }), /not a DPOKit scan result/);
  assert.throws(() => buildReport({ findings: { ...shop, third_parties: [null] }, countries: ['EG'] }), /not a DPOKit scan result/);
});

test('profile: keys the tool does not read and wrong country lists are warned about', () => {
  const { profile, warnings } = checkProfile({ buisness: 'Shop', countries_served: ['EG', null, { x: 1 }, 'SA'] });
  assert.deepEqual(profile.countries_served, ['EG', 'SA']);
  assert.ok(warnings.some((w) => /profile\.buisness: not a key this tool reads/.test(w)));
  assert.ok(warnings.some((w) => /profile\.countries_served/.test(w)));
  assert.ok(checkProfile({ countries_served: { EG: true } }).warnings.some((w) => /profile\.countries_served/.test(w)));
  assert.deepEqual(checkProfile({ business: 'Shop', countries_served: 'EG', observations: 'One note.' }).warnings, []);
});

test('command line: an option cannot swallow the next option, be repeated, or name nothing', () => {
  assert.throws(() => parseArgs(['--countries', '--lang', 'en'], ['countries', 'lang']), /--countries needs a value/);
  assert.throws(() => parseArgs(['--countries', 'EG', '--countries', 'SA'], ['countries']), /--countries was given twice/);
  assert.deepEqual(parseArgs(['--out=--odd', 'folder'], ['out']), { opts: { out: '--odd' }, rest: ['folder'] });
  const dir = project({ 'p/index.html': '<h1>x</h1>' });
  const findings = join(dir, 'f.json');
  assert.equal(run(SCAN, [join(dir, 'p'), '--out', findings]).status, 0);
  const none = run(REPORT, ['--findings', findings, '--countries', ',']);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /--countries names no country/);
  const twice = run(REPORT, ['--findings', findings, '--countries', 'XX,xx,Xx', '--lang', 'en']);
  assert.match(twice.stderr, /for: XX\. /);
  assert.equal(twice.stdout.match(/Not a country this tool knows/g).length, 1);
});

// ---------- third round ----------

test('Python dependency lists: options, comments, other tools\' tables, and nothing from comments', () => {
  const names = (file, text) => [...pythonDependencies(file, text)].sort();
  assert.deepEqual(names('requirements.txt', 'stripe \\\n    --hash=sha256:abc\nmixpanel --hash=sha256:abc\nsendgrid (>=5.0)\r\ntwilio\r\n'), ['mixpanel', 'sendgrid', 'stripe', 'twilio']);
  assert.deepEqual(names('Pipfile', '[packages] # main\nstripe = "*"\n[packages.sendgrid]\nversion = "*"\n'), ['sendgrid', 'stripe']);
  assert.deepEqual(names('pyproject.toml', [
    '[project]', 'dependencies = [', '  "uvicorn[standard]",  # web [server]', '  "stripe",', '  # "openai" was removed in 2024', ']  # not "twilio"',
    '[dependency-groups]', 'dev = [{include-group = "mixpanel"}, "sentry-sdk ; python_version > \'3.8\'"]',
    '[tool.uv]', 'dev-dependencies = [', '  "sendgrid",', ']',
    '[tool.hatch.envs.default]', 'dependencies = ["boto3"]',
    '[tool.poetry.dependencies.anthropic]', 'version = "^0.30"',
  ].join('\n')), ['anthropic', 'boto3', 'sendgrid', 'sentry-sdk', 'stripe', 'uvicorn']);
  const docs = scan(project({ 'docs/guides/requirements/notes.txt': 'sendgrid\n', 'backend/requirements/base.txt': 'stripe\n' }));
  assert.deepEqual(ids(docs), ['stripe']);
});

test('technical names stay out on forms and people tables; ambiguous ones follow the table', () => {
  for (const name of ['headphone_model', 'age_rating', 'minor_version', 'microphone_gain', 'health_check_url', 'retina_logo', 'retina_display', 'healthcheck_url']) {
    for (const context of ['form', 'users', 'orders', 'products']) assert.equal(classify(name, context), null, `${context}.${name}`);
  }
  assert.equal(classify('retina_image_url', 'patients').kind, 'biometric');
  assert.equal(classify('health_check_date', 'users').kind, 'health');
  assert.equal(classify('retina_image_url', 'products'), null);
  assert.equal(classify('is_minor', 'users').kind, 'children');
  assert.equal(classify('age', 'users').kind, 'date_of_birth');
});

test('an id in running text or on a wrapper is not a field; one after a type parameter still is', () => {
  const fieldsOf = (file, markup) => scan(project({ [file]: markup })).forms[0]?.fields.map((f) => f.name) ?? [];
  assert.deepEqual(fieldsOf('a.html', '<form><input name="q"> the text says id="phone" in a sentence</form>'), []);
  assert.deepEqual(fieldsOf('a.tsx', '<div onChange={(e: React.ChangeEvent<HTMLInputElement>) => f(e)} id="email"><input name="q"/></div>'), []);
  assert.deepEqual(fieldsOf('a.tsx', '<form><Select onValueChange={(v: Option<string>) => f(v)} id="gender" /><input disabled={count<max} id="email" /></form>'), ['gender', 'email']);
});

test('a nested repository with a dot in its name is scanned, and its own ignore rules are kept', { skip: !git }, () => {
  const dir = project({
    'repo/index.html': '<h1>x</h1>',
    'repo/libs/pay.v2/pay.js': 'load("https://www.paypal.com/sdk/js");\n',
    'repo/libs/pay.v2/.gitignore': 'generated/\n',
    'repo/libs/pay.v2/generated/out.js': 'fetch("https://api.sendgrid.com/v3/mail/send");\n',
    'repo/LICENSE': 'MIT',
  });
  const repo = join(dir, 'repo');
  const inner = join(repo, 'libs', 'pay.v2');
  const gitIn = (where, ...args) => execFileSync('git', ['-C', where, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { stdio: 'pipe' });
  execFileSync('git', ['init', '-q', repo]);
  execFileSync('git', ['init', '-q', inner]);
  gitIn(inner, 'add', '.');
  gitIn(inner, 'commit', '-q', '-m', 'inner');
  gitIn(repo, 'add', 'index.html', 'LICENSE', 'libs/pay.v2');
  gitIn(repo, 'commit', '-q', '-m', 'outer');
  const result = scan(repo);
  assert.deepEqual(ids(result), ['paypal']);
  assert.equal(result.stats.files_scanned, 2);
});

test('odd files do not make the scan crawl', () => {
  const big = 300000;
  const shapes = {
    'requirements.txt': `stripe${' '.repeat(big)}x\n`,
    'pyproject.toml': `[project]\n${'['.repeat(big)}\n`,
    'a.js': `${'s3-'.repeat(big / 3)}\n`,
    'types.ts': `export type Db = { users: { Row: { email: string } } }\n${'a1'.repeat(big / 2)}\n`,
    'a.sql': '/* '.repeat(big / 3),
    'b.sql': 'create table a(\n'.repeat(big / 15),
    'a.html': `<input name="q">${'<a id="x">'.repeat(big / 10)}`,
  };
  for (const [name, content] of Object.entries(shapes)) {
    const dir = project({ [name]: content });
    const start = Date.now();
    scan(dir);
    assert.ok(Date.now() - start < 5000, `${name} took ${Date.now() - start} ms`);
  }
  // The ordinary cases behind those shapes still work.
  const result = scan(project({
    'a.sql': '/* note */ create table users (email text, /* c */ phone text);\ncreate table broken (\n  full_name text;\ncreate table orders (address text);',
    'types.ts': 'export type Db = { users: { Row: { email: string; phone: string | null } } }',
    'a.js': 'const u = "https://s3.eu-west-1.amazonaws.com/bucket";',
  }));
  assert.deepEqual(columns(result), ['broken.full_name', 'orders.address', 'users.email', 'users.phone']);
  assert.ok(ids(result).includes('aws'));
});

test('"and N more" counts what was found, also for findings from an older version', () => {
  const files = {};
  for (let i = 1; i <= 8; i += 1) files[`load${i}.js`] = 'const s = document.createElement("script");\ndocument.head.appendChild(s);\n';
  const result = scan(project(files));
  const item = result.needs_review.find((n) => n.code === 'runtime_loaded_scripts');
  assert.equal(item.evidence.length, 5);
  assert.equal(item.evidence_total, 8);
  assert.match(buildReport({ findings: result, countries: ['EG'], lang: 'en' }), /Scripts are injected[^\n]*\(and 5 more\)/);
  const old = structuredClone(result);
  old.needs_review.forEach((n) => delete n.evidence_total);
  assert.match(buildReport({ findings: old, countries: ['EG'], lang: 'en' }), /Scripts are injected[^\n]*\(and more\)/);
});

test('a number is not a list of countries', () => {
  const { profile, warnings } = checkProfile({ countries_served: 7 });
  assert.deepEqual(profile.countries_served, []);
  assert.ok(warnings.some((w) => /countries_served/.test(w)));
});

// ---------- repository ----------

test('the coverage tables in both READMEs match the law packs', () => {
  assert.deepEqual(staleCoverage(), [], 'run: npm run coverage:write');
});

// Every file of a folder with a hash of its content and its modification time.
const snapshot = (dir) => {
  const out = {};
  for (const name of readdirSync(dir, { recursive: true }).map(String).sort()) {
    const info = statSync(join(dir, name));
    if (!info.isFile()) continue;
    out[name.replaceAll('\\', '/')] = `${createHash('sha256').update(readFileSync(join(dir, name))).digest('hex')} ${info.mtimeMs}`;
  }
  return out;
};

test('a scan and a report leave the project exactly as it was, apart from the file asked for', () => {
  const dir = project({});
  cpSync(join(HERE, 'fixtures', 'shop'), dir, { recursive: true });
  writeFileSync(join(dir, '.env'), 'STRIPE_SECRET_KEY=THIS_MUST_NOT_APPEAR\n');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const before = snapshot(dir);
  assert.ok(Object.keys(before).length > 8 && before['.env'] && Object.keys(before).some((name) => name.startsWith('.git/')));

  // Written outside the project: nothing in the project changes at all.
  const outside = join(project({}), 'findings.json');
  assert.equal(run(SCAN, [dir, '--out', outside]).status, 0);
  assert.deepEqual(snapshot(dir), before);
  assert.doesNotMatch(readFileSync(outside, 'utf8'), /THIS_MUST_NOT_APPEAR/);

  // Written inside the project, as the README shows: only the named files are new.
  const findings = join(dir, '.dpokit', 'findings.json');
  const report = join(dir, '.dpokit', 'report.ar.md');
  assert.equal(run(SCAN, [dir, '--out', findings]).status, 0);
  assert.equal(run(REPORT, ['--findings', findings, '--countries', 'EG,SA', '--lang', 'ar', '--out', report]).status, 0);
  const after = snapshot(dir);
  assert.ok(after['.dpokit/findings.json'] && after['.dpokit/report.ar.md']);
  delete after['.dpokit/findings.json'];
  delete after['.dpokit/report.ar.md'];
  assert.deepEqual(after, before);
  assert.doesNotMatch(readFileSync(report, 'utf8'), /THIS_MUST_NOT_APPEAR/);
});
