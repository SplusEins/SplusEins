import { load, type CheerioAPI } from 'cheerio';
import * as CSV from 'csv-string';
import dayjs from './dayjs.ts';
import type { ParsedLecture, ParseResult } from '../model/SplusModel.ts';
import parseTable, { type TableCell } from './parseTable.ts';

type Fields = Pick<ParsedLecture, 'title' | 'lecturer' | 'room' | 'info'>;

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
 * Parse start and end of a lecture, which are german local times.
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
  const lectures: ParsedLecture[] = [];
  const skipped: string[] = [];
  for (const { date, start, end, skippedText, ...fields } of rows) {
    const times = parseTimes(date, start, end);
    if (times) lectures.push({ ...fields, ...times });
    else if (skippedText !== undefined) skipped.push(skippedText);
  }
  return { lectures, skipped };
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

// eslint-disable-next-line complexity
function readGraphicalCell(parts: string[], faculty: string): Row {
  const part = (index: number) => parts[index] ?? '';
  let { start, end } = splitTimes(part(0));
  let lecturer = '';
  let title: string;
  let room = '';
  let info = '';

  // a cell with only a time and a title looks the same in every faculty
  switch (parts.length < 3 ? 'time and title' : faculty) {
    case 'time and title':
      title = part(1);
      break;
    case 'Versorgungstechnik':
      lecturer = part(1);
      title = part(2);
      room = part(3);
      info = parts.slice(4).join(', ');
      break;
    case 'Recht':
      lecturer = part(3);
      title = `${part(2)} ${part(1)}`;
      room = part(4);
      info = parts.slice(5).join(', ');
      break;
    case 'Bau-Wasser-Boden':
      lecturer = part(3);
      title = part(2);
      room = part(4);
      info = part(1);
      break;
    case 'Handel und Soziale Arbeit':
      title = part(1);
      lecturer = part(2);
      room = part(3);
      info = parts.slice(4).join(', ');
      break;
    case 'Wirtschaft':
      // Leider ohne Dozent / Raum, da die Zeilen in dieser Fakultät zu unterschiedlich genutzt werden
      title = part(1);
      break;
    case 'Soziale Arbeit': {
      if (!part(0).endsWith('Uhr') && part(1).endsWith('Uhr')) {
        // master plans: title, time, room, lecturer
        ({ start, end } = splitTimes(part(1)));
        title = part(0);
        room = part(2);
        lecturer = part(3);
        info = parts.slice(4).join(', ');
        break;
      }
      const rest = part(0).endsWith('Uhr') ? parts.slice(1) : [...parts];
      while (
        rest[0] !== undefined &&
        !rest[0].startsWith('S-') &&
        !rest[0].startsWith('Ringveranstaltung')
      ) {
        info += `${rest.shift() ?? ''}, `;
      }
      title = rest.shift() ?? '';
      if (rest.length >= 3) {
        info += `${rest.shift() ?? ''}, `;
        lecturer = rest.shift() ?? '';
        room = rest.pop() ?? '';
      }
      info += rest.join(', ');
      info = info.replace(/(, ?)+$/, '');
      // some titles contain the lecturer
      title = title.replace(` - ${lecturer}`, '').replace(` ${lecturer}`, '');
      break;
    }
    case 'Fahrzeugtechnik': {
      // room, start, end, lecturer, title, e.g. 'Moodle'
      // room, lecturer and the last line may be missing
      const fields = TIME_OF_DAY.test(part(0)) ? ['', ...parts] : [...parts];
      [room = '', start = '', end = ''] = fields.splice(0, 3);
      if (fields.length === 1) fields.unshift('');
      [lecturer = '', title = ''] = fields;
      break;
    }
    case 'Gesundheitswesen':
    case 'Verkehr-Sport-Tourismus-Medien':
    case 'Elektro- und Informationstechnik':
    case 'Maschinenbau':
      if (parts.length === 3) {
        // some special handling for faculty E entries
        title = part(1);
        room = part(2);
      } else {
        lecturer = part(2);
        title = part(1);
        room = part(3);
        info = parts.slice(4).join(', ');
      }
      break;
    default:
      console.log('No parser defined for faculty ' + faculty);
      throw new Error('This faculty is not supported.');
  }
  return { start, end, title, lecturer, room, info };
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
          entry.startsWith('[') ||
          (parts.length < 3 &&
            (faculty === 'Maschinenbau' || !/\p{L}/u.test(parts[1] ?? '')))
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
