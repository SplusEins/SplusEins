import { describe, it, expect } from 'vitest';
import type { ParsedEvent } from '../lib/SkedParser.ts';
import { createEvent } from '../lib/events.ts';

describe('createEvent', () => {
  function testEvent(
    title = 'Test - VL',
    lecturer = 'Prof. Dr. tst. S. Eins',
  ): ParsedEvent {
    return {
      title,
      start: new Date('2019-03-19T07:15:00.000Z'),
      end: new Date('2019-03-19T08:45:00.000Z'),
      duration: 1.5,
      info: 'Nur für Unit-Tests',
      room: 'R404',
      lecturer,
    };
  }

  it('should construct from a ParsedEvent', () => {
    const event = createEvent(testEvent());
    expect(event).toBeDefined();
    expect(event.id).toBeDefined();
    expect(event.meta.organiserShortname).toBeDefined();
    expect(event.duration).toBeDefined();
    expect(event.start).toBe('2019-03-19T07:15:00.000Z');
  });

  it('should generate a unique title id', () => {
    function expectAllEventsHaveDifferentTitleIds(titleVariations: string[]) {
      const events = titleVariations.map((title) =>
        createEvent(testEvent(title)),
      );
      events.forEach((event1, index) =>
        events
          .slice(index + 1)
          .forEach((event2) => expect(event1.id).not.toBe(event2.id)),
      );
    }

    expectAllEventsHaveDifferentTitleIds([
      'Mathematik für die Informatik',
      'Mathe Cafe 2. Sem',
    ]);
    expectAllEventsHaveDifferentTitleIds([
      'Elektr. u. magn. Felder',
      'Elektr. Bauelemente & Schaltungen',
    ]);
    expectAllEventsHaveDifferentTitleIds([
      'Algorithmen und Datenstrukturen - VL',
      'Algorithmen und Datenstrukturen Labor',
    ]);
    expectAllEventsHaveDifferentTitleIds([
      'Elektr. Bauelemente & Schaltungen stud. Tut.',
      'Elektr. Bauelemente & Schaltungen',
    ]);
    expectAllEventsHaveDifferentTitleIds([
      'Elektr. u. magn. Felder',
      'Elektr. u. magn. Felder (online)',
    ]);
    expectAllEventsHaveDifferentTitleIds([
      'IE-Wissensmanagement',
      'ITM-Wirtschaftsrecht',
    ]);
  });

  it('should generate a unique lecturer id', () => {
    function expectAllEventsHaveDifferentOrganiserShortnames(
      lecturerVariations: string[],
    ) {
      const events = lecturerVariations.map((lecturer) =>
        createEvent(testEvent('', lecturer)),
      );
      events.forEach((event1, index) =>
        events
          .slice(index + 1)
          .forEach((event2) =>
            expect(event1.meta.organiserShortname).not.toBe(
              event2.meta.organiserShortname,
            ),
          ),
      );
    }

    expectAllEventsHaveDifferentOrganiserShortnames([
      'Prof. Dr. P. Riegler',
      'Prof. Dr. F. Seutter',
      'Herr Brodowski',
      'Prof. Dr. M. Huhn',
    ]);
  });

  it('should generate ids for an empty title and lecturer', () => {
    const event = createEvent(testEvent('', ''));
    expect(event.id).toMatch(/^\w{5}$/);
  });
});
