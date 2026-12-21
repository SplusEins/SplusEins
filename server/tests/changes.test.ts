import { describe, expect, it } from 'vitest';
import { markChanges } from '../lib/changes.ts';
import type { Event } from '@spluseins/shared/api.ts';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const DAY = 86400_000;

const event = (id: string, start: string, location = 'A1'): Event => ({
  id,
  title: id,
  start,
  end: start,
  duration: 90,
  location,
  rooms: [],
  meta: { organiserShortname: '', organiserName: '', description: '' },
});

const math = event('math', '2026-12-14T08:00:00Z');
const physics = event('physics', '2026-12-15T08:00:00Z');
const chemistry = event('chemistry', '2026-12-15T10:00:00Z');
// unchanged, so the guard against mass changes does not apply
const rest = ['16', '17', '18', '21', '22'].map((day) =>
  event('rest', `2026-12-${day}T08:00:00Z`),
);
const past = event('past', '2026-12-01T08:00:00Z');
const far = event('far', '2027-01-20T08:00:00Z');

describe('markChanges', () => {
  it('marks nothing the first time', () => {
    expect(markChanges(undefined, [math], NOW)).toEqual([math]);
  });

  it('marks moved and cancelled events until they happened', () => {
    const later = event('math', '2026-12-14T10:00:00Z');
    const room = event('physics', physics.start, 'B2');
    const added = event('new', '2026-12-16T08:00:00Z');
    const changed = markChanges(
      [math, physics, chemistry, past, ...rest],
      [later, room, added, event('new', past.start), far, ...rest],
      NOW,
    );
    expect(changed).toEqual([
      { ...later, change: 'time' },
      { ...room, change: 'room' },
      { ...added, change: 'new' },
      event('new', past.start),
      far,
      ...rest,
      { ...chemistry, change: 'cancelled' },
    ]);

    expect(
      markChanges(changed, [later, room, far, ...rest], NOW + DAY),
    ).toEqual([
      { ...later, change: 'time' },
      { ...room, change: 'room' },
      far,
      ...rest,
      { ...chemistry, change: 'cancelled' },
      { ...added, change: 'cancelled' },
    ]);
    expect(markChanges(changed, [later, ...rest], NOW + 8 * DAY)).toEqual([
      later,
      ...rest,
    ]);
  });

  it('marks nothing if most of the next two weeks changed', () => {
    const week = ['14', '15', '16', '17', '18'].map((day) =>
      event('math', `2026-12-${day}T08:00:00Z`),
    );
    const moved = week.map((e) => ({ ...e, location: 'B2' }));
    expect(markChanges(week, moved, NOW)).toEqual(moved);
  });
});
