import { defineStore } from 'pinia';

import dayjs from '../lib/dayjs';
import { ApiError } from '../lib/api';
import { useAppStore } from './app';
import { usePlansStore } from './plans';
import {
  isCustomTimetable,
  timetableDisplayName,
  truncateText,
} from '../lib/util';
import {
  defaultWeek,
  formatDayjs,
  loadEvents,
  toCalendarEvent,
} from '../lib/events';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import type { LocationQuery, RouteParams } from 'vue-router';
import type { AnyTimetable, CalendarEvent, Event } from '../types';

/* the values of a query parameter, which may be given several times */
function strings(value: LocationQuery[string] | undefined): string[] {
  return ([] as (string | null)[])
    .concat(value || [])
    .filter((item) => item !== null);
}

/* the running request, a newer one aborts it */
let planRequest: AbortController | undefined;

/* the open timetable and its shown week */
export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    /**
     * Current timetable, either one of TIMETABLES or customTimetable.
     */
    currentPlan: undefined as AnyTimetable | undefined,
    /**
     * Events of the whole semester, undefined until they are loaded
     */
    events: undefined as Event[] | undefined,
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
    /** Day of the first lecture after the shown week, e.g. '2026-09-21' */
    nextLectureDay: (state) => {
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
    /** Whether the plan has any lectures, undefined until it is loaded */
    planHasLectures: (state) =>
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
    /**
     * @return The events as timestamp-aware dayspan calendar event inputs.
     * @see https://clickermonkey.github.io/dayspan/docs/interfaces/eventinput.html
     */
    getCalendarEvents(): CalendarEvent[] {
      return this.weekEvents.map((event) =>
        toCalendarEvent(event, this.currentPlan),
      );
    },
    isCustomTimetable: (state) => {
      return isCustomTimetable(state.currentPlan);
    },
    // pass maxLabelLength to truncate for space-constrained UI (see timetableDisplayName)
    currentPlanName:
      (state) =>
      (maxLabelLength = Infinity) => {
        if (!state.currentPlan) return '';
        return isCustomTimetable(state.currentPlan)
          ? truncateText(state.currentPlan.label, maxLabelLength)
          : timetableDisplayName(state.currentPlan, maxLabelLength);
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
     * Import timetable from route and set as current timetable.
     */
    importSchedule({
      params,
      query,
    }: {
      params: RouteParams;
      query: LocationQuery;
    }) {
      // never show events of the timetable opened before
      planRequest?.abort();
      this.events = undefined;
      this.skippedEntries = 0;

      switch (parseFloat(String(query.v))) {
        case 1: {
          // query parameters are arrays only if they are given multiple times
          const whitelist = strings(query.course);
          const id = strings(query.id);
          const label = String(query.name || '');
          const customTimetable = { id, label, whitelist };

          usePlansStore().addCustomSchedule(customTimetable);
          this.currentPlan = customTimetable;
          break;
        }
        default: {
          if (query.v !== undefined) {
            console.log('unsupported custom timetable query version', query);
          }

          // standard, no filters
          this.currentPlan = TIMETABLES_BY_ID.get(String(params.timetable));
        }
      }
    },
  },
});
