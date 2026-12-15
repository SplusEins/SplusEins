import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { locationOfFaculty } from '../../src/lib/locations';

describe('locations', () => {
  it('knows the location of every faculty with timetables', () => {
    // read directly, the import is aliased to a fixture in tests
    const timetables = JSON.parse(
      readFileSync(
        new URL('../../../shared/timetables.json', import.meta.url),
        'utf8',
      ),
    );
    const faculties = new Set(timetables.map(({ faculty }) => faculty));
    for (const faculty of faculties) {
      expect(locationOfFaculty(faculty), faculty).toBeDefined();
    }
  });
});
