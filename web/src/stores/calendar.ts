import { defineStore } from 'pinia';

import dayjs from '../lib/dayjs';
import { ApiError } from '../lib/api';
import { useAppStore } from './app';
import { usePlansStore } from './plans';
import {
  defaultWeek,
  formatDayjs,
  loadEvents,
  toCalendarEvent,
} from '../lib/events';
import { parseSources, planKey, sourcesToString } from '../lib/plans';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import type { Plan } from '../lib/plans';
import type { LocationQuery, RouteParams } from 'vue-router';
import type { CalendarEvent, PlanEvent } from '../types';

/* the running request, a newer one aborts it */
let planRequest: AbortController | undefined;

/* the open plan and its shown week */
export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    /**
     * Plan of the page, described by its URL: { name?, sources }
     */
    currentPlan: undefined as Plan | undefined,
    /**
     * Events of the whole semester, undefined until they are loaded
     */
    events: undefined as PlanEvent[] | undefined,
    /**
     * Currently viewed week as a date string. The date string specifies the first day of that week.
     */
    week: defaultWeek(),
    /**
     * Number of entries of the viewed plan that could not be read
     */
    skippedEntries: 0,
    /* whether the plan could not be loaded */
    loadFailed: false,
  }),
  getters: {
    /** Events of the shown week */
    weekEvents: (state) => {
      const week = dayjs(state.week);
      return (state.events ?? []).filter(({ start }) =>
        dayjs(start).isSame(week, 'isoWeek'),
      );
    },
    /** Day of the first event after the shown week, e.g. '2026-09-21' */
    nextEventDay: (state) => {
      // ISO timestamps in UTC compare as strings
      const next = dayjs(state.week).add(1, 'week').toISOString();
      const first = (state.events ?? [])
        .filter(({ change, start }) => change !== 'cancelled' && start >= next)
        .reduce<string | undefined>(
          (min, { start }) => (min === undefined || start < min ? start : min),
          undefined,
        );
      return first && formatDayjs(dayjs(first));
    },
    /** Whether the plan has any events, undefined until it is loaded */
    planHasEvents: (state) =>
      state.events?.some(({ change }) => change !== 'cancelled'),
    /** Whether the week of today (or the next one on weekends) is shown */
    showsCurrentWeek: (state) => state.week === defaultWeek(),
    /**
     * Last day of the week to show: Friday, or the last day with events on the weekend
     * (1: Monday, 7: Sunday)
     */
    lastWeekday(): number {
      return Math.max(
        5,
        ...this.weekEvents.map(({ start }) => dayjs(start).isoWeekday()),
      );
    },
    /** Events of the shown week with their colors */
    getCalendarEvents(): CalendarEvent[] {
      return this.weekEvents.map((event) =>
        toCalendarEvent(event, this.currentPlan),
      );
    },
    /* the saved plan with the key of the open one */
    savedPlan(): Plan | undefined {
      return (
        this.currentPlan && usePlansStore().planByKey(planKey(this.currentPlan))
      );
    },
    /**
     * 'changed' if the open plan differs from the saved one with its key,
     * 'unsaved' if it has a name or selected courses and is not saved
     */
    unsavedState(): 'changed' | 'unsaved' | undefined {
      if (!this.currentPlan) return undefined;
      const { name, sources } = this.currentPlan;
      if (!this.savedPlan) {
        const selected =
          sources.length === 1 && (sources[0]?.except ?? sources[0]?.only);
        return name || selected ? 'unsaved' : undefined;
      }
      return sourcesToString(this.savedPlan.sources) ===
        sourcesToString(sources)
        ? undefined
        : 'changed';
    },
  },
  actions: {
    /**
     * Load the events of the semester of the current plan.
     */
    async load() {
      planRequest?.abort();
      planRequest = new AbortController();
      const { signal } = planRequest;
      try {
        if (!this.currentPlan) throw new Error('no timetable selected');
        const { events, skippedEntries } = await loadEvents(
          this.currentPlan,
          signal,
        );
        // e.g. the user opened another plan before the response arrived
        if (signal.aborted) return;
        this.events = events;
        this.skippedEntries = skippedEntries;
        this.loadFailed = false;
      } catch (error) {
        if (signal.aborted) return;
        const notFound = error instanceof ApiError && error.status === 404;
        // a missing plan does not come back when loading again
        this.loadFailed = !notFound;
        if (notFound) {
          useAppStore().enqueueError('Dieser Plan existiert nicht (mehr).');
        } else {
          useAppStore().reportLoadError('Stundenplan', error);
        }
      }
    },
    /**
     * Show the week `weeks` weeks after the shown one.
     */
    moveWeek(weeks: number) {
      const week = dayjs(this.week).add(weeks, 'week');
      this.week = formatDayjs(week);
    },
    /**
     * Open the plan of the route, e.g. /plan/se3,wpf:a.b?name=Mein%20Plan
     */
    openPlan({ params, query }: { params: RouteParams; query: LocationQuery }) {
      // never show events of the plan opened before
      planRequest?.abort();
      this.events = undefined;
      this.skippedEntries = 0;

      const sources = parseSources(
        typeof params.sources === 'string' ? params.sources : '',
      ).filter(({ id }) => TIMETABLES_BY_ID.has(id));
      if (sources.length === 0) {
        this.currentPlan = undefined;
        return;
      }
      const name = typeof query.name === 'string' ? query.name : '';
      this.currentPlan = name ? { name, sources } : { sources };
    },
  },
});
