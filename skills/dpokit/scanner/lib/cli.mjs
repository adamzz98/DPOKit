// Small helpers shared by the two command-line entry points.
import { readFileSync, existsSync, statSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The real path of a file or folder, with links followed and, on Windows, the letter case the disk uses. */
export function realPath(path) {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

/** True when the module at `metaUrl` is the script node was started with, also through a link or a junction. */
export function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  const a = realPath(process.argv[1]);
  const b = realPath(fileURLToPath(metaUrl));
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/** Output piped into a command that stops reading (`| head`) ends quietly, not with an error. */
export function quietOnClosedPipe() {
  process.stdout.on('error', (e) => {
    if (e.code === 'EPIPE') process.exit(0);
    throw e;
  });
}

/** Reads `--name value` and `--name=value`; anything else that starts with a dash is refused. */
export function parseArgs(args, known) {
  const opts = {};
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const name = eq > 0 ? arg.slice(2, eq) : arg.slice(2);
      if (!known.includes(name)) throw new Error(`Unknown option --${name}`);
      if (name in opts) throw new Error(`Option --${name} was given twice`);
      const value = eq > 0 ? arg.slice(eq + 1) : args[(i += 1)];
      if (value === undefined || value === '' || (eq < 0 && value.startsWith('--'))) throw new Error(`Option --${name} needs a value`);
      opts[name] = value;
    } else if (arg.startsWith('-') && arg.length > 1) {
      throw new Error(`Unknown option ${arg}`);
    } else {
      rest.push(arg);
    }
  }
  return { opts, rest };
}

/**
 * Reads a JSON file written by any common tool: UTF-8 with or without a byte-order mark, or the
 * UTF-16 that Windows PowerShell 5 writes when output is redirected with `>`.
 * Errors name the file and say what is wrong with it.
 */
export function readJsonFile(path, what = 'file') {
  if (!existsSync(path)) throw new Error(`The ${what} was not found: ${path}`);
  if (statSync(path).isDirectory()) throw new Error(`The ${what} is a folder, not a file: ${path}`);
  const bytes = readFileSync(path);
  let text;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) text = bytes.subarray(2).toString('utf16le');
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = Buffer.from(bytes.subarray(2, bytes.length - (bytes.length % 2))).swap16().toString('utf16le');
  else text = bytes.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`The ${what} is not valid JSON (${e.message}): ${path}`);
  }
}
