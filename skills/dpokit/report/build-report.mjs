#!/usr/bin/env node
// Builds the DPO report: scan findings matched to what each country's law asks for.
// It reports what exists and what needs review. It never says "compliant" or "non-compliant".
//
// Usage:
//   node report/build-report.mjs --findings findings.json --countries EG,SA
//        [--lang ar|en] [--profile profile.json] [--previous old-findings.json] [--out report.md]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KIND_LABELS } from '../scanner/lib/pii.mjs';
import { CATEGORY_LABELS } from '../scanner/lib/signatures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const config = readJson(join(ROOT, 'dpokit.config.json'));
const CATEGORIES = readJson(join(ROOT, 'schema', 'categories.json')).categories;
const FINDING_MAP = readJson(join(ROOT, 'schema', 'finding-map.json')).categories;
const INDEX = readJson(join(ROOT, 'laws', '_index.json'));

const TRACKING = new Set(['analytics', 'advertising', 'session_recording', 'tag_manager']);
const cell = (v) => String(v ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');
const code = (v) => `\`${String(v).replaceAll('`', "'")}\``;
const where = (e) => (e.line ? `${e.file}:${e.line}` : e.file);

export function loadPack(codeUpper) {
  const entry = INDEX.countries.find((c) => c.code === codeUpper);
  if (!entry) return { code: codeUpper, status: 'unknown_country' };
  if (entry.status !== 'covered') return { ...entry };
  const dir = join(ROOT, 'laws', codeUpper.toLowerCase());
  return { ...entry, law: readJson(join(dir, 'law.json')), obligations: readJson(join(dir, 'obligations.json')).obligations };
}

export function buildReport({ findings, countries = [], lang = 'ar', profile = {}, previous = null, packs: givenPacks = null }) {
  const ar = lang === 'ar';
  const t = (a, e) => (ar ? a : e);
  const kind = (k) => KIND_LABELS[k]?.[lang] ?? k;
  const cat = (c) => CATEGORY_LABELS[c]?.[lang] ?? c;
  const out = [];
  const p = (...lines) => out.push(...lines, '');
  const third = findings.third_parties ?? [];
  const fields = findings.personal_data_fields ?? [];
  const solid = fields.filter((f) => f.confidence !== 'low');
  const tables = [...new Set(solid.map((f) => f.table))];
  const TODO = t('يُستكمل', 'to be completed');
  const NOT_IN_CODE = t('لا يظهر في الكود.', 'Not visible in code.');

  // ---------- selectors: findings relevant to an obligation category ----------
  const thirdLine = (s) => `${s.name} (${cat(s.category)})${s.weak_evidence ? t(' — دليل ضعيف', ' — weak evidence') : ''}`;
  const selectors = {
    forms: () => (findings.forms ?? []).slice(0, 8).map((f) => `${code(f.file)}: ${[...new Set(f.fields.map((x) => kind(x.kind)))].join(t('، ', ', '))}`),
    tracking_services: () => third.filter((s) => TRACKING.has(s.category)).map(thirdLine),
    consent_mechanism: () => [
      findings.consent_mechanism?.seen
        ? t('ظهرت في الكود آلية موافقة على ملفات الارتباط.', 'A cookie or consent mechanism was seen in code.')
        : t('لم تظهر في الكود آلية موافقة على ملفات الارتباط.', 'No cookie or consent mechanism was seen in code.'),
    ],
    personal_data_tables: () =>
      tables.length
        ? [t(`${solid.length} حقلاً يبدو بيانات شخصية في ${tables.length} جدولاً: `, `${solid.length} fields that look like personal data across ${tables.length} tables: `) + tables.slice(0, 12).map(code).join(t('، ', ', '))]
        : [],
    third_parties: () => third.map(thirdLine),
    hosting: () => [
      ...(findings.hosting ?? []).map((h) => `${h.platform}${h.mentions ? ` (${h.mentions.join(', ')})` : ''}${h.region ? t(` — المنطقة: ${h.region}`, ` — region: ${h.region}`) : ''}`),
      ...(profile.hosting_location ? [t(`مكان الاستضافة حسب إفادة الفريق: ${profile.hosting_location}`, `Hosting location as stated by the team: ${profile.hosting_location}`)] : []),
    ],
    sensitive_fields: () => fields.filter((f) => f.possibly_sensitive && f.kind !== 'children').map((f) => `${code(`${f.table}.${f.column}`)} — ${kind(f.kind)}`),
    children_fields: () => fields.filter((f) => f.kind === 'children').map((f) => `${code(`${f.table}.${f.column}`)}`),
    messaging_services: () => third.filter((s) => s.category === 'email_sms').map(thirdLine),
    advertising_services: () => third.filter((s) => s.category === 'advertising').map(thirdLine),
    credential_fields: () => fields.filter((f) => f.kind === 'credentials').map((f) => `${code(`${f.table}.${f.column}`)}`),
    storage_buckets: () => (findings.storage_buckets ?? []).map((b) => t(`مخزن ملفات: ${code(b.bucket)}`, `File bucket: ${code(b.bucket)}`)),
    browser_storage: () => {
      const n = findings.browser_storage?.local_storage_files?.length ?? 0;
      return n ? [t(`تخزين في المتصفح (localStorage) في ${n} ملفاً على الأقل.`, `Browser storage (localStorage) used in at least ${n} files.`)] : [];
    },
    managed_auth: () =>
      (findings.needs_review ?? []).some((n) => n.code === 'managed_auth_user_store')
        ? [t('حسابات المستخدمين لدى خدمة هوية مُدارة خارج ملفات بنية المشروع.', 'User accounts are held by a managed auth service outside the project schema.')]
        : [],
  };

  // ---------- header ----------
  if (ar) out.push('<div dir="rtl">', '');
  p(`# ${t('تقرير حماية البيانات', 'Data protection report')}: ${findings.project}`);
  p(
    `> ${t(config.disclaimer_ar, config.disclaimer_en)} ${t(
      'التقرير يعرض ما يوجد في الكود وما يحتاج مراجعة، ولا يحكم بالامتثال أو المخالفة.',
      'This report shows what exists in the code and what needs review. It does not judge compliance.',
    )}`,
  );
  p(
    `${t('الأداة', 'Tool')}: ${config.name} ${config.version} · ${t('تاريخ الفحص', 'Scanned')}: ${findings.scanned_at?.slice(0, 10)} · ` +
      `${t('ملفات مفحوصة', 'Files scanned')}: ${findings.stats?.files_scanned}`,
  );

  // ---------- 1. project ----------
  p(`## ${t('١. المشروع', '1. The project')}`);
  const rows = [
    [t('النشاط', 'Business'), profile.business],
    [t('القطاع', 'Sector'), profile.sector],
    [t('يخدم مَن', 'Who it serves'), profile.audience],
    [t('الدول التي يعمل فيها', 'Countries served'), (profile.countries_served ?? []).join(', ')],
    [t('التقنيات', 'Stack'), (findings.stack?.frameworks ?? []).join(', ')],
  ].filter(([, v]) => v);
  if (rows.length) p(...rows.map(([k, v]) => `- **${k}:** ${v}`));
  if (!profile.business && !profile.sector) p(t('_لم تُسجَّل بيانات عن النشاط. تُستكمل من الفريق._', '_No business details recorded. To be completed with the team._'));

  // Pack fields that exist in English only (deadline, threshold, article notes) keep their direction in an Arabic report.
  const en = (v) => (ar ? `<span dir="ltr">${v}</span>` : v);
  const instrumentStatus = (i) => {
    const computed = i.in_force_since_computed ? t(' (تاريخ محسوب من قاعدة بدء السريان وتاريخ النشر، وليس مطبوعاً في النص)', ' (date computed from the commencement rule and the publication date, not printed in the text)') : '';
    const since = i.in_force_since ? t(` منذ ${i.in_force_since}`, ` since ${i.in_force_since}`) + computed : '';
    if (i.status === 'in_force') return t('سارٍ', 'in force') + (since || t('، وتاريخ بدء السريان غير مطبوع في النص', ', start date not printed in the text'));
    if (i.status === 'enacted_not_in_force') return t('صدر ولم يدخل حيز النفاذ بعد', 'enacted, not yet in force');
    return t('وضعه الحالي غير محسوم', 'current status unclear');
  };
  const sourceCaveat = (i) => {
    const kind = i.source?.kind;
    if (kind === 'official_translation') return t('قُرئ في ترجمة رسمية، والنص الأصلي هو المرجع', 'read in an official translation; the original text governs');
    if (kind === 'official_text_third_party_host') return t('نص رسمي منشور على موقع جهة أخرى', 'official text hosted by a third party');
    return '';
  };

  // ---------- 2. applicable laws ----------
  const packs = givenPacks ?? countries.map((c) => loadPack(c.toUpperCase()));
  p(`## ${t('٢. القوانين المعروضة في هذا التقرير', '2. Laws shown in this report')}`);
  for (const pack of packs) {
    const name = t(pack.name_ar, pack.name_en) ?? pack.code;
    if (pack.status === 'covered') {
      const reg = t(pack.law.regulator.name_ar, pack.law.regulator.name_en);
      p(`- **${name}** — ${pack.law.instruments.map((i) => `${t(i.title_ar, i.title_en)} (${instrumentStatus(i)})`).join(t('؛ ', '; '))}. ${t('الجهة', 'Regulator')}: ${reg}.`);
    } else if (pack.status === 'no_comprehensive_law') {
      p(`- **${name}** — ${t(`لم يُعثر على قانون شامل لحماية البيانات حتى ${INDEX.checked} (وفق مصادر ثانوية).`, `No comprehensive data-protection law found as of ${INDEX.checked} (per secondary sources).`)}`);
    } else {
      p(`- **${name}** — ${t('غير مغطاة في هذا الإصدار: لم يُسترجع النص الرسمي للقانون.', 'Not covered in this version: the official text of the law was not retrieved.')}`);
    }
  }
  p(t(
    '_اختيار الدول مبني على مكان عمل النشاط ومكان أصحاب البيانات. انطباق كل قانون فعلياً يحدده نصه (انظر "نطاق التطبيق" لكل دولة)._',
    '_Countries are chosen from where the business operates and where data subjects are. Whether each law actually applies is decided by its text (see "Scope of application" per country)._',
  ));

  // ---------- 3. inventory ----------
  p(`## ${t('٣. ما وُجد في الكود', '3. What the code shows')}`);

  p(`### ${t('البيانات الشخصية المخزّنة', 'Stored personal data')}`);
  if (!fields.length) p(NOT_IN_CODE);
  else {
    p(
      `| ${t('الجدول', 'Table')} | ${t('الحقل', 'Field')} | ${t('النوع', 'Kind')} | ${t('ملاحظة', 'Note')} | ${t('الموضع', 'Where')} |`,
      '|---|---|---|---|---|',
      ...fields.map((f) => {
        const notes = [
          f.possibly_sensitive ? t('قد يكون حساساً', 'possibly sensitive') : '',
          f.confidence === 'low' ? t('احتمال ضعيف', 'low confidence') : '',
        ].filter(Boolean).join(t('، ', ', '));
        return `| ${code(cell(f.table))} | ${code(cell(f.column))} | ${kind(f.kind)} | ${notes} | ${code(where(f))} |`;
      }),
    );
  }

  p(`### ${t('نماذج تجمع بيانات من الأشخاص', 'Forms that collect data from people')}`);
  if (!findings.forms?.length) p(NOT_IN_CODE);
  else p(...findings.forms.map((f) => `- ${code(f.file)}: ${f.fields.map((x) => `${x.name} (${kind(x.kind)})`).join(t('، ', ', '))}`));

  p(`### ${t('جهات خارجية تصلها بيانات', 'Third parties that receive data')}`);
  if (!third.length) p(NOT_IN_CODE);
  else {
    p(
      `| ${t('الجهة', 'Service')} | ${t('الفئة', 'Category')} | ${t('الدليل', 'Evidence')} |`,
      '|---|---|---|',
      ...third.map((s) => {
        const ev = s.evidence.slice(0, 2).map((e) => code(where(e))).join(' ');
        return `| ${cell(s.name)} | ${cat(s.category)} | ${ev}${s.weak_evidence ? t(' (دليل ضعيف: مسموح بتحميلها فقط)', ' (weak: only allow-listed)') : ''} |`;
      }),
    );
  }

  p(`### ${t('الاستضافة والتخزين', 'Hosting and storage')}`);
  const hostLines = [...selectors.hosting(), ...selectors.storage_buckets(), ...selectors.browser_storage()];
  p(...(hostLines.length ? hostLines.map((l) => `- ${l}`) : [NOT_IN_CODE]));

  p(`### ${t('الموافقة وسياسة الخصوصية', 'Consent and privacy policy')}`);
  p(
    `- ${selectors.consent_mechanism()[0]}`,
    `- ${findings.policy_pages?.length
      ? t('صفحة أو مسار لسياسة الخصوصية: ', 'Privacy policy page or route: ') + findings.policy_pages.slice(0, 4).map(code).join(' ')
      : t('لم تظهر في الكود صفحة لسياسة الخصوصية.', 'No privacy policy page was seen in code.')}`,
  );

  if (profile.observations?.length) {
    p(`### ${t('ملاحظات من قراءة الكود', 'Observations from reading the code')}`);
    p(...profile.observations.map((o) => `- **${o.title}** — ${o.detail}${o.files?.length ? ` ${o.files.map(code).join(' ')}` : ''}`));
  }

  // ---------- 4. needs review ----------
  p(`## ${t('٤. نقاط لا يحسمها الكود', '4. Points the code cannot settle')}`);
  const review = findings.needs_review ?? [];
  p(...(review.length ? review.map((n) => `- ${t(n.message_ar, n.message_en)}${n.evidence?.length ? ` ${n.evidence.slice(0, 3).map((e) => code(where(e))).join(' ')}` : ''}`) : [t('لا شيء.', 'None.')]));

  // ---------- 5. per-country obligations ----------
  let section = 5;
  for (const pack of packs.filter((x) => x.status === 'covered')) {
    const num = t(section.toLocaleString('ar-EG'), String(section));
    p(`## ${num}. ${t('ما يطلبه القانون', 'What the law asks for')}: ${t(pack.name_ar, pack.name_en)}`);
    const titles = Object.fromEntries(pack.law.instruments.map((i) => [i.id, t(i.title_ar, i.title_en)]));
    p(...pack.law.instruments.map((i) => `- **${t(i.title_ar, i.title_en)}** — ${instrumentStatus(i)}${sourceCaveat(i) ? ` · ${sourceCaveat(i)}` : ''}`));
    const scopeNote = t(pack.scope_note_ar, pack.scope_note_en);
    if (scopeNote) p(`**${t('حدود هذه الحزمة', 'Limits of this pack')}:** ${scopeNote}`);
    const note = t(pack.law.notes_ar, pack.law.notes_en);
    if (note) p('<details>', `<summary>${t('ملاحظات على المصادر وطريقة القراءة', 'Notes on the sources and how they were read')}</summary>`, '', note, '', '</details>');
    if (ar && pack.obligations.some((o) => o.deadline || o.threshold || o.articles?.some((x) => x.note))) {
      p('_في هذا الإصدار تظهر خانات «المهلة» و«الحد» وتوضيحات أرقام المواد بالإنجليزية؛ نص القاعدة نفسه بالعربية._');
    }
    const unreviewed = pack.obligations.some((o) => o.review !== 'lawyer_reviewed');
    if (unreviewed) p(t('_القواعد التالية مكتوبة من النص الرسمي ولم يراجعها محامٍ مرخّص في هذه الدولة._', '_The rules below are written from the official text and have not been reviewed by a lawyer admitted in this country._'));

    for (const c of CATEGORIES) {
      p(`### ${t(c.name_ar, c.name_en)}`);
      for (const o of pack.obligations.filter((x) => x.category === c.id)) {
        if (o.status === 'found') {
          // One line per instrument, so a long title is printed once however many articles it has.
          const byInstrument = new Map();
          for (const a of o.articles) {
            if (!byInstrument.has(a.instrument)) byInstrument.set(a.instrument, []);
            byInstrument.get(a.instrument).push(`${a.article}${a.note ? ` (${en(a.note)})` : ''}`);
          }
          const refs = [...byInstrument].map(([id, arts]) =>
            `${arts.length > 1 ? t('المواد', 'Arts.') : t('المادة', 'Art.')} ${arts.join(t('، ', ', '))} — ${titles[id] ?? id}`);
          p(
            `- ${t(o.summary_ar, o.summary_en)}`,
            ...refs.map((r) => `  - ${t('المرجع', 'Reference')}: ${r}`),
            ...(o.deadline ? [`  - ${t('المهلة', 'Deadline')}: ${en(o.deadline)}`] : []),
            ...(o.threshold ? [`  - ${t('الحد', 'Threshold')}: ${en(o.threshold)}`] : []),
            ...(o.verification === 'verified' ? [] : [`  - ${o.unverified_reason === 'text_unclear'
              ? t('الصياغة مطابقة للنص، لكن النص نفسه لا يحسم نقطة فيها (من الملزم، أو شرط، أو مدة، أو مبلغ) أو تختلف نسخه: تُقرأ المادة نفسها', 'wording matched to the text, but the text itself leaves a point open (who must act, a condition, a period or an amount) or its versions differ: read the article itself')
              : t('غير مؤكدة: لم تُطابَق هذه القاعدة على النص، أو النص نفسه غير واضح (من الملزم، أو شرط، أو مدة، أو مبلغ) أو نسخه تختلف', 'not confirmed: the rule was not matched to the text, or the text itself is unclear (who must act, a condition, a period or an amount) or its versions differ')}`]),
          );
        } else {
          const label = o.status === 'not_addressed' ? t('النص لا يتناول هذا', 'The text does not address this') : t('غير معروف', 'Unknown');
          p(`- _${label}:_ ${t(o.reason_ar, o.reason_en)}`);
        }
      }
      const map = FINDING_MAP[c.id] ?? { findings: [] };
      const related = map.findings.flatMap((name) => selectors[name]?.() ?? []);
      if (map.findings.length) {
        p(`**${t('في مشروعك', 'In your project')}:**`);
        p(...(related.length ? related.slice(0, 12).map((l) => `- ${l}`) : [`- ${NOT_IN_CODE}`]));
      }
      const answer = profile.answers?.[c.id];
      const ask = t(map.ask_ar, map.ask_en);
      if (answer) p(`**${t('إفادة الفريق', 'Team answer')}:** ${answer}`);
      else if (ask) p(`**${t('سؤال للمسؤول', 'Question for the DPO')}:** ${ask}`);
    }
    const questions = pack.law.lawyer_questions ?? [];
    if (questions.length) {
      p(`### ${t('أسئلة يحسمها محامٍ في هذه الدولة', 'Questions for a lawyer in this country')}`);
      p(t('_طُرحت من قراءة النص نفسه: مواضع يسكت فيها النص أو يتعارض أو يحتمل أكثر من معنى. لا تتضمن إجابات._', '_Raised from reading the text itself: places where it is silent, contradicts itself or can be read more than one way. No answers are given._'));
      p(...questions.map((q) => {
        const groups = new Map();
        for (const a of q.articles) groups.set(a.instrument, [...(groups.get(a.instrument) ?? []), a.article]);
        const refs = [...groups].map(([id, arts]) => `${arts.length > 1 ? t('المواد', 'Arts.') : t('المادة', 'Art.')} ${arts.join(t('، ', ', '))} — ${titles[id] ?? id}`).join(t('؛ ', '; '));
        return `- ${t(q.question_ar, q.question_en)} (${refs})`;
      }));
    }
    p(
      `**${t('المصادر', 'Sources')}:**`,
      ...pack.law.instruments.map((i) => `- ${t(i.title_ar, i.title_en)} — ${i.source.publisher}, ${t('قُرئ في', 'retrieved')} ${i.source.retrieved}: ${i.source.url}`),
    );
    section += 1;
  }

  // ---------- record of processing draft ----------
  const num = (n) => t(n.toLocaleString('ar-EG'), String(n));
  p(`## ${num(section)}. ${t('مسودة سجل أنشطة المعالجة', 'Draft record of processing activities')}`);
  if (!tables.length) p(t('لم تُحصر بيانات مخزّنة من الكود، فلا توجد مسودة.', 'No stored data was inventoried from code, so there is no draft.'));
  else {
    p(t('صف لكل جدول يحتوي بيانات شخصية. الخانات الفارغة يملؤها الفريق.', 'One row per table that holds personal data. The team fills in the blanks.'));
    p(
      `| ${t('الجدول', 'Table')} | ${t('أنواع البيانات', 'Kinds of data')} | ${t('أصحاب البيانات', 'Data subjects')} | ${t('الغرض', 'Purpose')} | ${t('الأساس القانوني', 'Lawful basis')} | ${t('المستلمون', 'Recipients')} | ${t('مدة الاحتفاظ', 'Retention')} |`,
      '|---|---|---|---|---|---|---|',
      ...tables.map((tb) => {
        const kinds = [...new Set(solid.filter((f) => f.table === tb).map((f) => kind(f.kind)))].join(t('، ', ', '));
        return `| ${code(cell(tb))} | ${kinds} | ${TODO} | ${TODO} | ${TODO} | ${TODO} | ${TODO} |`;
      }),
    );
    if (third.length) p(`${t('جهات خارجية قد تكون من المستلمين', 'Third parties that may be recipients')}: ${third.map((s) => s.name).join(t('، ', ', '))}.`);
  }
  section += 1;

  // ---------- changes since the previous scan ----------
  if (previous) {
    p(`## ${num(section)}. ${t('ما تغيّر منذ الفحص السابق', 'Changes since the previous scan')} (${previous.scanned_at?.slice(0, 10)})`);
    const diff = (label, now, before) => {
      const added = now.filter((x) => !before.includes(x));
      const removed = before.filter((x) => !now.includes(x));
      if (added.length) p(`- **${label} — ${t('جديد', 'new')}:** ${added.map(code).join(' ')}`);
      if (removed.length) p(`- **${label} — ${t('لم يعد موجوداً', 'no longer present')}:** ${removed.map(code).join(' ')}`);
      return added.length + removed.length;
    };
    const key = (f) => `${f.table}.${f.column}`;
    const changes =
      diff(t('جهات خارجية', 'Third parties'), third.map((s) => s.name), (previous.third_parties ?? []).map((s) => s.name)) +
      diff(t('حقول بيانات شخصية', 'Personal-data fields'), fields.map(key), (previous.personal_data_fields ?? []).map(key)) +
      diff(t('نماذج', 'Forms'), (findings.forms ?? []).map((f) => f.file), (previous.forms ?? []).map((f) => f.file));
    if (!changes) p(t('لا تغيير في الجهات الخارجية أو الحقول أو النماذج.', 'No change in third parties, fields or forms.'));
    section += 1;
  }

  // ---------- limits ----------
  p(`## ${num(section)}. ${t('حدود هذا الفحص', 'Limits of this scan')}`);
  const limitsAr = [
    'فحص ثابت للكود والإعدادات فقط. لا يرى قاعدة البيانات الحية ولا الموقع وهو يعمل ولا الإعدادات المخزّنة خارج المستودع.',
    'اكتشاف الحقول يعتمد على أسمائها. قد تفوته بيانات شخصية في حقول بأسماء غير معتادة، وتطابق الاسم ليس دليلاً قاطعاً.',
    'قراءة بنية البيانات تغطي SQL و Prisma و Laravel و Django والأنواع المولّدة على طريقة Supabase.',
    'ذكر جهة خارجية يعني وجود كودها أو إعدادها، لا أنها مفعّلة فعلاً في الإنتاج.',
    'الالتزامات التنظيمية (تعيين المسؤول، التسجيل، إجراءات الخرق، عقود المعالجين) لا تظهر في الكود.',
  ];
  p(...(ar ? limitsAr : findings.limits ?? []).map((l) => `- ${l}`));
  if (ar) out.push('</div>', '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

function main() {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (!opt('findings') || !opt('countries')) {
    console.error('Usage: node report/build-report.mjs --findings findings.json --countries EG,SA [--lang ar|en] [--profile profile.json] [--previous old.json] [--out report.md]');
    process.exit(2);
  }
  const lang = opt('lang') === 'en' ? 'en' : 'ar';
  const report = buildReport({
    findings: readJson(resolve(opt('findings'))),
    countries: opt('countries').split(',').map((c) => c.trim()).filter(Boolean),
    lang,
    profile: opt('profile') && existsSync(resolve(opt('profile'))) ? readJson(resolve(opt('profile'))) : {},
    previous: opt('previous') && existsSync(resolve(opt('previous'))) ? readJson(resolve(opt('previous'))) : null,
  });
  const out = opt('out');
  if (!out) {
    process.stdout.write(report);
    return;
  }
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), report);
  console.error(`${config.name}: report written to ${resolve(out)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
