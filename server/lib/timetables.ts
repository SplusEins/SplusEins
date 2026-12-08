import TIMETABLES from '../../shared/timetables.json' with { type: 'json' };
import type { TimetableRequest } from '../model/SplusEinsModel.ts';
import { parseSources as parseSourceIds } from '../../shared/sources.ts';

/**
 * A timetable with all its courses, all except some or only some.
 */
export interface Source {
  timetable: TimetableRequest;
  except?: string[];
  only?: string[];
}

/**
 * @param csv comma-separated values from a URL, e.g. 'a,b,'
 * @returns the non-empty values, e.g. ['a', 'b']
 */
export function splitList(csv = ''): string[] {
  return csv.split(',').filter((value) => value.length > 0);
}

export function findTimetable(id: string): TimetableRequest | undefined {
  return TIMETABLES.find((t) => t.id === id);
}

/**
 * @returns the sources of known timetables, see shared/sources.ts
 */
export function parseSources(text = ''): Source[] {
  return parseSourceIds(text).flatMap(({ id, ...courses }) => {
    const timetable = findTimetable(id);
    return timetable ? [{ timetable, ...courses }] : [];
  });
}
