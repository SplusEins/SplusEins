import type { RouteLocationRaw } from 'vue-router';
import type { PlanEvent, TimetableEntry } from '@spluseins/shared/api.ts';

// API responses, shared with the server so that they cannot drift apart
export type * from '@spluseins/shared/api.ts';

/* a plan as shown in the agenda */
export interface PlanLink {
  name: string;
  route: RouteLocationRaw;
}

/* an event as the calendar and the agenda show it */
export interface CalendarEvent extends PlanEvent {
  /* the course color, or the plan color in the agenda */
  color: string;
  /* the timetables of the event, if the plan has a name or several */
  origins: TimetableEntry[];
  /* the page of the timetable at the Ostfalia, if the plan is a plain timetable */
  ostfaliaUrl?: string;
  /* only in the agenda */
  plan?: PlanLink;
}
