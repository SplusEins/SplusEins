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
      expect(calendar.events).toBeUndefined();
      expect(calendar.skippedEntries).toBe(0);
    });

    it('cancels the request of the timetable opened before', async () => {
      const { fetch, respond } = stubPendingFetch();
      calendar.importSchedule(open(timetable.id));
      const loading = calendar.load();
      calendar.importSchedule(open(otherTimetable.id));
      expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
      respond(Response.json({ events: [{ title: 'old' }] }));
      await loading;
      expect(calendar.events).toBeUndefined();
    });
  });

  it('shows sunday when there are events on sunday', () => {
    calendar.week = '2026-11-09';
    calendar.events = [event({ start: '2026-11-14T10:00' })];
    expect(calendar.lastWeekday).toBe(6);
    calendar.events = [event({ start: '2026-11-15T10:00' })];
    expect(calendar.lastWeekday).toBe(7);
    calendar.events = [event({ start: '2026-11-10T10:00' })];
    expect(calendar.lastWeekday).toBe(5);
  });

  it('shows the events of the week and finds the next lecture', () => {
    calendar.week = '2026-11-09';
    expect(calendar.planHasLectures).toBeUndefined();
    calendar.events = [
      event({ title: 'now', start: '2026-11-10T10:00' }),
      event({
        title: 'cancelled',
        start: '2026-11-17T10:00',
        change: 'cancelled',
      }),
      event({ title: 'later', start: '2026-11-24T10:00' }),
    ];
    expect(calendar.weekEvents.map(({ title }) => title)).toEqual(['now']);
    expect(calendar.nextLectureDay).toBe('2026-11-24');
    expect(calendar.planHasLectures).toBe(true);
  });

  describe('load', () => {
    beforeEach(() => {
      calendar.importSchedule(open(timetable.id));
    });

    it('loads the whole semester of the timetable', async () => {
      const fetch = stubFetch(() =>
        Response.json({ events: [{ title: 'new' }], skippedEntries: 3 }),
      );
      await calendar.load();
      expect(fetch.mock.calls[0]?.[0]).toBe(`/api/splus/${timetable.id}`);
      expect(calendar.events).toEqual([{ title: 'new' }]);
      expect(calendar.skippedEntries).toBe(3);
    });

    it('keeps the shown events when loading again fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      calendar.events = [event({ title: 'shown' })];
      stubFetch(() => new Response('', { status: 503 }));
      await calendar.load();
      expect(calendar.events).toEqual([{ title: 'shown' }]);
    });

    it('reports a missing timetable', async () => {
      stubFetch(() => new Response('', { status: 404 }));
      await calendar.load();
      expect(useAppStore().errorQueue).toEqual([
        'Dieser Plan existiert nicht (mehr).',
      ]);
      expect(calendar.loadFailed).toBe(false);
    });

    it('remembers a failed plan until it loads', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      stubFetch(() => {
        throw new TypeError('Failed to fetch');
      });
      await calendar.load();
      expect(calendar.loadFailed).toBe(true);

      stubFetch(() => Response.json({ events: [] }));
      await calendar.load();
      expect(calendar.loadFailed).toBe(false);
    });
  });
});
