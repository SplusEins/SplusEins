import TIMETABLES from '../assets/timetables.json';
import { apiGet } from './api';
import { locationOfFaculty } from './locations';
import type { LocationKey } from './locations';
import type { Lecture, Schedule } from '../types';

/* all timetables of the Ostfalia, they do not change while the app runs */
export const SCHEDULES: Schedule[] = TIMETABLES.map((timetable) => ({
  ...timetable,
  route: {
    name: 'plan-timetable',
    params: { timetable: timetable.id },
  },
}));
export const SCHEDULES_BY_ID = new Map(
  SCHEDULES.map((schedule) => [schedule.id, schedule]),
);
// every timetable id ends with its semester, e.g. '_ws26'
export const semesterOf = (id: string) => /_[^_]+$/.exec(id)?.[0];
// all timetables share the term of the last sked_parser run
export const CURRENT_TERM = TIMETABLES[0]?.id.slice(-4).toUpperCase();
export const CURRENT_SEMESTERS = new Set(
  SCHEDULES.map(({ id }) => semesterOf(id)),
);

/**
 * Group the timetables: { 'faculty degree': { semester: timetables } }
 */
export function timetablesAsTree() {
  const tree: Record<string, Record<string, Schedule[]>> = {};
  SCHEDULES.forEach((timetable) => {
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
): Schedule[] {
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
  const inLabel = ({ label }: Schedule) =>
    Number(queryWords.some(matches(label)));
  const atLocation = ({ faculty }: Schedule) =>
    Number(locationOfFaculty(faculty) === location);
  return SCHEDULES.filter(({ label, faculty, degree, semester }) =>
    queryWords.every(matches(`${label} ${faculty} ${degree} ${semester}`)),
  ).sort((a, b) => atLocation(b) - atLocation(a) || inLabel(b) - inLabel(a));
}

/**
 * Return all unique lectures for the given timetable.
 */
export async function loadUniqueLectures(
  timetable: Schedule,
): Promise<Lecture[]> {
  return (await apiGet<Lecture[]>(`/api/splus/${timetable.id}/lectures`)) ?? [];
}
