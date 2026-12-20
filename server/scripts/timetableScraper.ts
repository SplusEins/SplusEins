// Finds the timetables on the overview pages of the faculties,
// see syncTimetables.ts for the command line tool.
import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';

export interface PlanConfig {
  url: string;
  faculty: string;
  type?: string;
  shorthand_syntax?: boolean;
}

export interface Config {
  current_sem?: string;
  timetable_blacklist?: string[];
  plans: PlanConfig[];
}

export interface Timetable {
  timetablePath: string;
  label: string;
  faculty: string;
  type: string;
  id: string;
  semester: number | string;
  degree: string;
}

/* an overview page, or its status code if it could not be loaded */
export type LoadOverview = (url: string) => Promise<Buffer | number>;

export const log = {
  info: (message: string) => {
    console.error(`INFO: ${message}`);
  },
  warning: (message: string) => {
    console.error(`WARNING: ${message}`);
  },
  error: (message: string) => {
    console.error(`ERROR: ${message}`);
  },
};

// Python's \w, \W and \b match letters of all languages
const WORD = String.raw`[\p{L}\p{N}_]`;
const NON_WORD = String.raw`[^\p{L}\p{N}_]`;

/* like decodeURIComponent, but keeps invalid escapes */
export const unquote = (text: string) =>
  text.replace(/(?:%[0-9a-f]{2})+/gi, (escaped) => {
    try {
      return decodeURIComponent(escaped);
    } catch {
      return escaped;
    }
  });

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const strip = (text: string, chars: string) =>
  text.replace(
    new RegExp(`^[${escapeRegExp(chars)}]+|[${escapeRegExp(chars)}]+$`, 'g'),
    '',
  );

const textOf = (node: AnyNode | null | undefined): string =>
  !node ? '' : 'data' in node ? node.data : cheerio.load(node).text();

/* the text before the element in the document, like BeautifulSoup's .previous */
function previousText(element: Element): string {
  let node: AnyNode | null | undefined = element.prev;
  while (node && 'children' in node && node.children.length > 0) {
    node = node.children.at(-1);
  }
  return textOf(node ?? element.parent);
}

/* link text, or the title if the text holds no name (faculty E links are just "4. Sem.") */
export function anchorDescription(
  text: string,
  title: string | undefined,
): string {
  text = text.trim();
  if (text.replace(/(fach)?sem(ester)?|[^\p{L}]/giu, '')) return text;
  return (title ?? '').trim().replace(/^Stundenplan\s*/i, '') || text;
}

/* all timetable links of an overview page as [description, absolute URL] */
export function getLinks(
  html: Buffer,
  overviewUrl: string,
  faculty: string,
): [string, string][] {
  const $ = cheerio.loadBuffer(html);
  const validUrl = faculty.includes('Informatik')
    ? /^https:\/\/intranet-i.ostfalia.de\/fips\/stundenplan\/\d+(?:_[^/]+)?\.html$/i
    : new RegExp(
        String.raw`^https://stundenplan.ostfalia.de/${WORD}/.+\.(html|csv)$`,
        'iu',
      );
  const tables = new Map<string, [string, string]>();
  for (const anchor of $('a[href]')) {
    const absoluteUrl = new URL(
      $(anchor).attr('href') ?? '',
      overviewUrl,
    ).href.replaceAll(' ', '%20');
    if (absoluteUrl.endsWith('index.html') || !validUrl.test(absoluteUrl)) {
      continue;
    }
    let desc = anchorDescription($(anchor).text(), $(anchor).attr('title'));
    const parent = $(anchor).parent();
    if (faculty.includes('Wirtschaft')) {
      const h3 = parent.find('h3').first();
      desc = [
        parent.parent().parent().find('big').first().text().trim(), // focus
        textOf(h3[0]?.next).trim(), // group (optional)
        h3.text().trim(), // semester
        $(anchor).closest('section').find('h1').first().text().trim(), // degree
        desc,
      ].join(' ');
      // WPF is duplicated because focus and semester are the same
      desc = desc.replace(
        new RegExp(`(?<!${WORD})(${WORD}+)\\s+\\1(?!${WORD})`, 'gu'),
        '$1',
      );
    }
    const list = parent.parent()[0];
    if (faculty.includes('Recht') && list?.name === 'ol') {
      desc = `${previousText(list)} ${desc}`;
    }
    tables.set(`${desc}\n${absoluteUrl}`, [desc, absoluteUrl]);
  }
  return [...tables.values()];
}

