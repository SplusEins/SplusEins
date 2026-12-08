import type { RouteLocationRaw } from 'vue-router';
import type { Change, Room } from '../../server/model/api';

// API responses, shared with the server so that they cannot drift apart
export type * from '../../server/model/api';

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

/* a plan as shown in the agenda */
export interface PlanLink {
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
  /* the timetables of the event, if the plan has a name or several */
  origins: TimetableEntry[];
  /* the page of the timetable at the Ostfalia, if the plan is a plain timetable */
  ostfaliaUrl?: string;
  courseColor: string;
  change?: Change;
  cancelled: boolean;
}

export interface AgendaEvent extends CalendarEvent {
  plan: PlanLink;
  color: string;
}
