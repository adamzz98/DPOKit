// Detectors. Each one reads a file's text and adds what it finds to `acc`.
// They look at names and structure only, never at stored data or secret values.
import { SIGNATURES, PREFILTER, matchPackage } from './signatures.mjs';
import { classify } from './pii.mjs';
import { lineIndex } from './walk.mjs';

const EVIDENCE_CAP = 5;

export function newAccumulator() {
  return {
    third: new Map(),
    fields: new Map(),
    schemaFiles: new Set(),
    forms: [],
    hosting: [],
    buckets: new Map(),
    consent: [],
    policyPages: new Set(),
    dynamicScripts: [],
    managedAuth: [],
    browserStorage: { localStorage: new Set(), sessionStorage: new Set(), cookie: new Set() },
    frameworks: new Set(),
    languages: new Map(),
  };
}

function addThird(acc, sig, evidence) {
  let entry = acc.third.get(sig.id);
  if (!entry) {
    entry = { id: sig.id, name: sig.name, category: sig.category, evidence_count: 0, csp_only_count: 0, env_only_count: 0, evidence: [] };
    acc.third.set(sig.id, entry);
  }
  entry.evidence_count += 1;
  if (evidence.via === 'env_key') entry.env_only_count += 1;
  if (evidence.via === 'csp_allowlist') {
    entry.csp_only_count += 1;
    // Weak evidence goes last so real usage is what a reader sees first.
    if (entry.evidence.length < EVIDENCE_CAP) entry.evidence.push(evidence);
    return;
  }
  const firstWeak = entry.evidence.findIndex((e) => e.via === 'csp_allowlist');
  if (firstWeak >= 0) entry.evidence.splice(firstWeak, 0, evidence);
  else entry.evidence.push(evidence);
  if (entry.evidence.length > EVIDENCE_CAP) entry.evidence.length = EVIDENCE_CAP;
}

// ---------- third-party services ----------

const CSP_LINE = /Content-Security-Policy|\b(script|connect|img|frame|font|style)-src\b/i;

export function detectThirdParties(file, lines, acc) {
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // Long lines are kept: a minified page is still the page that ships.
    if (!PREFILTER.test(line)) continue;
    const via = CSP_LINE.test(line) ? 'csp_allowlist' : 'code';
    for (const sig of SIGNATURES) {
      if (sig.patterns.some((p) => p.test(line))) addThird(acc, sig, { file: file.rel, line: i + 1, via });
    }
  }
}

const FRAMEWORKS = {
  react: 'React', next: 'Next.js', vue: 'Vue', nuxt: 'Nuxt', svelte: 'Svelte', '@angular/core': 'Angular',
  vite: 'Vite', express: 'Express', '@nestjs/core': 'NestJS', fastify: 'Fastify', 'react-native': 'React Native',
  expo: 'Expo', prisma: 'Prisma', '@prisma/client': 'Prisma', mongoose: 'Mongoose', sequelize: 'Sequelize',
  typeorm: 'TypeORM', 'drizzle-orm': 'Drizzle', astro: 'Astro', '@remix-run/react': 'Remix', hono: 'Hono',
};
const CONSENT_PACKAGES = /^(react-cookie-consent|vanilla-cookieconsent|cookieconsent|klaro|react-cookie-banner|@cookiehub\/.+|@c15t\/.+|@osano\/.+|react-hook-consent)$/;

export function detectPackageJson(file, text, acc) {
  let pkg;
  try {
    pkg = JSON.parse(text);
  } catch {
    return;
  }
  if (!pkg || typeof pkg !== 'object') return;
  const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies };
  for (const dep of Object.keys(deps)) {
    if (FRAMEWORKS[dep]) acc.frameworks.add(FRAMEWORKS[dep]);
    if (CONSENT_PACKAGES.test(dep)) acc.consent.push({ file: file.rel, via: 'package', what: dep });
    for (const sig of SIGNATURES) {
      if (matchPackage(sig, dep)) addThird(acc, sig, { file: file.rel, via: 'package', package: dep });
    }
  }
}

