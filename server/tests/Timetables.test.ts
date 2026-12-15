import { readFileSync } from 'fs';
import { describe, it, expect } from 'vitest';

// read directly, the import is aliased to a fixture in tests
const TIMETABLES: { id: string; timetablePath: string }[] = JSON.parse(
  readFileSync(
    new URL('../../shared/timetables.json', import.meta.url),
    'utf8',
  ),
);

describe('Test Timetables JSON', () => {
  const duplicates = (values: string[]) =>
    values.filter((value, index) => values.indexOf(value) !== index);

  it('should be defined', async () => {
    expect(TIMETABLES).toBeDefined();
  });

  it('should not include any duplicated ids', () => {
    expect(duplicates(TIMETABLES.map(({ id }) => id))).toEqual([]);
    expect(
      duplicates(TIMETABLES.map(({ timetablePath }) => timetablePath)),
    ).toEqual([]);
  });
});
