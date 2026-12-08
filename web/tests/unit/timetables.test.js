import { describe, expect, it } from 'vitest';
import TIMETABLES from '../../src/assets/timetables.json';
import { timetablesAsTree } from '../../src/lib/timetables';

const [timetable] = TIMETABLES;

describe('timetables', () => {
  it('groups the timetables by faculty, degree and semester', () => {
    const path = `${timetable.faculty} ${timetable.degree}`;
    expect(timetablesAsTree()[path][timetable.semester]).toContainEqual(
      expect.objectContaining({ id: timetable.id }),
    );
  });
});
