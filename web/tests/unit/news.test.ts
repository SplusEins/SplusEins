import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { departmentLabel, recentNews } from '../../src/lib/news';
import { stub } from '../helpers';
import type { NewsElement } from '../../src/types';

const titles = (news: NewsElement[]) => news.map(({ title }) => title);

describe('news', () => {
  beforeEach(() => vi.setSystemTime(new Date('2026-11-19T12:00:00Z')));
  afterEach(() => vi.useRealTimers());

  it('drops news older than 30 days and limits the count', () => {
    const news = [
      { title: 'a', date: '2026-11-18T00:00:00.000Z' },
      { title: 'b', date: '2026-11-01T00:00:00.000Z' },
      { title: 'c', date: '2026-10-25T00:00:00.000Z' },
      { title: 'd', date: '2026-10-01T00:00:00.000Z' },
      { title: 'e' },
    ].map((item) => stub<NewsElement>(item));
    expect(titles(recentNews(news, 2))).toEqual(['a', 'b']);
    expect(titles(recentNews(news, 10))).toEqual(['a', 'b', 'c']);
  });

  it('shows general and own news, up to three own first', () => {
    const news = (
      [
        ['a', []],
        ['b', ['Fakultät Wirtschaft']],
        ['c', ['Sprachenzentrum']],
        ['d', ['Fakultät Informatik']],
        ['e', ['Fakultät Recht']],
        ['f', ['Fakultät Recht']],
        ['g', ['Fakultät Recht']],
        ['h', ['Fakultät Recht', 'Fakultät Wirtschaft']],
      ] as const
    ).map(([title, departments], i) =>
      stub<NewsElement>({
        title,
        departments: [...departments],
        date: `2026-11-${18 - i}T00:00:00.000Z`,
      }),
    );
    expect(titles(recentNews(news, 10, ['Recht']))).toEqual([
      'a',
      'c',
      'e',
      'f',
      'g',
      'h',
    ]);
    expect(titles(recentNews(news, 4, ['Recht']))).toEqual([
      'a',
      'e',
      'f',
      'g',
    ]);
    expect(titles(recentNews(news, 10))).toEqual(['a', 'c']);
    expect(titles(recentNews(news, 4, ['Informatik'], ['Recht']))).toEqual([
      'a',
      'c',
      'd',
      'e',
    ]);
  });

  it('shortens department names', () => {
    expect(departmentLabel('Fakultät Recht')).toBe('Recht');
    expect(departmentLabel('Sprachenzentrum')).toBe('Sprachenzentrum');
    expect(
      departmentLabel('Zentrum für erfolgreiches Lehren und Lernen (ZeLL)'),
    ).toBe('ZeLL');
    expect(
      departmentLabel(
        'Institut für nachhaltige Bewässerung und Wasserwirtschaft im ländlichen Raum',
      ),
    ).toBe('Institut für nachhaltige Bewäs…');
  });
});
