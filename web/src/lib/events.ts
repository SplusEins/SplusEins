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

// colours courses in the week view, and plans in the agenda and its chips
export function planColor(index: number): string {
  return COURSE_COLORS[index % COURSE_COLORS.length] ?? '#616161';
}

export function toCalendarEvent(event: PlanEvent, plan?: Plan): CalendarEvent {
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
    origins:
      plan && (plan.name || plan.sources.length > 1)
        ? timetablesOf(event.sources)
        : [],
    ostfaliaUrl:
      plan && !plan.name && plan.sources.length === 1
        ? timetablesOf(event.sources)[0]?.timetablePath
        : undefined,
    courseColor: planColor(event.colorIndex),
    change: event.change,
    cancelled: event.change === 'cancelled',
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

/* the first of the days, e.g. '2026-09-21', which is not before `from` */
export const firstDayFrom = (days: string[], from: Dayjs) =>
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
  return data ?? { events: [], weeksWithLectures: [], skippedEntries: 0 };
}
