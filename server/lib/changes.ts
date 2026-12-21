import dayjs from './dayjs.ts';
import type { Change } from '@spluseins/shared/api.ts';
import type { ParsedEvent } from '../model/SplusEinsModel.ts';

const AHEAD_DAYS = 14;
const DAY = 86400_000;

const eventKey = (e: ParsedEvent) =>
  `${e.id} ${e.location} ${e.start} ${e.end}`;

const lectureDay = (event: ParsedEvent) =>
  `${event.id} ${dayjs(event.start).tz('Europe/Berlin').format('YYYY-MM-DD')}`;

/**
 * Compares a new version of a plan with the previous one.
 *
 * @param previous the events last returned for the plan, undefined at first
 * @param events the events of the plan as it is now
 * @returns the events with `change` set on events of the next two weeks that
 *   are new or moved, plus those that are gone as `cancelled`. All stay
 *   marked until they happened.
 */
export function markChanges(
  previous: ParsedEvent[] | undefined,
  events: ParsedEvent[],
  now = Date.now(),
): ParsedEvent[] {
  if (!previous) return events;
  const upcoming = ({ start }: ParsedEvent) => Date.parse(start) > now;
  const soon = (e: ParsedEvent) =>
    upcoming(e) && Date.parse(e.start) < now + AHEAD_DAYS * DAY;

  const kept = previous.filter((e) => e.change !== 'cancelled');
  const before = new Map(kept.map((e) => [eventKey(e), e]));
  const keys = new Set(events.map(eventKey));
  const gone = Map.groupBy(
    kept.filter((e) => !keys.has(eventKey(e)) && soon(e)),
    lectureDay,
  );
  const added = events.filter((e) => !before.has(eventKey(e)) && soon(e));

  const marked = events.map((event): ParsedEvent => {
    // only events of the next two weeks are marked, also those marked before
    if (!soon(event)) return event;
    const old = before.get(eventKey(event));
    if (old) return old.change ? { ...event, change: old.change } : event;
    // a lecture moved within the day replaces the one that is gone
    const was = gone.get(lectureDay(event)) ?? [];
    const change: Change =
      was.length === 0
        ? 'new'
        : was.some((e) => e.start === event.start && e.end === event.end)
          ? 'room'
          : 'time';
    return { ...event, change };
  });

  // a course with a new event on the same day moved, the rest is cancelled
  const moved = new Set(added.map(lectureDay));
  const cancelled: ParsedEvent[] = [];
  for (const [day, lectures] of gone) {
    if (moved.has(day)) continue;
    for (const e of lectures) cancelled.push({ ...e, change: 'cancelled' });
  }
  const stillCancelled = previous.filter(
    (e) => e.change === 'cancelled' && upcoming(e) && !keys.has(eventKey(e)),
  );
  // a broken or half uploaded plan would mark most lectures
  const fresh = added.length + cancelled.length;
  if (fresh > 3 && fresh > events.filter(soon).length / 2) return events;
  return [...marked, ...stillCancelled, ...cancelled];
}
