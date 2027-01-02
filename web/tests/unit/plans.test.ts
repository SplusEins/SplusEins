import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import TIMETABLES from '@spluseins/shared/timetables.json';
import { usePlansStore } from '../../src/stores/plans';
import { planKey, type Plan } from '../../src/lib/plans';
import type { Source } from '../../../shared/sources';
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

const remembered = (id = timetable.id) => ({ sources: [{ id }] });
const named = (
  name: string,
  sources: Source[] = [{ id: timetable.id, only: ['x'] }],
) => ({ name, sources });
const keys = (plans: Plan[]) => plans.map(planKey);

describe('plans store', () => {
  let plans: ReturnType<typeof usePlansStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    plans = usePlansStore();
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('savePlan', () => {
    it('replaces the plan with the same key in place', () => {
      plans.toggleRemembered({ id: timetable.id });
      plans.toggleRemembered({ id: otherTimetable.id });
      const edited = { sources: [{ id: timetable.id, except: ['x'] }] };
      plans.savePlan(undefined, edited);
      expect(plans.plans).toEqual([edited, remembered(otherTimetable.id)]);
    });

    it('keeps the place of a renamed plan', () => {
      plans.savePlan(undefined, named('Mein Plan'));
      plans.toggleRemembered({ id: otherTimetable.id });
      plans.savePlan('Mein Plan', named('Neuer Plan'));
      expect(keys(plans.plans)).toEqual(['Neuer Plan', otherTimetable.id]);
    });

    it('replaces a plan which got the key of another', () => {
      plans.toggleRemembered({ id: timetable.id });
      plans.savePlan(undefined, named('Mein Plan'));
      plans.savePlan('Mein Plan', remembered());
      expect(plans.plans).toEqual([remembered()]);
    });
  });

  it('remembers a timetable only once', () => {
    plans.toggleRemembered({ id: timetable.id });
    expect(plans.isRemembered(timetable.id)).toBe(true);
    plans.savePlan(undefined, named('Mein Plan'));
    expect(plans.isRemembered(otherTimetable.id)).toBe(false);
    plans.toggleRemembered({ id: timetable.id });
    expect(plans.isRemembered(timetable.id)).toBe(false);
    expect(keys(plans.plans)).toEqual(['Mein Plan']);
  });

  it('adds a course to a plan', () => {
    plans.savePlan(undefined, named('Mein Plan'));
    plans.addCourse('Mein Plan', timetable.id, 'y');
    plans.addCourse('Mein Plan', otherTimetable.id, 'z');
    expect(plans.plans[0]?.sources).toEqual([
      { id: timetable.id, only: ['x', 'y'] },
      { id: otherTimetable.id, only: ['z'] },
    ]);
  });

  describe('forgetPastSemesters', () => {
    it('forgets timetables of past semesters', () => {
      plans.toggleRemembered({ id: timetable.id });
      plans.toggleRemembered({ id: 'old_ss25' });
      plans.savePlan(undefined, named('Alt', [{ id: 'old_ss25' }]));
      plans.savePlan(
        undefined,
        named('Gemischt', [{ id: 'old_ss25' }, { id: timetable.id }]),
      );
      expect(plans.forgetPastSemesters()).toBe('removed');
      expect(plans.plans).toEqual([
        remembered(),
        named('Gemischt', [{ id: timetable.id }]),
      ]);
    });

    it('moves remembered timetables to their next semester', () => {
      const [first, second] = [nextTimetable, otherNextTimetable];
      plans.toggleRemembered({ id: before(first) });
      plans.toggleRemembered({ id: first.id });
      plans.toggleRemembered({ id: before(second) });
      plans.toggleRemembered({ id: 'gone_99_ss00' });
      expect(plans.forgetPastSemesters()).toBe('moved');
      expect(plans.plans).toEqual([
        remembered(first.id),
        remembered(second.id),
      ]);
    });

    it('moves the timetables of named plans with all courses', () => {
      const [first, second] = [nextTimetable, otherNextTimetable];
      plans.savePlan(
        undefined,
        named('Mein Plan', [
          { id: before(first), except: ['x'] },
          { id: before(second), only: ['y'] },
          { id: 'wpf_ss00' },
        ]),
      );
      expect(plans.forgetPastSemesters()).toBe('moved');
      expect(plans.plans).toEqual([named('Mein Plan', [{ id: first.id }])]);
    });

    it('keeps unknown timetables of the current semester', () => {
      const gone = `gone${timetable.id.slice(timetable.id.lastIndexOf('_'))}`;
      plans.toggleRemembered({ id: gone });
      plans.forgetPastSemesters();
      expect(plans.plans).toEqual([remembered(gone)]);
    });

    it('forgets broken plans', () => {
      plans.plans = stub<Plan[]>([
        stub<Plan>({ name: 'Kaputt' }),
        stub<Plan>(null),
        stub<Plan>({ sources: [stub<Source>(null)] }),
      ]);
      expect(plans.forgetPastSemesters()).toBeUndefined();
      expect(plans.plans).toEqual([]);
    });
  });

  it('finds the saved version of a timetable', () => {
    const hidden = { sources: [{ id: timetable.id, except: ['x'] }] };
    plans.savePlan(undefined, hidden);
    expect(plans.planByKey(timetable.id)).toEqual(hidden);
    expect(plans.planByKey(otherTimetable.id)).toBeUndefined();
  });

  it('knows the faculties of the saved plans', () => {
    expect(plans.savedFaculties).toEqual([]);
    const law = TIMETABLES.find(({ faculty }) => faculty === 'Recht');
    plans.savePlan(
      undefined,
      named('Mein Plan', [{ id: timetable.id }, { id: law?.id ?? '' }]),
    );
    plans.toggleRemembered({ id: otherTimetable.id });
    expect(plans.savedFaculties).toEqual([timetable.faculty, 'Recht']);
  });

  describe('loadAgendaEvents', () => {
    // on weekends the agenda starts with the next week
    beforeEach(() => vi.setSystemTime(new Date('2026-11-10T12:00:00Z')));
    afterEach(() => vi.useRealTimers());

    it('keeps only the response of the last request', async () => {
      const { respond } = stubPendingFetch();
      plans.toggleRemembered({ id: timetable.id });

      const first = plans.loadAgendaEvents();
      const second = plans.loadAgendaEvents();
      respond(
        Response.json({
          events: [{ title: 'new', meta: {} }],
        }),
        1,
      );
      await second;
      respond(
        Response.json({
          events: [{ title: 'old', meta: {} }],
        }),
        0,
      );
      await first;

      expect(plans.agendaEvents.map(({ title }) => title)).toEqual(['new']);
      expect(plans.agendaFailed).toBe(false);
    });

    it('keeps the events of the other plans when one fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      stubFetch((url) =>
        url.includes(otherTimetable.id)
          ? new Response('', { status: 500 })
          : Response.json({
              events: [{ title: 'ok', meta: {} }],
            }),
      );
      plans.toggleRemembered({ id: timetable.id });
      plans.toggleRemembered({ id: otherTimetable.id });

      await plans.loadAgendaEvents();

      expect(plans.agendaEvents.map(({ title }) => title)).toEqual(['ok']);
      expect(plans.agendaFailed).toBe(true);
    });
  });
});
