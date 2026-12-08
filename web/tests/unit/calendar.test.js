import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TIMETABLES from '../../src/assets/timetables.json';
import { useCalendarStore } from '../../src/stores/calendar';
import { usePlansStore } from '../../src/stores/plans';
import { useAppStore } from '../../src/stores/app';

const [timetable, otherTimetable] = TIMETABLES;

describe('calendar store', () => {
  let calendar;

  beforeEach(() => {
    setActivePinia(createPinia());
    calendar = useCalendarStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('importSchedule', () => {
    it('opens a regular timetable', () => {
      calendar.importSchedule({
        params: { timetable: timetable.id },
        query: {},
      });
      expect(calendar.currentPlan.id).toBe(timetable.id);
      expect(calendar.isCustomTimetable).toBe(false);
    });

    it('opens and saves a personal timetable', () => {
      calendar.importSchedule({
        params: {},
        query: { v: '1', id: timetable.id, course: 'x', name: 'Mein Plan' },
      });
      expect(calendar.currentPlan).toEqual({
        id: [timetable.id],
        label: 'Mein Plan',
        whitelist: ['x'],
      });
      expect(calendar.isCustomTimetable).toBe(true);
      expect(usePlansStore().customTimetableLabels).toEqual(['Mein Plan']);
    });

    it('reads an empty course parameter as no courses', () => {
      calendar.importSchedule({
        params: {},
        query: { v: '1', id: timetable.id, course: '', name: 'Leer' },
      });
      expect(calendar.currentPlan.whitelist).toEqual([]);
    });

    it('never shows the events of the timetable opened before', () => {
      calendar.importSchedule({
        params: { timetable: timetable.id },
        query: {},
      });
      calendar.events = [{ title: 'old' }];
      calendar.importSchedule({
        params: { timetable: otherTimetable.id },
        query: {},
      });
      expect(calendar.events).toEqual([]);
    });

    it('never shows the warning of the timetable opened before', () => {
      calendar.skippedEntries = 3;
      calendar.importSchedule({
        params: { timetable: otherTimetable.id },
        query: {},
      });
      expect(calendar.skippedEntries).toBe(0);
    });

    it('cancels the request of the timetable opened before', async () => {
      let respond;
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => (respond = resolve))),
      );
      calendar.importSchedule({
        params: { timetable: timetable.id },
        query: {},
      });
      const loading = calendar.showWeek('2026-11-16');
      calendar.importSchedule({
        params: { timetable: otherTimetable.id },
        query: {},
      });
      expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
      respond(Response.json({ events: [{ title: 'old' }] }));
      await loading;
      expect(calendar.events).toEqual([]);
    });
  });

  it('shows sunday when there are events on sunday', () => {
    calendar.events = [{ start: '2026-11-14T10:00' }];
    expect(calendar.lastWeekday).toBe(6);
    calendar.events = [{ start: '2026-11-15T10:00' }];
    expect(calendar.lastWeekday).toBe(7);
    calendar.events = [{ start: '2026-11-10T10:00' }];
    expect(calendar.lastWeekday).toBe(5);
  });

  describe('showWeek', () => {
    beforeEach(() => {
      calendar.importSchedule({
        params: { timetable: timetable.id },
        query: {},
      });
    });

    it('keeps only the response of the last request', async () => {
      const responses = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => responses.push(resolve))),
      );

      const first = calendar.showWeek('2026-11-09');
      const second = calendar.showWeek('2026-11-16');
      responses[1](Response.json({ events: [{ title: 'new' }] }));
      await second;
      responses[0](Response.json({ events: [{ title: 'old' }] }));
      await first;

      expect(calendar.events).toEqual([{ title: 'new' }]);
      expect(calendar.week).toBe('2026-11-16');
    });

    it('shows the week right away and its events once loaded', async () => {
      let respond;
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => (respond = resolve))),
      );
      calendar.week = '2026-11-09';
      calendar.events = [{ title: 'old' }];

      const loading = calendar.showWeek('2026-11-16');
      expect(calendar.week).toBe('2026-11-16');
      expect(calendar.events).toEqual([]);
      respond(Response.json({ events: [{ title: 'new' }] }));
      await loading;
      expect(calendar.events).toEqual([{ title: 'new' }]);
    });

    it('adds up quick moves to other weeks', async () => {
      const fetch = vi.fn(() => new Promise(() => undefined));
      vi.stubGlobal('fetch', fetch);
      calendar.showWeek('2026-11-09'); // week 46
      fetch.mockClear();

      calendar.moveWeek(1);
      calendar.moveWeek(1);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([
        `/api/splus/${timetable.id}/47`,
        `/api/splus/${timetable.id}/48`,
      ]);
    });

    it('keeps the number of entries that could not be read', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ events: [], skippedEntries: 3 })),
      );
      await calendar.showWeek('2026-11-16');
      expect(calendar.skippedEntries).toBe(3);
    });

    it('reads a response without the number as 0', async () => {
      calendar.skippedEntries = 3;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ events: [] })),
      );
      await calendar.showWeek('2026-11-16');
      expect(calendar.skippedEntries).toBe(0);
    });

    it('resets the number when loading fails', async () => {
      calendar.skippedEntries = 3;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('', { status: 404 })),
      );
      await calendar.showWeek('2026-11-16');
      expect(calendar.skippedEntries).toBe(0);
    });

    it('reports a missing timetable', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('', { status: 404 })),
      );
      await calendar.showWeek();
      expect(useAppStore().errorQueue).toEqual([
        'Dieser Plan existiert nicht (mehr).',
      ]);
      expect(calendar.weekFailed).toBe(false);
    });

    it('remembers a failed week until it loads', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
      );
      await calendar.showWeek();
      expect(calendar.weekFailed).toBe(true);

      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ events: [] })),
      );
      await calendar.showWeek();
      expect(calendar.weekFailed).toBe(false);
    });
  });
});
