import dayjs from './dayjs';
import type { Event } from '../model/api';

const KEEP_DAYS = 7;
const AHEAD_DAYS = 14;
const DAY = 86400_000;

const eventKey = (e: Event) => `${e.id} ${e.location} ${e.start} ${e.end}`;

const lectureDay = (event: Event) =>
  `${event.id} ${dayjs(event.start).tz('Europe/Berlin').format('YYYY-MM-DD')}`;

/**
 * Compares a new version of a plan with the previous one.
 *
 * @param previous the events last returned for the plan, undefined at first
 * @param events the events of the plan as it is now
 * @returns the events with `changedAt` set on events of the next two weeks
 *   that are new or moved, and those that are gone, marked as `cancelled`.
 *   Both stay marked for a week.
 */
export function markChanges(
  previous: Event[] | undefined,
  events: Event[],
  now = Date.now(),
): Event[] {
  if (!previous) return events;
  const changedAt = new Date(now).toISOString();
  const recent = ({ changedAt }: Event) =>
    !!changedAt && now - Date.parse(changedAt) < KEEP_DAYS * DAY;
  const soon = ({ start }: Event) =>
    Date.parse(start) > now && Date.parse(start) < now + AHEAD_DAYS * DAY;

  const before = new Map(
    previous.filter((e) => !e.cancelled).map((e) => [eventKey(e), e]),
  );
  const marked = events.map((event) => {
    const old = before.get(eventKey(event));
    if (!old) return soon(event) ? { ...event, changedAt } : event;
    return recent(old) ? { ...event, changedAt: old.changedAt } : event;
  });

  const keys = new Set(events.map(eventKey));
  // a lecture moved within the day is not cancelled
  const moved = new Set(
    marked.filter((e) => e.changedAt === changedAt).map(lectureDay),
  );
  const cancelled = previous
    .filter((e) => !keys.has(eventKey(e)))
    .flatMap((e) => {
      if (e.cancelled) return recent(e) ? [e] : [];
      return soon(e) && !moved.has(lectureDay(e))
        ? [{ ...e, cancelled: true, changedAt }]
        : [];
    });
  // a broken or half uploaded plan would mark most lectures
  const fresh =
    marked.filter((e) => e.changedAt === changedAt).length +
    cancelled.filter((e) => e.changedAt === changedAt).length;
  if (fresh > 3 && fresh > events.filter(soon).length / 2) return events;
  return [...marked, ...cancelled];
}
