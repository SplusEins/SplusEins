import { config } from '../config.ts';
import dayjs from './dayjs.ts';
import { cached } from './cache.ts';
import { markChanges } from './changes.ts';
import { shortHash } from './shortHash.ts';
import type {
  Event,
  Lecture,
  PlanEvents,
  Slot,
  TimetableEntry,
} from '@spluseins/shared/api.ts';
import { fetchTimetable } from './SkedApi.ts';
import {
  parseSkedCSV,
  parseSkedGraphical,
  parseTimetableIntranet,
  parseSkedList,
  type ParsedEvent,
  type ParseResult,
} from './SkedParser.ts';
import { getRoomLocations } from './Room/RoomLocationApi.ts';
import { allowLinks, stripHtml } from './sanitize.ts';

const CACHE_SECONDS = config.splusCacheSeconds;
const ACADEMIC_TITLES =
  /^(Prof\.?|Dr\.?|Dipl\.?|Ing\.?|Inform\.?|Herr|Frau|MA|BA|rer\.|nat\.|Master|Bachelor)$/i;

function censorOrganiserName(name: string): string {
  return name
    .split(',')
    .map((part) =>
      part
        .trim()
        .split(/\s+/)
        .map((word) =>
          ACADEMIC_TITLES.test(word) || word.length < 3
            ? word
            : `${word.charAt(0)}.`,
        )
        .join(' '),
    )
    .join(', ');
}

function generateOrganiserShortname(lecturer: string): string {
  return lecturer
    .split(',')
    .map((part) =>
      part
        .trim()
        .split(/\s+/)
        .filter((word) => !ACADEMIC_TITLES.test(word) && word.length > 0)
        .map((word) =>
          word
            .replace(/[äÄ]/g, 'ae')
            .replace(/[öÖ]/g, 'oe')
            .replace(/[üÜ]/g, 'ue')
            .replace(/ß/g, 'ss')
            .replace(/[^a-zA-Z]/g, ''),
        )
        .filter(Boolean)
        .map((word) => word[0])
        .join(' '),
    )
    .join(', ');
}

export function createEvent(parsed: ParsedEvent): Omit<Event, 'rooms'> {
  const organiserName = config.censorDisable
    ? parsed.lecturer
    : censorOrganiserName(parsed.lecturer);
  return {
    // the id is part of the url, so it must not contain /, + or =
    id: shortHash(parsed.title, 5),
    title: parsed.title,
    start: parsed.start.toISOString(),
    end: parsed.end.toISOString(),
    duration: parsed.duration,
    location: parsed.room,
    meta: {
      organiserShortname: generateOrganiserShortname(organiserName),
      organiserName,
      description: parsed.info,
    },
  };
}

function parse(timetable: TimetableEntry, data: string): ParseResult {
  switch (timetable.type) {
    case 'graphical':
      return parseSkedGraphical(data, timetable.faculty);
    case 'list':
      return parseSkedList(data);
    case 'csv':
      return parseSkedCSV(data);
    case 'intranet':
      return parseTimetableIntranet(data);
    default:
      throw new Error(
        `Unsupported timetable type detected: ${timetable.type}.`,
      );
  }
}

/**
 * Fetches and parses a timetable, cached
 */
export async function parseTimetable(
  timetable: TimetableEntry,
): Promise<{ events: Event[]; skippedEntries: number }> {
  const key = `lectures-v4-${timetable.id}`;

  return await cached(key, CACHE_SECONDS, async (previous) => {
    console.log(`Events cache miss for key ${key}`);
    const { events: parsed, skipped } = parse(
      timetable,
      await fetchTimetable(timetable),
    );
    if (skipped.length > 0) {
      const texts = skipped.map((text) => text.slice(0, 80)).join(' / ');
      console.warn(
        `Skipped ${skipped.length} entries of ${timetable.id}: ${texts}`,
      );
    }
    console.log(`Storing ${parsed.length} parsed events for ${key} in cache`);
    const events = markChanges(
      previous?.events,
      parsed.map((event) => {
        const room = stripHtml(event.room);
        return {
          ...createEvent({
            ...event,
            room,
            info: allowLinks(event.info),
            lecturer: stripHtml(event.lecturer),
            title: stripHtml(event.title),
          }),
          rooms: getRoomLocations(room, timetable.faculty),
        };
      }),
    );
    return { events, skippedEntries: skipped.length };
  });
}

