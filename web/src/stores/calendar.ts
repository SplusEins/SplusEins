import { defineStore } from 'pinia';

import dayjs from '../lib/dayjs';
import { ApiError } from '../lib/api';
import { useAppStore } from './app';
import { usePlansStore } from './plans';
import {
  defaultWeek,
  firstDayFrom,
  formatDayjs,
  loadEvents,
  toCalendarEvent,
} from '../lib/events';
import { parseSources, planKey, sourcesToString } from '../lib/plans';
import { TIMETABLES_BY_ID } from '../lib/timetables';
import type { Plan } from '../lib/plans';
import type { LocationQuery, RouteParams } from 'vue-router';
import type { PlanEvent } from '../types';

/* the running request, a newer one aborts it */
let weekRequest: AbortController | undefined;

/* the open plan and its shown week */
export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    /**
     * Plan of the page, described by its URL: { name?, sources }
     */
    currentPlan: undefined as Plan | undefined,
    /**
     * Events
     */
    events: [] as PlanEvent[],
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
     * Open the plan of the route, e.g. /plan/se3,wpf:a.b?name=Mein%20Plan
     */
    openPlan({ params, query }: { params: RouteParams; query: LocationQuery }) {
      // never show events of the plan opened before
      weekRequest?.abort();
      this.events = [];
      this.nextLectureDay = undefined;
      this.planHasLectures = undefined;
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
