import { config } from '../config.ts';
import iconv from 'iconv-lite';
import dayjs from './dayjs.ts';
import { cached, readCache, writeCache } from './cache.ts';
import { markChanges } from './changes.ts';
import type {
  Event,
  Lecture,
  PlanEvent,
  PlanEvents,
  Slot,
} from '../model/api.ts';
import type { TimetableRequest } from '../model/SplusEinsModel.ts';
import { createEvent } from '../model/SplusEinsModel.ts';
import {
  parseSkedCSV,
  parseSkedGraphical,
  parseTimetableIntranet,
  parseSkedList,
} from './SkedParser.ts';
import type { ParseResult } from '../model/SplusModel.ts';
import { getLectureRoomLocations } from './Room/RoomLocationApi.ts';
import { allowLinks, stripHtml } from './sanitize.ts';
import { includesCourse } from '../../shared/sources.ts';
import type { Source } from './timetables.ts';

const CACHE_SECONDS = config.splusCacheSeconds;
const PREVIOUS_PLAN_SECONDS = 90 * 24 * 60 * 60;
const TIMEOUT_MILLISECONDS = 20 * 1000;

/**
 * The Ostfalia server answered with an error status.
 */
export class SkedError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch timetable from ostfalia.de
 * @param timetable request
 * @returns HTML-string
 */
async function timetableRequest(timetable: TimetableRequest): Promise<string> {
  try {
    return await fetchWithRetries(timetable);
  } catch (e) {
    // the timeout also covers reading the body
    if (e instanceof Error && e.name === 'TimeoutError') {
      const error = new SkedError(504, `Sked timed out for ${timetable.id}`);
      console.error(error.message);
      throw error;
    }
    throw e;
  }
}

async function fetchWithRetries(timetable: TimetableRequest): Promise<string> {
  const token = Buffer.from(
    `${String(config.skedUser)}:${String(config.skedPassword)}`,
  ).toString('base64');
  const headers = new Headers();
  headers.append('Authorization', `Basic ${token}`);
  headers.append('User-Agent', 'SplusEins (spluseins.de)');
  headers.append('From', 'team@spluseins.de');

  const url = timetable.timetablePath;
  console.log(`Url for ${timetable.id} is ${url}`);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MILLISECONDS),
    });
    if (res.ok) {
      if (timetable.type === 'csv') {
        // CSV files are stored windows1252 encoded, convert them
        return iconv.decode(
          Buffer.from(await res.arrayBuffer()),
          'windows1252',
        );
      }
      return await res.text();
    }

    if (res.status < 500) {
      // Client side error, throw directly
      throw new SkedError(
        res.status,
        `${res.status}: Ostfalia Sked replied "${res.statusText}"`,
      );
    }
    const error = new SkedError(
      res.status,
      `${res.status} Sked error for ${timetable.id}: ${res.statusText} (attempt ${attempt})`,
    );
    console.error(error.message);
    if (attempt === 2) throw error;
    await sleep(100);
  }
}

/**
 * Parses HTML to Events
 *
 * @param timetable request
 * @returns parsed Events
 */
