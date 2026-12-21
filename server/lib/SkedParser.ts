import { load, type CheerioAPI } from 'cheerio';
import * as CSV from 'csv-string';
import dayjs from './dayjs.ts';
import parseTable, { type TableCell } from './parseTable.ts';
import { stripHtml } from './sanitize.ts';

export interface ParsedEvent {
  title: string;
  start: Date;
  end: Date;
  duration: number;
  info: string;
  room: string;
  lecturer: string;
}

export interface ParseResult {
  events: ParsedEvent[];
  /** texts of the entries that could not be read */
  skipped: string[];
}

type Fields = Pick<ParsedEvent, 'title' | 'lecturer' | 'room' | 'info'>;

interface Row extends Fields {
  date?: string;
  start?: string;
  end?: string;
  /* reported as skipped if the times cannot be read, rows without it are dropped silently */
  skippedText?: string;
}

/* e.g. "09.11.2026 8:15" or "9. November 2026 8:15" */
const DATE_FORMATS = ['DD.MM.YYYY H:m', 'D. MMMM YYYY H:m'];
const TIME_OF_DAY = /^\d?\d:\d\d$/;

/* e.g. "A114", "D-202", "H 001", "A.EG.68", "6/148", "HS E", "Aula", "Online" or "Webkonferenz",
   unlike groups like "DS 5" or module codes like "Z01 Mathe 1" */
const ROOM =
  /^(?![A-Z]\d\d\s)(?:[A-Z]{1,2}[-.]?\d|[A-Z][-. ][\w.]*\d\d|\d+\/|HS [A-Z]\b|(?:aula|online(?:termin)?|webkonferenz)$)/i;
/* e.g. "V" for Vorlesung or "Ü" for Übung */
const COURSE_TYPE = /^(?:V|Ü|S|T|E|ET|WPF|V\+Ü)$/;

/* columns of the list plans by their number of columns */
const LIST_LAYOUTS: Partial<
  Record<
    number,
    Record<'date' | 'start' | 'end' | 'title' | 'lecturer' | 'room', number> & {
      info?: number;
    }
  >
> = {
  // rooms of Informatik
  11: { room: 0, date: 2, start: 4, end: 5, lecturer: 7, title: 9 },
  13: { date: 0, start: 2, end: 3, title: 5, lecturer: 7, room: 9, info: 11 },
  15: { date: 0, start: 2, end: 3, title: 5, lecturer: 7, room: 9, info: 13 },
  17: { start: 0, end: 1, lecturer: 3, date: 5, title: 7, room: 9, info: 15 },
};

/**
 * Parse start and end of an event, which are german local times.
 */
function parseTimes(date?: string, startTime?: string, endTime?: string) {
  if (date === undefined || startTime === undefined || endTime === undefined) {
    return undefined;
  }
  for (const format of DATE_FORMATS) {
    const start = dayjs.tz(`${date} ${startTime}`, format, 'Europe/Berlin');
    const end = dayjs.tz(`${date} ${endTime}`, format, 'Europe/Berlin');
    if (start.isValid() && end.isValid()) {
      return {
        start: start.toDate(),
        end: end.toDate(),
        duration: end.diff(start, 'hours', true),
      };
    }
  }
  return undefined;
}

function toResult(rows: Row[]): ParseResult {
  const events: ParsedEvent[] = [];
  const skipped: string[] = [];
  for (const { date, start, end, skippedText, ...fields } of rows) {
    const times = parseTimes(date, start, end);
    if (times) events.push({ ...fields, ...times });
    else if (skippedText !== undefined) skipped.push(skippedText);
  }
  return { events, skipped };
}

/* e.g. "8:15 - 9:45 Uhr" */
function splitTimes(text: string) {
  const [start, end] = (text.split('Uhr')[0] ?? '').split(' - ');
  return { start: start?.trim(), end: end?.trim() };
}

