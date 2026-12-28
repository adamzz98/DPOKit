#!/usr/bin/env node
// Builds the sample reports in docs/sample/ from the test fixture, so a reader can
// see what the tool produces without running it.
//   node scripts/update-sample.mjs          write the samples
//   node scripts/update-sample.mjs --check  fail if the samples are out of date
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from '../skills/dpokit/scanner/scan.mjs';
import { buildReport } from '../skills/dpokit/report/build-report.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'docs', 'sample');
const COUNTRIES = ['EG', 'SA'];

// A made-up business. The fixture is not a real project.
const PROFILE = {
  business: 'Online shop with a small clinic-booking feature (made-up project used for testing)',
  sector: 'E-commerce',
  audience: 'Consumers',
  countries_served: ['Egypt', 'Saudi Arabia'],
};

export function sampleReports() {
  const findings = scan(join(ROOT, 'tests', 'fixtures', 'shop'));
  // A fixed date keeps the samples identical from one run to the next.
  findings.scanned_at = '2026-01-01T00:00:00.000Z';
  return ['en', 'ar'].map((lang) => ({
    path: join(DIR, `report.${lang}.md`),
    text: buildReport({ findings, countries: COUNTRIES, lang, profile: PROFILE }),
  }));
}

export function staleSamples() {
  return sampleReports().filter(({ path, text }) => !existsSync(path) || readFileSync(path, 'utf8') !== text).map(({ path }) => path);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const stale = staleSamples();
    for (const path of stale) console.error(`${path}: sample report is out of date. Run: npm run sample:write`);
    if (stale.length) process.exit(1);
  } else {
    mkdirSync(DIR, { recursive: true });
    for (const { path, text } of sampleReports()) { writeFileSync(path, text); console.log(`${path}: written.`); }
  }
}
