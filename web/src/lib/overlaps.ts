import type { Course, Slot } from './courses';

// times like '08:00' compare correctly as text
const sameTime = (x: Slot, y: Slot) =>
  x.day === y.day && x.start < y.end && y.start < x.end;

/**
 * @param a lecture with `slots`, its weekly times
 * @param b another lecture
 * @returns true if the two lectures take place at the same time of the week
 */
export function overlaps(
  a: { slots?: Slot[] },
  b: { slots?: Slot[] },
): boolean {
  return (a.slots ?? []).some((x) =>
    (b.slots ?? []).some((y) => sameTime(x, y)),
  );
}

/**
 * @param courses all courses
 * @param selectedIds ids of the courses the user selected
 * @returns for each selected course which takes place at the same time as
 * another selected course, the title of that other course: { id: title }
 */
export function overlappingCourses(
  courses: Course[],
  selectedIds: string[],
): Map<string, string> {
  const selected = new Set(selectedIds);
  const chosen = courses.filter((course) => selected.has(course.id));
  const result = new Map<string, string>();
  chosen.forEach((course) => {
    // a course in two timetables is not compared with itself
    const other = chosen.find(
      (other) => other.id !== course.id && overlaps(course, other),
    );
    if (other && !result.has(course.id)) result.set(course.id, other.title);
  });
  return result;
}