export function parseSkedList(html: string): ParseResult {
  const $ = load(html);
  const rows: Row[] = [];
  let lastDate = '';

  $('body table.tbl tbody tr[class^="tr"]').each((_, tr) => {
    const cols = $(tr)
      .children('td')
      .get()
      .map((td) => $(td).text().replace(/-\s*$/, '').trim());
    const layout = LIST_LAYOUTS[cols.length];
    if (!layout) return;
    const col = (field: keyof typeof layout) => {
      const index = layout[field];
      return index === undefined ? '' : (cols[index] ?? '');
    };

    lastDate = col('date') || lastDate;
    rows.push({
      date: lastDate,
      start: col('start'),
      end: col('end'),
      title: col('title').replace(/^I-/, ''),
      lecturer: col('lecturer'),
      room: col('room'),
      info: col('info'),
      skippedText: col('title') === '' ? undefined : cols.join(' | '),
    });
  });

  return toResult(rows);
}

export function parseSkedCSV(csvString: string): ParseResult {
  const [header = [], ...lines] = CSV.parse(csvString);
  const names = header.map((name) => name.trim().toLowerCase());

  return toResult(
    lines.map((cols) => {
      const col = (name: string) => cols[names.lastIndexOf(name)] ?? '';
      const title = col('veranstaltung').replace(/^I-/, '');
      return {
        date: col('datum'),
        ...splitTimes(col('uhrzeit')),
        title,
        lecturer: col('dozent'),
        room: col('raum'),
        info: col('anmerkung'),
        skippedText: title === '' ? undefined : cols.join(', '),
      };
    }),
  );
}

const isRoom = (line: string) => ROOM.test(stripHtml(line).trim());

/**
 * Read the lines of a cell after its time. The lecturer or the room are often missing,
 * so the room is found by its content: lines after it are notes,
 * of the lines before it the title comes first and the lecturer last.
 * A course type like "V" also ends these fields.
 */
function readCell(lines: string[], faculty: string): Fields {
  const typeIndex = lines.findIndex((line) => COURSE_TYPE.test(line));
  const fields = typeIndex === -1 ? lines : lines.slice(0, typeIndex);
  const roomIndex = fields.findIndex(
    (line, index) => index > 0 && isRoom(line),
  );
  // without a room or a course type only the first two lines are title and lecturer
  const end =
    roomIndex !== -1 ? roomIndex : typeIndex !== -1 ? fields.length : 2;
  const named = fields.slice(0, end);
  const notes = lines.slice(roomIndex === -1 ? end : roomIndex + 1);

  const lecturerIndex =
    named.length < 2
      ? -1
      : faculty === 'Versorgungstechnik'
        ? 0
        : named.length - 1;
  const lecturer = named[lecturerIndex] ?? '';
  const [first = '', ...rest] = named.filter((_, i) => i !== lecturerIndex);
  // the module code of Recht stands above the title
  const titles = faculty === 'Recht' ? [...rest, first] : [first, ...rest];
  // names have no digits, unlike student groups such as "NaMo 3"
  const isGroup = /\d/.test(lecturer);
  return {
    title: titles.filter(Boolean).join(' '),
    lecturer: isGroup ? '' : lecturer,
    room: fields[roomIndex] ?? '',
    info: [...(isGroup ? [lecturer] : []), ...notes].join(', '),
  };
}

function readGraphicalCell(parts: string[], faculty: string): Row {
  const [first = '', ...lines] = parts;
  if (faculty === 'Fahrzeugtechnik' && parts.length > 2) {
    // room, start, end, lecturer, title and e.g. "Moodle", room and lecturer may be missing
    const [room = '', start = '', end = '', ...rest] = TIME_OF_DAY.test(first)
      ? ['', ...parts]
      : parts;
    const [lecturer = '', title = '', info = ''] =
      rest.length === 1 ? ['', ...rest] : rest;
    return { room, start, end, lecturer, title, info };
  }
  if (
    faculty === 'Soziale Arbeit' &&
    !first.endsWith('Uhr') &&
    lines[0]?.endsWith('Uhr')
  ) {
    // master plans: title, time, room, lecturer
    const [time = '', room = '', lecturer = '', ...rest] = lines;
    return {
      ...splitTimes(time),
      ...readCell([first, lecturer, room, ...rest].filter(Boolean), faculty),
    };
  }
  if (faculty === 'Bau-Wasser-Boden' && lines.length > 1) {
    // the first line is the course type, e.g. "V+Ü" or "Laborpraktika"
    const [type = '', ...rest] = lines;
    const cell = readCell(rest, faculty);
    return {
      ...splitTimes(first),
      ...cell,
      info: [type, cell.info].filter(Boolean).join(', '),
    };
  }
  return { ...splitTimes(first), ...readCell(lines, faculty) };
}

