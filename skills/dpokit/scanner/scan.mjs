#!/usr/bin/env node
// DPOKit scanner: a deterministic, read-only inventory of where a project handles personal data.
// No AI, no network, no secrets read. It reports what it sees and what it cannot see.
//
// Usage: node scanner/scan.mjs <project-folder> [--out findings.json]
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { resolve, basename, dirname, join, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles } from './lib/walk.mjs';
import {
  newAccumulator, detectThirdParties, detectPackageJson, detectEnvTemplate, detectSql, detectPrisma,
  detectLaravel, detectDjango, detectGeneratedTypes, detectForms, detectHosting, detectMisc,
} from './lib/detectors.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(HERE, '..', 'dpokit.config.json'), 'utf8'));

const TRACKING = new Set(['analytics', 'advertising', 'session_recording', 'tag_manager']);
const isTestFile = (rel) => /(^|\/)(__tests__|__mocks__|tests?|e2e|spec|fixtures|cypress)\//.test(rel) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);

export function scan(rootInput) {
  const root = resolve(rootInput);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`Not a folder: ${root}`);

  const stats = { files_scanned: 0, files_too_large: 0, unreadable_dirs: 0, env_files_not_read: [], file_list: '' };
  const acc = newAccumulator();

  for (const file of listFiles(root, stats)) {
    let text;
    try {
      text = readFileSync(file.path, 'utf8');
    } catch {
      continue;
    }
    if (text.includes('\u0000')) continue;
    stats.files_scanned += 1;
    if (file.ext) acc.languages.set(file.ext, (acc.languages.get(file.ext) ?? 0) + 1);
    const lines = text.split('\n');

    if (file.env === 'example') {
      detectEnvTemplate(file, lines, acc);
      continue;
    }
    if (file.name === 'package.json') {
      detectPackageJson(file, text, acc);
      continue;
    }
    detectHosting(file, text, acc);
    if (file.ext === '.sql') {
      detectSql(file, text, acc);
      continue;
    }
    if (file.ext === '.prisma') {
      detectPrisma(file, text, acc);
      continue;
    }
    if (file.ext === '.php') detectLaravel(file, text, acc);
    if (file.ext === '.py') detectDjango(file, text, acc);
    if (file.ext === '.ts') detectGeneratedTypes(file, text, acc);
    // Data files and tests mention services without the product using them.
    if (file.ext !== '.json' && !isTestFile(file.rel)) detectThirdParties(file, lines, acc);
    detectForms(file, text, acc);
    detectMisc(file, text, lines, acc);
  }

  for (const t of acc.third.values()) {
    // Only named in a Content-Security-Policy allow-list: permitted to load, not proof it is loaded.
    if (t.evidence_count === t.csp_only_count) t.weak_evidence = 'Only appears in a Content-Security-Policy allow-list.';
    delete t.csp_only_count;
  }
  const third = [...acc.third.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const fields = [...acc.fields.values()].sort((a, b) => a.table.localeCompare(b.table) || a.column.localeCompare(b.column));
  const sortedSet = (set, cap = 15) => [...set].sort().slice(0, cap);

  const needs_review = [];
  const flag = (code, en, ar, evidence) => needs_review.push({ code, message_en: en, message_ar: ar, ...(evidence ? { evidence } : {}) });

  if (acc.dynamicScripts.length) {
    flag(
      'runtime_loaded_scripts',
      'Scripts are injected at run time. Trackers may be configured outside the code (a database, an admin panel, a tag manager), so this list of third parties can be incomplete. Check the running site.',
      'يوجد تحميل سكربتات وقت التشغيل. أدوات التتبع قد تكون مضبوطة خارج الكود (قاعدة بيانات أو لوحة تحكم أو مدير وسوم)، فقائمة الجهات الخارجية قد تكون ناقصة. راجع الموقع وهو يعمل.',
      acc.dynamicScripts.slice(0, 5),
    );
  }
  if (acc.third.has('google-tag-manager')) {
    flag(
      'tag_manager_contents_unknown',
      'Google Tag Manager is present. The tags inside the container are not visible in code.',
      'يوجد Google Tag Manager. الوسوم الموجودة داخله لا تظهر في الكود.',
    );
  }
  if (stats.env_files_not_read.length) {
    flag(
      'env_files_not_read',
      'Environment files were found and deliberately not read. Services configured only there are not listed.',
      'توجد ملفات إعدادات بيئة ولم تُقرأ عمداً. الخدمات المضبوطة فيها فقط غير مدرجة.',
      stats.env_files_not_read.slice(0, 5).map((file) => ({ file })),
    );
  }
  if (!acc.schemaFiles.size) {
    flag(
      'no_database_schema_found',
      'No database schema files were found (SQL, Prisma, Laravel, Django, generated types). Stored personal data could not be inventoried from code.',
      'لم يُعثر على ملفات بنية قاعدة البيانات. لم يمكن حصر البيانات الشخصية المخزّنة من الكود.',
    );
  }
  if (!acc.hosting.some((h) => h.region)) {
    flag(
      'data_location_unknown',
      'The country or region where data is hosted is not visible in code. It decides whether cross-border transfer rules apply.',
      'الدولة أو المنطقة التي تُستضاف فيها البيانات لا تظهر في الكود، وهي التي تحدد انطباق قواعد نقل البيانات خارج الدولة.',
    );
  }
  if (third.some((t) => TRACKING.has(t.category)) && !acc.consent.length) {
    flag(
      'no_consent_mechanism_seen',
      'Tracking or analytics services were found, and no cookie or consent mechanism was seen in code.',
      'وُجدت خدمات تتبع أو تحليلات ولم تظهر في الكود آلية موافقة على ملفات الارتباط.',
    );
  }
  if (!acc.policyPages.size) {
    flag(
      'no_privacy_page_seen',
      'No privacy policy page or route was seen in code.',
      'لم تظهر في الكود صفحة أو مسار لسياسة الخصوصية.',
    );
  }
  if (acc.managedAuth.length) {
    flag(
      'managed_auth_user_store',
      'Sign-up or sign-in goes through a managed auth service. It keeps its own user table (emails, phone numbers, password hashes) that does not appear in this project\'s schema files.',
      'التسجيل أو الدخول يتم عبر خدمة هوية مُدارة. هذه الخدمة تحتفظ بجدول مستخدمين خاص بها (بريد، هاتف، كلمات مرور مشفّرة) لا يظهر في ملفات بنية قاعدة بيانات المشروع.',
      acc.managedAuth.slice(0, 5),
    );
  }
  if (fields.some((f) => f.possibly_sensitive)) {
    flag(
      'possibly_sensitive_data',
      'Some fields look like data that many laws treat as sensitive. Confirm against the applicable law.',
      'بعض الحقول تبدو من البيانات التي تعدّها قوانين كثيرة حساسة. يُراجع ذلك وفق القانون المنطبق.',
    );
  }

  return {
    tool: `${config.slug}-scanner`,
    version: config.version,
    scanned_at: new Date().toISOString(),
    project: basename(root),
    stats: {
      file_list: stats.file_list,
      files_scanned: stats.files_scanned,
      files_too_large: stats.files_too_large,
      env_files_not_read: stats.env_files_not_read.length,
    },
    stack: {
      frameworks: [...acc.frameworks].sort(),
      file_types: Object.fromEntries([...acc.languages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)),
    },
    third_parties: third,
    personal_data_fields: fields,
    schema_files: acc.schemaFiles.size,
    forms: acc.forms.sort((a, b) => a.file.localeCompare(b.file)),
    storage_buckets: [...acc.buckets.values()].map((b) => ({ bucket: b.bucket, files: sortedSet(b.files, 5) })),
    hosting: dedupeHosting(acc.hosting),
    consent_mechanism: { seen: acc.consent.length > 0, evidence: acc.consent.slice(0, 10) },
    policy_pages: sortedSet(acc.policyPages),
    browser_storage: {
      local_storage_files: sortedSet(acc.browserStorage.localStorage),
      session_storage_files: sortedSet(acc.browserStorage.sessionStorage),
      cookie_files: sortedSet(acc.browserStorage.cookie),
    },
    needs_review,
    limits: [
      'Static scan of code and config only. It does not see the live database, the running site, or settings stored outside the repository.',
      'Field detection works on column and field names. Personal data in oddly named columns is missed, and a matching name is not proof of personal data.',
      'Schema detection covers SQL, Prisma, Laravel migrations, Django models and Supabase-style generated types.',
      'A listed third party means its code or configuration is present, not that it is active in production.',
      'Organisational duties (appointing a DPO, registration, breach procedures, contracts with processors) are not visible in code.',
    ],
  };
}