/* a unique, short and readable id from the timetable URL */
export function createId(
  skedPath: string,
  facultyShort: string,
  term: string,
  semester: number | string | undefined,
  label = '',
): string {
  const match = new RegExp(
    String.raw`${WORD}/(?:.*/)?(.+?)\.+(html|csv)`,
    'iu',
  ).exec(unquote(skedPath));
  let id = (match?.[1] ?? label).toLowerCase().trim();

  id = id.replace(/[^a-z0-9_]+/gi, '_').replace(/_+(?=_|$)/g, '');
  // terms like SoSe, WS, SS including the year
  id = id.replace(/((s|w)s|(so|w)se)(_?\d+)(_\d+)?_?/g, '');
  for (const [from, to] of [
    ['semester_', ''],
    ['_semester', ''],
    ['_sem', ''],
    ['soziale_arbeit', ''],
    ['wirtschaftsingenieur_', ''],
    ['energie_und_gebaeudetechnik_', ''],
    ['bio_und_umwelttechnik_', ''],
    ['bachelor_of_science', ''],
    ['bachelor', ''],
    ['b_sc', ''],
    ['m_sc', 'm'],
    ['master_of_science', 'master'],
    ['energie_', ''],
    ['umwelt_', ''],
    ['stdgrp_', ''], // faculty S
    ['stjg_', ''], // faculty K
  ] as const) {
    id = id.replaceAll(from, to);
  }
  id = strip(id, '_ ');

  if (typeof semester === 'number') {
    // only the extracted semester stays, at the end
    id = id.replace(new RegExp(`(?<!\\d)${semester}(?=_|$)`, 'g'), '');
    id = `${id}_${semester}`;
  }
  if (!id.startsWith(`${facultyShort}_`)) id = `${facultyShort}_${id}`;
  return `${id}_${term}`.replace(/_+(?=_|$)/g, '');
}

// One pattern per naming convention Ostfalia uses, tried in order until one matches.
// The lookarounds keep multi digit numbers (years like WiSe2026, PO2018, WS2627, "20. Sem") out.
const SEMESTER_PATTERNS = [
  // "1. Semester", "2. Fachsem.", "1_Sem_AE" (faculties F, S, V, W)
  /(?<!\d)(\d)[^\p{L}\p{N}]+(?:fach)?sem/iu,
  // "Sem1", "BM4a", "BDE6_SP", "BMRD1" (faculties E, G, M)
  /[a-z]{2,}(\d)(?!\d)/i,
  // "h_stdgrp_soa_2.html" (faculties B, H, K, R)
  new RegExp(String.raw`(?<!\d)(\d)${NON_WORD}+html$`, 'iu'),
];

/* the semester from the link description or the URL */
export function extractSemester(
  desc: string,
  url: string,
): number | string | undefined {
  const haystacks = [desc.toLowerCase(), url.toLowerCase()];
  const mentions = (keyword: string) =>
    haystacks.some((haystack) => haystack.includes(keyword));
  if (mentions('wahlpflicht') || mentions('wpf')) return 'WPF';
  if (mentions('gremien') || mentions('termine')) return undefined;
  // the description first, URLs are sometimes reused across terms with a stale semester
  for (const haystack of [desc, unquote(url)]) {
    for (const pattern of SEMESTER_PATTERNS) {
      const digit = pattern.exec(haystack)?.[1];
      if (digit) return Number(digit);
    }
  }
  log.warning(`Could not detect semester for "${desc}" (sked path is"${url}")`);
  return undefined;
}

/* `ss27` from January to June, `ws26` from July to December */
export const currentTerm = (today: Date) =>
  `${today.getMonth() < 6 ? 'ss' : 'ws'}${String(today.getFullYear() % 100).padStart(2, '0')}`;

