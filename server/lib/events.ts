import { config } from '../config.ts';
import { cached } from './cache.ts';
import { markChanges } from './changes.ts';
import { shortHash } from './shortHash.ts';
import type {
  Event,
  PlanEvents,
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

/* an event of one timetable, as cached */
export type TimetableEvent = Omit<Event, 'colorIndex' | 'sources'>;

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

export function createEvent(
  parsed: ParsedEvent,
): Omit<TimetableEvent, 'rooms'> {
  const organiserName = config.censorDisable
    ? parsed.lecturer
    : censorOrganiserName(parsed.lecturer);
  return {
    // the id is part of the url, so it must not contain /, + or =
    id: shortHash(parsed.title, 5),
    title: parsed.title,
    start: parsed.start.toISOString(),
    end: parsed.end.toISOString(),
    location: parsed.room,
    organiserName,
    organiserShortname: generateOrganiserShortname(organiserName),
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
  const key = `events-v5-${timetable.id}`;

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

/* identifies an event, also in different timetables */
export function eventKey(event: TimetableEvent): string {
  return (
    `${event.organiserShortname} ${event.id} ${event.location} ` +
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
        return (
          parsed
            .filter(
              (event) => titleIds.length === 0 || titleIds.includes(event.id),
            )
            // copies, the parsed events are cached
            .map((event) => ({
              ...event,
              colorIndex: titles.indexOf(event.title),
              sources: [timetable.id],
            }))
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
