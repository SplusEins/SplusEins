import { vi } from 'vitest';
import TIMETABLES from '@spluseins/shared/timetables.json';

function required<T>(value: T | undefined): T {
  if (!value) throw new Error('the test timetables are missing one');
  return value;
}

export const timetable = required(TIMETABLES[0]);
export const otherTimetable = required(TIMETABLES[1]);

/* timetables of a later semester, before() gives their id in the semester before */
const later = TIMETABLES.filter(({ id }) => /_[2-9]_[^_]+$/.test(id));
export const nextTimetable = required(later[0]);
export const otherNextTimetable = required(later[1]);
/* e.g. 'inf_1_ss00' for 'inf_2_ws26' */
export const before = ({ id }: { id: string }) =>
  id.replace(/_(\d)_[^_]+$/, (_, n) => `_${Number(n) - 1}_ss00`);

/* test data with only the fields a test needs */
export const stub = <T>(value: Partial<T> | null) => value as T;

export function stubFetch(
  handler: (url: string) => Response | Promise<Response>,
) {
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    (url) => Promise.try(() => handler(url)),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

/* fetch whose requests stay open until respond() answers them */
export function stubPendingFetch() {
  const pending: ((response: Response) => void)[] = [];
  const fetch = stubFetch(
    () => new Promise((resolve) => pending.push(resolve)),
  );
  /* answers the request with the index, by default the last one */
  const respond = (response: Response, index = pending.length - 1) => {
    pending[index]?.(response);
  };
  return { fetch, respond };
}