// Dependencies declared outside package.json (Python, PHP, Ruby). Names are matched exactly.
const OTHER_PACKAGES = {
  stripe: 'stripe', 'dj-stripe': 'stripe', 'stripe/stripe-php': 'stripe', 'laravel/cashier': 'stripe',
  sendgrid: 'sendgrid', 'sendgrid/sendgrid': 'sendgrid', 'sendgrid-ruby': 'sendgrid',
  twilio: 'twilio', 'twilio/sdk': 'twilio', 'twilio-ruby': 'twilio',
  openai: 'openai', 'openai-php/client': 'openai', 'openai-php/laravel': 'openai', 'ruby-openai': 'openai',
  anthropic: 'anthropic', 'google-generativeai': 'google-ai',
  'sentry-sdk': 'sentry', 'sentry/sentry': 'sentry', 'sentry/sentry-laravel': 'sentry', 'sentry-ruby': 'sentry', 'sentry-rails': 'sentry',
  boto3: 'aws', 'aws/aws-sdk-php': 'aws', 'aws-sdk-s3': 'aws',
  'firebase-admin': 'firebase', 'kreait/firebase-php': 'firebase', 'kreait/laravel-firebase': 'firebase',
  supabase: 'supabase',
  'mailgun/mailgun-php': 'mailgun', 'symfony/mailgun-mailer': 'mailgun', 'mailgun-ruby': 'mailgun',
  'mailchimp-marketing': 'mailchimp', 'mailchimp/marketing': 'mailchimp',
  'hubspot-api-client': 'hubspot', 'hubspot/api-client': 'hubspot',
  resend: 'resend', 'resend/resend-php': 'resend', 'resend/resend-laravel': 'resend',
  algoliasearch: 'algolia', 'algolia/algoliasearch-client-php': 'algolia',
  cloudinary: 'cloudinary', 'cloudinary/cloudinary_php': 'cloudinary',
  mixpanel: 'mixpanel', posthog: 'posthog', 'posthog/posthog-php': 'posthog',
  paypalrestsdk: 'paypal', 'paypal/paypal-server-sdk': 'paypal', 'srmklive/paypal': 'paypal',
};
const OTHER_FRAMEWORKS = {
  django: 'Django', djangorestframework: 'Django', flask: 'Flask', fastapi: 'FastAPI',
  'laravel/framework': 'Laravel', 'symfony/framework-bundle': 'Symfony', rails: 'Ruby on Rails',
};
const SIG_BY_ID = new Map(SIGNATURES.map((sig) => [sig.id, sig]));

/** 'composer', 'python' or 'ruby' for a dependency list this scanner reads, null otherwise. */
export function manifestKind(file) {
  if (file.name === 'composer.json') return 'composer';
  if (/^requirements[\w.-]*\.txt$/i.test(file.name) || /^([\w.-]+\/)?requirements\/[\w.-]+\.txt$/i.test(file.rel ?? '')) return 'python';
  if (file.name === 'Pipfile' || file.name === 'pyproject.toml') return 'python';
  if (file.name === 'Gemfile') return 'ruby';
  return null;
}

const PY_NAME = /^([A-Za-z0-9][A-Za-z0-9._-]*)/;
const pyName = (spec) => PY_NAME.exec(spec.trim())?.[1].toLowerCase().replaceAll('_', '-');

/**
 * Names of the packages a Python project declares. Only the places that list dependencies are read:
 * a keyword, a script name or a sentence that happens to start with a package name is not one.
 */
/** Quoted items of a TOML list on one line, and whether the list closes on it. Comments and inline tables are skipped. */
function tomlListItems(rest) {
  const items = [];
  for (let i = 0; i < rest.length; i += 1) {
    const ch = rest[i];
    if (ch === '#') break;
    if (ch === ']') return { items, closed: true };
    if (ch === '{') {
      const end = rest.indexOf('}', i);
      if (end < 0) break;
      i = end;
    } else if (ch === '"' || ch === "'") {
      const end = rest.indexOf(ch, i + 1);
      if (end < 0) break;
      items.push(rest.slice(i + 1, end));
      i = end;
    }
  }
  return { items, closed: false };
}

