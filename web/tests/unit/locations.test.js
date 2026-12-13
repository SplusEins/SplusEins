import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import LOCATION_OF_FACULTY from '../../src/assets/locationOfFaculty.json';
import { locationOfFaculty } from '../../src/lib/locations';

describe('locations', () => {
  it('uses the same faculties as the server', () => {
    const server = JSON.parse(
      readFileSync(
        new URL(
          '../../../server/assets/locationOfFaculty.json',
          import.meta.url,
        ),
        'utf8',
      ),
    );
    expect(LOCATION_OF_FACULTY).toEqual(server);
  });

  it('knows the location of every faculty with timetables', () => {
    // read directly, the import is aliased to a fixture in tests
    const timetables = JSON.parse(
      readFileSync(
        new URL('../../src/assets/timetables.json', import.meta.url),
        'utf8',
      ),
    );
    const faculties = new Set(timetables.map(({ faculty }) => faculty));
    for (const faculty of faculties) {
      expect(locationOfFaculty(faculty), faculty).toBeDefined();
    }
  });
});
