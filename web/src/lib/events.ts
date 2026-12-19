import dayjs from './dayjs';
import { apiGet } from './api';
import { isCustomTimetable } from './util';
import { timetablesOf } from './timetables';
import type { Dayjs } from 'dayjs';
import type {
  AnyTimetable,
  CalendarEvent,
  Change,
  Event,
  Timetable,
} from '../types';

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

// agenda and its plan chips colour by plan, skipping the blue close to primary
export function planColor(index: number): string {
  return COURSE_COLORS[(index + 1) % COURSE_COLORS.length] ?? '#616161';
}

export function toCalendarEvent(
  event: Event,
  timetable: AnyTimetable | undefined,
): CalendarEvent {
  return {
    id: event.id,
    name: event.title,
    start: dayjs(event.start).format('YYYY-MM-DD HH:mm'),
    end: dayjs(event.end).format('YYYY-MM-DD HH:mm'),
    location: event.location,
    rooms: event.rooms,
    lecturer: event.meta.organiserName,
    info: event.meta.description,
    sources: event.sources ?? [],
    origins:
      isCustomTimetable(timetable) && timetable.id.length > 1
        ? timetablesOf(event.sources)
        : [],
    courseColor: courseColor(event, timetable),
    change: event.change,
    cancelled: event.change === 'cancelled',
  };
}

function courseColor(
  event: Event,
  timetable: AnyTimetable | undefined,
): string {
  // custom plans combine several plans, whose indexes would collide
  const whitelist = isCustomTimetable(timetable) ? timetable.whitelist : [];
  const index = whitelist.length
    ? whitelist.indexOf(event.id)
    : event.colorIndex;
  // grey for responses cached before the API sent colorIndex
  if (index === undefined) return '#616161';
  return COURSE_COLORS[index % COURSE_COLORS.length] ?? '#616161';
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
 * @returns the events of the given timetable and weeks, the day of the first
 *   lecture of each week of the semester with lectures, e.g. ['2026-09-21'],
 *   and the number of entries the server could not read
 */
export async function loadEvents(
  timetable: AnyTimetable,
  weeks: number | string,
  signal?: AbortSignal,
): Promise<{
  events: Event[];
  weeksWithLectures: string[];
  skippedEntries: number;
}> {
  let data;
  if (isCustomTimetable(timetable)) {
    const ids = timetable.id.join(',');
    const whitelist = timetable.whitelist.join(',');
    data = await apiGet<Timetable>(
      `/api/splus/${ids}/${weeks}/${whitelist}/${encodeURIComponent(timetable.label)}`,
      signal,
    );
  } else {
    data = await apiGet<Timetable>(
      `/api/splus/${timetable.id}/${weeks}`,
      signal,
    );
  }

  return {
    events: data?.events ?? [],
    weeksWithLectures: data?.weeksWithLectures ?? [],
    // responses cached by the service worker before the field existed lack it
    skippedEntries: data?.skippedEntries ?? 0,
  };
}
