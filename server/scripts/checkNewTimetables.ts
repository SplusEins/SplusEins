// Usage: node scripts/checkNewTimetables.ts <previous.json> <summary.md> <timetables.json>
// New timetables are only kept once they have an upcoming event.
// Dropped ones are new again in the next run, so they trickle in when filled.
// Writes the changes and suspected parse errors as Markdown for the PR.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseTimetable, type TimetableEvent } from '../lib/events.ts';
import { SkedError } from '../lib/SkedApi.ts';
import type { TimetableEntry } from '@spluseins/shared/api.ts';

const readJson = (file = '') =>
  JSON.parse(readFileSync(file, 'utf8')) as TimetableEntry[];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const link = (t: TimetableEntry, text: string) =>
  `[${text}](${t.timetablePath})`;

/* one line per faculty, e.g. "- Informatik: Informatik - DS (4, 6)" */
const list = (
  title: string,
  timetables: TimetableEntry[],
  format = (t: TimetableEntry) => String(t.semester),
) =>
  timetables.length === 0
    ? ''
    : `### ${title} (${timetables.length})\n\n` +
      [...Map.groupBy(timetables, ({ faculty }) => faculty)]
        .map(([faculty, plans]) => {
          const courses = [...Map.groupBy(plans, ({ label }) => label)].map(
            ([label, entries]) =>
              `${label} (${entries.map(format).join(', ')})`,
          );
          return `- **${faculty}:** ${courses.join(' · ')}`;
        })
        .join('\n') +
      '\n\n';

/* as code, so that nothing in it is rendered */
const code = (text: string) =>
  text ? `\`${text.replace(/[`|\n]/g, ' ')}\`` : '–';

interface Added {
  timetable: TimetableEntry;
  example: TimetableEvent;
}

/* with an example event of each timetable, to spot swapped fields */
const addedTable = (added: Added[]) =>
  added.length === 0
    ? ''
    : `### Added (${added.length})\n\n` +
      '| Faculty | Plan | Sem. | Next event | Room |\n|---|---|---|---|---|\n' +
      added
        .map(
          ({ timetable: t, example }) =>
            `| ${t.faculty} | ${link(t, t.label)} | ${t.semester} | ${code(example.title)} | ${code(example.location)} |`,
        )
        .join('\n') +
      '\n\n';

async function main() {
  const [previousFile, summaryFile = '', file = ''] = process.argv.slice(2);
  const previous = readJson(previousFile);
  const known = new Set(previous.map(({ id }) => id));
  const kept: TimetableEntry[] = [];
  const added: Added[] = [];
  const skipped: TimetableEntry[] = [];
  const warnings: string[] = [];

  for (const timetable of readJson(file)) {
    if (known.has(timetable.id)) {
      kept.push(timetable);
      continue;
    }
    try {
      const { events, skippedEntries } = await parseTimetable(timetable);
      const name = `${timetable.faculty}: ${link(timetable, timetable.label)}, Semester ${timetable.semester}`;
      if (skippedEntries > 0) {
        warnings.push(`${name}: unreadable entries: ${skippedEntries}`);
      }

      const now = new Date();
      const [example] = events
        .filter(({ end }) => new Date(end) > now)
        .sort((a, b) => a.start.localeCompare(b.start));
      if (example) {
        const noRoom = events.filter(({ location }) => !location).length;
        if (noRoom >= events.length / 2) {
          warnings.push(
            `${name}: ${noRoom} of ${events.length} events have no room`,
          );
        }
        added.push({ timetable, example });
        kept.push(timetable);
      } else {
        skipped.push(timetable);
      }
    } catch (error) {
      if (error instanceof SkedError && error.status === 404) {
        skipped.push(timetable);
      } else {
        console.log(
          `ERROR: Could not load ${timetable.timetablePath}: ${String(error)}`,
        );
        // keep it, so an outage can't empty the list
        kept.push(timetable);
      }
    }
    await sleep(1000);
  }

  const keptIds = new Set(kept.map(({ id }) => id));
  const removed = previous.filter(({ id }) => !keptIds.has(id));

  writeFileSync(
    summaryFile,
    (warnings.length === 0
      ? ''
      : '> [!WARNING]\n> Please check before merging:\n' +
        warnings.map((warning) => `> - ${warning}\n`).join('') +
        '\n') +
      addedTable(added) +
      // without links, a PR description is limited to 65536 characters
      list('Removed', removed) +
      list('Skipped, not found or no upcoming events yet', skipped, (t) =>
        link(t, String(t.semester)),
      ),
  );
  writeFileSync(file, JSON.stringify(kept, null, 2) + '\n');
}

void main();
