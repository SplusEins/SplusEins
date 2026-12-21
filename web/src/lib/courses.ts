import dayjs from './dayjs';
import type { Event } from '../types';

/* a weekly time: ISO weekday (1 is monday) and times like '08:00' */
export interface Slot {
  day: number;
  start: string;
  end: string;
}

/* the first event of a course, with the weekly times of all its events */
export interface Course extends Event {
  slots: Slot[];
}

const slotOf = ({ start, end }: Event): Slot => ({
  day: dayjs(start).isoWeekday(),
  start: dayjs(start).format('HH:mm'),
  end: dayjs(end).format('HH:mm'),
});

/**
 * @param events all events of one course
 * @returns the weekly times at which the course takes place in at least two
 * weeks, so a block course has none
 */
export function weeklySlots(events: Event[]): Slot[] {
  const eventsBySlot = Map.groupBy(events, (e) => JSON.stringify(slotOf(e)));
  return [...eventsBySlot.values()]
    .filter((group) => new Set(group.map(({ start }) => start)).size >= 2)
    .flatMap(([first]) => (first ? [slotOf(first)] : []));
}

/**
 * @param events the events of a timetable
 * @returns each course once, sorted by title
 */
export function coursesOf(events: Event[]): Course[] {
  const takingPlace = events.filter(({ change }) => change !== 'cancelled');
  return [...Map.groupBy(takingPlace, ({ id }) => id).values()]
    .flatMap((group) =>
      group[0] ? [{ ...group[0], slots: weeklySlots(group) }] : [],
    )
    .sort((a, b) => a.title.localeCompare(b.title));
}
