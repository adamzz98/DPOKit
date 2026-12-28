import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from '../skills/dpokit/scanner/scan.mjs';
import { classify } from '../skills/dpokit/scanner/lib/pii.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SECRET = 'FAKE_SECRET_THE_SCANNER_MUST_NOT_READ';
let project;
let result;

function snapshot(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...snapshot(path));
    else out.push(`${path}|${statSync(path).size}|${statSync(path).mtimeMs}|${readFileSync(path, 'utf8').length}`);
  }
  return out.sort();
}

before(() => {
  project = mkdtempSync(join(tmpdir(), 'dpokit-fixture-'));
  cpSync(join(HERE, 'fixtures', 'shop'), project, { recursive: true });
  // Created at run time: a real-looking .env and a dependency folder, both of which must be ignored.
  writeFileSync(join(project, '.env'), `STRIPE_SECRET_KEY=${SECRET}\nTWILIO_AUTH_TOKEN=${SECRET}\n`);
  mkdirSync(join(project, 'node_modules', 'some-lib'), { recursive: true });
  writeFileSync(join(project, 'node_modules', 'some-lib', 'index.js'), "ttq.load('x'); // analytics.tiktok.com\n");
  result = scan(project);
});

after(() => rmSync(project, { recursive: true, force: true }));

const ids = () => result.third_parties.map((t) => t.id);
const field = (table, column) => result.personal_data_fields.find((f) => f.table === table && f.column === column);

test('finds third parties from code, dependencies and env templates', () => {
  for (const id of ['google-analytics', 'meta-pixel', 'stripe', 'supabase', 'sendgrid', 'openai']) {
    assert.ok(ids().includes(id), `expected ${id}`);
  }
  const sendgrid = result.third_parties.find((t) => t.id === 'sendgrid');
  assert.equal(sendgrid.evidence[0].via, 'env_key');
});

test('ignores dependency folders', () => {
  assert.ok(!ids().includes('tiktok-pixel'));
});

test('never reads real .env files', () => {
  assert.ok(!JSON.stringify(result).includes(SECRET));
  assert.equal(result.stats.env_files_not_read, 1);
  assert.ok(!ids().includes('twilio'), 'twilio appears only in the real .env');
  assert.ok(result.needs_review.some((n) => n.code === 'env_files_not_read'));
});

test('inventories personal-data columns from SQL', () => {
  assert.equal(field('users', 'email').kind, 'email');
  assert.equal(field('users', 'full_name').kind, 'name');
  assert.equal(field('users', 'phone').kind, 'phone');
  assert.equal(field('users', 'password_hash').kind, 'credentials');
  assert.equal(field('users', 'date_of_birth').kind, 'date_of_birth');
  assert.equal(field('users', 'religion').possibly_sensitive, true);
  assert.equal(field('users', 'national_id').kind, 'government_id', 'column added by ALTER TABLE');
  assert.equal(field('users', 'email').line, 5);
});

test('does not treat non-personal columns or constraints as personal data', () => {
  assert.equal(field('products', 'name'), undefined);
  assert.equal(field('products', 'price'), undefined);
  assert.ok(!result.personal_data_fields.some((f) => /constraint|check/i.test(f.column)));
});

test('inventories Prisma models and flags possibly sensitive fields', () => {
  assert.equal(field('Patient', 'bloodType').kind, 'health');
  assert.equal(field('Patient', 'guardianName').kind, 'children');
  assert.equal(field('Patient', 'roomNumber'), undefined);
  assert.ok(result.needs_review.some((n) => n.code === 'possibly_sensitive_data'));
});

test('finds form fields that collect personal data', () => {
  const form = result.forms.find((f) => f.file === 'src/ContactForm.tsx');
  assert.ok(form, 'ContactForm.tsx should be listed');
  const kinds = Object.fromEntries(form.fields.map((f) => [f.name, f.kind]));
  assert.equal(kinds.email, 'email');
  assert.equal(kinds.phone, 'phone');
  assert.equal(kinds.name, 'name');
  assert.equal(kinds.nationalId, 'government_id');
  assert.equal(kinds.message, 'free_text');
  assert.ok(!result.forms.some((f) => f.file === 'src/index.html'), 'a meta tag is not a form field');
});

test('reports hosting region when config states it', () => {
  const fly = result.hosting.find((h) => h.platform === 'Fly.io');
  assert.equal(fly.region, 'fra');
  assert.ok(!result.needs_review.some((n) => n.code === 'data_location_unknown'));
});

test('flags what code alone cannot settle', () => {
  const codes = result.needs_review.map((n) => n.code);
  assert.ok(codes.includes('runtime_loaded_scripts'));
  assert.ok(codes.includes('no_consent_mechanism_seen'));
  assert.ok(codes.includes('no_privacy_page_seen'));
  assert.deepEqual(result.browser_storage.local_storage_files, ['src/loader.js']);
});

test('does not change the scanned project', () => {
  const beforeScan = snapshot(project);
  scan(project);
  assert.deepEqual(snapshot(project), beforeScan);
});

test('classify handles naming styles and context', () => {
  assert.equal(classify('emailAddress').kind, 'email');
  assert.equal(classify('mobile_number').kind, 'phone');
  assert.equal(classify('IBAN').kind, 'financial');
  assert.equal(classify('name', 'projects'), null);
  assert.equal(classify('name', 'leads').kind, 'name');
  assert.equal(classify('city', 'customers').kind, 'address');
  assert.equal(classify('page'), null);
  assert.equal(classify('zip_code').kind, 'address');
  assert.equal(classify('trace_id'), null);
  assert.equal(classify('border_color', 'themes'), null);
});

test('classify ignores flags, counters and non-personal contexts', () => {
  assert.equal(classify('email_enabled', 'notification_preferences'), null);
  assert.equal(classify('whatsapp_sent_at', 'leads'), null);
  assert.equal(classify('uploaded_photo_count', 'import_runs'), null);
  assert.equal(classify('source-map-mobile-panel', 'form'), null);
  assert.equal(classify('mobile', 'form').kind, 'phone');
  assert.equal(classify('address', 'properties').confidence, 'low');
  assert.equal(classify('address', 'customers').confidence, 'high');
  assert.equal(classify('blood_type', 'patients').kind, 'health');
  assert.equal(classify('photo_urls', 'property_progress_photos'), null);
});

test('a single HTML page: finds the form, the pixel, the tag manager and the form service', () => {
  const landing = scan(join(HERE, 'fixtures', 'landing'));
  const found = landing.third_parties.map((t) => t.id);
  for (const id of ['meta-pixel', 'google-tag-manager', 'formspree']) assert.ok(found.includes(id), `expected ${id}`);
  assert.equal(landing.forms.length, 1);
  assert.deepEqual(landing.forms[0].fields.map((f) => f.kind).sort(), ['email', 'name', 'phone']);
  assert.equal(landing.consent_mechanism.seen, false);
  assert.ok(landing.needs_review.some((n) => /consent/.test(n.code)), 'tracking without a consent mechanism is raised for review');
});