export async function parseTimetable(
  timetable: TimetableRequest,
): Promise<{ events: Event[]; skippedEntries: number }> {
  const key = `lectures-v3-${timetable.id}`;

  return await cached(key, CACHE_SECONDS, async () => {
    console.log(`Lectures cache miss for key ${key}`);
    const data = await timetableRequest(timetable);
    let result: ParseResult;
    switch (timetable.type) {
      case 'graphical':
        result = parseSkedGraphical(data, timetable.faculty);
        break;
      case 'list':
        result = parseSkedList(data);
        break;
      case 'csv':
        result = parseSkedCSV(data);
        break;
      case 'intranet':
        result = parseTimetableIntranet(data);
        break;
      default:
        throw new Error(
          `Unsupported timetable type detected: ${timetable.type}.`,
        );
    }
    const { skipped } = result;
    if (skipped.length > 0) {
      const texts = skipped.map((text) => text.slice(0, 80)).join(' / ');
      console.warn(
        `Skipped ${skipped.length} entries of ${timetable.id}: ${texts}`,
      );
    }
    const lectures = result.lectures.map((lecture) => ({
      ...lecture,
      room: stripHtml(lecture.room),
      info: allowLinks(lecture.info),
      lecturer: stripHtml(lecture.lecturer),
      title: stripHtml(lecture.title),
    }));
    console.log(
      `Storing ${lectures.length} parsed lectures for ${key} in cache`,
    );
    const previousKey = `previous-${key}`;
    const events = markChanges(
      await readCache<Event[]>(previousKey),
      lectures.map((lecture) => ({
        ...createEvent(lecture),
        rooms: getLectureRoomLocations(lecture.room, timetable.faculty),
      })),
    );
    await writeCache(previousKey, PREVIOUS_PLAN_SECONDS, events);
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
 * Executes the timetable parsing and returns only unique events.
 *
 * Uniqueness is determined by the ID field (which is derived from the title of the event/lecture).
 *
 * @param timetable request
 * @returns The first event of each lecture with its weekly times.
 */
export async function getUniqueEvents(
  timetable: TimetableRequest,
): Promise<Lecture[]> {
  const { events } = await parseTimetable(timetable);
  const takingPlace = events.filter(({ change }) => change !== 'cancelled');
  const eventsById = Map.groupBy(takingPlace, ({ id }) => id);
  const uniqueEvents: Lecture[] = [];
  for (const events of eventsById.values()) {
    const [first] = events;
    if (first) uniqueEvents.push({ ...first, slots: weeklySlots(events) });
  }
  console.log(
    `Returning ${uniqueEvents.length} unique lecture metadata for ${timetable.id}`,
  );
  return uniqueEvents;
}

/* identifies a lecture, also in different timetables */
export function eventKey(event: Event): string {
  return (
    `${event.meta.organiserShortname} ${event.id} ${event.location} ` +
    `${event.start} ${event.end}`
  );
}

/* e.g. ['2026-09-21', '2026-09-29'] for lectures from Monday and from Tuesday a week later */
function firstLectureDays(events: Event[]): string[] {
  const days = [
    ...new Set(
      events.map(({ start }) =>
        dayjs(start).tz('Europe/Berlin').format('YYYY-MM-DD'),
      ),
    ),
  ].sort();
  return days.filter(
    (day, i) => i === 0 || !dayjs(day).isSame(days[i - 1], 'isoWeek'),
  );
}

/**
 * @param sources the timetables to merge, each with its selected courses
 * @param weeks ISO weeks to return events of
 * @returns the events, each only once with all sources it is in, the day of
 *   the first selected lecture of each week of the semester with lectures,
 *   and the number of entries of the timetables that could not be read
 */
export async function getEvents(
  sources: Source[],
  weeks: number[],
): Promise<PlanEvents> {
  const weekSet = new Set(weeks);
  const results = await Promise.all(
    sources.map(({ timetable }) => parseTimetable(timetable)),
  );
  const parsed = results.map(({ events }) => events);
  // index over the whole semester so a course keeps its color every week
  const titles = [...new Set(parsed.flat().map(({ title }) => title))].sort();
  const selected = sources.map((source, i) =>
    (parsed[i] ?? []).filter((event) => includesCourse(source, event.id)),
  );
  const allEvents = sources.flatMap((source, i) => {
    const events = (selected[i] ?? [])
      .filter((event) => weekSet.has(dayjs(event.start).isoWeek()))
      // copies, the parsed events are cached
      .map((event) => ({
        ...event,
        colorIndex: titles.indexOf(event.title),
        sources: [source.timetable.id],
      }));
    console.log(`Serving ${events.length} lectures for ${source.timetable.id}`);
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
    weeksWithLectures: firstLectureDays(
      selected.flat().filter((e) => e.change !== 'cancelled'),
    ),
    skippedEntries: results.reduce(
      (sum, { skippedEntries }) => sum + skippedEntries,
      0,
    ),
  };
}
