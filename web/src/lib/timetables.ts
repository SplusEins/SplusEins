import TIMETABLES from '@spluseins/shared/timetables.json';
import { apiGet } from './api';
import { locationOfFaculty } from './locations';
import type { LocationKey } from './locations';
import type { Lecture, TimetableEntry } from '../types';

/* all timetables of the Ostfalia, they do not change while the app runs */
export { TIMETABLES };
export const TIMETABLES_BY_ID = new Map(TIMETABLES.map((t) => [t.id, t]));
/* the timetables with these ids, e.g. those an event is in */
export function timetablesOf(ids: string[] = []): TimetableEntry[] {
  return ids.flatMap((id) => {
    const timetable = TIMETABLES_BY_ID.get(id);
    return timetable ? [timetable] : [];
  });
}

// every timetable id ends with its semester, e.g. '_ws26'
export const semesterOf = (id: string) => /_[^_]+$/.exec(id)?.[0];
// all timetables share the term of the last sked_parser run
export const CURRENT_TERM = TIMETABLES[0]?.id.slice(-4).toUpperCase();
export const CURRENT_SEMESTERS = new Set(
  TIMETABLES.map(({ id }) => semesterOf(id)),
);

/* e.g. 'inf_3_ss26' becomes 'inf_4_ws26', if that timetable exists */
export function nextSemesterId(id: string): string | undefined {
  const match = /^(.+)_(\d+)_[^_]+$/.exec(id);
  if (!match) return undefined;
  const next = `${match[1]}_${Number(match[2]) + 1}`;
  return [...CURRENT_SEMESTERS]
    .map((semester) => `${next}${semester}`)
    .find((nextId) => TIMETABLES_BY_ID.has(nextId));
}

/**
 * Group the timetables: { 'faculty degree': { semester: timetables } }
 */
export function timetablesAsTree() {
  const tree: Record<string, Record<string, TimetableEntry[]>> = {};
  TIMETABLES.forEach((timetable) => {
    const semesters = (tree[`${timetable.faculty} ${timetable.degree}`] ??= {});
    (semesters[timetable.semester] ??= []).push(timetable);
  });
  return tree;
}

// e.g. " informatik se 3", so " se" matches the start of a word
const searchText = (text: unknown) =>
  ` ${String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')}`;

/**
 * Timetables where every query word starts a word of label, faculty,
 * degree or semester, those of the location first, then those matching
 * in the label.
 */
export function searchTimetables(
  query: string,
  location: LocationKey | null,
): TimetableEntry[] {
  // skip "sem" or "semester" as in "3. Semester", but keep "se" for "SE"
  const queryWords = searchText(query)
    .split(' ')
    .filter(
      (word) => word && !(word.length >= 3 && 'semester'.startsWith(word)),
    );
  if (queryWords.length === 0) return [];
  const matches = (text: string) => {
    const words = searchText(text);
    return (word: string) => words.includes(` ${word}`);
  };
  const inLabel = ({ label }: TimetableEntry) =>
    Number(queryWords.some(matches(label)));
  const atLocation = ({ faculty }: TimetableEntry) =>
    Number(locationOfFaculty(faculty) === location);
  return TIMETABLES.filter(({ label, faculty, degree, semester }) =>
    queryWords.every(matches(`${label} ${faculty} ${degree} ${semester}`)),
  ).sort((a, b) => atLocation(b) - atLocation(a) || inLabel(b) - inLabel(a));
}

/**
 * Return all unique lectures for the given timetable.
 */
export async function loadUniqueLectures(
  timetable: TimetableEntry,
): Promise<Lecture[]> {
  return (await apiGet<Lecture[]>(`/api/splus/${timetable.id}/lectures`)) ?? [];
}
