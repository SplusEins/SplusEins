import type { Dayjs } from 'dayjs';
import dayjs from './dayjs';
import type { TimetableEntry } from '../types';

export const uniq = <T>(iterable: Iterable<T>): T[] => [...new Set(iterable)];

/**
 * @returns e.g. '3. Sem.', or '' for semesters like 'WPF' or 'Sonstige',
 * whose timetable labels already say what they contain
 */
export function semesterLabel(semester?: number | string): string {
  return typeof semester === 'number' ? `${semester}. Sem.` : '';
}

export function courseCount(count: number): string {
  return count === 1 ? '1 Kurs' : `${count} Kurse`;
}

export function truncateText(text: string, maxLength: number): string {
  return text.length > maxLength
    ? `${text.slice(0, maxLength).trimEnd()}…`
    : text;
}

// e.g. "Digital Technologies 1. Sem."; maxLabelLength truncates the label only, so the suffix survives
export function timetableDisplayName(
  timetable: { label: string; semester?: number | string },
  maxLabelLength = Infinity,
): string {
  const label = truncateText(timetable.label, maxLabelLength);
  const suffix = semesterLabel(timetable.semester);
  return suffix ? `${label} ${suffix}` : label;
}

// semester ("3. Semester" or "WPF"), faculty and degree
export function timetableSubtitle(timetable: TimetableEntry): string {
  const semester =
    typeof timetable.semester === 'number'
      ? `${timetable.semester}. Semester`
      : timetable.semester;
  return `${semester} · ${timetable.faculty} ${timetable.degree}`;
}

export function relativeDay(
  date: Dayjs,
  now: number,
): 'Heute' | 'Morgen' | undefined {
  const today = dayjs(now);
  if (date.isSame(today, 'day')) return 'Heute';
  if (date.isSame(today.add(1, 'day'), 'day')) return 'Morgen';
  return undefined;
}
