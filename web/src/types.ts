import type { RouteLocationRaw } from 'vue-router';
import type { Event } from '@spluseins/shared/api.ts';

// API responses, shared with the server so that they cannot drift apart
export type * from '@spluseins/shared/api.ts';

/* an entry of shared/timetables.json */
export interface TimetableEntry {
  timetablePath: string;
  label: string;
  faculty: string;
  type: string;
  id: string;
  /* a number, or e.g. 'WPF' */
  semester: number | string;
  degree: string;
}

/* courses of one or more timetables, created by the user */
export interface CustomTimetable {
  id: string[];
  label: string;
  /* ids of the chosen courses */
  whitelist: string[];
}

export type AnyTimetable = TimetableEntry | CustomTimetable;

/* a timetable as shown in the agenda */
export interface Plan {
  name: string;
  route: RouteLocationRaw;
}

/* an event as the calendar and the agenda show it */
export interface CalendarEvent extends Event {
  /* the course color, or the plan color in the agenda */
  color: string;
  /* the timetables of the event, if the plan has several */
  origins: TimetableEntry[];
  /* only in the agenda */
  plan?: Plan;
}
