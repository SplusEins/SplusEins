import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  parseSkedCSV,
  parseSkedGraphical,
  parseSkedList,
  parseTimetableIntranet,
} from '../lib/SkedParser';

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', name), 'utf8');

/**
 * These tests compare the output of the parsers with the saved output in
 * __snapshots__/. If a parser was changed on purpose, update the saved
 * output with `npx vitest run -u` and check the differences.
 */
describe('Test SkedParser', () => {
  const graphicalFaculties = [
    'Versorgungstechnik',
    'Recht',
    'Bau-Wasser-Boden',
    'Handel und Soziale Arbeit',
    'Wirtschaft',
    'Gesundheitswesen',
  ];
  it.each(graphicalFaculties)(
    'should parse a graphical plan of %s',
    (faculty) => {
      expect(
        parseSkedGraphical(fixture('graphical.html'), faculty).lectures,
      ).toMatchSnapshot();
    },
  );

  it('should parse a graphical plan of Soziale Arbeit', () => {
    expect(
      parseSkedGraphical(fixture('soziale-arbeit.html'), 'Soziale Arbeit')
        .lectures,
    ).toMatchSnapshot();
  });

  it('should parse a master plan of Soziale Arbeit', () => {
    const { lectures } = parseSkedGraphical(
      fixture('soziale-arbeit-master.html'),
      'Soziale Arbeit',
    );
    expect(
      lectures.map(({ title, room, lecturer, start, end }) => ({
        title,
        room,
        lecturer,
        start: start.toISOString(),
        end: end.toISOString(),
      })),
    ).toEqual([
      {
        title: 'Evaluation und Wirkungsorientierung',
        room: '6/137',
        lecturer: 'Wunderlich',
        start: '2026-11-09T07:15:00.000Z',
        end: '2026-11-09T08:45:00.000Z',
      },
      {
        title: 'Forschungsarbeit mit Begleitung (2)',
        room: '6/042, 6/056',
        lecturer: 'Rost, Schultz',
        start: '2026-11-10T09:00:00.000Z',
        end: '2026-11-10T17:00:00.000Z',
      },
    ]);
  });

  it('should parse a graphical plan of Fahrzeugtechnik', () => {
    expect(
      parseSkedGraphical(fixture('fahrzeugtechnik.html'), 'Fahrzeugtechnik')
        .lectures,
    ).toMatchSnapshot();
  });

  it('should parse Fahrzeugtechnik entries with missing or additional lines', () => {
    const { lectures } = parseSkedGraphical(
      fixture('fahrzeugtechnik.html'),
      'Fahrzeugtechnik',
    );
    expect(
      lectures.map(({ title, room, lecturer, start }) => ({
        title,
        room,
        lecturer,
        start: start.toISOString(),
      })),
    ).toEqual([
      {
        title: 'Mentoring',
        room: expect.stringContaining('>D-222</a>'),
        lecturer: '',
        start: '2026-11-11T10:30:00.000Z',
      },
      {
        title: 'Fahrdynamik',
        room: 'F-101',
        lecturer: 'Becker',
        start: '2026-11-12T07:15:00.000Z',
      },
      {
        title: 'Labor Verbrennungsmotoren',
        room: '',
        lecturer: 'Prof. Dr.-Ing. Becker',
        start: '2026-11-13T10:30:00.000Z',
      },
      {
        title: 'Mathematik II',
        room: expect.stringContaining('>D-021</a>'),
        lecturer: 'Prof. Dr. Vanis',
        start: '2026-11-16T07:00:00.000Z',
      },
    ]);
  });

  it('should keep entries without a title so that users notice them', () => {
    const html = fixture('soziale-arbeit.html').replace(
      'Ringveranstaltung Ethik',
      'Erstsemesterbegrüßung',
    );
    const { lectures } = parseSkedGraphical(html, 'Soziale Arbeit');
    expect(lectures).toHaveLength(2);
    expect(lectures[1]).toMatchObject({
      title: '',
      info: 'Erstsemesterbegrüßung, Aula',
    });
  });

  it('should count an entry without a readable time instead of guessing one', () => {
    // the estimated times end up in the date cell, the entry has no time line
    const html =
      '<table><tr><td></td><td>10.11.2026</td></tr>' +
      '<tr><td>8:00</td><td>Moodle<br>Mathe<br>8:15</td></tr>' +
      '<tr><td>9:00</td><td></td></tr></table>';
    const { lectures, skipped } = parseSkedGraphical(html, 'Maschinenbau');
    expect(lectures).toEqual([]);
    // the date cell is broken too, so the entry has no day
    expect(skipped).toEqual([{ text: expect.stringContaining('Mathe') }]);
  });

  it('should skip and count a column without a date instead of failing', () => {
    // the second cell of the entry row has no date cell above it
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>8:15 - 9:45 Uhr<br>Prof. X<br>Mathe<br>A012</td>' +
      '<td>8:15 - 9:45 Uhr<br>Prof. Y<br>Physik<br>A013</td></tr></table>';
    const { lectures, skipped } = parseSkedGraphical(
      html,
      'Versorgungstechnik',
    );
    expect(lectures.map(({ title }) => title)).toEqual(['Mathe']);
    expect(skipped).toEqual([{ text: 'column without a date' }]);
  });

  it('should count a real looking entry with too few lines', () => {
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>8:15 - 9:45 Uhr<br>Mathe</td></tr></table>';
    const { lectures, skipped } = parseSkedGraphical(
      html,
      'Versorgungstechnik',
    );
    expect(lectures).toEqual([]);
    expect(skipped).toEqual([
      { text: '8:15 - 9:45 Uhr<br>Mathe', day: '2026-11-09' },
    ]);
  });

  it('should not count footnote boxes of Maschinenbau', () => {
    const html =
      '<table><tr><td></td><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>20:00</td><td>[1] Online</td></tr>' +
      '<tr><td>21:00</td><td></td></tr></table>';
    expect(parseSkedGraphical(html, 'Maschinenbau')).toEqual({
      lectures: [],
      skipped: [],
    });
  });

  it('should not count holiday notes of Maschinenbau', () => {
    const html =
      '<table><tr><td></td><td>Mo, 21.12.2026</td></tr>' +
      '<tr><td>20:00</td><td>23.12. Weihnachtsferien (vorlesungsfrei), ' +
      '24.12. Heiligabend</td></tr>' +
      '<tr><td>21:00</td><td></td></tr></table>';
    expect(parseSkedGraphical(html, 'Maschinenbau')).toEqual({
      lectures: [],
      skipped: [],
    });
  });

  it('should drop Gesundheitswesen entries without a title', () => {
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>8:15 - 9:45 Uhr<br>.</td></tr></table>';
    expect(parseSkedGraphical(html, 'Gesundheitswesen')).toEqual({
      lectures: [],
      skipped: [],
    });
  });

  it('should keep Gesundheitswesen entries with only a time and a title', () => {
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>8:15 - 9:45 Uhr<br>Projekttag</td></tr></table>';
    const { lectures, skipped } = parseSkedGraphical(html, 'Gesundheitswesen');
    expect(lectures.map(({ title, room }) => ({ title, room }))).toEqual([
      { title: 'Projekttag', room: '' },
    ]);
    expect(skipped).toEqual([]);
  });

  it('should estimate missing times for Maschinenbau', () => {
    expect(
      parseSkedGraphical(fixture('graphical-no-times.html'), 'Maschinenbau')
        .lectures,
    ).toMatchSnapshot();
  });

  it('should not count anything in the example plans', () => {
    const skipped = [
      ...graphicalFaculties.map((faculty) => [
        fixture('graphical.html'),
        faculty,
      ]),
      [fixture('soziale-arbeit.html'), 'Soziale Arbeit'],
      [fixture('soziale-arbeit-master.html'), 'Soziale Arbeit'],
      [fixture('fahrzeugtechnik.html'), 'Fahrzeugtechnik'],
      [fixture('graphical-no-times.html'), 'Maschinenbau'],
    ].flatMap(
      ([html = '', faculty = '']) => parseSkedGraphical(html, faculty).skipped,
    );
    expect(skipped).toEqual([]);
    expect(parseSkedList(fixture('list.html')).skipped).toEqual([]);
    expect(parseSkedCSV(fixture('sked.csv')).skipped).toEqual([]);
    expect(parseTimetableIntranet(fixture('intranet.html')).skipped).toEqual(
      [],
    );
  });

  it('should reject unknown faculties', () => {
    expect(() =>
      parseSkedGraphical(fixture('graphical.html'), 'Unbekannt'),
    ).toThrow();
  });

  it('should parse a list plan', () => {
    expect(parseSkedList(fixture('list.html')).lectures).toMatchSnapshot();
  });

  it('should parse a CSV plan', () => {
    expect(parseSkedCSV(fixture('sked.csv')).lectures).toMatchSnapshot();
  });

  it('should skip CSV rows it cannot read instead of failing', () => {
    const csv = [
      'Datum;Uhrzeit;Veranstaltung',
      '09.11.2026;ganztägig;Blockseminar',
      '10.11.2026;8:15 - 9:45 Uhr;Datenbanken;extra',
    ].join('\n');
    const { lectures, skipped } = parseSkedCSV(csv);
    expect(lectures.map(({ title }) => title)).toEqual(['Datenbanken']);
    expect(skipped).toEqual([
      { text: '09.11.2026, ganztägig, Blockseminar', day: '2026-11-09' },
    ]);
  });

  it('should read the day of an unreadable list row in the long format', () => {
    const cells = ['9. November 2026', '', 'x', 'y', '', 'Mathe', '', '', '']
      .concat(['', '', '', ''])
      .map((cell) => `<td>${cell}</td>`)
      .join('');
    const html = `<table class="tbl"><tbody><tr class="tr0">${cells}</tr></tbody></table>`;
    expect(parseSkedList(html).skipped).toEqual([
      { text: expect.stringContaining('Mathe'), day: '2026-11-09' },
    ]);
  });

  it('should count a list row with a known layout but unreadable times', () => {
    const cells = ['09.11.2026', '', 'x', 'y', '', 'Mathe', '', 'Prof. X', '']
      .concat(['A012', '', '', ''])
      .map((cell) => `<td>${cell}</td>`)
      .join('');
    const html = `<table class="tbl"><tbody><tr class="tr0">${cells}</tr></tbody></table>`;
    expect(parseSkedList(html)).toEqual({
      lectures: [],
      skipped: [{ text: expect.stringContaining('Mathe'), day: '2026-11-09' }],
    });
  });

  it('should parse an intranet plan', () => {
    expect(
      parseTimetableIntranet(fixture('intranet.html')).lectures,
    ).toMatchSnapshot();
  });

  it('should count an intranet event without a date instead of failing', () => {
    const html =
      '<table class="schedule"><tr><td class="day">Mo</td><td>' +
      '<div class="day-event" style="top: 105px; height: 90px">' +
      '<span class="text">Mathe</span></div></td></tr></table>';
    expect(parseTimetableIntranet(html)).toEqual({
      lectures: [],
      skipped: [{ text: 'Mathe' }],
    });
  });
});
