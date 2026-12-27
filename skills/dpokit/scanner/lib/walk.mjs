// Walks a project folder and yields the text files worth scanning.
// Read-only: nothing here writes to the scanned project.
import { readdirSync, lstatSync } from 'node:fs';
import { join, relative, extname, basename } from 'node:path';
import { execFileSync } from 'node:child_process';

export const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.output', '.svelte-kit',
  'coverage', 'vendor', '.venv', 'venv', '__pycache__', '.cache', '.turbo', 'target', '.idea',
  '.vscode', 'playwright-report', 'test-results', '.dpokit', '.vercel', '.netlify', 'bower_components',
]);

const TEXT_EXT = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.astro', '.html', '.htm',
  '.php', '.py', '.rb', '.erb', '.go', '.java', '.kt', '.cs', '.dart', '.swift',
  '.sql', '.prisma', '.json', '.toml', '.yaml', '.yml', '.tf', '.ini', '.conf',
]);
const NAMED_FILES = new Set(['Dockerfile', 'Procfile', '.htaccess']);
const SKIP_FILES = /^(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|composer\.lock|Cargo\.lock|poetry\.lock)$|\.min\.(js|css)$|\.map$|\.d\.ts$/;
export const MAX_BYTES = 1_500_000;

/** 'real' for .env files that may hold secrets, 'example' for templates, null otherwise. */
export function envKind(name) {
  if (!/^\.env(\.|$)/.test(name) && !/\.env$/.test(name)) return null;
  return /(example|sample|template|dist)/i.test(name) ? 'example' : 'real';
}

/**
 * Files git knows about (tracked, plus untracked files that are not ignored).
 * `git ls-files` only reads; it does not touch the index or the working tree.
 * Returns null when the folder is not a git repository or git is unavailable.
 */
function gitListedFiles(root) {
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const files = out.split('\0').filter(Boolean);
    return files.length ? files : null;
  } catch {
    return null;
  }
}

function fileEntry(root, rel, stats) {
  const name = basename(rel);
  const path = join(root, rel);
  const env = envKind(name);
  if (env === 'real') {
    if (!stats.env_files_not_read.includes(rel)) stats.env_files_not_read.push(rel);
    return null;
  }
  const ext = extname(name).toLowerCase();
  if (!env && !TEXT_EXT.has(ext) && !NAMED_FILES.has(name)) return null;
  if (SKIP_FILES.test(name)) return null;
  let info;
  try {
    info = lstatSync(path);
  } catch {
    return null;
  }
  if (!info.isFile()) return null;
  if (info.size > MAX_BYTES) {
    stats.files_too_large += 1;
    return null;
  }
  return { path, rel, name, ext, env, size: info.size };
}

/** Yields files to scan. Uses git's file list when available so ignored output folders are skipped. */
export function* listFiles(root, stats) {
  const listed = gitListedFiles(root);
  if (!listed) {
    stats.file_list = 'folder walk';
    yield* walk(root, stats);
    return;
  }
  stats.file_list = 'git (tracked and unignored files)';
  // Real .env files are normally ignored by git; note the ones at the top level without reading them.
  try {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (entry.isFile() && envKind(entry.name) === 'real') stats.env_files_not_read.push(entry.name);
    }
  } catch {
    /* ignore */
  }
  for (const rel of listed) {
    if (rel.split('/').some((part) => SKIP_DIRS.has(part))) continue;
    const entry = fileEntry(root, rel, stats);
    if (entry) yield entry;
  }
}

export function* walk(root, stats) {
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      stats.unreadable_dirs += 1;
      continue;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) stack.push(path);
        continue;
      }
      if (!entry.isFile()) continue;
      const rel = relative(root, path).replaceAll('\\', '/');
      const env = envKind(entry.name);
      if (env === 'real') {
        stats.env_files_not_read.push(rel);
        continue;
      }
      const ext = extname(entry.name).toLowerCase();
      if (!env && !TEXT_EXT.has(ext) && !NAMED_FILES.has(entry.name)) continue;
      if (SKIP_FILES.test(entry.name)) continue;
      let size = 0;
      try {
        size = lstatSync(path).size;
      } catch {
        continue;
      }
      if (size > MAX_BYTES) {
        stats.files_too_large += 1;
        continue;
      }
      yield { path, rel, name: entry.name, ext, env, size };
    }
  }
}

/** Line number (1-based) of a character offset, using precomputed line starts. */
export function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}