interface Times {
  start: string;
  end: string;
}

const inGermany = (date: string) => dayjs(date).tz('Europe/Berlin');

const slotOf = ({ start, end }: Times): Slot => ({
  day: inGermany(start).isoWeekday(),
  start: inGermany(start).format('HH:mm'),
  end: inGermany(end).format('HH:mm'),
});

/**
 * @param events all events of one course
 * @returns the weekly times at which the course takes place in at least two
 * weeks, so a block course has none
 */
export function weeklySlots(events: Times[]): Slot[] {
  const eventsBySlot = Map.groupBy(events, (e) => JSON.stringify(slotOf(e)));
  return [...eventsBySlot.values()]
    .filter((group) => new Set(group.map(({ start }) => start)).size >= 2)
    .flatMap(([first]) => (first ? [slotOf(first)] : []));
}

/**
 * @returns the first event of each course with its weekly times
 */
export async function getUniqueEvents(
  timetable: TimetableEntry,
): Promise<Lecture[]> {
  const { events } = await parseTimetable(timetable);
  const takingPlace = events.filter(({ change }) => change !== 'cancelled');
  const eventsById = Map.groupBy(takingPlace, ({ id }) => id);
  const uniqueEvents: Lecture[] = [];
  for (const events of eventsById.values()) {
    const [first] = events;
    if (first) uniqueEvents.push({ ...first, slots: weeklySlots(events) });
  }
  console.log(`Returning ${uniqueEvents.length} courses for ${timetable.id}`);
  return uniqueEvents;
}

/* identifies an event, also in different timetables */
export function eventKey(event: Event): string {
  return (
    `${event.meta.organiserShortname} ${event.id} ${event.location} ` +
    `${event.start} ${event.end}`
  );
}

/**
 * @param timetables the timetables to merge
 * @param titleIds return only events with these ids, or all if empty
 * @returns the events of the semester, each only once even if it is in
 *   several timetables
 */
export async function getEvents(
  timetables: TimetableEntry[],
  titleIds: string[] = [],
): Promise<PlanEvents> {
  let skippedEntries = 0;
  const events = (
    await Promise.all(
      timetables.map(async (timetable) => {
        const { events: parsed, skippedEntries: skipped } =
          await parseTimetable(timetable);
        skippedEntries += skipped;
        // index over the whole semester so a course keeps its color every week
        const titles = [...new Set(parsed.map(({ title }) => title))].sort();
        parsed.forEach((event) => {
          event.colorIndex = titles.indexOf(event.title);
        });
        return (
          parsed
            .filter(
              (event) => titleIds.length === 0 || titleIds.includes(event.id),
            )
            // copies, the parsed events are cached
            .map((event) => ({ ...event, sources: [timetable.id] }))
        );
      }),
    )
  ).flat();
  console.log(
    `Serving ${events.length} events for ${timetables.map(({ id }) => id).join(',')}`,
  );

  // filter duplicates
  const eventsByKey = new Map<string, (typeof events)[number]>();
  events.forEach((event) => {
    const known = eventsByKey.get(eventKey(event));
    if (known) {
      known.sources = [...new Set([...known.sources, ...event.sources])];
      // still in one of the timetables, so it takes place
      if (known.change === 'cancelled') known.change = event.change;
    } else {
      eventsByKey.set(eventKey(event), event);
    }
  });
  return {
    events: [...eventsByKey.values()],
    skippedEntries,
  };
}
