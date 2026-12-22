import { describe, expect, it } from 'vitest';
import { timetablesAsTree } from '../../src/lib/timetables';
import { timetable } from '../helpers';

describe('timetables', () => {
  it('groups the timetables by faculty, degree and semester', () => {
    const path = `${timetable.faculty} ${timetable.degree}`;
    expect(timetablesAsTree()[path]?.[timetable.semester]).toContainEqual(
      expect.objectContaining({ id: timetable.id }),
    );
  });
});
