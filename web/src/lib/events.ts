import dayjs from './dayjs';
import { apiGet } from './api';
import { sourcesToString } from './plans';
import { timetablesOf } from './timetables';
import type { Dayjs } from 'dayjs';
import type { Plan } from './plans';
import type { CalendarEvent, Change, PlanEvent, PlanEvents } from '../types';

export const changeLabels: Record<Change, string> = {
  new: 'Neuer Termin',
  time: 'Neue Uhrzeit',
  room: 'Neuer Raum',
  cancelled: 'Entfällt',
};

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

function courseColor(index: number): string {
  return COURSE_COLORS[index % COURSE_COLORS.length] ?? '#616161';
}

// agenda and its plan chips colour by plan, skipping the blue close to primary
export function planColor(index: number): string {
  return courseColor(index + 1);
}

export function toCalendarEvent(event: PlanEvent, plan?: Plan): CalendarEvent {
  return {
    ...event,
    color: courseColor(event.colorIndex),
    origins:
      plan && (plan.name || plan.sources.length > 1)
        ? timetablesOf(event.sources)
        : [],
    ostfaliaUrl:
      plan && !plan.name && plan.sources.length === 1
        ? timetablesOf(event.sources)[0]?.timetablePath
        : undefined,
  };
}

export const formatDayjs = (date: Dayjs) => {
  return date.format('YYYY-MM-DD');
};

export function defaultWeek() {
  // if the user is looking at today and is on Sat/Sun, peek to the next week
  if (dayjs().isoWeekday() === 6 || dayjs().isoWeekday() === 7) {
    return formatDayjs(dayjs().startOf('isoWeek').add(1, 'week'));
  } else {
    return formatDayjs(dayjs().startOf('isoWeek'));
  }
}

/**
 * @returns all events of the semester of the plan and the number of entries
 *   the server could not read
 */
export async function loadEvents(
  plan: Plan,
  signal?: AbortSignal,
): Promise<PlanEvents> {
  const data = await apiGet<PlanEvents>(
    `/api/events/${sourcesToString(plan.sources)}`,
    signal,
  );
  return data ?? { events: [], skippedEntries: 0 };
}
