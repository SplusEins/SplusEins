import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCalendarStore } from '../../src/stores/calendar';
import { usePlansStore } from '../../src/stores/plans';
import { useAppStore } from '../../src/stores/app';
import {
  otherTimetable,
  stub,
  stubFetch,
  stubPendingFetch,
  timetable,
} from '../helpers';
import type { Event } from '../../src/types';

const open = (id: string) => ({ params: { timetable: id }, query: {} });
const event = (fields: Partial<Event>) => stub<Event>(fields);

describe('calendar store', () => {
  let calendar: ReturnType<typeof useCalendarStore>;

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
      calendar.importSchedule(open(timetable.id));
      expect(calendar.currentPlan?.id).toBe(timetable.id);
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
      expect(calendar.currentPlan).toMatchObject({ whitelist: [] });
    });

    it('never shows the events or warning of the timetable opened before', () => {
      calendar.importSchedule(open(timetable.id));
      calendar.events = [event({ title: 'old' })];
      calendar.skippedEntries = 3;
      calendar.importSchedule(open(otherTimetable.id));
      expect(calendar.events).toEqual([]);
      expect(calendar.skippedEntries).toBe(0);
    });

    it('cancels the request of the timetable opened before', async () => {
      const { fetch, respond } = stubPendingFetch();
      calendar.importSchedule(open(timetable.id));
      const loading = calendar.showWeek('2026-11-16');
      calendar.importSchedule(open(otherTimetable.id));
      expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
      respond(Response.json({ events: [{ title: 'old' }] }));
      await loading;
      expect(calendar.events).toEqual([]);
    });
  });

  it('shows sunday when there are events on sunday', () => {
    calendar.events = [event({ start: '2026-11-14T10:00' })];
    expect(calendar.lastWeekday).toBe(6);
    calendar.events = [event({ start: '2026-11-15T10:00' })];
    expect(calendar.lastWeekday).toBe(7);
    calendar.events = [event({ start: '2026-11-10T10:00' })];
    expect(calendar.lastWeekday).toBe(5);
  });

  describe('showWeek', () => {
    beforeEach(() => {
      calendar.importSchedule(open(timetable.id));
    });

    it('keeps only the response of the last request', async () => {
      const { respond } = stubPendingFetch();
      const first = calendar.showWeek('2026-11-09');
      const second = calendar.showWeek('2026-11-16');
      respond(Response.json({ events: [{ title: 'new' }] }), 1);
      await second;
      respond(Response.json({ events: [{ title: 'old' }] }), 0);
      await first;

      expect(calendar.events).toEqual([{ title: 'new' }]);
      expect(calendar.week).toBe('2026-11-16');
    });

    it('shows the week right away and its events once loaded', async () => {
      const { respond } = stubPendingFetch();
      calendar.week = '2026-11-09';
      calendar.events = [event({ title: 'old' })];

      const loading = calendar.showWeek('2026-11-16');
      expect(calendar.week).toBe('2026-11-16');
      expect(calendar.events).toEqual([]);
      respond(Response.json({ events: [{ title: 'new' }] }));
      await loading;
      expect(calendar.events).toEqual([{ title: 'new' }]);
    });

    it('adds up quick moves to other weeks', () => {
      const { fetch } = stubPendingFetch();
      void calendar.showWeek('2026-11-09'); // week 46
      fetch.mockClear();

      void calendar.moveWeek(1);
      void calendar.moveWeek(1);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([
        `/api/splus/${timetable.id}/47`,
        `/api/splus/${timetable.id}/48`,
      ]);
    });

    it('keeps the number of entries that could not be read', async () => {
      stubFetch(() => Response.json({ events: [], skippedEntries: 3 }));
      await calendar.showWeek('2026-11-16');
      expect(calendar.skippedEntries).toBe(3);
    });

    it('resets the number when loading fails', async () => {
      calendar.skippedEntries = 3;
      stubFetch(() => new Response('', { status: 404 }));
      await calendar.showWeek('2026-11-16');
      expect(calendar.skippedEntries).toBe(0);
    });

    it('reports a missing timetable', async () => {
      stubFetch(() => new Response('', { status: 404 }));
      await calendar.showWeek();
      expect(useAppStore().errorQueue).toEqual([
        'Dieser Plan existiert nicht (mehr).',
      ]);
      expect(calendar.weekFailed).toBe(false);
    });

    it('remembers a failed week until it loads', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      stubFetch(() => {
        throw new TypeError('Failed to fetch');
      });
      await calendar.showWeek();
      expect(calendar.weekFailed).toBe(true);

      stubFetch(() => Response.json({ events: [] }));
      await calendar.showWeek();
      expect(calendar.weekFailed).toBe(false);
    });
  });
});
