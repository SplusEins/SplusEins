import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TIMETABLES from '../../src/assets/timetables.json';
import { useCalendarStore } from '../../src/stores/calendar';
import { usePlansStore } from '../../src/stores/plans';
import { useAppStore } from '../../src/stores/app';

const [timetable, otherTimetable] = TIMETABLES;
const remembered = (id = timetable.id) => ({ sources: [{ id }] });
const named = (name, sources = [{ id: timetable.id, only: ['x'] }]) => ({
  name,
  sources,
});

describe('calendar store', () => {
  let calendar;

  beforeEach(() => {
    setActivePinia(createPinia());
    calendar = useCalendarStore();
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('openPlan', () => {
    it('opens a timetable', () => {
      calendar.openPlan({ params: { sources: timetable.id }, query: {} });
      expect(calendar.currentPlan).toEqual(remembered());
      expect(usePlansStore().plans).toEqual([]);
    });

    it('opens a shared plan with a name without saving it', () => {
      calendar.openPlan({
        params: { sources: `${timetable.id}:x,unknown` },
        query: { name: 'Mein Plan' },
      });
      expect(calendar.currentPlan).toEqual(named('Mein Plan'));
      expect(usePlansStore().plans).toEqual([]);
    });

    it('opens nothing without known timetables', () => {
      calendar.openPlan({ params: { sources: 'unknown' }, query: {} });
      expect(calendar.currentPlan).toBeUndefined();
    });

    it('never shows the events of the plan opened before', () => {
      calendar.openPlan({ params: { sources: timetable.id }, query: {} });
      calendar.events = [{ title: 'old' }];
      calendar.openPlan({ params: { sources: otherTimetable.id }, query: {} });
      expect(calendar.events).toEqual([]);
    });

    it('never shows the warning of the plan opened before', () => {
      calendar.skippedEntries = 3;
      calendar.openPlan({ params: { sources: otherTimetable.id }, query: {} });
      expect(calendar.skippedEntries).toBe(0);
    });

    it('cancels the request of the plan opened before', async () => {
      let respond;
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => (respond = resolve))),
      );
      calendar.openPlan({ params: { sources: timetable.id }, query: {} });
      const loading = calendar.showWeek('2026-11-16');
      calendar.openPlan({ params: { sources: otherTimetable.id }, query: {} });
      expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
      respond(
        Response.json({ events: [{ title: 'old' }], weeksWithLectures: [] }),
      );
      await loading;
      expect(calendar.events).toEqual([]);
    });
  });

  describe('unsavedState', () => {
    const open = (sources, name) =>
      calendar.openPlan({ params: { sources }, query: name ? { name } : {} });

    it('is empty for a timetable with all courses', () => {
      open(timetable.id);
      expect(calendar.unsavedState).toBeUndefined();
    });

    it('asks to save a plan with a name or selected courses', () => {
      open(timetable.id, 'Mein Plan');
      expect(calendar.unsavedState).toBe('unsaved');
      open(`${timetable.id}!x`);
      expect(calendar.unsavedState).toBe('unsaved');
    });

    it('notices changes of a saved plan', () => {
      usePlansStore().savePlan(undefined, named('Mein Plan'));
      open(`${timetable.id}:x`, 'Mein Plan');
      expect(calendar.unsavedState).toBeUndefined();
      open(`${timetable.id}:x.y`, 'Mein Plan');
      expect(calendar.unsavedState).toBe('changed');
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
      calendar.openPlan({ params: { sources: timetable.id }, query: {} });
    });

    it('keeps only the response of the last request', async () => {
      const responses = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => responses.push(resolve))),
      );

      const first = calendar.showWeek('2026-11-09');
      const second = calendar.showWeek('2026-11-16');
      responses[1](
        Response.json({ events: [{ title: 'new' }], weeksWithLectures: [] }),
      );
      await second;
      responses[0](
        Response.json({ events: [{ title: 'old' }], weeksWithLectures: [] }),
      );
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
      respond(
        Response.json({ events: [{ title: 'new' }], weeksWithLectures: [] }),
      );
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
        vi.fn(async () =>
          Response.json({
            events: [],
            weeksWithLectures: [],
            skippedEntries: 3,
          }),
        ),
      );
      await calendar.showWeek('2026-11-16');
      expect(calendar.skippedEntries).toBe(3);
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
        vi.fn(async () => Response.json({ events: [], weeksWithLectures: [] })),
      );
      await calendar.showWeek();
      expect(calendar.weekFailed).toBe(false);
    });
  });
});
