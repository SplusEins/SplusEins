import type { TimetableEntry } from '@spluseins/shared/api.ts';
import TIMETABLES from '@spluseins/shared/timetables.json' with { type: 'json' };
import { parseSources as parseSourceIds } from '@spluseins/shared/sources.ts';

/**
 * A timetable with all its courses, all except some or only some.
 */
export interface Source {
  timetable: TimetableEntry;
  except?: string[];
  only?: string[];
}

export function findTimetable(id: string): TimetableEntry | undefined {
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
