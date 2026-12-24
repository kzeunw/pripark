// JSON files on disk with atomic replacement, so a crash never leaves half a file.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.PRIPARK_DATA ? path.resolve(process.env.PRIPARK_DATA) : path.join(ROOT, 'data');

/** For anything that can be rebuilt: missing or damaged files fall back. */
export function readJson(name, fallback) {
  try {
    return JSON.parse(readFileSync(path.join(DATA, name), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn(`${name} unreadable (${e.message}); starting fresh`);
    return fallback;
  }
}

/** For anything that cannot be rebuilt: only a missing file may fall back, and only if allowed. */
export function readJsonStrict(name, fallback) {
  let text;
  try {
    text = readFileSync(path.join(DATA, name), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw e;
  }
  return JSON.parse(text);
}

export function writeJson(name, value) {
  const file = path.join(DATA, name);
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value));
  renameSync(tmp, file);
}
