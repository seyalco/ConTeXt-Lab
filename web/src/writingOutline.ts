import type { Section, WritingLevel } from "./types";

export const defaultWritingLevels = (): WritingLevel[] => [
  { id: "chapter", name: "Chapter" },
  { id: "section", name: "Section" },
  { id: "subsection", name: "Subsection" },
];
export interface OutlinePage {
  page: Section;
  depth: number;
  parent: string;
  path: string[];
  number: string;
}
// Pages stay in reading order. Depth is navigation metadata, never a folder path.
export function outlinePages(pages: Section[], count: number): OutlinePage[] {
  const path: string[] = [];
  const numbers: number[] = [];
  const siblings = new Map<string, number>();
  return pages.map((page) => {
    const legacy =
      page.kind === "section" ? 2 : page.kind === "subsection" ? 3 : 1;
    const depth = Math.max(
      1,
      Math.min(page.level || legacy, count, path.length + 1),
    );
    path.length = depth - 1;
    const parent = path.at(-1) || "";
    path.push(page.id);
    const siblingCount = (siblings.get(parent) || 0) + 1;
    siblings.set(parent, siblingCount);
    numbers.length = depth - 1;
    numbers.push(siblingCount);
    return { page, depth, parent, path: [...path], number: numbers.join(".") };
  });
}
export function branchEnd(outline: OutlinePage[], index: number) {
  let end = index + 1;
  while (end < outline.length && outline[end].depth > outline[index].depth)
    end++;
  return end;
}
export function siblingIndex(
  outline: OutlinePage[],
  index: number,
  delta: number,
) {
  const siblings = outline
    .map((p, i) => ({ ...p, index: i }))
    .filter(
      (p) =>
        p.parent === outline[index].parent && p.depth === outline[index].depth,
    );
  return (
    siblings[siblings.findIndex((p) => p.index === index) + delta]?.index ?? -1
  );
}
export function moveBranch(
  pages: Section[],
  count: number,
  index: number,
  delta: number,
) {
  const outline = outlinePages(pages, count);
  const next = siblingIndex(outline, index, delta);
  const normalized = outline.map((p) => ({ ...p.page, level: p.depth }));
  if (next < 0) return normalized;
  const start = delta < 0 ? next : index;
  const middle = delta < 0 ? index : branchEnd(outline, index);
  const end = delta < 0 ? branchEnd(outline, index) : branchEnd(outline, next);
  return [
    ...normalized.slice(0, start),
    ...normalized.slice(middle, end),
    ...normalized.slice(start, middle),
    ...normalized.slice(end),
  ];
}
