import { readFileSync } from 'fs';
import { vi } from 'vitest';
import { join } from 'path';
import TIMETABLES from './fixtures/timetables.json' with { type: 'json' };

export const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');

/**
 * Replace the global fetch. The handler gets the URL and returns the response.
 */
export function mockFetch(
  handler: (url: string) => Response | Promise<Response>,
) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input) =>
      handler(input instanceof Request ? input.url : input.toString()),
    );
}

/* two timetables whose plans are parsed like tests/fixtures/graphical.html */
const [first, second] = TIMETABLES.filter(
  ({ type, faculty }) =>
    type === 'graphical' && faculty === 'Handel und Soziale Arbeit',
);
if (!first || !second) {
  throw new Error('the tests need two graphical timetables');
}
export const graphicalTimetables = [first, second] as const;

/* calendar week of the lectures in tests/fixtures/graphical.html */
export const FIXTURE_WEEK = 46;
