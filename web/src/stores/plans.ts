import { defineStore } from 'pinia';

import dayjs from '../lib/dayjs';
import { uniq } from '../lib/util';
import {
  defaultWeek,
  loadEvents,
  planColor,
  toCalendarEvent,
} from '../lib/events';
import { planKey, planLink, withCourse } from '../lib/plans';
import {
  CURRENT_SEMESTERS,
  TIMETABLES_BY_ID,
  nextSemesterId,
  semesterOf,
} from '../lib/timetables';
import type { Plan, Source } from '../lib/plans';
import type { CalendarEvent } from '../types';

/* the running request, a newer one aborts it */
let agendaRequest: AbortController | undefined;

/* the saved plans and their upcoming events */
export const usePlansStore = defineStore('plans', {
  state: () => ({
    /**
     * Saved plans, see lib/plans.ts. Only ids are saved, so that labels
     * stay current and timetables of past semesters can be dropped.
     */
    plans: [] as Plan[],
    /**
     * Events of all saved plans for this and next week
     */
    agendaEvents: [] as CalendarEvent[],
    /* whether a plan of the agenda could not be loaded */
    agendaFailed: false,
  }),
  getters: {
    planByKey: (state) => (key: string) =>
      state.plans.find((plan) => planKey(plan) === key),
    /* faculties of the saved plans */
    savedFaculties: (state): string[] => {
      const ids = state.plans.flatMap(({ sources }) =>
        sources.map(({ id }) => id),
      );
      return uniq(ids.map((id) => TIMETABLES_BY_ID.get(id)?.faculty)).filter(
        (faculty) => faculty !== undefined,
      );
    },
    /* whether the timetable is saved as a plan without name */
    isRemembered: (state) => (id: string) =>
      state.plans.some((plan) => !plan.name && plan.sources[0]?.id === id),
    hasPlans: (state) => state.plans.length > 0,
  },
  actions: {
    /**
     * Save the plan in place of the one with oldKey, or of the one with the
     * same key.
     */
    savePlan(oldKey: string | undefined, plan: Plan) {
      const keys = [oldKey, planKey(plan)];
      const index = this.plans.findIndex((p) => keys.includes(planKey(p)));
      this.plans = this.plans.filter((p) => !keys.includes(planKey(p)));
      this.plans.splice(index < 0 ? this.plans.length : index, 0, plan);
    },
    deletePlan(key: string) {
      this.plans = this.plans.filter((plan) => planKey(plan) !== key);
    },
    /* remember the timetable, or forget it */
    toggleRemembered(source: Source) {
      if (this.isRemembered(source.id)) {
        this.deletePlan(source.id);
      } else {
        this.savePlan(undefined, { sources: [source] });
      }
    },
    addCourse(key: string, sourceId: string, courseId: string) {
      const plan = this.planByKey(key);
      if (!plan) return;
      this.savePlan(key, withCourse(plan, sourceId, courseId));
    },
    /**
     * Move timetables of past semesters to their next semester with all
     * courses, forget the others and broken plans. Unknown
     * timetables of the current semester are kept, as they may come back
     * with the next update of timetables.json.
     * @returns 'moved' if a timetable was moved, 'removed' if only timetables
     * of past semesters were forgotten
     */
    forgetPastSemesters(): 'moved' | 'removed' | undefined {
      // saved data may be broken, so do not trust the types here
      const keep = (source: Source | undefined) => {
        const id = source?.id;
        return (
          typeof id === 'string' &&
          (TIMETABLES_BY_ID.has(id) || CURRENT_SEMESTERS.has(semesterOf(id)))
        );
      };
      const valid = this.plans.filter((plan) =>
        Array.isArray((plan as Plan | undefined)?.sources),
      );
      const pastSemester = valid.some((plan) =>
        plan.sources.some(
          (source) =>
            typeof (source as Source | undefined)?.id === 'string' &&
            !keep(source),
        ),
      );
      let moved = 0;
      const plans = valid.flatMap((plan): Plan[] => {
        const sources = plan.sources.flatMap((source): Source[] => {
          if (keep(source)) return [source];
          // picked courses, e.g. catch-up ones, are not needed in the next semester
          if ((source as Source | undefined)?.only) return [];
          // the courses of the next semester are others, so all are shown
          const next =
            typeof (source as Source | undefined)?.id === 'string' &&
            nextSemesterId(source.id);
          if (!next) return [];
          moved++;
          return [{ id: next }];
        });
        const unique = sources.filter(
          (source, i) => sources.findIndex(({ id }) => id === source.id) === i,
        );
        return unique.length > 0 ? [{ ...plan, sources: unique }] : [];
      });
      // e.g. the next semester was already remembered
      this.plans = plans.filter(
        (plan, i) => plans.findIndex((p) => planKey(p) === planKey(plan)) === i,
      );
      if (moved > 0) return 'moved';
      return pastSemester ? 'removed' : undefined;
    },

    /**
     * Request events of all saved plans for this and next week
     */
    async loadAgendaEvents() {
      agendaRequest?.abort();
      agendaRequest = new AbortController();
      const { signal } = agendaRequest;
      const week = dayjs(defaultWeek());
      const inTwoWeeks = (start: string) =>
        !dayjs(start).isBefore(week) &&
        dayjs(start).isBefore(week.add(2, 'week'));
      const perTimetable = await Promise.allSettled(
        this.plans.map(async (plan, i) => {
          const { events } = await loadEvents(plan, signal);
          return events
            .filter(({ start }) => inTwoWeeks(start))
            .map((event) => ({
              ...toCalendarEvent(event, plan),
              color: planColor(i),
              plan: planLink(plan),
            }));
        }),
      );
      // e.g. a plan was removed before the response arrived
      if (signal.aborted) return;
      // a failing plan must not hide the events of the others
      this.agendaFailed = perTimetable.some(
        (result) => result.status === 'rejected',
      );
      this.agendaEvents = perTimetable.flatMap((result) => {
        if (result.status === 'fulfilled') return result.value;
        console.error(
          'Error during API call for agenda events',
          result.reason instanceof Error ? result.reason.message : undefined,
        );
        return [];
      });
    },
  },
});
