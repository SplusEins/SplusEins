import { defineStore } from 'pinia';

import dayjs from '../lib/dayjs';
import { timetablePlan, uniq } from '../lib/util';
import {
  defaultWeek,
  loadEvents,
  planColor,
  toCalendarEvent,
} from '../lib/events';
import {
  CURRENT_SEMESTERS,
  TIMETABLES_BY_ID,
  nextSemesterId,
  semesterOf,
} from '../lib/timetables';
import type {
  CalendarEvent,
  AnyTimetable,
  CustomTimetable,
  TimetableEntry,
} from '../types';

/* the running request, a newer one aborts it */
let agendaRequest: AbortController | undefined;

/* the saved timetables and their upcoming events */
export const usePlansStore = defineStore('plans', {
  state: () => ({
    /**
     * Map of created or visited custom timetables.
     * Key: label
     *
     * Values: custom timetable like this:
     * { ...timetable, label, whitelist: [ titleId ] }
     *
     * where
     * timetable: Base timetable.
     * label: Custom name.
     * filters: Whitelist array of keys.
     */
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- Pinia infers the state type from it
    customSchedules: {} as Record<string, CustomTimetable>,
    /**
     * Ids of the favorite timetables. Only ids are saved, so that labels
     * stay current and timetables of past semesters can be dropped.
     */
    favoriteIds: [] as string[],
    /**
     * Events of all favorite and custom timetables for this and next week
     */
    agendaEvents: [] as CalendarEvent[],
    /* whether a plan of the agenda could not be loaded */
    agendaFailed: false,
  }),
  getters: {
    favoriteSchedules: (state) => {
      return state.favoriteIds
        .map((id) => TIMETABLES_BY_ID.get(id))
        .filter((timetable) => timetable !== undefined);
    },
    customTimetableLabels: (state) => {
      return Object.keys(state.customSchedules);
    },
    savedTimetables(): AnyTimetable[] {
      return [
        ...Object.values(this.customSchedules),
        ...this.favoriteSchedules,
      ];
    },
    /* faculties of the favorite and custom timetables */
    savedFaculties(): string[] {
      const ids = this.savedTimetables.flatMap(({ id }) => id);
      return uniq(ids.map((id) => TIMETABLES_BY_ID.get(id)?.faculty)).filter(
        (faculty) => faculty !== undefined,
      );
    },
    isFavoriteSchedule: (state) => (timetable: TimetableEntry) =>
      state.favoriteIds.includes(timetable.id),
    hasSavedTimetables(): boolean {
      return this.savedTimetables.length > 0;
    },
  },
  actions: {
    addCustomSchedule(customTimetable: CustomTimetable) {
      // never overwrite a stored timetable with the same name
      if (customTimetable.label in this.customSchedules) return;
      this.customSchedules[customTimetable.label] = customTimetable;
    },
    deleteCustomSchedule(customTimetable: CustomTimetable) {
      delete this.customSchedules[customTimetable.label];
    },
    replaceCustomSchedule(
      oldTimetable: CustomTimetable,
      newTimetable: CustomTimetable,
    ) {
      delete this.customSchedules[oldTimetable.label];
      this.customSchedules[newTimetable.label] = newTimetable;
    },
    addCourseToCustomSchedule(
      label: string,
      timetableId: string,
      courseId: string,
    ) {
      const old = this.customSchedules[label];
      if (!old) return;
      this.replaceCustomSchedule(old, {
        ...old,
        id: uniq([...old.id, timetableId]),
        whitelist: [...old.whitelist, courseId],
      });
    },
    removeCourseFromCustomSchedule(label: string, courseId: string) {
      const old = this.customSchedules[label];
      if (!old) return undefined;
      const updated = {
        ...old,
        whitelist: old.whitelist.filter((id) => id !== courseId),
      };
      this.replaceCustomSchedule(old, updated);
      return updated;
    },
    toggleFavoriteSchedule(timetable: TimetableEntry) {
      if (this.isFavoriteSchedule(timetable)) {
        this.favoriteIds = this.favoriteIds.filter((id) => id !== timetable.id);
      } else {
        this.favoriteIds.push(timetable.id);
      }
    },
    /**
     * Move favorites of past semesters to their next semester, forget other
     * saved timetables of past semesters and broken ones. Unknown
     * timetables of the current semester are kept, as they may come back
     * with the next update of timetables.json.
     * @returns 'moved' if a favorite was moved, 'removed' if favorites of
     * past semesters were forgotten
     */
    forgetPastSemesters(): 'moved' | 'removed' | undefined {
      const keep = (id: string) =>
        TIMETABLES_BY_ID.has(id) || CURRENT_SEMESTERS.has(semesterOf(id));
      const favorites = this.favoriteIds.map((id) =>
        keep(id) ? id : nextSemesterId(id),
      );
      const pastSemester = this.favoriteIds.some((id) => !keep(id));
      const moved = favorites.some(
        (id, i) => id !== undefined && id !== this.favoriteIds[i],
      );
      this.favoriteIds = uniq(favorites).filter((id) => id !== undefined);
      this.customSchedules = Object.fromEntries(
        // saved data may be broken, so do not trust the types here
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        Object.entries(this.customSchedules ?? {}).filter(([, custom]) =>
          ([] as unknown[])
            .concat((custom as CustomTimetable | undefined)?.id)
            .some((id) => typeof id === 'string' && keep(id)),
        ),
      );
      if (moved) return 'moved';
      return pastSemester ? 'removed' : undefined;
    },
    /**
     * Request events of all saved timetables for this and next week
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
        this.savedTimetables.map(async (timetable, i) => {
          const { events } = await loadEvents(timetable, signal);
          return events
            .filter(({ start }) => inTwoWeeks(start))
            .map((event) => ({
              ...toCalendarEvent(event, timetable),
              color: planColor(i),
              plan: timetablePlan(timetable),
            }));
        }),
      );
      // e.g. a timetable was removed before the response arrived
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
