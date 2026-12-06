// copy of server/assets/locationOfFaculty.json, a test keeps both equal
import LOCATION_OF_FACULTY from '../assets/locationOfFaculty.json';

export const LOCATIONS = [
  { key: 'wf', short: 'WF', name: 'Wolfenbüttel' },
  { key: 'wob', short: 'WOB', name: 'Wolfsburg' },
  { key: 'sz', short: 'SZ', name: 'Salzgitter' },
  { key: 'sud', short: 'SUD', name: 'Suderburg' },
] as const;

export type LocationKey = (typeof LOCATIONS)[number]['key'];

export function locationByKey(key: string | null | undefined) {
  return LOCATIONS.find((location) => location.key === key);
}

export function locationOfFaculty(faculty: string): LocationKey | undefined {
  const short = (LOCATION_OF_FACULTY as Record<string, string | undefined>)[
    faculty
  ];
  return locationByKey(short?.toLowerCase())?.key;
}

export function facultiesAt(location: LocationKey | null): string[] {
  return Object.keys(LOCATION_OF_FACULTY).filter(
    (faculty) => locationOfFaculty(faculty) === location,
  );
}