const TOML_HEADER = /^\s*\[{1,2}([^[\]]+)\]{1,2}\s*(#.*)?$/;
const TOML_KEY = /^\s*["']?([A-Za-z0-9][A-Za-z0-9._-]*)["']?\s*=/;

export function pythonDependencies(fileName, text) {
  const deps = new Set();
  const add = (spec) => {
    const name = pyName(spec);
    if (name && name !== 'python') deps.add(name);
  };
  const lines = text.split(/\r?\n/);
  if (fileName === 'Pipfile') {
    let section = '';
    for (const line of lines) {
      const head = TOML_HEADER.exec(line);
      if (head) {
        section = head[1].trim();
        const table = /^(?:dev-)?packages\.(.+)$/.exec(section);
        if (table) add(table[1]);
      } else if (section === 'packages' || section === 'dev-packages') {
        const m = TOML_KEY.exec(line);
        if (m) add(m[1]);
      }
    }
  } else if (fileName === 'pyproject.toml') {
    let section = '';
    let inList = false;
    for (const line of lines) {
      let rest = null;
      if (inList) rest = line;
      else {
        const head = TOML_HEADER.exec(line);
        if (head) {
          section = head[1].trim();
          const table = /^tool\.poetry\.(?:.+\.)?(?:dev-)?dependencies\.([\w.-]+)$/.exec(section);
          if (table) add(table[1]);
          continue;
        }
        if (/^tool\.poetry\.(.+\.)?(dev-)?dependencies$/.test(section)) {
          const m = TOML_KEY.exec(line);
          if (m) add(m[1]);
          continue;
        }
        // A list is a dependency list when its key says so (dependencies, dev-dependencies), or when
        // it sits in a table of dependency lists (optional-dependencies, dependency-groups).
        const list = /^\s*([\w.-]+)\s*=\s*\[(.*)$/.exec(line);
        if (list && (/(^|[.-])dependencies$/.test(list[1]) || /(optional-dependencies|dependency-groups|dev-dependencies)$/.test(section))) rest = list[2];
      }
      if (rest === null) continue;
      const { items, closed } = tomlListItems(rest);
      items.forEach(add);
      inList = !closed;
    }
  } else {
    // requirements files: a name, then nothing, a version rule, extras, a marker, an option or a comment.
    for (const line of lines) {
      const m = /^[ \t]*([A-Za-z0-9][A-Za-z0-9._-]*)[ \t]*(?:\[[^\]]*\][ \t]*)?($|[=<>!~;@(\\#]|--)/.exec(line);
      if (m) add(m[1]);
    }
  }
  return deps;
}

export function detectOtherManifest(file, text, kind, acc) {
  const deps = new Set();
  if (kind === 'composer') {
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return;
    }
    if (!json || typeof json !== 'object') return;
    for (const dep of Object.keys({ ...json.require, ...json['require-dev'] })) deps.add(dep.toLowerCase());
  } else if (kind === 'python') {
    for (const dep of pythonDependencies(file.name, text)) deps.add(dep);
  } else {
    for (const line of text.split('\n')) {
      const m = /^\s*gem\s+["']([\w-]+)["']/.exec(line);
      if (m) deps.add(m[1].toLowerCase());
    }
  }
  for (const dep of deps) {
    if (OTHER_FRAMEWORKS[dep]) acc.frameworks.add(OTHER_FRAMEWORKS[dep]);
    const sig = SIG_BY_ID.get(OTHER_PACKAGES[dep]);
    if (sig) addThird(acc, sig, { file: file.rel, via: 'package', package: dep });
  }
}

/** .env.example and similar templates: variable NAMES only. */
export function detectEnvTemplate(file, lines, acc) {
  lines.forEach((line, i) => {
    const m = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/.exec(line);
    if (!m) return;
    for (const sig of SIGNATURES) {
      if (sig.env.some((re) => re.test(m[1]))) addThird(acc, sig, { file: file.rel, line: i + 1, via: 'env_key', key: m[1] });
    }
  });
}

// ---------- database schema ----------

const cleanIdent = (raw) => {
  const parts = raw.replaceAll('"', '').replaceAll('`', '').split('.');
  return parts.length === 2 && parts[0].toLowerCase() === 'public' ? parts[1] : parts.join('.');
};
const NOT_A_COLUMN = new Set(['constraint', 'primary', 'foreign', 'unique', 'check', 'exclude', 'like', 'period', 'index', 'key']);
// Database-engine schemas, not the application's own data.
const SYSTEM_SCHEMA = /^(cron|pg_catalog|information_schema|net|pgsodium|vault|supabase_migrations|supabase_functions|extensions|graphql|realtime)\./i;

function addField(acc, source, table, column, file, line) {
  if (SYSTEM_SCHEMA.test(table)) return;
  const key = `${table}.${column}`.toLowerCase();
  if (acc.fields.has(key)) return;
  const hit = classify(column, table);
  if (!hit) return;
  acc.fields.set(key, {
    source, table, column, kind: hit.kind, possibly_sensitive: hit.sensitive, confidence: hit.confidence, file: file.rel, line,
  });
}

function stripSqlComments(text) {
  const noLine = text.replace(/--[^\n]*/g, (m) => ' '.repeat(m.length));
  // Block comments are blanked by walking the text once; a comment that never closes runs to the end.
  let out = '';
  let at = 0;
  for (let open = noLine.indexOf('/*'); open >= 0; open = noLine.indexOf('/*', at)) {
    const close = noLine.indexOf('*/', open + 2);
    const end = close < 0 ? noLine.length : close + 2;
    out += noLine.slice(at, open) + noLine.slice(open, end).replace(/[^\n]/g, ' ');
    at = end;
  }
  return out + noLine.slice(at);
}

export function detectSql(file, rawText, acc) {
  const text = stripSqlComments(rawText);
  const lineOf = lineIndex(text);
  let sawSchema = false;

  const createRe = /create\s+(?:unlogged\s+|temp(?:orary)?\s+)?table\s+(?:if\s+not\s+exists\s+)?((?:["`]?\w+["`]?\.)?["`]?\w+["`]?)\s*\(/gi;
  for (let m = createRe.exec(text); m; m = createRe.exec(text)) {
    sawSchema = true;
    const table = cleanIdent(m[1]);
    let depth = 1;
    let i = createRe.lastIndex;
    let partStart = i;
    let quote = null;
    const parts = [];
    for (; i < text.length && depth > 0; i += 1) {
      const ch = text[i];
      if (quote) {
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === "'") quote = ch;
      else if (ch === ';') {
        // A statement cannot run past its semicolon: keep what was read and stop.
        parts.push([partStart, i]);
        break;
      }
      else if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) parts.push([partStart, i]);
      } else if (ch === ',' && depth === 1) {
        parts.push([partStart, i]);
        partStart = i + 1;
      }
    }
    for (const [start, end] of parts) {
      const chunk = text.slice(start, end);
      const col = /^\s*["`]?([A-Za-z_]\w*)["`]?\s+\S/.exec(chunk);
      if (!col || NOT_A_COLUMN.has(col[1].toLowerCase())) continue;
      addField(acc, 'sql', table, col[1], file, lineOf(start + chunk.indexOf(col[1])));
    }
    // An opening bracket that is never closed swallowed the rest of the file: nothing more to read.
    if (depth > 0 && i >= text.length) break;
  }

  const alterRe = /alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?((?:["`]?\w+["`]?\.)?["`]?\w+["`]?)([^;]*)/gi;
  for (let m = alterRe.exec(text); m; m = alterRe.exec(text)) {
    const table = cleanIdent(m[1]);
    const body = m[2];
    const bodyStart = m.index + m[0].length - body.length;
    const addRe = /\badd\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?["`]?([A-Za-z_]\w*)["`]?\s+[A-Za-z]/gi;
    for (let a = addRe.exec(body); a; a = addRe.exec(body)) {
      if (NOT_A_COLUMN.has(a[1].toLowerCase())) continue;
      sawSchema = true;
      addField(acc, 'sql', table, a[1], file, lineOf(bodyStart + a.index));
    }
  }
  if (sawSchema) acc.schemaFiles.add(file.rel);
}

export function detectPrisma(file, text, acc) {
  const lineOf = lineIndex(text);
  // A block runs from its opening brace to the next block (or the end of the file), less its closing
  // brace. Braces inside a default value or a comment therefore do not end it, and a block that was
  // never closed does not take the next one's fields.
  const blocks = [...text.matchAll(/^[ \t]*(model|type|view|enum|generator|datasource)\s+(\w+)\s*\{/gm)];
  blocks.forEach((m, i) => {
    if (m[1] === 'enum' || m[1] === 'generator' || m[1] === 'datasource') return;
    acc.schemaFiles.add(file.rel);
    const bodyStart = m.index + m[0].length;
    let body = text.slice(bodyStart, i + 1 < blocks.length ? blocks[i + 1].index : text.length);
    const close = body.lastIndexOf('}');
    if (close >= 0) body = body.slice(0, close);
    const fieldRe = /^[ \t]*(\w+)[ \t]+\w/gm;
    for (let f = fieldRe.exec(body); f; f = fieldRe.exec(body)) {
      addField(acc, 'prisma', m[2], f[1], file, lineOf(bodyStart + f.index + f[0].indexOf(f[1])));
    }
  });
}

export function detectLaravel(file, text, acc) {
  if (!text.includes('Schema::')) return;
  const lineOf = lineIndex(text);
  const re = /Schema::(?:create|table)\(\s*['"](\w+)['"]|\$table->(\w+)\(\s*['"](\w+)['"]/g;
  let table = null;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[1]) {
      table = m[1];
      acc.schemaFiles.add(file.rel);
    } else if (table && !/^(foreign|index|unique|primary|drop\w*|rename\w*)$/.test(m[2])) {
      addField(acc, 'laravel', table, m[3], file, lineOf(m.index));
    }
  }
}

export function detectDjango(file, text, acc) {
  if (!/models\.\w+Field/.test(text)) return;
  const lines = text.split('\n');
  let table = null;
  lines.forEach((line, i) => {
    const cls = /^class\s+(\w+)\(.*\):/.exec(line);
    if (cls) {
      table = cls[1];
      return;
    }
    const field = /^\s+(\w+)\s*=\s*models\.\w+\(/.exec(line);
    if (field && table) {
      acc.schemaFiles.add(file.rel);
      addField(acc, 'django', table, field[1], file, i + 1);
    }
  });
}

/** Supabase-style generated types: `table: { Row: { column: type; ... } }`. */
export function detectGeneratedTypes(file, text, acc) {
  if (!text.includes('Row: {')) return;
  const lineOf = lineIndex(text);
  const re = /(?<!\w)(\w+):\s*\{\s*Row:\s*\{([^}]*)\}/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    acc.schemaFiles.add(file.rel);
    const bodyStart = m.index + m[0].length - m[2].length - 1;
    const colRe = /(\w+)\??:/g;
    for (let c = colRe.exec(m[2]); c; c = colRe.exec(m[2])) {
      addField(acc, 'generated_types', m[1], c[1], file, lineOf(bodyStart + c.index));
    }
  }
}

// ---------- forms and validation schemas ----------

const MARKUP_EXT = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.astro', '.php', '.erb']);
const SCRIPT_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte']);
const TYPE_TO_NAME = { email: 'email', tel: 'phone', password: 'password' };

/**
 * Name of the tag an attribute at `offset` belongs to, or ''. Walks back to the nearest tag opening
 * that is not inside a `{...}` expression, so `onChange={(e) => f(e)}`, `value={a > b ? a : b}` and
 * `prefix={<Icon />}` in front of the attribute do not hide the tag. Text after a closed tag belongs to no tag.
 */
export function tagHolding(text, offset) {
  let depth = 0;
  for (let i = offset - 1, stop = Math.max(0, offset - 4000); i >= stop; i -= 1) {
    const ch = text[i];
    if (ch === '}') depth += 1;
    else if (ch === '{') depth = Math.max(0, depth - 1);
    else if (depth > 0) continue;
    // A tag that ended before the attribute: the attribute is in running text, not on a tag (an arrow `=>` is not an end).
    else if (ch === '>' && text[i - 1] !== '=') return '';
    else if (ch === '<') return /^[A-Za-z][\w.-]*/.exec(text.slice(i + 1, i + 60))?.[0] ?? '';
  }
  return '';
}

export function detectForms(file, text, acc) {
  const isMarkup = MARKUP_EXT.has(file.ext);
  const isScript = SCRIPT_EXT.has(file.ext);
  if (!isMarkup && !isScript) return;
  const hasInputs = isMarkup && /<(input|textarea|select|form)\b/i.test(text);
  const hasRegister = /\bregister\(\s*["'`]/.test(text);
  const hasZod = /\bz\s*\.\s*object\s*\(/.test(text);
  if (!hasInputs && !hasRegister && !hasZod) return;

  const lineOf = lineIndex(text);
  const fields = new Map();
  // A validation schema is not always about a person, so bare names like "name" need a person-like file path.
  const schemaContext = file.rel.replace(/[^A-Za-z0-9]+/g, '_');
  const add = (rawName, offset, via, { context = 'form', onlyNewKind = false } = {}) => {
    const name = rawName.replace(/\[\]$/, '').split('.').pop();
    if (!name || fields.has(name)) return;
    const hit = classify(name, context);
    if (!hit) return;
    if (onlyNewKind && (hit.confidence !== 'high' || [...fields.values()].some((f) => f.kind === hit.kind))) return;
    fields.set(name, { name, kind: hit.kind, possibly_sensitive: hit.sensitive, confidence: hit.confidence, line: lineOf(offset), via });
  };
  const each = (re, fn) => {
    for (let m = re.exec(text); m; m = re.exec(text)) fn(m);
  };

  if (hasInputs) {
    each(/\bname=\{?["'`]([\w.\-[\]]+)["'`]/g, (m) => {
      const before = text.slice(Math.max(0, m.index - 120), m.index);
      const tagStart = before.lastIndexOf('<');
      if (tagStart >= 0 && /^<meta\b/i.test(before.slice(tagStart))) return;
      add(m[1], m.index, 'input_name');
    });
  }
  if (hasRegister) each(/\bregister\(\s*["'`]([\w.]+)["'`]/g, (m) => add(m[1], m.index, 'form_register'));
  if (hasZod) {
    each(/\b(\w+)\s*:\s*z\s*\.\s*(?:string|number|coerce|enum|date|boolean|array|object|union|literal|preprocess|any)\b/g, (m) =>
      add(m[1], m.index, 'validation_schema', { context: hasInputs || hasRegister ? 'form' : schemaContext }));
  }
  if (hasInputs) {
    // Weaker signals: only used for a kind of data not already found by name.
    each(/\btype=["'](email|tel|password)["']/g, (m) => add(TYPE_TO_NAME[m[1]], m.index, 'input_type', { onlyNewKind: true }));
    each(/\bautocomplete=["']([\w-]+)["']/gi, (m) => add(m[1], m.index, 'autocomplete', { onlyNewKind: true }));
    each(/\bid=["']([\w-]+)["']/g, (m) => {
      // An id says what a field holds only when it sits on a field, not on a section or a footer.
      if (/input|textarea|select|field(?!set)|picker|combobox/i.test(tagHolding(text, m.index))) add(m[1], m.index, 'input_id', { onlyNewKind: true });
    });
  }

  const list = [...fields.values()];
  if (!list.some((f) => f.confidence !== 'low')) return;
  acc.forms.push({ file: file.rel, fields: list.slice(0, 40) });
}

// ---------- hosting and infrastructure ----------

const HOSTING_FILES = [
  [/^vercel\.json$/, 'Vercel'],
  [/^netlify\.toml$/, 'Netlify'],
  [/^fly\.toml$/, 'Fly.io'],
  [/^render\.ya?ml$/, 'Render'],
  [/^railway\.(json|toml)$/, 'Railway'],
  [/^Procfile$/, 'Heroku-style platform'],
  [/^app\.ya?ml$/, 'Google App Engine'],
  [/^firebase\.json$/, 'Firebase Hosting'],
  [/^wrangler\.(toml|jsonc?)$/, 'Cloudflare Workers / Pages'],
  [/^amplify\.ya?ml$/, 'AWS Amplify'],
  [/^serverless\.ya?ml$/, 'Serverless Framework (cloud functions)'],
  [/^Dockerfile$/, 'Docker container (host not visible in code)'],
  [/^docker-compose(\.[\w-]+)?\.ya?ml$/, 'Docker Compose (host not visible in code)'],
  [/^\.htaccess$/, 'Apache / shared hosting'],
];
const REGION_RE = /\b(?:primary_region|region|regions|location)\b["']?\s*[:=]\s*\[?\s*["']?([a-z]{2,}[a-z0-9-]*)["']?/i;
const DEPLOY_WORDS = /\b(vercel|netlify|cpanel|hostinger|ftp-deploy|lftp|rsync|aws-actions|gcloud|azure|firebase|cloudflare|wrangler|flyctl|heroku|digitalocean|supabase)\b/gi;

export function detectHosting(file, text, acc) {
  const region = () => REGION_RE.exec(text)?.[1] ?? null;
  for (const [re, platform] of HOSTING_FILES) {
    if (re.test(file.name)) acc.hosting.push({ platform, file: file.rel, region: region() });
  }
  if (file.rel.endsWith('supabase/config.toml')) {
    acc.hosting.push({ platform: 'Supabase project', file: file.rel, region: null });
  }
  if (file.ext === '.tf' && /\bprovider\s+"/.test(text)) {
    acc.hosting.push({ platform: 'Terraform-managed cloud', file: file.rel, region: region() });
  }
  if (/^\.github\/workflows\/.+\.ya?ml$/.test(file.rel)) {
    const words = [...new Set((text.match(DEPLOY_WORDS) ?? []).map((w) => w.toLowerCase()))];
    if (words.length) acc.hosting.push({ platform: 'Deployment workflow (CI)', file: file.rel, region: region(), mentions: words });
  }
}

// ---------- consent, policy pages, run-time loading, browser storage, buckets ----------

const CONSENT_CODE = /cookiebot\.com|cdn\.cookielaw\.org|osano\.com|cookieyes\.com|cookie-script\.com|app\.termly\.io|iubenda\.com|usercentrics\.eu|klaro/i;
const CONSENT_FILE = /cookie[-_ ]?(consent|banner|notice)|consent[-_ ]?(banner|manager|modal|provider)/i;
// A terms-of-use page is not a privacy policy, so it is not counted.
const POLICY_FILE = /(^|\/)[\w-]*(privacy|cookie[-_]?policy|data[-_]?protection)[\w-]*\.(tsx|jsx|vue|svelte|astro|html|htm|php|erb)$/i;
const POLICY_ROUTE = /path\s*[:=]\s*\{?["'`]\/?((?:privacy|cookies?[-_]policy|data-protection)[\w-]*)["'`]/gi;

const MANAGED_AUTH = /\.auth\.(signUp|signInWithPassword|signInWithOtp|signInWithOAuth|admin\.createUser)\b|createUserWithEmailAndPassword|signInWithEmailAndPassword/;

export function detectMisc(file, text, lines, acc) {
  if (CONSENT_FILE.test(file.name)) acc.consent.push({ file: file.rel, via: 'file_name', what: file.name });
  if (POLICY_FILE.test(file.rel)) acc.policyPages.add(file.rel);
  for (let m = POLICY_ROUTE.exec(text); m; m = POLICY_ROUTE.exec(text)) acc.policyPages.add(`route /${m[1]} (${file.rel})`);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (CONSENT_CODE.test(line) && acc.consent.length < 20) acc.consent.push({ file: file.rel, line: i + 1, via: 'code', what: CONSENT_CODE.exec(line)[0] });
    if (/createElement\(\s*["'`]script["'`]\s*\)/.test(line) && acc.dynamicScripts.length < 20) {
      acc.dynamicScripts.push({ file: file.rel, line: i + 1 });
    }
    if (MANAGED_AUTH.test(line) && acc.managedAuth.length < 20) acc.managedAuth.push({ file: file.rel, line: i + 1 });
    if (/\blocalStorage\.(setItem|getItem)/.test(line)) acc.browserStorage.localStorage.add(file.rel);
    if (/\bsessionStorage\.(setItem|getItem)/.test(line)) acc.browserStorage.sessionStorage.add(file.rel);
    if (/document\.cookie/.test(line)) acc.browserStorage.cookie.add(file.rel);
    const bucket = /\.storage\s*\.from\(\s*["'`]([\w-]+)["'`]/.exec(line) ?? /\bBucket\s*:\s*["'`]([\w.-]+)["'`]/.exec(line);
    if (bucket) {
      const entry = acc.buckets.get(bucket[1]) ?? { bucket: bucket[1], files: new Set() };
      entry.files.add(file.rel);
      acc.buckets.set(bucket[1], entry);
    }
  }
}
