import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TIMETABLES from '../../src/assets/timetables.json';
import { usePlansStore } from '../../src/stores/plans';

const [timetable, otherTimetable] = TIMETABLES;
// a current timetable and its id in the semester before, e.g. 'inf_2_ws26' and 'inf_1_ss00'
const nextTimetables = TIMETABLES.filter(({ id }) => /_[2-9]_[^_]+$/.test(id));
const before = ({ id }) =>
  id.replace(/_(\d)_[^_]+$/, (_, n) => `_${Number(n) - 1}_ss00`);
const custom = (label, id = [timetable.id]) => ({
  id,
  label,
  whitelist: ['x'],
});

describe('plans store', () => {
  let plans;

  beforeEach(() => {
    setActivePinia(createPinia());
    plans = usePlansStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('forgets timetables of past semesters', () => {
    plans.toggleFavoriteSchedule(timetable);
    plans.toggleFavoriteSchedule({ id: 'old_ss25' });
    plans.addCustomSchedule(custom('Alt', ['old_ss25']));
    plans.addCustomSchedule(custom('Gemischt', ['old_ss25', timetable.id]));
    expect(plans.forgetPastSemesters()).toBe('removed');
    expect(plans.favoriteIds).toEqual([timetable.id]);
    expect(plans.customTimetableLabels).toEqual(['Gemischt']);
  });

  it('moves favorites to their next semester', () => {
    const [first, second] = nextTimetables;
    plans.toggleFavoriteSchedule({ id: before(first) });
    plans.toggleFavoriteSchedule({ id: first.id });
    plans.toggleFavoriteSchedule({ id: before(second) });
    plans.toggleFavoriteSchedule({ id: 'gone_99_ss00' });
    expect(plans.forgetPastSemesters()).toBe('moved');
    expect(plans.favoriteIds).toEqual([first.id, second.id]);
  });

  it('keeps unknown timetables of the current semester', () => {
    const gone = `gone${timetable.id.slice(timetable.id.lastIndexOf('_'))}`;
    plans.toggleFavoriteSchedule({ id: gone });
    plans.addCustomSchedule(custom('Weg', [gone]));
    plans.forgetPastSemesters();
    expect(plans.favoriteIds).toEqual([gone]);
    expect(plans.customTimetableLabels).toEqual(['Weg']);
  });

  it('forgets broken personal timetables', () => {
    plans.customSchedules = { Kaputt: { label: 'Kaputt' }, Null: null };
    expect(plans.forgetPastSemesters()).toBeUndefined();
    expect(plans.customTimetableLabels).toEqual([]);
  });

  it('never overwrites a custom timetable', () => {
    plans.addCustomSchedule(custom('Mein Plan'));
    plans.addCustomSchedule(custom('Mein Plan', [otherTimetable.id]));
    expect(plans.customSchedules['Mein Plan'].id).toEqual([timetable.id]);
  });

  it('knows the faculties of the saved timetables', () => {
    expect(plans.savedFaculties).toEqual([]);
    const law = TIMETABLES.find(({ faculty }) => faculty === 'Recht');
    plans.addCustomSchedule(custom('Mein Plan', [timetable.id, law.id]));
    plans.toggleFavoriteSchedule(otherTimetable);
    expect(plans.savedFaculties).toEqual([timetable.faculty, 'Recht']);
  });

  describe('loadAgendaEvents', () => {
    it('keeps only the response of the last request', async () => {
      const responses = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((resolve) => responses.push(resolve))),
      );
      plans.toggleFavoriteSchedule(timetable);

      const first = plans.loadAgendaEvents();
      const second = plans.loadAgendaEvents();
      responses[1](Response.json({ events: [{ title: 'new', meta: {} }] }));
      await second;
      responses[0](Response.json({ events: [{ title: 'old', meta: {} }] }));
      await first;

      expect(plans.agendaEvents.map(({ name }) => name)).toEqual(['new']);
      expect(plans.agendaFailed).toBe(false);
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
      plans.toggleFavoriteSchedule(timetable);
      plans.toggleFavoriteSchedule(otherTimetable);

      await plans.loadAgendaEvents();

      expect(plans.agendaEvents.map(({ name }) => name)).toEqual(['ok']);
      expect(plans.agendaFailed).toBe(true);
    });
  });
});
