import { describe, expect, it } from 'vitest';
import { locationOfFaculty } from '../../src/lib/locations';
// ?raw reads the real list, the import is aliased to a fixture in tests
import timetablesJson from '@spluseins/shared/timetables.json?raw';

describe('locations', () => {
  it('knows the location of every faculty with timetables', () => {
    const timetables = JSON.parse(timetablesJson) as { faculty: string }[];
    const faculties = new Set(timetables.map(({ faculty }) => faculty));
    for (const faculty of faculties) {
      expect(locationOfFaculty(faculty), faculty).toBeDefined();
    }
  });
});
