import { load } from 'cheerio';
import * as CSV from 'csv-string';
import dayjs from './dayjs';
import type {
  ParsedLecture,
  ParseResult,
  SkippedEntry,
} from '../model/SplusModel';
import parseTable from './parseTable';

/* e.g. "09.11.2026 8:15" */
const NUMERIC_DATE_FORMAT = 'DD.MM.YYYY H:m';
/* e.g. "9. November 2026 8:15" */
const LONG_DATE_FORMAT = 'D. MMMM YYYY H:m';

/**
 * Parse start and end of a lecture. All times of the Ostfalia are german local times.
 *
 * @param date e.g. "09.11.2026"
 * @param startTime e.g. "8:15"
 * @param endTime e.g. "9:45"
 * @param formats formats which are tried one after another, see https://day.js.org/docs/en/parse/string-format
 * @returns start, end and duration in hours or undefined if the date or a time is missing or invalid
 */
function parseTimes(
  date: string | undefined,
  startTime: string | undefined,
  endTime: string | undefined,
  formats = [NUMERIC_DATE_FORMAT],
): { start: Date; end: Date; duration: number } | undefined {
  if (date === undefined || startTime === undefined || endTime === undefined) {
    return undefined;
  }
  for (const format of formats) {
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

/**
 * @param date e.g. "09.11.2026" or "9. November 2026"
 * @returns e.g. "2026-11-09" or undefined if the date is missing or invalid
 */
function dayOf(date: string | undefined): string | undefined {
  if (date === undefined) return undefined;
  for (const format of ['DD.MM.YYYY', 'D.M.YYYY', 'D. MMMM YYYY']) {
    // strict, a wrong day would show the warning in the wrong week
    const day = dayjs(date.trim(), format, true);
    if (day.isValid()) return day.format('YYYY-MM-DD');
  }
  return undefined;
}

/**
 * @param lines the lines of a cell of a graphical plan
 * @returns whether the cell has a time and some text, footnotes such as
 *   "[1] Online" and holiday notes such as "23.12. Weihnachtsferien" are no text
 */
function looksLikeEntry(lines: string[]): boolean {
  return (
    /\d?\d:\d\d/.test(lines[0] ?? '') &&
    lines.slice(1).some((line) => {
      const text = line.trim();
      return (
        /[\p{L}\d]/u.test(text) &&
        !text.startsWith('[') &&
        !/^\d\d?\.\d\d?\./.test(text)
      );
    })
  );
}

export function parseSkedList(html: string): ParseResult {
  const $ = load(html);

  const events: ParsedLecture[] = [];
  const skipped: SkippedEntry[] = [];

  let lastDatum = '';
  let datum = '';
  let uhrzeitStart = '';
  let uhrzeitEnde = '';
  let veranstaltung = '';
  let dozent = '';
  let raum = '';
  let anmerkung = '';

  // format "Liste"
  $('body table.tbl tbody tr[class^="tr"]').each(function () {
    const cols = $(this)
      .children('td')
      .get()
      .map((col) => $(col).text().replace(/-\s*$/, '').trim());
    // the switch below only reads columns which exist for its length
    const col = (index: number) => cols[index] ?? '';

    switch (cols.length) {
      case 11:
        // Raumplan Informatik - https://stundenplan.ostfalia.de/i/R%c3%a4ume/Raumbelegung-Listenform/2-252.html
        raum = col(0);
        datum = col(2) || lastDatum;
        uhrzeitStart = col(4);
        uhrzeitEnde = col(5);
        dozent = col(7);
        veranstaltung = col(9);
        anmerkung = '';
        break;
      case 13:
        datum = col(0) || lastDatum;
        uhrzeitStart = col(2);
        uhrzeitEnde = col(3);
        veranstaltung = col(5);
        dozent = col(7);
        raum = col(9);
        anmerkung = col(11);
        break;
      case 15:
        datum = col(0) || lastDatum;
        uhrzeitStart = col(2);
        uhrzeitEnde = col(3);
        veranstaltung = col(5);
        dozent = col(7);
        raum = col(9);
        anmerkung = col(13);
        break;
      case 17:
        datum = col(5) || lastDatum;
        uhrzeitStart = col(0);
        uhrzeitEnde = col(1);
        veranstaltung = col(7);
        dozent = col(3);
        raum = col(9);
        anmerkung = col(15);
        break;
      default:
        /**
         * Does not mean that an error occured.
         * Possibly a wrong row is parsed.
         */
        return;
    }

    lastDatum = datum;

    const times = parseTimes(datum, uhrzeitStart, uhrzeitEnde, [
      NUMERIC_DATE_FORMAT,
      LONG_DATE_FORMAT,
    ]);

    if (!times) {
      if (veranstaltung !== '') {
        skipped.push({ text: cols.join(' | '), day: dayOf(datum) });
      }
      return;
    }

    events.push({
      info: anmerkung,
      room: raum,
      lecturer: dozent,
      title: veranstaltung.replace(/^I-/, ''),
      ...times,
    });
  });

  return { lectures: events, skipped };
}

export function parseSkedCSV(csvString: string): ParseResult {
  const events: ParsedLecture[] = [];
  const skipped: SkippedEntry[] = [];

  const arr = CSV.parse(csvString);
  // Pop the first row from the array since it contains the header strings
  const headerRow = arr.shift() ?? [];

  // iterate through every CSV row
  arr.forEach(function (cols) {
    let datum = '';
    let uhrzeitStart = '';
    let uhrzeitEnde = '';
    let veranstaltung = '';
    let dozent = '';
    let raum = '';
    let anmerkung = '';
    // Iterate through every CSV column
    cols.forEach(function (content, index) {
      // Get the name of this column from the header row by the current index
      const columnName = headerRow[index]?.trim().toLowerCase();
      // Simply map the fields to the right variables by their column header
      switch (columnName) {
        case 'datum':
          datum = content;
          break;
        case 'uhrzeit': {
          const [start = '', end = ''] = (content.split('Uhr')[0] ?? '').split(
            ' - ',
          );
          uhrzeitStart = start.trim();
          uhrzeitEnde = end.trim();
          break;
        }
        case 'veranstaltung':
          // remove I- prefix from name if exists
          veranstaltung = content.replace(/^I-/, '');
          break;
        case 'dozent':
          dozent = content;
          break;
        case 'raum':
          raum = content;
          break;
        case 'anmerkung':
          anmerkung = content;
          break;
        default:
          break;
      }
    });

    const times = parseTimes(datum, uhrzeitStart, uhrzeitEnde, [
      NUMERIC_DATE_FORMAT,
      LONG_DATE_FORMAT,
    ]);
    if (!times) {
      if (veranstaltung !== '') {
        skipped.push({ text: cols.join(', '), day: dayOf(datum) });
      }
      return;
    }

    events.push({
      info: anmerkung,
      room: raum,
      lecturer: dozent,
      title: veranstaltung,
      ...times,
    });
  });

  return { lectures: events, skipped };
}

export function parseSkedGraphical(html: string, faculty: string): ParseResult {
  const $ = load(html);
  const events: ParsedLecture[] = [];
  const skipped: SkippedEntry[] = [];
  // Gesundheitswesen has entries with only a time and a title
  const minLines = faculty === 'Gesundheitswesen' ? 2 : 3;

  $('body table').each(function () {
    let cols = parseTable(load(this), faculty === 'Maschinenbau');

    // filter pseudo columns -> first entry is not date string
    cols = cols.filter(([date]) => {
      if (date === undefined) {
        skipped.push({ text: 'column without a date' });
        return false;
      }
      return date.length > 0;
    });
    cols = cols.map((col) =>
      col.filter(
        (text) =>
          !/^([0-9]|0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/g.test(text) && // filter time entries
          text.length > 1 && // filter empty entries and empty tags -> 1
          !text.startsWith('['),
      ),
    ); // filter footnotes
    cols = cols.filter((col) => col.length > 1); // filter empty
    cols = cols.map((col) => [...new Set(col)]); // filter duplicates
    cols = cols.map((col) =>
      col.map((text) =>
        text
          .replace(/<span.+>.+<\/span>/g, '') // remove <span>
          .replace(/\s\[\d+\]/g, ''),
      ),
    ); // replace footnote links: e.g. [1]

    cols.forEach((col) => {
      // eslint-disable-next-line complexity
      col.forEach((entry, index) => {
        if (index === 0) {
          // is date
          return;
        }
        // 'Mo, 09.11.2026' or '09.11.2026'
        const datum = (col[0] ?? '').split(', ').pop() ?? '';
        const parts = entry.split('<br>');
        if (parts.length < 3) {
          if (!looksLikeEntry(parts)) return;
          if (parts.length < minLines) {
            skipped.push({ text: entry, day: dayOf(datum) });
            return;
          }
        }
        const part = (index: number) => parts[index] ?? '';
        const time = (part(0).split('Uhr')[0] ?? '').split(' - ');
        let uhrzeitStart = time[0];
        let uhrzeitEnde = time[1];

        let dozent = '';
        let veranstaltung: string;
        let raum = '';
        let anmerkung = '';

        switch (faculty) {
          case 'Versorgungstechnik':
            dozent = part(1);
            veranstaltung = part(2);
            raum = part(3);
            anmerkung = parts.splice(4).join(', ');
            break;
          case 'Recht':
            dozent = part(3);
            veranstaltung = `${part(2)} ${part(1)}`;
            raum = part(4);
            anmerkung = parts.splice(5).join(', ');
            break;
          case 'Bau-Wasser-Boden':
            dozent = part(3);
            veranstaltung = part(2);
            raum = part(4);
            anmerkung = part(1);
            break;
          case 'Handel und Soziale Arbeit':
            veranstaltung = part(1);
            dozent = part(2);
            raum = part(3);
            anmerkung = parts.slice(4).join(', ');
            break;
          case 'Wirtschaft':
            // Leider ohne Dozent / Raum, da die Zeilen in dieser Fakultät zu unterschiedlich genutzt werden
            veranstaltung = part(1);
            break;
          case 'Soziale Arbeit':
            if (!part(0).endsWith('Uhr') && part(1).endsWith('Uhr')) {
              // master plans: title, time, room, lecturer
              [uhrzeitStart, uhrzeitEnde] = (
                part(1).split('Uhr')[0] ?? ''
              ).split(' - ');
              veranstaltung = part(0);
              raum = part(2);
              dozent = part(3);
              anmerkung = parts.slice(4).join(', ');
              break;
            }
            if (part(0).endsWith('Uhr')) {
              parts.shift(); // remove first uhrzeit entry
            }
            while (
              parts[0] !== undefined &&
              !parts[0].startsWith('S-') &&
              !parts[0].startsWith('Ringveranstaltung')
            ) {
              anmerkung += `${parts.shift() ?? ''}, `;
            }
            veranstaltung = parts.shift() ?? '';
            if (parts.length >= 3) {
              anmerkung += `${parts.shift() ?? ''}, `;
              dozent = parts.shift() ?? '';
              raum = parts.pop() ?? '';
            }
            anmerkung += parts.join(', ');
            anmerkung = anmerkung.replace(/(, ?)+$/, ''); // remove trailing ,

            // einige veranstaltungen enthalten den dozenten im titel
            veranstaltung = veranstaltung
              .replace(` - ${dozent}`, '')
              .replace(` ${dozent}`, '');
            break;
          case 'Fahrzeugtechnik': {
            // room, start, end, lecturer, title, e.g. 'Moodle'
            // room, lecturer and the last line may be missing
            const fields = [...parts];
            raum = /^\d?\d:\d\d$/.test(fields[0] ?? '')
              ? ''
              : (fields.shift() ?? '');
            uhrzeitStart = fields.shift() ?? '';
            uhrzeitEnde = fields.shift() ?? '';
            if (fields.length === 1) fields.unshift('');
            [dozent = '', veranstaltung = ''] = fields;
            break;
          }
          case 'Gesundheitswesen':
          case 'Verkehr-Sport-Tourismus-Medien':
          case 'Elektro- und Informationstechnik':
          case 'Maschinenbau':
            if (parts.length <= 3) {
              // some special handling for faculty E entries
              veranstaltung = part(1);
              raum = part(2);
            } else {
              dozent = part(2);
              veranstaltung = part(1);
              raum = part(3);
              anmerkung = parts.splice(4).join(', ');
            }
            break;
          default:
            console.log('No parser defined for faculty ' + faculty);
            throw new Error('This faculty is not supported.');
        }

        const times = parseTimes(datum, uhrzeitStart, uhrzeitEnde);
        // entries without a title are kept: a broken event tells users to check the original plan
        if (!times) {
          skipped.push({ text: entry, day: dayOf(datum) });
          return;
        }

        events.push({
          info: anmerkung,
          room: raum,
          lecturer: dozent,
          title: veranstaltung,
          ...times,
        });
      });
    });
  });

  return { lectures: events, skipped };
}

export function parseTimetableIntranet(html: string): ParseResult {
  const $ = load(html);
  const days = $('table.schedule');
  const events: ParsedLecture[] = [];
  const skipped: SkippedEntry[] = [];
  days.each(function (index, day) {
    const date = ($(day).find('.day').html() ?? '').split('<br>')[1];

    $(day)
      .find('.day-event')
      .each(function (i, event) {
        const styleTopString = $(event).css('top') ?? '';
        const styleHeightString = $(event).css('height') ?? '';
        const styleUsesPercentage = styleTopString.includes('%');
        let startTimeSince8: number;
        let endTimeSince8: number;
        if (styleUsesPercentage) {
          // 0% = 8:00, 100% = 20:00
          const styleTop = parseFloat(styleTopString);
          const styleHeight = parseFloat(styleHeightString);
          startTimeSince8 = (styleTop / 100) * 12 * 60;
          endTimeSince8 = ((styleTop + styleHeight) / 100) * 12 * 60;
        } else {
          const styleTop = parseInt(styleTopString);
          const styleHeight = parseInt(styleHeightString);

          // timetable starts at 8:00
          // 100px height = 60 minutes
          startTimeSince8 = (styleTop / 100) * 60;
          endTimeSince8 = ((styleTop + styleHeight) / 100) * 60;
        }

        // e.g. 105 minutes after 8:00 -> "9:45"
        const timeOfDay = (minutesSince8: number) =>
          `${8 + Math.floor(minutesSince8 / 60)}:${Math.floor(minutesSince8 % 60)}`;

        const title = $(event).find('.text').text();
        const room = $(event).find('.rooms').text();

        const times = parseTimes(
          date,
          timeOfDay(startTimeSince8),
          timeOfDay(endTimeSince8),
        );
        if (!times) {
          skipped.push({ text: title, day: dayOf(date) });
          return;
        }

        events.push({
          info: '',
          room,
          lecturer: '',
          title,
          ...times,
        });
      });
  });

  return { lectures: events, skipped };
}
