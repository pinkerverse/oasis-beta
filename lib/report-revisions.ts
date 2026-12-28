import { countReportWords } from "./asb-midyear-report.ts";
import type { GenericSchoolReport, GenericSchoolReportSection } from "./generic-school-report.ts";

export type ReportTarget = { key: string; range?: { start: number; end: number } } | null;
export type SectionRevision = Pick<GenericSchoolReportSection, "key" | "text" | "bullets" | "evidenceEntryIds">;
export type EditableReport = GenericSchoolReport & { lockedSectionKeys?: string[]; manuallyEditedSectionKeys?: string[] };

export function editableSections(report: EditableReport, target: ReportTarget) {
  return report.sections.filter((section) =>
    !report.lockedSectionKeys?.includes(section.key) && (target ? section.key === target.key : !report.manuallyEditedSectionKeys?.includes(section.key)));
}

export function reviseReport(report: EditableReport, target: ReportTarget, changes: SectionRevision[]) {
  const selected = editableSections(report, target);
  if (!selected.length || selected.length !== changes.length) return null;
  const byKey = new Map(changes.map((change) => [change.key, change]));
  if (byKey.size !== selected.length || selected.some((section) => !byKey.has(section.key))) return null;
  const sections = report.sections.map((section) => {
    const change = byKey.get(section.key);
    if (!change) return section;
    if (target?.range) {
      const { start, end } = target.range;
      return {
        ...section,
        text: section.text.slice(0, start) + change.text + section.text.slice(end),
        evidenceEntryIds: [...new Set([...section.evidenceEntryIds, ...change.evidenceEntryIds])].slice(0, 8),
      };
    }
    return { ...section, ...change };
  });
  return { ...report, sections, wordCount: countReportWords(sections.flatMap((section) => [section.heading, section.text, ...section.bullets]).join(" ")) };
}

export function reportTextChange(before: string, after: string) {
  let start = 0;
  while (start < Math.min(before.length, after.length) && before[start] === after[start]) start++;
  let end = 0;
  while (end < Math.min(before.length, after.length) - start && before[before.length - end - 1] === after[after.length - end - 1]) end++;
  return {
    prefix: after.slice(0, start),
    removed: before.slice(start, before.length - end),
    added: after.slice(start, after.length - end),
    suffix: after.slice(after.length - end),
  };
}
