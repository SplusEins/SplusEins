import {
  courseCount,
  timetableDisplayName,
  timetableSubtitle,
  truncateText,
  uniq,
} from './util';
import { TIMETABLES_BY_ID } from './timetables';
import {
  includesCourse,
  sourcesToString,
  type Source,
} from '../../../shared/sources';

export * from '../../../shared/sources';

/* without a name it has one source and is a remembered timetable */
export interface Plan {
  name?: string;
  sources: Source[];
}

/**
 * @param sourceIds ids of the sources which contain the course
 * @returns the plan without the course, and without sources it was the last one of
 */
export function withoutCourse(
  plan: Plan,
  courseId: string,
  sourceIds: string[],
): Plan {
  const sources = plan.sources.flatMap((source): Source[] => {
    if (!sourceIds.includes(source.id)) return [source];
    if (!source.only) {
      const except = [...(source.except ?? []), courseId];
      return [{ id: source.id, except: uniq(except) }];
    }
    const only = source.only.filter((id) => id !== courseId);
    return only.length ? [{ id: source.id, only }] : [];
  });
  return { ...plan, sources };
}

/* the plan with the course of the timetable sourceId */
export function withCourse(
  plan: Plan,
  sourceId: string,
  courseId: string,
): Plan {
  const sources = plan.sources.map((source): Source => {
    if (source.id !== sourceId || includesCourse(source, courseId)) {
      return source;
    }
    if (source.only) return { id: source.id, only: [...source.only, courseId] };
    const except = (source.except ?? []).filter((id) => id !== courseId);
    return except.length ? { id: source.id, except } : { id: source.id };
  });
  if (!sources.some(({ id }) => id === sourceId)) {
    sources.push({ id: sourceId, only: [courseId] });
  }
  return { ...plan, sources };
}

/* identifies a saved plan */
export function planKey(plan: Plan): string {
  return plan.name ?? plan.sources[0]?.id ?? '';
}

/* a link to the plan, e.g. for chips */
export function planLink(plan: Plan, maxLength = Infinity) {
  return { name: planDisplayName(plan, maxLength), route: planRoute(plan) };
}

export function planRoute(plan: Plan) {
  return {
    name: 'plan',
    params: { sources: sourcesToString(plan.sources) },
    query: plan.name ? { name: plan.name } : {},
  };
}

/* maxLength truncates the name, but keeps the semester of a timetable */
export function planDisplayName(
  plan: Plan | undefined,
  maxLength = Infinity,
): string {
  if (!plan) return '';
  if (plan.name) return truncateText(plan.name, maxLength);
  const id = plan.sources[0]?.id ?? '';
  const timetable = TIMETABLES_BY_ID.get(id);
  return timetable ? timetableDisplayName(timetable, maxLength) : id;
}

/* the name, or the label of the timetable without its semester */
export function planTitle(plan: Plan): string {
  const id = plan.sources[0]?.id ?? '';
  return plan.name ?? TIMETABLES_BY_ID.get(id)?.label ?? id;
}

/**
 * @returns e.g. '3. Semester · Informatik Bachelor'
 * or 'Eigener Plan · aus 2 Plänen'
 */
export function planSubtitle(plan: Plan): string {
  const { sources } = plan;
  if (plan.name) {
    return `Eigener Plan · aus ${sources.length === 1 ? '1 Plan' : `${sources.length} Plänen`}`;
  }
  const timetable = TIMETABLES_BY_ID.get(sources[0]?.id ?? '');
  return timetable ? timetableSubtitle(timetable) : '';
}

/**
 * @returns e.g. 'ohne 1 Kurs' or 'nur 3 Kurse', '' for all courses
 */
export function sourceCoursesHint({ except, only }: Source): string {
  if (except?.length) return `ohne ${courseCount(except.length)}`;
  if (only) return `nur ${courseCount(only.length)}`;
  return '';
}
