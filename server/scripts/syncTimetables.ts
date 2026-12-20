// Usage: node --env-file-if-exists=.env scripts/syncTimetables.ts <timetable-config.yaml> <timetables.json>
// Finds the timetables on the overview pages listed in the config.
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parse } from 'yaml';
import { config } from '../config.ts';
import { scrapeTimetables, type Config } from './timetableScraper.ts';

const [configFile = '', outFile = ''] = process.argv.slice(2);
const token = Buffer.from(
  `${String(config.skedUser)}:${String(config.skedPassword)}`,
).toString('base64');

const tables = await scrapeTimetables(
  parse(readFileSync(configFile, 'utf8')) as Config,
  async (url) => {
    const res = await fetch(url, {
      headers: {
        Authorization: `Basic ${token}`,
        'User-Agent': 'Sked parser for spluseins.de',
        From: 'team@spluseins.de',
      },
    });
    // gentle on the Ostfalia servers
    await sleep(1000);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : res.status;
  },
);
writeFileSync(outFile, JSON.stringify(tables, null, 2) + '\n');
