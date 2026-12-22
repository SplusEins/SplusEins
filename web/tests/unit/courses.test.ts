import { describe, expect, it } from 'vitest';
import dayjs from '../../src/lib/dayjs';
import { coursesOf, weeklySlots } from '../../src/lib/courses';
import { stub } from '../helpers';
import type { Change, Event } from '../../src/types';

// local times, as the app shows them
const event = (start: string, end: string, id = 'x', change?: Change) =>
  stub<Event>({
    id,
    title: id,
    start: dayjs(start).toISOString(),
    end: dayjs(end).toISOString(),
    change,
  });

describe('weeklySlots', () => {
  it('returns every weekly time of a course', () => {
    expect(
      weeklySlots([
        event('2026-11-09 08:00', '2026-11-09 09:30'),
        event('2026-11-12 13:00', '2026-11-12 14:30'),
        event('2026-11-16 08:00', '2026-11-16 09:30'),
        event('2026-11-19 13:00', '2026-11-19 14:30'),
      ]),
    ).toEqual([
      { day: 1, start: '08:00', end: '09:30' },
      { day: 4, start: '13:00', end: '14:30' },
    ]);
  });

  it('ignores times which are only in one week', () => {
    expect(
      weeklySlots([
        event('2026-11-09 08:00', '2026-11-09 16:00'),
        event('2026-11-10 08:00', '2026-11-10 16:00'),
        // the same event twice, e.g. in two rows of the plan
        event('2026-11-23 08:00', '2026-11-23 09:30'),
        event('2026-11-23 08:00', '2026-11-23 09:30'),
      ]),
    ).toEqual([]);
  });
});

describe('coursesOf', () => {
  it('returns each course once, sorted by title, without cancelled events', () => {
    const courses = coursesOf([
      event('2026-11-09 08:00', '2026-11-09 09:30', 'b'),
      event('2026-11-16 08:00', '2026-11-16 09:30', 'b'),
      event('2026-11-10 08:00', '2026-11-10 09:30', 'a'),
      event('2026-11-11 08:00', '2026-11-11 09:30', 'c', 'cancelled'),
    ]);
    expect(courses.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(courses[1]?.slots).toEqual([
      { day: 1, start: '08:00', end: '09:30' },
    ]);
  });
});
