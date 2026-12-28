#!/usr/bin/env node
// DPOKit scanner: a deterministic, read-only inventory of where a project handles personal data.
// No AI, no network, no secrets read. It reports what it sees and what it cannot see.
//
// Usage: node <skill-dir>/scanner/scan.mjs <project-folder> [--out findings.json]
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { resolve, basename, dirname, join, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles } from './lib/walk.mjs';
import { parseArgs, isMain, realPath } from './lib/cli.mjs';
import {
  newAccumulator, detectThirdParties, detectPackageJson, detectEnvTemplate, detectSql, detectPrisma,
  detectLaravel, detectDjango, detectGeneratedTypes, detectForms, detectHosting, detectMisc,
  manifestKind, detectOtherManifest,
} from './lib/detectors.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(HERE, '..', 'dpokit.config.json'), 'utf8'));

const TRACKING = new Set(['analytics', 'advertising', 'session_recording', 'tag_manager']);

/**
 * Folders that hold this tool itself: the skill folder and, when the skill sits inside a copy
 * of the DPOKit repository, that repository. A copy placed inside the scanned project is not
 * part of the project, so it is left out.
 */
function ownFolders() {
  const skill = resolve(HERE, '..');
  const repo = resolve(skill, '..', '..');
  const own = [skill];
  try {
    const plugin = JSON.parse(readFileSync(join(repo, '.claude-plugin', 'plugin.json'), 'utf8'));
    if (plugin.name === config.slug && resolve(repo, 'skills', config.slug) === skill) own.push(repo);
  } catch {
    /* the skill is installed on its own */
  }
  return own;
}
const isTestFile = (rel) => /(^|\/)(__tests__|__mocks__|tests?|e2e|spec|fixtures|cypress)\//.test(rel) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);

export function scan(rootInput) {
  const root = resolve(rootInput);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`Not a folder: ${root}`);

  const stats = { files_scanned: 0, files_too_large: 0, unreadable_dirs: 0, env_files_not_read: [], skipped_files: [], file_list: '' };
  const acc = newAccumulator();
  // A copy of the tool that sits inside the scanned folder is left out. Nothing is left out when the
  // scanned folder is the tool itself or a part of it. Paths are compared as the disk spells them,
  // so a different letter case or a link in a typed path makes no difference.
  const fold = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);
  const rootReal = realPath(root);
  const inside = (parent, child) => {
    const rel = relative(parent, child);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  };
  const ownDirs = ownFolders().map(realPath);
  const own = ownDirs.some((dir) => inside(dir, rootReal))
    ? []
    : ownDirs.filter((dir) => inside(rootReal, dir)).map((dir) => fold(relative(rootReal, dir).split(sep).join('/')));
  const isOwn = (rel) => own.some((dir) => rel === dir || rel.startsWith(`${dir}/`));

  for (const file of listFiles(root, stats)) {
    if (own.length && isOwn(fold(file.rel))) continue;
    let text;
    try {
      text = readFileSync(file.path, 'utf8');
    } catch {
      continue;
    }
    // Not UTF-8 text (UTF-16 exports, binary files with a text extension): say so instead of guessing.
    if (text.includes('\u0000')) {
      stats.skipped_files.push({ file: file.rel, why: 'not_utf8_text' });
      continue;
    }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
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
    const manifest = manifestKind(file);
    if (manifest) {
      detectOtherManifest(file, text, manifest, acc);
      if (manifest !== 'python' || file.ext !== '.toml') continue;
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
    const csp = t.csp_only_count ?? 0;
    const env = t.env_only_count ?? 0;
    if (t.evidence_count === csp) {
      t.weak_evidence = 'Only appears in a Content-Security-Policy allow-list.';
      t.weak_reason = 'csp_allowlist';
    } else if (t.evidence_count === env) {
      // A variable name in a template shows the project is prepared for the service, not that it calls it.
      t.weak_evidence = 'Only a variable name in an environment template.';
      t.weak_reason = 'env_template';
    } else if (t.evidence_count === csp + env) {
      t.weak_evidence = 'Only an allow-list entry and a variable name in an environment template.';
      t.weak_reason = 'allowlist_and_env_template';
    }
    delete t.csp_only_count;
    delete t.env_only_count;
  }
  const third = [...acc.third.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const fields = [...acc.fields.values()].sort((a, b) => a.table.localeCompare(b.table) || a.column.localeCompare(b.column));
  const sortedSet = (set, cap = 15) => [...set].sort().slice(0, cap);

  const needs_review = [];
  const flag = (code, en, ar, evidence, total) =>
    needs_review.push({ code, message_en: en, message_ar: ar, ...(evidence ? { evidence } : {}), ...(total ? { evidence_total: total } : {}) });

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
      stats.env_files_not_read.length,
    );
  }
  if (stats.skipped_files.length) {
    flag(
      'files_skipped',
      'Some files were not read: they are larger than 1.5 MB or are not UTF-8 text. Anything declared only in them (a database dump, a schema export) is missing from this report.',
      'بعض الملفات لم تُقرأ: حجمها أكبر من 1.5 ميغابايت أو ليست نصاً بترميز UTF-8. ما يرد فيها وحدها (نسخة من قاعدة البيانات أو ملف بنية) غير موجود في هذا التقرير.',
      stats.skipped_files.slice(0, 5).map(({ file }) => ({ file })),
      stats.skipped_files.length,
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
      files_skipped: stats.skipped_files.length,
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

const USAGE = 'Usage: node <skill-dir>/scanner/scan.mjs <project-folder> [--out findings.json]';

function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2), ['out']);
  } catch (e) {
    console.error(`${config.name}: ${e.message}\n${USAGE}`);
    process.exit(2);
  }
  const { opts, rest } = parsed;
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  if (rest.length !== 1) {
    console.error(`${config.name}: ${rest.length ? 'give one project folder' : 'no project folder given'}.\n${USAGE}`);
    process.exit(2);
  }
  const target = rest[0];
  const out = opts.out ?? null;
  try {
    const result = scan(target);
    const json = JSON.stringify(result, null, 2);
    if (!out) {
      // Printed as plain ASCII: a console that re-encodes the output (Windows PowerShell with `>`)
      // then cannot damage the Arabic text.
      process.stdout.write(`${json.replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`);
      return;
    }
    const outPath = resolve(out);
    if (existsSync(outPath) && statSync(outPath).isDirectory()) throw new Error(`--out must be a file, and this is a folder: ${outPath}`);
    try {
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, `${json}\n`);
    } catch (e) {
      throw new Error(`Cannot write ${outPath} (${e.code ?? e.message})`);
    }
    const inside = relative(resolve(target), outPath);
    const where = inside && !inside.startsWith('..') && !isAbsolute(inside) ? 'inside the scanned project' : 'outside the scanned project';
    const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
    console.error(
      `${config.name}: ${n(result.stats.files_scanned, 'file')} scanned, ${result.third_parties.length} third ${result.third_parties.length === 1 ? 'party' : 'parties'}, ` +
        `${n(result.personal_data_fields.length, 'personal-data field')}, ${n(result.forms.length, 'form')}. Written to ${outPath} (${where}).`,
    );
  } catch (e) {
    console.error(`${config.name}: ${e.message}`);
    process.exit(1);
  }
}

if (isMain(import.meta.url)) main();
