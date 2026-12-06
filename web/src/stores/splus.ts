import { defineStore } from 'pinia';

import dayjs from '../lib/dayjs';
import { ApiError, apiGet } from '../lib/api';
import TIMETABLES from '../assets/timetables.json';
import { useAppStore } from './app';
import { uniq } from '../lib/util';
import {
  TIMETABLES_BY_ID,
  parseSources,
  planDisplayName,
  planKey,
  planLink,
  sourcesToString,
  withCourse,
} from '../lib/plans';
import type { Plan, Source } from '../lib/plans';
import type { Dayjs } from 'dayjs';
import type { LocationQuery, RouteParams } from 'vue-router';
import type {
  AgendaEvent,
  CalendarEvent,
  Event,
  Lecture,
  PlanEvents,
  TimetableEntry,
} from '../types';

// 20 evenly spread hues, the first ten are 36° apart
const COURSE_COLORS = [
  '#266EC3',
  '#93640C',
  '#9A4A9B',
  '#198534',
  '#B44821',
  '#0D7B94',
  '#715ABE',
  '#72740C',
  '#B14166',
  '#068074',
  '#5464C4',
  '#856C02',
  '#A84482',
  '#0F825E',
  '#A55702',
  '#0B77A9',
  '#8851B0',
  '#557D09',
  '#B54247',
  '#0A7E84',
];

// colours courses in the week view, and plans in the agenda and its chips
export function planColor(index: number): string {
  return COURSE_COLORS[index % COURSE_COLORS.length] ?? '#616161';
}

function toCalendarEvent(event: Event): CalendarEvent {
  return {
    id: event.id,
    name: event.title,
    start: dayjs(event.start).format('YYYY-MM-DD HH:mm'),
    end: dayjs(event.end).format('YYYY-MM-DD HH:mm'),
    location: event.location,
    rooms: event.rooms,
    lecturer: event.meta.organiserName,
    info: event.meta.description,
    sources: event.sources,
    // grey for responses cached before the API sent colorIndex
    courseColor:
      event.colorIndex === undefined ? '#616161' : planColor(event.colorIndex),
  };
}

const formatDayjs = (date: Dayjs) => {
  return date.format('YYYY-MM-DD');
};

function defaultWeek() {
  // if the user is looking at today and is on Sat/Sun, peek to the next week
  if (dayjs().isoWeekday() === 6 || dayjs().isoWeekday() === 7) {
    return formatDayjs(dayjs().startOf('isoWeek').add(1, 'week'));
  } else {
    return formatDayjs(dayjs().startOf('isoWeek'));
  }
}

/* the first of the days, e.g. '2026-09-21', which is not before `from` */
const firstDayFrom = (days: string[], from: Dayjs) =>
  days.filter((day) => !dayjs(day).isBefore(from, 'day')).sort()[0];

/**
 * @returns the events of the plan in the given weeks, the day of the first
 *   lecture of each week of the semester with lectures, e.g. ['2026-09-21'],
 *   and the number of entries the server could not read
 */
export async function loadEvents(
  plan: Plan,
  weeks: number | string,
  signal?: AbortSignal,
): Promise<PlanEvents> {
  const data = await apiGet<PlanEvents>(
    `/api/splus/${sourcesToString(plan.sources)}/${weeks}`,
    signal,
  );
  return {
    events: data?.events ?? [],
    weeksWithLectures: data?.weeksWithLectures ?? [],
    // responses cached by the service worker before the field existed lack it
    skippedEntries: data?.skippedEntries ?? 0,
  };
}

/**
 * Return all unique lectures for the given timetable.
 */
export async function loadUniqueLectures(
  timetable: TimetableEntry,
): Promise<Lecture[]> {
  return (await apiGet<Lecture[]>(`/api/splus/${timetable.id}/lectures`)) ?? [];
}

// every timetable id ends with its semester, e.g. '_ws26'
const semesterOf = (id: string) => /_[^_]+$/.exec(id)?.[0];
// all timetables share the term of the last sked_parser run
export const CURRENT_TERM = TIMETABLES[0]?.id.slice(-4).toUpperCase();
const CURRENT_SEMESTERS = new Set(TIMETABLES.map(({ id }) => semesterOf(id)));

// e.g. " informatik se 3", so " se" matches the start of a word
const searchText = (text: unknown) =>
  ` ${String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')}`;

/* the running requests, a newer one aborts them */
let weekRequest: AbortController | undefined;
let agendaRequest: AbortController | undefined;

