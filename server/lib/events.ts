import { config } from '../config.ts';
import { cached } from './cache.ts';
import { markChanges } from './changes.ts';
import { shortHash } from './shortHash.ts';
import type {
  Event,
  PlanEvent,
  PlanEvents,
  TimetableEntry,
} from '@spluseins/shared/api.ts';
import { includesCourse } from '@spluseins/shared/sources.ts';
import type { Source } from './timetables.ts';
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

/* an event of one timetable, as cached */
export type TimetableEvent = Omit<Event, 'colorIndex'>;

const CACHE_SECONDS = config.timetableCacheSeconds;

export function createEvent(
  parsed: ParsedEvent,
): Omit<TimetableEvent, 'rooms'> {
  return {
    // the id is part of the url, so it must not contain /, + or =
    id: shortHash(parsed.title, 5),
    title: parsed.title,
    start: parsed.start.toISOString(),
    end: parsed.end.toISOString(),
    location: parsed.room,
    description: parsed.info,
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
): Promise<{ events: TimetableEvent[]; skippedEntries: number }> {
  const key = `events-v6-${timetable.id}`;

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
            title: stripHtml(event.title),
          }),
          rooms: getRoomLocations(room, timetable.faculty),
        };
      }),
    );
    return { events, skippedEntries: skipped.length };
  });
}

/* identifies an event, also in different timetables */
export function eventKey(event: TimetableEvent): string {
  return (
    `${event.description} ${event.id} ${event.location} ` +
    `${event.start} ${event.end}`
  );
}

/**
 * @param sources the timetables to merge, each with its selected courses
 * @returns the events of the semester, each only once with all sources it
 *   is in, and the number of entries of the timetables that could not be read
 */
export async function getEvents(sources: Source[]): Promise<PlanEvents> {
  const results = await Promise.all(
    sources.map(({ timetable }) => parseTimetable(timetable)),
  );
  const parsed = results.map(({ events }) => events);
  // index over the whole semester so a course keeps its color every week
  const titles = [...new Set(parsed.flat().map(({ title }) => title))].sort();
  const allEvents = sources.flatMap((source, i) => {
    const events = (parsed[i] ?? [])
      .filter((event) => includesCourse(source, event.id))
      // copies, the parsed events are cached
      .map((event) => ({
        ...event,
        colorIndex: titles.indexOf(event.title),
        sources: [source.timetable.id],
      }));
    console.log(`Serving ${events.length} events for ${source.timetable.id}`);
    return events;
  });

  // filter duplicates
  const eventsByKey = new Map<string, PlanEvent>();
  allEvents.forEach((event) => {
    const known = eventsByKey.get(eventKey(event));
    if (known) {
      const [id] = event.sources;
      if (id !== undefined && !known.sources.includes(id)) {
        known.sources.push(id);
      }
      // still in one of the timetables, so it takes place
      if (known.change === 'cancelled') known.change = event.change;
    } else {
      eventsByKey.set(eventKey(event), event);
    }
  });
  return {
    events: [...eventsByKey.values()],
    skippedEntries: results.reduce(
      (sum, { skippedEntries }) => sum + skippedEntries,
      0,
    ),
  };
}
