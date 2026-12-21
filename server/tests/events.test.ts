import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { TimetableEntry } from '@spluseins/shared/api.ts';
import { fixture, mockFetch } from './helpers.ts';

import type * as Events from '../lib/events.ts';

const timetable = (id: string): TimetableEntry => ({
  id,
  label: id,
  timetablePath: `https://stundenplan.ostfalia.de/${id}.html`,
  faculty: 'Handel und Soziale Arbeit',
  type: 'graphical',
  semester: 1,
  degree: 'Bachelor',
});

describe('events', () => {
  let lib: typeof Events;

  beforeEach(async () => {
    mockFetch(async () => new Response(fixture('graphical.html')));
    vi.resetModules();
    lib = await import('../lib/events.ts');
  });

  afterEach(() => vi.restoreAllMocks());

  it('should return the events of the semester', async () => {
    const { events } = await lib.getEvents([timetable('a')]);
    expect(events.map(({ title }) => title)).toEqual([
      'Zeile B & Co',
      'S-Modul 3',
      'Nur Titel',
      'X',
      'Mathematik 1',
      'X',
      'Sommerzeit',
    ]);
  });

  it('should remove events which are in several timetables', async () => {
    const { events } = await lib.getEvents([timetable('a'), timetable('b')]);
    expect(events).toHaveLength(7);
  });

  it('should add up the entries of all timetables that cannot be read', async () => {
    mockFetch(
      async () =>
        new Response(
          fixture('graphical.html').replace(
            '9:00 - 10:30 Uhr<br>Nur',
            'kaputt<br>Nur',
          ),
        ),
    );
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { skippedEntries } = await lib.getEvents([
      timetable('a'),
      timetable('b'),
    ]);
    expect(skippedEntries).toBe(2);
    expect(console.warn).toHaveBeenCalledWith(
      'Skipped 1 entries of a: kaputt<br>Nur Titel<br>B7',
    );
  });

  it('should replace every &amp; in titles', async () => {
    mockFetch(
      async () =>
        new Response(
          fixture('graphical.html').replace(
            'Zeile B &amp; Co',
            'Zeile B &amp; C &amp; D',
          ),
        ),
    );
    const { events } = await lib.getEvents([timetable('a')]);
    expect(events[0]?.title).toBe('Zeile B & C & D');
  });

  it('should add the rooms with their maps', async () => {
    mockFetch(
      async () =>
        new Response(fixture('graphical.html').replace('Zeile D', 'A012, X1')),
    );
    const {
      events: [event],
    } = await lib.getEvents([timetable('a')]);
    expect(event?.location).toBe('A012, X1');
    expect(event?.rooms).toEqual([
      { name: 'A012', url: expect.stringContaining('indoorequal.org') },
      { name: 'X1' },
    ]);
  });

  it('should return one event per course', async () => {
    const events = await lib.getUniqueEvents(timetable('a'));
    const ids = events.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(events.filter(({ title }) => title === 'X')).toHaveLength(1);
  });

  describe('with cache', () => {
    let cachePath: string;

    beforeEach(async () => {
      cachePath = mkdtempSync(join(tmpdir(), 'spluseins-cache-'));
      process.env.CACHE_PATH = cachePath;
      process.env.CACHE_DISABLE = '';
      vi.resetModules();
      lib = await import('../lib/events.ts');
    });

    afterEach(() => {
      rmSync(cachePath, { recursive: true, force: true });
      process.env.CACHE_DISABLE = 'true';
    });

    it('should remove duplicates of cached and freshly loaded timetables', async () => {
      await lib.getEvents([timetable('a')]);
      const { events } = await lib.getEvents([timetable('a'), timetable('b')]);
      expect(events).toHaveLength(7);
      expect(events[0]?.sources).toEqual(['a', 'b']);
    });
  });
});
