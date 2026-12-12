// Usage: node scripts/checkNewTimetables.ts <previous.json> <summary.md> <timetables.json>...
// New timetables are only kept once they have an upcoming event.
// Dropped ones are new again in the next run, so they trickle in when filled.
// Writes the added, removed and skipped timetables as Markdown for the PR.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseTimetable } from '../lib/SplusApi.ts';
import type { TimetableRequest } from '../model/SplusEinsModel.ts';

type Timetable = TimetableRequest & { label: string; semester: unknown };

const readJson = (file = '') =>
  JSON.parse(readFileSync(file, 'utf8')) as Timetable[];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const list = (title: string, timetables: Timetable[]) =>
  timetables.length === 0
    ? ''
    : `### ${title} (${timetables.length})\n\n` +
      timetables
        .map(
          (t) =>
            `- ${t.faculty}: [${t.label}](${t.timetablePath}), Semester ${String(t.semester)} \`${t.id}\``,
        )
        .join('\n') +
      '\n\n';

async function main() {
  const [previousFile, summaryFile = '', ...files] = process.argv.slice(2);
  const previous = readJson(previousFile);
  const known = new Set(previous.map(({ id }) => id));
  const kept: Timetable[] = [];
  const added: Timetable[] = [];
  const skipped: Timetable[] = [];

  for (const timetable of readJson(files[0])) {
    if (known.has(timetable.id)) {
      kept.push(timetable);
      continue;
    }
    try {
      const { events } = await parseTimetable(timetable);
      const now = new Date();
      const upcoming = events.some(({ end }) => new Date(end) > now);
      if (upcoming) {
        added.push(timetable);
        kept.push(timetable);
      } else {
        skipped.push(timetable);
      }
    } catch (error) {
      console.log(
        `ERROR: Could not load ${timetable.timetablePath}: ${String(error)}`,
      );
      // keep it, so an outage can't empty the list
      kept.push(timetable);
    }
    await sleep(1000);
  }

  const keptIds = new Set(kept.map(({ id }) => id));
  const removed = previous.filter(({ id }) => !keptIds.has(id));
  writeFileSync(
    summaryFile,
    list('Added', added) +
      list('Removed', removed) +
      list('Skipped, no upcoming events yet', skipped),
  );
  for (const file of files) {
    writeFileSync(file, JSON.stringify(kept, null, 2) + '\n');
  }
}

void main();
