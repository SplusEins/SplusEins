import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCalendarStore } from '../../src/stores/calendar';
import { usePlansStore } from '../../src/stores/plans';
import { useAppStore } from '../../src/stores/app';
import type { Source } from '../../src/lib/plans';
import {
  otherTimetable,
  stub,
  stubFetch,
  stubPendingFetch,
  timetable,
} from '../helpers';
import type { PlanEvent } from '../../src/types';

const event = (fields: Partial<PlanEvent>) => stub<PlanEvent>(fields);
const remembered = (id = timetable.id) => ({ sources: [{ id }] });
const named = (
  name: string,
  sources: Source[] = [{ id: timetable.id, only: ['x'] }],
) => ({ name, sources });

describe('calendar store', () => {
  let calendar: ReturnType<typeof useCalendarStore>;
  const open = (sources: string, name?: string) =>
    calendar.openPlan({ params: { sources }, query: name ? { name } : {} });

  beforeEach(() => {
    setActivePinia(createPinia());
    calendar = useCalendarStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('openPlan', () => {
    it('opens a timetable', () => {
      open(timetable.id);
      expect(calendar.currentPlan).toEqual(remembered());
      expect(usePlansStore().plans).toEqual([]);
    });

    it('opens a shared plan with a name without saving it', () => {
      open(`${timetable.id}:x,unknown`, 'Mein Plan');
      expect(calendar.currentPlan).toEqual(named('Mein Plan'));
      expect(usePlansStore().plans).toEqual([]);
    });

    it('opens nothing without known timetables', () => {
      open('unknown');
      expect(calendar.currentPlan).toBeUndefined();
    });

    it('never shows the events or warning of the plan opened before', () => {
      open(timetable.id);
      calendar.events = [event({ title: 'old' })];
      calendar.skippedEntries = 3;
      open(otherTimetable.id);
      expect(calendar.events).toBeUndefined();
      expect(calendar.skippedEntries).toBe(0);
    });

    it('cancels the request of the plan opened before', async () => {
      const { fetch, respond } = stubPendingFetch();
      open(timetable.id);
      const loading = calendar.load();
      open(otherTimetable.id);
      expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
      respond(Response.json({ events: [{ title: 'old' }] }));
      await loading;
      expect(calendar.events).toBeUndefined();
    });
  });

  describe('unsavedState', () => {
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
    calendar.week = '2026-11-09';
    calendar.events = [event({ start: '2026-11-14T10:00' })];
    expect(calendar.lastWeekday).toBe(6);
    calendar.events = [event({ start: '2026-11-15T10:00' })];
    expect(calendar.lastWeekday).toBe(7);
    calendar.events = [event({ start: '2026-11-10T10:00' })];
    expect(calendar.lastWeekday).toBe(5);
  });

  it('shows the events of the week and finds the next event', () => {
    calendar.week = '2026-11-09';
    expect(calendar.planHasEvents).toBeUndefined();
    calendar.events = [
      event({ title: 'now', start: '2026-11-10T10:00:00.000Z' }),
      event({
        title: 'cancelled',
        start: '2026-11-17T10:00:00.000Z',
        change: 'cancelled',
      }),
      event({ title: 'later', start: '2026-11-24T10:00:00.000Z' }),
    ];
    expect(calendar.weekEvents.map(({ title }) => title)).toEqual(['now']);
    expect(calendar.nextEventDay).toBe('2026-11-24');
    expect(calendar.planHasEvents).toBe(true);
  });

  describe('load', () => {
    beforeEach(() => {
      open(timetable.id);
    });

    it('loads the whole semester of the plan', async () => {
      const fetch = stubFetch(() =>
        Response.json({ events: [{ title: 'new' }], skippedEntries: 3 }),
      );
      await calendar.load();
      expect(fetch.mock.calls[0]?.[0]).toBe(`/api/events/${timetable.id}`);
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
