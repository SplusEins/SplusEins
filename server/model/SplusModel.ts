export interface ParsedLecture {
  title: string;
  start: Date;
  end: Date;
  duration: number;
  info: string;
  room: string;
  lecturer: string;
}

export interface ParseResult {
  lectures: ParsedLecture[];
  /** texts of the entries that could not be read */
  skipped: string[];
}
