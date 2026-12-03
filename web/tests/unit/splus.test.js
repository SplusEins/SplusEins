import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TIMETABLES from '../../src/assets/timetables.json';
import { useSplusStore } from '../../src/stores/splus';
import { useAppStore } from '../../src/stores/app';

const [timetable, otherTimetable] = TIMETABLES;
const custom = (label, id = [timetable.id]) => ({
  id,
  label,
  whitelist: ['x'],
});

describe('splus store', () => {
  let splus;

  beforeEach(() => {
    setActivePinia(createPinia());
    splus = useSplusStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('subscribed timetable', () => {
    it('is the first saved timetable', () => {
      splus.addFavoriteSchedule(timetable);
      splus.addCustomSchedule(custom('Mein Plan'));
      expect(splus.subscribedTimetable.id).toBe(timetable.id);
    });

    it('moves to the next timetable when it is removed', () => {
      splus.addFavoriteSchedule(timetable);
      splus.addCustomSchedule(custom('Mein Plan'));
      splus.removeFavoriteSchedule(timetable);
      expect(splus.subscribedTimetable.label).toBe('Mein Plan');

      splus.deleteCustomSchedule(custom('Mein Plan'));
      expect(splus.subscribedTimetable).toEqual({});
    });

    it('stays when another timetable is removed', () => {
      splus.addFavoriteSchedule(timetable);
      splus.addFavoriteSchedule(otherTimetable);
      splus.removeFavoriteSchedule(otherTimetable);
      expect(splus.subscribedTimetable.id).toBe(timetable.id);
    });

    it('stays on a personal timetable when it is edited', () => {
      splus.addCustomSchedule(custom('Mein Plan'));
      splus.addFavoriteSchedule(timetable);
      splus.replaceCustomSchedule(custom('Mein Plan'), custom('Neuer Plan'));
      expect(splus.subscribedTimetable.label).toBe('Neuer Plan');
      expect(splus.customTimetableLabels).toEqual(['Neuer Plan']);
    });
  });

  it('forgets timetables of past semesters', () => {
    splus.addFavoriteSchedule(timetable);
    splus.addFavoriteSchedule({ id: 'old_ss25' });
    splus.addCustomSchedule(custom('Alt', ['old_ss25']));
    splus.addCustomSchedule(custom('Gemischt', ['old_ss25', timetable.id]));
    splus.forgetPastSemesters();
    expect(splus.favoriteIds).toEqual([timetable.id]);
    expect(splus.customTimetableLabels).toEqual(['Gemischt']);
  });

  it('keeps unknown timetables of the current semester', () => {
    const gone = `gone${timetable.id.slice(timetable.id.lastIndexOf('_'))}`;
    splus.addFavoriteSchedule({ id: gone });
    splus.addCustomSchedule(custom('Weg', [gone]));
    splus.forgetPastSemesters();
    expect(splus.favoriteIds).toEqual([gone]);
    expect(splus.customTimetableLabels).toEqual(['Weg']);
  });

  it('forgets broken personal timetables', () => {
    splus.customSchedules = { Kaputt: { label: 'Kaputt' }, Null: null };
    splus.forgetPastSemesters();
    expect(splus.customTimetableLabels).toEqual([]);
  });

  it('adds each favorite only once', () => {
    splus.addFavoriteSchedule(timetable);
    splus.addFavoriteSchedule({ ...timetable });
    expect(splus.favoriteSchedules).toHaveLength(1);
  });

  it('never overwrites a custom timetable', () => {
    splus.addCustomSchedule(custom('Mein Plan'));
    splus.addCustomSchedule(custom('Mein Plan', [otherTimetable.id]));
    expect(splus.customSchedules['Mein Plan'].id).toEqual([timetable.id]);
  });

  describe('importSchedule', () => {
    it('opens a regular timetable', () => {
      splus.importSchedule({ params: { timetable: timetable.id }, query: {} });
      expect(splus.schedule.id).toBe(timetable.id);
      expect(splus.isCustomTimetable).toBe(false);
    });

    it('opens and saves a personal timetable', () => {
      splus.importSchedule({
        params: {},
        query: { v: '1', id: timetable.id, course: 'x', name: 'Mein Plan' },
      });
      expect(splus.schedule).toEqual({
        id: [timetable.id],
        label: 'Mein Plan',
        whitelist: ['x'],
      });
      expect(splus.isCustomTimetable).toBe(true);
      expect(splus.customTimetableLabels).toEqual(['Mein Plan']);
    });

    it('reads an empty course parameter as no courses', () => {
      splus.importSchedule({
        params: {},
        query: { v: '1', id: timetable.id, course: '', name: 'Leer' },
      });
      expect(splus.schedule.whitelist).toEqual([]);
    });

    it('never shows the events of the timetable opened before', () => {
      splus.importSchedule({ params: { timetable: timetable.id }, query: {} });
      splus.events = [{ title: 'old' }];
      splus.importSchedule({
        params: { timetable: otherTimetable.id },
        query: {},
      });
      expect(splus.events).toEqual([]);
    });

    it('never shows the warning of the timetable opened before', () => {
      splus.skippedEntries = 3;
      splus.importSchedule({
        params: { timetable: otherTimetable.id },
        query: {},
      });
      expect(splus.skippedEntries).toBe(0);
    });

    it('cancels the request of the timetable opened before', async () => {
      let respond;
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => (respond = resolve))),
      );
      splus.importSchedule({ params: { timetable: timetable.id }, query: {} });
      const loading = splus.showWeek('2026-11-16');
      splus.importSchedule({
        params: { timetable: otherTimetable.id },
        query: {},
      });
      expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
      respond(Response.json({ events: [{ title: 'old' }] }));
      await loading;
      expect(splus.events).toEqual([]);
    });
  });

  it('knows the faculties of the saved timetables', () => {
    expect(splus.savedFaculties).toEqual([]);
    const law = TIMETABLES.find(({ faculty }) => faculty === 'Recht');
    splus.addCustomSchedule(custom('Mein Plan', [timetable.id, law.id]));
    splus.addFavoriteSchedule(otherTimetable);
    expect(splus.savedFaculties).toEqual([timetable.faculty, 'Recht']);
  });

  it('groups the timetables by faculty, degree and semester', () => {
    const path = `${timetable.faculty} ${timetable.degree}`;
    expect(splus.getTimetablesAsTree[path][timetable.semester]).toContainEqual(
      expect.objectContaining({ id: timetable.id }),
    );
  });

  it('shows sunday when there are events on sunday', () => {
    splus.events = [{ start: '2026-11-14T10:00' }];
    expect(splus.lastWeekday).toBe(6);
    splus.events = [{ start: '2026-11-15T10:00' }];
    expect(splus.lastWeekday).toBe(7);
    splus.events = [{ start: '2026-11-10T10:00' }];
    expect(splus.lastWeekday).toBe(5);
  });

  describe('loadAgendaEvents', () => {
    it('keeps only the response of the last request', async () => {
      const responses = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => responses.push(resolve))),
      );
      splus.addFavoriteSchedule(timetable);

      const first = splus.loadAgendaEvents();
      const second = splus.loadAgendaEvents();
      responses[1](Response.json({ events: [{ title: 'new', meta: {} }] }));
      await second;
      responses[0](Response.json({ events: [{ title: 'old', meta: {} }] }));
      await first;

      expect(splus.agendaEvents.map(({ name }) => name)).toEqual(['new']);
      expect(splus.agendaFailed).toBe(false);
    });

    it('keeps the events of the other plans when one fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url) =>
          url.includes(otherTimetable.id)
            ? new Response('', { status: 500 })
            : Response.json({ events: [{ title: 'ok', meta: {} }] }),
        ),
      );
      splus.addFavoriteSchedule(timetable);
      splus.addFavoriteSchedule(otherTimetable);

      await splus.loadAgendaEvents();

      expect(splus.agendaEvents.map(({ name }) => name)).toEqual(['ok']);
      expect(splus.agendaFailed).toBe(true);
    });
  });

  describe('showWeek', () => {
    beforeEach(() => {
      splus.importSchedule({ params: { timetable: timetable.id }, query: {} });
    });

    it('keeps only the response of the last request', async () => {
      const responses = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => responses.push(resolve))),
      );

      const first = splus.showWeek('2026-11-09');
      const second = splus.showWeek('2026-11-16');
      responses[1](Response.json({ events: [{ title: 'new' }] }));
      await second;
      responses[0](Response.json({ events: [{ title: 'old' }] }));
      await first;

      expect(splus.events).toEqual([{ title: 'new' }]);
      expect(splus.week).toBe('2026-11-16');
    });

    it('shows the week right away and its events once loaded', async () => {
      let respond;
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => (respond = resolve))),
      );
      splus.week = '2026-11-09';
      splus.events = [{ title: 'old' }];

      const loading = splus.showWeek('2026-11-16');
      expect(splus.week).toBe('2026-11-16');
      expect(splus.events).toEqual([]);
      respond(Response.json({ events: [{ title: 'new' }] }));
      await loading;
      expect(splus.events).toEqual([{ title: 'new' }]);
    });

    it('adds up quick moves to other weeks', async () => {
      const fetch = vi.fn(() => new Promise(() => undefined));
      vi.stubGlobal('fetch', fetch);
      splus.showWeek('2026-11-09'); // week 46
      fetch.mockClear();

      splus.moveWeek(1);
      splus.moveWeek(1);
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
      await splus.showWeek('2026-11-16');
      expect(splus.skippedEntries).toBe(3);
    });

    it('reads a response without the number as 0', async () => {
      splus.skippedEntries = 3;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ events: [] })),
      );
      await splus.showWeek('2026-11-16');
      expect(splus.skippedEntries).toBe(0);
    });

    it('resets the number when loading fails', async () => {
      splus.skippedEntries = 3;
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('', { status: 404 })),
      );
      await splus.showWeek('2026-11-16');
      expect(splus.skippedEntries).toBe(0);
    });

    it('reports a missing timetable', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('', { status: 404 })),
      );
      await splus.showWeek();
      expect(useAppStore().errorQueue).toEqual([
        'Dieser Plan existiert nicht (mehr).',
      ]);
      expect(splus.weekFailed).toBe(false);
    });

    it('remembers a failed week until it loads', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
      );
      await splus.showWeek();
      expect(splus.weekFailed).toBe(true);

      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ events: [] })),
      );
      await splus.showWeek();
      expect(splus.weekFailed).toBe(false);
    });
  });
});