const TERM =
  /(?<![a-z])(?:ws|ss|wise|sose)(?![a-z])[\s_-]*(\d{2,})?|(?:winter|sommer)sem/i;

/* e.g. `ws26` for ws26, WS2627, WS202627 or WiSe2026, just `ws` without a year */
export function detectTerm(desc: string, url: string): string | undefined {
  const match = TERM.exec(`${unquote(url)} ${desc}`);
  if (!match) return undefined;
  const season = /^w/i.test(match[0]) ? 'ws' : 'ss';
  const digits = match[1] ?? '';
  return (
    season +
    (digits.startsWith('20') && digits.length >= 4
      ? digits.slice(2, 4)
      : digits.slice(0, 2))
  );
}

/* the one letter faculty shortcode from the sked path or the description */
export function getFacultyShortcode(desc: string, skedPath: string): string {
  const shortcode = skedPath.split('/')[0] ?? '';
  if (shortcode.length === 1 || /^\p{L}+$/u.test(shortcode)) return shortcode;
  if (
    ['Informatik', 'Digital Technologies', 'Wirtschaftsinformatik'].some(
      (name) => desc.includes(name),
    )
  ) {
    return 'i';
  }
  throw new Error(
    `Could not get faculty shorthand from sked path '${skedPath}' or description '${desc}'`,
  );
}

/* the visible label without faculty names, as shorthand if possible */
export function optimizeLabel(
  desc: string,
  usesShorthandSyntax: boolean,
  semester?: number | string,
): string {
  for (const text of [
    'S-',
    'I-',
    'B.Sc.',
    'I-M.Sc.',
    'Bachelor of Science',
    'Bachelor',
    'Master of Science',
    'Master',
  ]) {
    desc = desc.replaceAll(text, '');
  }
  desc = desc
    .replace(/[-\s]*(?:WiSe|SoSe)\s*[\d/]+/gi, '') // e.g. "- WiSe 21/22", "BM-WiSe2026"
    .replaceAll('.csv', '')
    .replace(/\s+/g, ' ');
  if (usesShorthandSyntax) {
    // "long name (shorthand) additional info" becomes "shorthand additional info"
    const match = /^.*?\((\D+?)\)(.*)$/.exec(desc);
    if (match) desc = `${match[1]?.trim()} ${match[2]?.trim()}`;
  }
  desc = desc
    .replace(
      new RegExp(
        String.raw`(\d\. ?-)?-? ?\d\.?${NON_WORD}+(Fachs|S)em(?:ester|\.)?`,
        'gu',
      ),
      '',
    )
    .replaceAll('Semester', '')
    // arrows some faculties glue onto the link text, e.g. "Fahrzeugtechnik →"
    .replace(/[←-⇿]+$/u, '');
  if (typeof semester === 'number') {
    desc = desc.replace(new RegExp(`^${semester}\\s+`), '');
    // dash-separated only, so a name like "Schwerpunkt 1" survives even when semester == 1
    desc = desc.replace(new RegExp(`-\\s*${semester}$`), '');
  }
  desc = desc.replace(/[_-]\d(?=_|$)/g, '').replaceAll('  ', ' ');
  return strip(desc, '-_ ');
}

/* whether it is probably a master or bachelor degree */
export function guessDegree(desc: string, link: string): string {
  link = link.toLowerCase();
  const lower = desc.toLowerCase();
  if (
    ['master', 'm.sc', 'imes'].some((text) => lower.includes(text)) ||
    ['IST', 'IVG', 'MSE'].some((text) => desc.includes(text))
  ) {
    return 'Master';
  }
  if (['-m-', '_m_', '_ma_', '-ma-'].some((text) => link.includes(text))) {
    if (lower.includes('studienprofil m')) return 'Bachelor';
    log.info(
      `Assuming 'Master' for '${desc}'. Make sure it's not a wrongly detected Bachelor. URL is ${link}.`,
    );
    return 'Master';
  }
  return 'Bachelor';
}

