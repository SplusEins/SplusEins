import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TIMETABLES from '@spluseins/shared/timetables.json';
import { usePlansStore } from '../../src/stores/plans';
import {
  before,
  nextTimetable,
  otherNextTimetable,
  otherTimetable,
  stub,
  stubFetch,
  stubPendingFetch,
  timetable,
} from '../helpers';
import type { CustomTimetable, TimetableEntry } from '../../src/types';

const custom = (label: string, id = [timetable.id]) => ({
  id,
  label,
  whitelist: ['x'],
});
const entry = (id: string) => stub<TimetableEntry>({ id });

describe('plans store', () => {
  let plans: ReturnType<typeof usePlansStore>;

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
    plans.toggleFavoriteSchedule(entry('old_ss25'));
    plans.addCustomSchedule(custom('Alt', ['old_ss25']));
    plans.addCustomSchedule(custom('Gemischt', ['old_ss25', timetable.id]));
    expect(plans.forgetPastSemesters()).toBe('removed');
    expect(plans.favoriteIds).toEqual([timetable.id]);
    expect(plans.customTimetableLabels).toEqual(['Gemischt']);
  });

  it('moves favorites to their next semester', () => {
    plans.toggleFavoriteSchedule(entry(before(nextTimetable)));
    plans.toggleFavoriteSchedule(nextTimetable);
    plans.toggleFavoriteSchedule(entry(before(otherNextTimetable)));
    plans.toggleFavoriteSchedule(entry('gone_99_ss00'));
    expect(plans.forgetPastSemesters()).toBe('moved');
    expect(plans.favoriteIds).toEqual([
      nextTimetable.id,
      otherNextTimetable.id,
    ]);
  });

  it('keeps unknown timetables of the current semester', () => {
    const gone = `gone${timetable.id.slice(timetable.id.lastIndexOf('_'))}`;
    plans.toggleFavoriteSchedule(entry(gone));
    plans.addCustomSchedule(custom('Weg', [gone]));
    plans.forgetPastSemesters();
    expect(plans.favoriteIds).toEqual([gone]);
    expect(plans.customTimetableLabels).toEqual(['Weg']);
  });

  it('forgets broken personal timetables', () => {
    plans.customSchedules = stub<Record<string, CustomTimetable>>({
      Kaputt: stub<CustomTimetable>({ label: 'Kaputt' }),
      Null: stub<CustomTimetable>(null),
    });
    expect(plans.forgetPastSemesters()).toBeUndefined();
    expect(plans.customTimetableLabels).toEqual([]);
  });

  it('never overwrites a custom timetable', () => {
    plans.addCustomSchedule(custom('Mein Plan'));
    plans.addCustomSchedule(custom('Mein Plan', [otherTimetable.id]));
    expect(plans.customSchedules['Mein Plan']?.id).toEqual([timetable.id]);
  });

  it('knows the faculties of the saved timetables', () => {
    expect(plans.savedFaculties).toEqual([]);
    const law = TIMETABLES.find(({ faculty }) => faculty === 'Recht');
    plans.addCustomSchedule(custom('Mein Plan', [timetable.id, law?.id ?? '']));
    plans.toggleFavoriteSchedule(otherTimetable);
    expect(plans.savedFaculties).toEqual([timetable.faculty, 'Recht']);
  });

  describe('loadAgendaEvents', () => {
    it('keeps only the response of the last request', async () => {
      const { respond } = stubPendingFetch();
      plans.toggleFavoriteSchedule(timetable);

      const first = plans.loadAgendaEvents();
      const second = plans.loadAgendaEvents();
      respond(Response.json({ events: [{ title: 'new', meta: {} }] }), 1);
      await second;
      respond(Response.json({ events: [{ title: 'old', meta: {} }] }), 0);
      await first;

      expect(plans.agendaEvents.map(({ title }) => title)).toEqual(['new']);
      expect(plans.agendaFailed).toBe(false);
    });

    it('keeps the events of the other plans when one fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      stubFetch((url) =>
        url.includes(otherTimetable.id)
          ? new Response('', { status: 500 })
          : Response.json({ events: [{ title: 'ok', meta: {} }] }),
      );
      plans.toggleFavoriteSchedule(timetable);
      plans.toggleFavoriteSchedule(otherTimetable);

      await plans.loadAgendaEvents();

      expect(plans.agendaEvents.map(({ title }) => title)).toEqual(['ok']);
      expect(plans.agendaFailed).toBe(true);
    });
  });
});
