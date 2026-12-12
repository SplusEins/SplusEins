import { describe, expect, it } from 'vitest';
import { markChanges } from '../lib/changes';
import type { Event } from '../model/api';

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
const past = event('past', '2026-12-01T08:00:00Z');
const far = event('far', '2027-01-20T08:00:00Z');

describe('markChanges', () => {
  it('marks nothing the first time', () => {
    expect(markChanges(undefined, [math], NOW)).toEqual([math]);
  });

  it('marks moved and cancelled events until they happened', () => {
    const moved = event('math', '2026-12-14T10:00:00Z', 'B2');
    const changed = markChanges(
      [math, physics, past],
      [moved, event('new', past.start), far],
      NOW,
    );
    const changedAt = new Date(NOW).toISOString();
    expect(changed).toEqual([
      { ...moved, changedAt },
      event('new', past.start),
      far,
      { ...physics, cancelled: true, changedAt },
    ]);

    expect(markChanges(changed, [moved, far], NOW + DAY)).toEqual([
      { ...moved, changedAt },
      far,
      { ...physics, cancelled: true, changedAt },
    ]);
    expect(markChanges(changed, [moved], NOW + 8 * DAY)).toEqual([moved]);
  });

  it('marks nothing if most of the next two weeks changed', () => {
    const week = ['14', '15', '16', '17', '18'].map((day) =>
      event('math', `2026-12-${day}T08:00:00Z`),
    );
    const moved = week.map((e) => ({ ...e, location: 'B2' }));
    expect(markChanges(week, moved, NOW)).toEqual(moved);
  });
});