/* whether the timetable is shown in SplusEins, e.g. no exam plans */
export function isValidItem(table: Timetable, blacklist: string[]): boolean {
  const path = table.timetablePath.toLowerCase();
  const label = table.label.toLowerCase();
  if (table.faculty === 'Elektrotechnik' && path.includes('block')) {
    return false;
  }
  if (table.faculty === 'Soziale Arbeit' && label.includes('fernstudiengang')) {
    return false;
  }
  for (const forbidden of blacklist.map((text) => text.toLowerCase())) {
    if (path.includes(forbidden)) {
      log.info(
        `Skipping timetable with forbidden path: ${table.timetablePath}`,
      );
      return false;
    }
    if (label.includes(forbidden)) {
      log.info(`Skipping timetable with forbidden label: ${table.label}`);
      return false;
    }
  }
  return true;
}

/* makes ids unique by appending a counter, as some URLs only differ in a part createId strips */
export function deduplicateIds(tables: Timetable[]) {
  const taken = new Set<string>();
  const byPath = tables.toSorted((a, b) =>
    compare(a.timetablePath, b.timetablePath),
  );
  for (const table of byPath) {
    const base = table.id;
    let counter = 2;
    while (taken.has(table.id)) table.id = `${base}_${counter++}`;
    taken.add(table.id);
    if (table.id !== base) {
      log.warning(
        `ID '${base}' is already taken, using '${table.id}' for ${table.timetablePath} instead.`,
      );
    }
  }
}

// Python compares strings by code point, not by locale
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const compareTuples = (a: string[], b: string[]) =>
  a.reduce((result, value, i) => result || compare(value, b[i] ?? ''), 0);

export async function scrapeTimetables(
  config: Config,
  loadOverview: LoadOverview,
  today = new Date(),
): Promise<Timetable[]> {
  const term = config.current_sem ?? currentTerm(today);
  log.info(`Semester: ${term}`);
  let tables: Timetable[] = [];
  for (const plan of config.plans) {
    const overview = await loadOverview(plan.url);
    if (typeof overview === 'number') {
      // 404 is an overview without plans this semester, anything else an outage
      (overview === 404 ? log.warning : log.error)(
        `${plan.url} returned ${overview}`,
      );
    }
    const links =
      typeof overview === 'number'
        ? []
        : getLinks(overview, plan.url, plan.faculty);
    if (links.length === 0) log.warning(`No plans detected at URL ${plan.url}`);
    for (const [desc, absolutePath] of links) {
      let label = desc.replace(/[\n\r]/g, ' ');
      const planTerm = detectTerm(label, absolutePath);
      if (planTerm && !term.startsWith(planTerm)) {
        log.info(`Skipping timetable of ${planTerm}: ${absolutePath}`);
        continue;
      }
      const isInformatik = plan.faculty.includes('Informatik');
      const skedPath = isInformatik
        ? ''
        : absolutePath.replace(/^https:\/\/stundenplan\.ostfalia\.de\//, '');
      const facultyShort = isInformatik
        ? 'i'
        : getFacultyShortcode(label, skedPath);
      const degree = guessDegree(label, skedPath);
      const semester = extractSemester(label, skedPath) || 'Sonstige';
      const id = createId(skedPath, facultyShort, term, semester, label);
      label = optimizeLabel(label, plan.shorthand_syntax ?? false, semester);
      if (skedPath.includes('alt')) label += ' alt';
      if (label === '') {
        log.warning(
          `Label empty for URL ${absolutePath}. Using unqiue ID as label instead.`,
        );
        label = id;
      }
      tables.push({
        timetablePath: absolutePath,
        label,
        faculty: plan.faculty,
        type: plan.type ?? 'graphical',
        id,
        semester,
        degree,
      });
    }
  }
  const blacklist = config.timetable_blacklist ?? [];
  tables = tables
    .filter((table) => isValidItem(table, blacklist))
    .sort((a, b) =>
      compareTuples(
        [a.faculty, a.degree, String(a.semester), a.label, a.id],
        [b.faculty, b.degree, String(b.semester), b.label, b.id],
      ),
    );
  // the first one of the timetables with the same URL
  const paths = new Set<string>();
  tables = tables.filter(
    ({ timetablePath }) =>
      !paths.has(timetablePath) && paths.add(timetablePath),
  );
  deduplicateIds(tables);
  log.info(`Parsed ${tables.length} timetables sucessfully into JSON.`);
  return tables;
}