function dedupeHosting(list) {
  const byPlatform = new Map();
  for (const h of list) {
    const entry = byPlatform.get(h.platform) ?? { platform: h.platform, files: [], region: null };
    if (entry.files.length < 5) entry.files.push(h.file);
    entry.region ??= h.region;
    if (h.mentions) entry.mentions = [...new Set([...(entry.mentions ?? []), ...h.mentions])].sort();
    byPlatform.set(h.platform, entry);
  }
  return [...byPlatform.values()];
}

function main() {
  const args = process.argv.slice(2);
  const outAt = args.indexOf('--out');
  const out = outAt >= 0 ? args[outAt + 1] : null;
  const target = args.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1));
  if (!target || args.includes('--help')) {
    console.error('Usage: node scanner/scan.mjs <project-folder> [--out findings.json]');
    process.exit(target ? 0 : 2);
  }
  const result = scan(target);
  const json = JSON.stringify(result, null, 2);
  if (!out) {
    process.stdout.write(`${json}\n`);
    return;
  }
  const outPath = resolve(out);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${json}\n`);
  const inside = relative(resolve(target), outPath);
  const where = inside && !inside.startsWith('..') && !isAbsolute(inside) ? 'inside the scanned project' : 'outside the scanned project';
  console.error(
    `${config.name}: ${result.stats.files_scanned} files scanned, ${result.third_parties.length} third parties, ` +
      `${result.personal_data_fields.length} personal-data fields, ${result.forms.length} forms. Written to ${outPath} (${where}).`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
