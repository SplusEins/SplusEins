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
  it('should parse a graphical plan', () => {
    expect(
      parseSkedGraphical(fixture('graphical.html'), 'Handel und Soziale Arbeit')
        .lectures,
    ).toMatchSnapshot();
  });

  // lines of real cells after the time, and the expected title, lecturer, room and info
  it.each([
    [
      'Bau-Wasser-Boden',
      ['V+Ü', 'Geoinformationssysteme', 'T. Müller', 'B107'],
      ['Geoinformationssysteme', 'T. Müller', 'B107', 'V+Ü'],
    ],
    [
      'Bau-Wasser-Boden',
      ['Ü', 'Tutorium Chemie', 'D5, D6'],
      ['Tutorium Chemie', '', 'D5, D6', 'Ü'],
    ],
    [
      'Bau-Wasser-Boden',
      ['Laborpraktika', 'AI 1.1 Programmierpraktikum', 'J. Müller', 'A209'],
      ['AI 1.1 Programmierpraktikum', 'J. Müller', 'A209', 'Laborpraktika'],
    ],
    [
      'Bau-Wasser-Boden',
      ['V+Ü', 'Chinesisch I', 'S. Müller'],
      ['Chinesisch I', 'S. Müller', '', 'V+Ü'],
    ],
    [
      'Versorgungstechnik',
      ['Müller', 'Z01 Mathe 1', 'A215 (Hörs P)'],
      ['Z01 Mathe 1', 'Müller', 'A215 (Hörs P)', ''],
    ],
    [
      'Versorgungstechnik',
      ['V- Tutorium Strömung', 'CU03'],
      ['V- Tutorium Strömung', '', 'CU03', ''],
    ],
    [
      'Versorgungstechnik',
      ['Müller', 'Z01 Thermo I - Labor'],
      ['Z01 Thermo I - Labor', 'Müller', '', ''],
    ],
    [
      'Handel und Soziale Arbeit',
      ['Fachinhalte', 'H 001'],
      ['Fachinhalte', '', 'H 001', ''],
    ],
    [
      'Handel und Soziale Arbeit',
      ['Marketing', 'Müller', 'Webkonferenz'],
      ['Marketing', 'Müller', 'Webkonferenz', ''],
    ],
    [
      'Versorgungstechnik',
      ['Müller, Schmidt', 'RT - Labor'],
      ['RT - Labor', 'Müller, Schmidt', '', ''],
    ],
    [
      'Recht',
      ['Schuldrecht BT', 'Prof. Dr. Müller', 'AU23', 'V'],
      ['Schuldrecht BT', 'Prof. Dr. Müller', 'AU23', 'V'],
    ],
    [
      'Recht',
      ['F06.1', 'Business English', 'Müller M.A.', 'AU26', 'V', 'Gruppe 1'],
      ['Business English F06.1', 'Müller M.A.', 'AU26', 'V, Gruppe 1'],
    ],
    [
      'Recht',
      ['W02.2', 'Mathematik', 'Dr. Müller', 'V', 'online - Laptop mitbringen'],
      ['Mathematik W02.2', 'Dr. Müller', '', 'V, online - Laptop mitbringen'],
    ],
    [
      'Recht',
      ['Recht mit KI', 'Prof. Dr. Müller', 'WPF', 'online'],
      ['Recht mit KI', 'Prof. Dr. Müller', '', 'WPF, online'],
    ],
    [
      'Wirtschaft',
      ['Mathematik - Übung', 'Gr. A', 'Dipl.-Kffr. Müller', 'D-123'],
      ['Mathematik - Übung Gr. A', 'Dipl.-Kffr. Müller', 'D-123', ''],
    ],
    [
      'Soziale Arbeit',
      ['S-Pädagogik - Vorlesung', 'Müller', 'Aula'],
      ['S-Pädagogik - Vorlesung', 'Müller', 'Aula', ''],
    ],
    [
      'Verkehr-Sport-Tourismus-Medien',
      ['Psychologie', 'Dr. Müller', 'A.EG.68', 'AP 1 Gr. A, AP 1 Gr. B'],
      ['Psychologie', 'Dr. Müller', 'A.EG.68', 'AP 1 Gr. A, AP 1 Gr. B'],
    ],
    [
      'Verkehr-Sport-Tourismus-Medien',
      ['Online-Seminar', 'AP 1 Gr. A'],
      ['Online-Seminar', '', '', 'AP 1 Gr. A'],
    ],
    [
      'Elektro- und Informationstechnik',
      ['Elektrotechnik 1', 'stud. Tutorium', 'Müller', 'A122', 'moodle'],
      ['Elektrotechnik 1 stud. Tutorium', 'Müller', 'A122', 'moodle'],
    ],
    [
      'Gesundheitswesen',
      ['IVMG-3 Versorgungsforschung', 'Müller'],
      ['IVMG-3 Versorgungsforschung', 'Müller', '', ''],
    ],
  ])('should read a cell of %s: %j', (faculty, lines, expected) => {
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      `<tr><td>8:15 - 9:45 Uhr<br>${lines.join('<br>')}</td></tr></table>`;
    const [title, lecturer, room, info] = expected;
    expect(parseSkedGraphical(html, faculty).lectures).toMatchObject([
      { title, lecturer, room, info },
    ]);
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

  it('should count an entry without a readable time instead of guessing one', () => {
    // the estimated times end up in the date cell, the entry has no time line
    const html =
      '<table><tr><td></td><td>10.11.2026</td></tr>' +
      '<tr><td>8:00</td><td>Moodle<br>Mathe<br>8:15</td></tr>' +
      '<tr><td>9:00</td><td></td></tr></table>';
    const { lectures, skipped } = parseSkedGraphical(html, 'Maschinenbau');
    expect(lectures).toEqual([]);
    expect(skipped).toHaveLength(1);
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
    expect(skipped).toEqual(['column without a date']);
  });

  it.each([
    'Versorgungstechnik',
    'Recht',
    'Bau-Wasser-Boden',
    'Handel und Soziale Arbeit',
    'Wirtschaft',
    'Soziale Arbeit',
    'Fahrzeugtechnik',
    'Gesundheitswesen',
    'Verkehr-Sport-Tourismus-Medien',
    'Elektro- und Informationstechnik',
  ])('should keep entries of %s with only a time and a title', (faculty) => {
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>8:15 - 9:45 Uhr<br>Projekttag</td></tr></table>';
    const { lectures, skipped } = parseSkedGraphical(html, faculty);
    expect(lectures).toMatchObject([
      { title: 'Projekttag', room: '', lecturer: '', duration: 1.5 },
    ]);
    expect(skipped).toEqual([]);
  });

  it('should ignore footnotes and holiday notes of Maschinenbau', () => {
    const html =
      '<table><tr><td></td><td>Mo, 21.12.2026</td></tr>' +
      '<tr><td>20:00</td><td>[1] Online</td></tr>' +
      '<tr><td>21:00</td><td>23.12. Weihnachtsferien</td></tr>' +
      '<tr><td>22:00</td><td></td></tr></table>';
    expect(parseSkedGraphical(html, 'Maschinenbau')).toEqual({
      lectures: [],
      skipped: [],
    });
  });

  it('should ignore short cells without a letter', () => {
    const html =
      '<table><tr><td>Mo, 09.11.2026</td></tr>' +
      '<tr><td>8:15 - 9:45 Uhr<br></td></tr>' +
      '<tr><td>10:00 - 11:30 Uhr<br>.</td></tr></table>';
    expect(parseSkedGraphical(html, 'Soziale Arbeit')).toEqual({
      lectures: [],
      skipped: [],
    });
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

  it('should read a new faculty like the others', () => {
    expect(
      parseSkedGraphical(fixture('graphical.html'), 'Neue Fakultät'),
    ).toEqual(parseSkedGraphical(fixture('graphical.html'), 'Recht'));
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
    expect(skipped).toEqual(['09.11.2026, ganztägig, Blockseminar']);
  });

  it('should count a list row with a known layout but unreadable times', () => {
    const cells = ['09.11.2026', '', 'x', 'y', '', 'Mathe', '', 'Prof. X', '']
      .concat(['A012', '', '', ''])
      .map((cell) => `<td>${cell}</td>`)
      .join('');
    const html = `<table class="tbl"><tbody><tr class="tr0">${cells}</tr></tbody></table>`;
    expect(parseSkedList(html)).toEqual({
      lectures: [],
      skipped: [expect.stringContaining('Mathe')],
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
      skipped: ['Mathe'],
    });
  });
});
