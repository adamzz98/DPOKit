import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProfile } from '../skills/dpokit/report/build-report.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = join(HERE, '..', 'skills', 'dpokit');

// An installed skill is this one folder, copied somewhere else. It must work without the rest of the repository.
test('the skill folder works on its own, away from the repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpokit-skill-'));
  try {
    const skill = join(dir, 'dpokit');
    cpSync(SKILL, skill, { recursive: true });
    const project = join(dir, 'project');
    cpSync(join(HERE, 'fixtures', 'shop'), project, { recursive: true });
    const findings = join(dir, 'out', 'findings.json');
    const report = join(dir, 'out', 'report.ar.md');

    execFileSync(process.execPath, [join(skill, 'scanner', 'scan.mjs'), project, '--out', findings], { stdio: 'pipe' });
    assert.ok(JSON.parse(readFileSync(findings, 'utf8')).third_parties.length > 0);

    execFileSync(process.execPath, [join(skill, 'report', 'build-report.mjs'), '--findings', findings, '--countries', 'EG,SA', '--lang', 'ar', '--out', report], { stdio: 'pipe' });
    const md = readFileSync(report, 'utf8');
    assert.match(md, /ما يطلبه القانون: مصر/);
    assert.match(md, /ما يطلبه القانون: السعودية/);
    assert.ok(!existsSync(join(project, '.dpokit')), 'the scan must not write into the project');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every path the skill instructions name exists in the skill folder', () => {
  const text = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const named = [...text.matchAll(/<skill-dir>\/([\w./-]+)/g)].map((m) => m[1].replace(/\/$/, ''));
  assert.ok(named.length > 0);
  for (const rel of new Set(named)) assert.ok(existsSync(join(SKILL, rel)), `SKILL.md names ${rel}, which is missing`);
});

test('the profile the skill instructions show is one the report accepts without a warning', () => {
  const text = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1].trim());
  const profile = JSON.parse(blocks.find((b) => b.startsWith('{')));
  const observations = JSON.parse(`{${blocks.find((b) => b.startsWith('"observations"'))}}`).observations;
  const answer = /`"(\w+)": "([^"]+)"`/.exec(text);
  const { warnings } = checkProfile({ ...profile, observations, answers: { [answer[1]]: answer[2] } });
  assert.deepEqual(warnings, []);
});

test('the skill holds no network code', () => {
  const files = readdirSync(SKILL, { recursive: true }).filter((name) => String(name).endsWith('.mjs'));
  assert.ok(files.length >= 6);
  for (const name of files) {
    const text = readFileSync(join(SKILL, String(name)), 'utf8');
    assert.doesNotMatch(text, /node:(http2?|https|net|tls|dgram|dns)\b|\bfetch\s*\(|XMLHttpRequest|WebSocket/, `${name} has network code`);
  }
});
