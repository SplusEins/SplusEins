import dayjs from './dayjs';
import { truncateText } from './util';
import type { NewsElement } from '../types';

const MAX_NEWS_AGE_DAYS = 30;
const MAX_OWN_NEWS_FIRST = 3;

const facultyNews = (item: NewsElement, faculties: string[]) =>
  item.departments?.some((name) =>
    faculties.some((faculty) => name === `Fakultät ${faculty}`),
  );
const isGeneral = (item: NewsElement) =>
  !item.departments?.some((name) => name.startsWith('Fakultät '));

/**
 * @param own faculties whose news are shown and come first, e.g. ['Recht']
 * @param nearby faculties whose news are shown too
 * @returns the newest `count` general and own news which are at most
 *   MAX_NEWS_AGE_DAYS old, with up to 3 own news among them, in their order
 */
export function recentNews(
  news: NewsElement[],
  count: number,
  own: string[] = [],
  nearby: string[] = [],
): NewsElement[] {
  const oldest = dayjs().subtract(MAX_NEWS_AGE_DAYS, 'days');
  const relevant = news.filter(
    (item) =>
      item.date &&
      dayjs(item.date).isAfter(oldest) &&
      (isGeneral(item) || facultyNews(item, [...own, ...nearby])),
  );
  const shown = new Set(
    relevant
      .filter((item) => facultyNews(item, own))
      .slice(0, MAX_OWN_NEWS_FIRST),
  );
  for (const item of relevant) if (shown.size < count) shown.add(item);
  return relevant.filter((item) => shown.has(item));
}

/* e.g. 'Recht' for 'Fakultät Recht', 'ZeLL' for 'Zentrum für … (ZeLL)' */
export function departmentLabel(department: string): string {
  const abbreviation = /\((.+)\)$/.exec(department)?.[1];
  return abbreviation ?? truncateText(department.replace(/^Fakultät /, ''), 30);
}
