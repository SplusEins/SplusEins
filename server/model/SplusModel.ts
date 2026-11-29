export interface ParsedLecture {
  title: string;
  start: Date;
  end: Date;
  duration: number;
  info: string;
  room: string;
  lecturer: string;
}

export interface SkippedEntry {
  text: string;
  /** e.g. '2026-11-09', missing if the date could not be read either */
  day?: string;
}

export interface ParseResult {
  lectures: ParsedLecture[];
  /** entries that could not be read */
  skipped: SkippedEntry[];
}