/**
 * Start of the table and length of a row in minutes, from the first two time labels like "8:00".
 */
function findTimeGrid($: CheerioAPI) {
  const labels: { row: number; minutes: number }[] = [];
  $('tr').each((row, tr) => {
    const time = /^(\d?\d):(\d\d)$/.exec($('td:first', tr).html() ?? '');
    if (time) {
      labels.push({ row, minutes: Number(time[1]) * 60 + Number(time[2]) });
    }
  });
  const [first, second] = labels;
  if (!first || !second) return undefined;
  const step = (second.minutes - first.minutes) / (second.row - first.row);
  return step ? { start: first.minutes - step * first.row, step } : undefined;
}

/* e.g. 485 minutes -> "8:05" */
const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;

/**
 * Maschinenbau cells have no time, it is estimated from their row.
 */
function withEstimatedTime(
  cell: TableCell,
  grid: ReturnType<typeof findTimeGrid>,
): string {
  if (cell.text === '' || /\d?\d:\d\d/.test(cell.text)) return cell.html;
  // without a grid the line of the time stays empty
  if (!grid) return `<br>${cell.html}`;
  const time = (row: number) => clock(grid.start + row * grid.step);
  return `${time(cell.row)} - ${time(cell.row + cell.rowspan)} Uhr<br>${cell.html}`;
}

export function parseSkedGraphical(html: string, faculty: string): ParseResult {
  const $ = load(html);
  const rows: Row[] = [];

  $('body table').each((_, table) => {
    const $table = load(table);
    const grid = faculty === 'Maschinenbau' ? findTimeGrid($table) : undefined;
    for (const [header, ...cells] of parseTable($table)) {
      if (header === undefined) {
        rows.push({
          title: '',
          lecturer: '',
          room: '',
          info: '',
          skippedText: 'column without a date',
        });
        continue;
      }
      // other columns are e.g. the times
      if (header.html === '') continue;
      // 'Mo, 09.11.2026' or '09.11.2026'
      const date = header.html.split(', ').pop() ?? '';
      const entries = cells.flatMap((cell) => {
        if (!cell) return [];
        return faculty === 'Maschinenbau'
          ? [withEstimatedTime(cell, grid)]
          : [cell.html];
      });

      for (const cell of new Set(entries)) {
        const entry = cell
          .replace(/<span.+>.+<\/span>/g, '')
          .replace(/\s\[\d+\]/g, '');
        const parts = entry.split('<br>');
        // a short cell is a time and a title, or in Maschinenbau a footnote or holiday note
        if (
          parts.length < 3 &&
          (faculty === 'Maschinenbau' || !/\p{L}/u.test(parts[1] ?? ''))
        ) {
          continue;
        }
        // entries without a title are kept: a broken event tells users to check the original plan
        rows.push({
          ...readGraphicalCell(parts, faculty),
          date,
          skippedText: entry,
        });
      }
    }
  });

  return toResult(rows);
}

/* e.g. 105 minutes after 8:00 -> "9:45" */
const timeOfDay = (minutesSince8: number) =>
  `${8 + Math.floor(minutesSince8 / 60)}:${Math.floor(minutesSince8 % 60)}`;

export function parseTimetableIntranet(html: string): ParseResult {
  const $ = load(html);
  const rows: Row[] = [];

  $('table.schedule').each((_, day) => {
    const date = ($(day).find('.day').html() ?? '').split('<br>')[1];
    $(day)
      .find('.day-event:not(.semester)')
      .each((_, element) => {
        const event = $(element);
        const top = event.css('top') ?? '';
        // from 8:00, 100% are 12 hours and 100px are one hour
        const percent = top.includes('%');
        const parse = percent ? parseFloat : parseInt;
        const minutes = (value: number) =>
          (value / 100) * (percent ? 12 : 1) * 60;
        const start = parse(top);
        const end = start + parse(event.css('height') ?? '');
        const title = event.find('.text').text();

        rows.push({
          title,
          lecturer: '',
          room: event.find('.rooms').text(),
          info: '',
          date,
          start: timeOfDay(minutes(start)),
          end: timeOfDay(minutes(end)),
          skippedText: title,
        });
      });
  });

  return toResult(rows);
}
