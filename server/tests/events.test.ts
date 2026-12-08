import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { TimetableEntry } from '@spluseins/shared/api.ts';
import type { Source } from '../lib/timetables.ts';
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
const source = (id: string, courses: Partial<Source> = {}): Source => ({
  timetable: timetable(id),
  ...courses,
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
    const { events } = await lib.getEvents([source('a')]);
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
    const { events } = await lib.getEvents([source('a'), source('b')]);
    expect(events).toHaveLength(7);
    expect(events[0]?.sources).toEqual(['a', 'b']);
  });

  describe('with selected courses', () => {
    const idOf = async (title: string) => {
      const event = (await lib.getEvents([source('a')])).events.find(
        (event) => event.title === title,
      );
      if (!event) throw new Error(`no course ${title}`);
      return event.id;
    };

    it('should leave out courses', async () => {
      const { events } = await lib.getEvents([
        source('a', { except: [await idOf('X'), await idOf('Nur Titel')] }),
      ]);
      expect(events.map(({ title }) => title)).toEqual([
        'Zeile B & Co',
        'S-Modul 3',
        'Mathematik 1',
        'Sommerzeit',
      ]);
    });

    it('should return only some courses', async () => {
      const { events } = await lib.getEvents([
        source('a', { only: [await idOf('X')] }),
      ]);
      expect(events.map(({ title }) => title)).toEqual(['X', 'X']);
    });

    it('should name only the sources which contain the course', async () => {
      const {
        events: [nurTitel],
      } = await lib.getEvents([
        source('a', { only: [await idOf('Nur Titel')] }),
        source('b', { only: [] }),
      ]);
      expect(nurTitel?.sources).toEqual(['a']);
    });

    it('should keep the color of a course when others are left out', async () => {
      const color = async (sources: Source[]) => {
        const event = (await lib.getEvents(sources)).events.find(
          ({ title }) => title === 'Mathematik 1',
        );
        if (!event) throw new Error('no course Mathematik 1');
        return event.colorIndex;
      };
      expect(
        await color([source('a', { only: [await idOf('Mathematik 1')] })]),
      ).toBe(await color([source('a')]));
    });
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
    const { skippedEntries } = await lib.getEvents([source('a'), source('b')]);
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
    const { events } = await lib.getEvents([source('a')]);
    expect(events[0]?.title).toBe('Zeile B & C & D');
  });

  it('should add the rooms with their maps', async () => {
    mockFetch(
      async () =>
        new Response(fixture('graphical.html').replace('Zeile D', 'A012, X1')),
    );
    const {
      events: [event],
    } = await lib.getEvents([source('a')]);
    expect(event?.location).toBe('A012, X1');
    expect(event?.rooms).toEqual([
      { name: 'A012', url: expect.stringContaining('indoorequal.org') },
      { name: 'X1' },
    ]);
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
      await lib.getEvents([source('a')]);
      const { events } = await lib.getEvents([source('a'), source('b')]);
      expect(events).toHaveLength(7);
    });
  });
});