export const useSplusStore = defineStore('splus', {
  state: () => ({
    /**
     * Plan of the page, described by its URL: { name?, sources }
     */
    schedule: undefined as Plan | undefined,
    /**
     * Saved plans, see lib/plans.ts. Only ids are saved, so that labels
     * stay current and timetables of past semesters can be dropped.
     */
    plans: [] as Plan[],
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
    /**
     * Events of all saved plans for this and next week
     */
    agendaEvents: [] as AgendaEvent[],
    /* whether a plan of the agenda could not be loaded */
    agendaFailed: false,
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
      return state.events.map(toCalendarEvent);
    },
    /**
     * Group the timetables: { 'faculty degree': { semester: timetables } }
     */
    getTimetablesAsTree: () => {
      const tree: Record<string, Record<string, TimetableEntry[]>> = {};
      TIMETABLES.forEach((timetable) => {
        const semesters = (tree[`${timetable.faculty} ${timetable.degree}`] ??=
          {});
        (semesters[timetable.semester] ??= []).push(timetable);
      });
      return tree;
    },
    /**
     * Timetables where every query word starts a word of label, faculty,
     * degree or semester, those matching in the label first.
     */
    searchTimetables: () => (query: string) => {
      // skip "sem" or "semester" as in "3. Semester", but keep "se" for "SE"
      const queryWords = searchText(query)
        .split(' ')
        .filter(
          (word) => word && !(word.length >= 3 && 'semester'.startsWith(word)),
        );
      if (queryWords.length === 0) return [];
      const matches = (text: string) => {
        const words = searchText(text);
        return (word: string) => words.includes(` ${word}`);
      };
      const inLabel = ({ label }: TimetableEntry) =>
        Number(queryWords.some(matches(label)));
      return TIMETABLES.filter(({ label, faculty, degree, semester }) =>
        queryWords.every(matches(`${label} ${faculty} ${degree} ${semester}`)),
      ).sort((a, b) => inLabel(b) - inLabel(a));
    },
    timetableIds: () => {
      return TIMETABLES.map(({ id }) => id);
    },
    getTimetableById: () => (timetableId: string) => {
      return TIMETABLES_BY_ID.get(timetableId);
    },
    // pass maxLength to truncate for space-constrained UI
    scheduleDisplayName:
      (state) =>
      (maxLength = Infinity) =>
        state.schedule ? planDisplayName(state.schedule, maxLength) : '',
    planByKey: (state) => (key: string) =>
      state.plans.find((plan) => planKey(plan) === key),
    /* the saved plan with the key of the open one */
    savedSchedule(): Plan | undefined {
      return this.schedule && this.planByKey(planKey(this.schedule));
    },
    /**
     * 'changed' if the open plan differs from the saved one with its key,
     * 'unsaved' if it has a name or selected courses and is not saved
     */
    unsavedState(): 'changed' | 'unsaved' | undefined {
      if (!this.schedule) return undefined;
      const { name, sources } = this.schedule;
      if (!this.savedSchedule) {
        const selected =
          sources.length === 1 && (sources[0]?.except ?? sources[0]?.only);
        return name || selected ? 'unsaved' : undefined;
      }
      return sourcesToString(this.savedSchedule.sources) ===
        sourcesToString(sources)
        ? undefined
        : 'changed';
    },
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
     * Forget timetables of past semesters and broken plans. Unknown
     * timetables of the current semester are kept, as they may come back
     * with the next update of timetables.json.
     */
    forgetPastSemesters() {
      // saved data may be broken, so do not trust the types here
      const keep = (source: Source | undefined) => {
        const id = source?.id;
        return (
          typeof id === 'string' &&
          (TIMETABLES_BY_ID.has(id) || CURRENT_SEMESTERS.has(semesterOf(id)))
        );
      };
      this.plans = this.plans
        .filter((plan) => Array.isArray((plan as Plan | undefined)?.sources))
        .map((plan) => ({ ...plan, sources: plan.sources.filter(keep) }))
        .filter((plan) => plan.sources.length > 0);
    },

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
        if (!this.schedule) throw new Error('no timetable selected');
        const { events, weeksWithLectures, skippedEntries } = await loadEvents(
          this.schedule,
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
     * Request events of all saved plans for this and next week
     */
    async loadAgendaEvents() {
      agendaRequest?.abort();
      agendaRequest = new AbortController();
      const { signal } = agendaRequest;
      const week = dayjs(defaultWeek());
      const weeks = [week.isoWeek(), week.add(1, 'week').isoWeek()].join(',');
      const perTimetable = await Promise.allSettled(
        this.plans.map(async (plan, i) => {
          const { events } = await loadEvents(plan, weeks, signal);
          return events.map((event) => ({
            ...toCalendarEvent(event),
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
        this.schedule = undefined;
        return;
      }
      const name = typeof query.name === 'string' ? query.name : '';
      this.schedule = name ? { name, sources } : { sources };
    },
  },
});
