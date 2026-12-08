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
  firstDayFrom,
  formatDayjs,
  loadEvents,
  toCalendarEvent,
} from '../lib/events';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import type { LocationQuery, RouteParams } from 'vue-router';
import type { AnyTimetable, Event } from '../types';

/* the values of a query parameter, which may be given several times */
function strings(value: LocationQuery[string] | undefined): string[] {
  return ([] as (string | null)[])
    .concat(value || [])
    .filter((item) => item !== null);
}

/* the running request, a newer one aborts it */
let weekRequest: AbortController | undefined;

/* the open timetable and its shown week */
export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    /**
     * Current timetable, either one of TIMETABLES or customTimetable.
     */
    currentPlan: undefined as AnyTimetable | undefined,
    /**
     * Events
     */
    events: [] as Event[],
    /**
     * Currently viewed week as a date string. The date string specifies the first day of that week.
     */
    week: defaultWeek(),
    /**
     * Day of the first lecture after the viewed week, e.g. '2026-09-21'
     */
    nextLectureDay: undefined as string | undefined,
    /**
     * Whether the viewed plan has any lectures, undefined until it is loaded
     */
    planHasLectures: undefined as boolean | undefined,
    /**
     * Number of entries of the viewed plan that could not be read
     */
    skippedEntries: 0,
    /* whether the shown week could not be loaded */
    weekFailed: false,
  }),
  getters: {
    /** Whether the week of today (or the next one on weekends) is shown */
    showsCurrentWeek: (state) => state.week === defaultWeek(),
    /**
     * Last day of the week to show: Friday, or the last day with events on the weekend
     * (1: Monday, 7: Sunday)
     */
    lastWeekday: (state) => {
      return Math.max(
        5,
        ...state.events.map(({ start }) => dayjs(start).isoWeekday()),
      );
    },
    /**
     * @return The events as timestamp-aware dayspan calendar event inputs.
     * @see https://clickermonkey.github.io/dayspan/docs/interfaces/eventinput.html
     */
    getCalendarEvents: (state) => {
      return state.events.map((event) =>
        toCalendarEvent(event, state.currentPlan),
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
     * Show the given week right away and its events once they are loaded.
     * @param week first day of the week, e.g. '2026-11-16'
     */
    async showWeek(week = defaultWeek()) {
      if (week !== this.week) {
        this.week = week;
        this.events = [];
        this.planHasLectures = undefined;
      }
      weekRequest?.abort();
      weekRequest = new AbortController();
      const { signal } = weekRequest;
      try {
        if (!this.currentPlan) throw new Error('no timetable selected');
        const { events, weeksWithLectures, skippedEntries } = await loadEvents(
          this.currentPlan,
          dayjs(week).isoWeek(),
          signal,
        );
        // e.g. the user switched to the next week before the response arrived
        if (signal.aborted) return;
        this.events = events;
        this.nextLectureDay = firstDayFrom(
          weeksWithLectures,
          dayjs(week).add(1, 'week'),
        );
        this.planHasLectures = weeksWithLectures.length > 0;
        this.skippedEntries = skippedEntries;
        this.weekFailed = false;
      } catch (error) {
        if (signal.aborted) return;
        this.events = [];
        this.nextLectureDay = undefined;
        this.planHasLectures = undefined;
        this.skippedEntries = 0;
        const notFound = error instanceof ApiError && error.status === 404;
        // a missing plan does not come back when loading again
        this.weekFailed = !notFound;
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
      return this.showWeek(formatDayjs(week));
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
      weekRequest?.abort();
      this.events = [];
      this.nextLectureDay = undefined;
      this.planHasLectures = undefined;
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
