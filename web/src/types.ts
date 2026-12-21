import type { RouteLocationRaw } from 'vue-router';
import type { Change, Room } from '@spluseins/shared/api.ts';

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

/* an event as the calendar shows it */
export interface CalendarEvent {
  id: string;
  name: string;
  /* 'YYYY-MM-DD HH:mm' */
  start: string;
  end: string;
  location: string;
  rooms: Room[];
  lecturer: string;
  info: string;
  /* ids of the timetables of the plan which contain the event */
  sources: string[];
  /* the timetables of the event, if the plan has several */
  origins: TimetableEntry[];
  courseColor: string;
  change?: Change;
  cancelled: boolean;
}

export interface AgendaEvent extends CalendarEvent {
  plan: Plan;
  color: string;
}
