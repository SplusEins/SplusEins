// Stores the results of slow requests (e.g. to the Ostfalia servers) as
// JSON files, so that the next request for the same data is answered quickly.
import { createHash } from 'crypto';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'fs/promises';
import { join } from 'path';
import type { Jsonify } from 'type-fest';
import { config } from '../config.ts';

const CLEANUP_INTERVAL_MILLISECONDS = 60 * 60 * 1000;
/* old values are kept as fallback and for comparisons with new ones */
const KEEP_MILLISECONDS = 90 * 24 * 60 * 60 * 1000;
/* if loading fails, values up to this age are used instead */
const FALLBACK_MILLISECONDS = 24 * 60 * 60 * 1000;

/* requests which are running right now, so that the same data is never loaded twice at once */
const running = new Map<string, Promise<unknown>>();

function fileOf(key: string): string {
  // hash the key because it may contain characters which are not allowed in file names
  const name = createHash('sha1').update(key).digest('hex');
  return join(config.cachePath, name + '.json');
}

async function readEntry(
  file: string,
): Promise<{ value: unknown; modified: number } | undefined> {
  try {
    const [text, { mtimeMs }] = await Promise.all([
      readFile(file, 'utf8'),
      stat(file),
    ]);
    return { value: JSON.parse(text), modified: mtimeMs };
  } catch {
    // not cached yet or the file is broken
    return undefined;
  }
}

async function writeEntry(file: string, value: unknown): Promise<void> {
  try {
    await mkdir(config.cachePath, { recursive: true });
    // write to a temporary file first so that nobody reads a half written file
    const temporaryFile = `${file}.${process.pid}.tmp`;
    await writeFile(temporaryFile, JSON.stringify(value));
    await rename(temporaryFile, file);
  } catch (error) {
    // the cache is optional - the request must not fail because of it
    console.error('could not write cache file', file, error);
  }
}

/**
 * Return the cached value for the key. If there is none (or it is too old),
 * call `load` and cache its result. If `load` fails, the previous value is
 * returned if it is less than a day old.
 * The value is always converted to JSON and back, whether it was cached or not.
 *
 * @param key unique name of the data
 * @param ttlSeconds how long the value may be used
 * @param load function which loads the data, gets the previous value
 */
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  load: (previous: Jsonify<T> | undefined) => Promise<T>,
): Promise<Jsonify<T>> {
  if (config.cacheDisable) {
    return await load(undefined).then(asJson);
  }

  if (!running.has(key)) {
    const request = (async () => {
      const file = fileOf(key);
      const entry = await readEntry(file);
      const previous = entry?.value as Jsonify<T> | undefined;
      if (entry && entry.modified + ttlSeconds * 1000 > Date.now()) {
        return previous;
      }

      try {
        const value = await load(previous).then(asJson);
        await writeEntry(file, value);
        return value;
      } catch (error) {
        if (!entry || entry.modified + FALLBACK_MILLISECONDS < Date.now()) {
          throw error;
        }
        console.error(`could not load ${key}, using the cached value`, error);
        return previous;
      }
    })();
    running.set(key, request);
    // also runs if the request failed
    request.then(
      () => running.delete(key),
      () => running.delete(key),
    );
  }

  return running.get(key) as Promise<Jsonify<T>>;
}

function asJson<T>(value: T): Jsonify<T> {
  return JSON.parse(JSON.stringify(value)) as Jsonify<T>;
}

/**
 * Delete files which were not written for a long time, so that the cache
 * directory does not grow forever.
 */
export async function removeOldCacheEntries(): Promise<void> {
  if (config.cacheDisable) {
    return;
  }
  try {
    for (const name of await readdir(config.cachePath)) {
      const file = join(config.cachePath, name);
      const { mtimeMs } = await stat(file);
      if (mtimeMs + KEEP_MILLISECONDS < Date.now()) {
        await rm(file, { force: true });
      }
    }
  } catch {
    // the cache directory does not exist yet
  }
}

/**
 * Remove old cache files now and then every hour.
 */
export function startCacheCleanup(): void {
  void removeOldCacheEntries();
  // unref: the timer alone does not keep the process running
  setInterval(
    () => void removeOldCacheEntries(),
    CLEANUP_INTERVAL_MILLISECONDS,
  ).unref();
}
