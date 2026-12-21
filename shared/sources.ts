/* the courses of a timetable: all, all except some, or only some */
export type Source =
  | { id: string; except?: string[]; only?: undefined }
  | { id: string; only: string[]; except?: undefined };

/**
 * @param text e.g. 'se3,inf3!a.b,wpf:c.d': all courses of se3, those of
 * inf3 except a and b, and only c and d of wpf
 * Timetable ids may only contain letters, digits, `-` and `_`, because `,` `!` `:` `.` are separators.
 */
export function parseSources(text = ""): Source[] {
  return text
    .split(",")
    .filter(Boolean)
    .map((part) => {
      const index = part.search(/[!:]/);
      const [id, operator, courses] =
        index === -1
          ? [part, "", ""]
          : [part.slice(0, index), part[index], part.slice(index + 1)];
      const list = courses.split(".").filter(Boolean);
      if (operator === "!" && list.length) return { id, except: list };
      if (operator === ":") return { id, only: list };
      return { id };
    });
}

export function sourcesToString(sources: Source[]): string {
  return sources
    .map(({ id, except, only }) => {
      if (only) return `${id}:${only.join(".")}`;
      if (except?.length) return `${id}!${except.join(".")}`;
      return id;
    })
    .join(",");
}

export function includesCourse(
  { except, only }: { except?: string[]; only?: string[] },
  courseId: string,
): boolean {
  return only ? only.includes(courseId) : !except?.includes(courseId);
}
