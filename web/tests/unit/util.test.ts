import { describe, expect, it } from 'vitest';
import {
  semesterLabel,
  timetableDisplayName,
  truncateText,
} from '../../src/lib/util';
import { stub } from '../helpers';
import type { TimetableEntry } from '../../src/types';

describe('util', () => {
  it('semesterLabel names only numbered semesters', () => {
    expect(semesterLabel(3)).toBe('3. Sem.');
    expect(semesterLabel('WPF')).toBe('');
  });

  it('truncateText adds an ellipsis', () => {
    expect(truncateText('Informatik', 20)).toBe('Informatik');
    expect(truncateText('Wirtschaftsinformatik', 11)).toBe('Wirtschafts…');
  });

  it('timetableDisplayName keeps the semester', () => {
    const timetable = stub<TimetableEntry>({
      label: 'Wirtschaftsinformatik',
      semester: 3,
    });
    expect(timetableDisplayName(timetable)).toBe(
      'Wirtschaftsinformatik 3. Sem.',
    );
    expect(timetableDisplayName(timetable, 11)).toBe('Wirtschafts… 3. Sem.');
    expect(
      timetableDisplayName(stub<TimetableEntry>({ label: 'A-Gebäude' })),
    ).toBe('A-Gebäude');
  });
});
