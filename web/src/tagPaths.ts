import type { Book, Template } from "./types";

export function tagFolders(template: Template): Record<string, string> {
  const aliases: Record<string, string> = {},
    used = new Set<string>();
  const add = (id: string, preferred: string) => {
    let name = preferred.toLowerCase().replaceAll("-", "_");
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name))
      name = id.toLowerCase().replaceAll(":", "_");
    name = name.slice(0, 48);
    while (used.has(name)) name += "_";
    used.add(name);
    aliases[id] = name;
  };
  template.languages.forEach((l) => add("language:" + l.id, l.code || l.id));
  template.outputs.forEach((o) => add("output:" + o.id, o.id));
  template.tag_categories?.forEach((c) =>
    c.tags.forEach((tag) => add(tag.id, tag.id)),
  );
  return aliases;
}
export function conditionFolder(template: Template, tags: string[]): string {
  const aliases = tagFolders(template);
  const category = (id: string) =>
    id.startsWith("language:")
      ? "language"
      : id.startsWith("output:")
        ? "output"
        : template.tag_categories?.find((c) => c.tags.some((t) => t.id === id))
            ?.id || "";
  const rank = (id: string) =>
    category(id) === "language"
      ? "0" + id
      : category(id) === "output"
        ? "1" + id
        : "2" + category(id) + ":" + id;
  const parts = [...tags]
    .sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))
    .map((id) => aliases[id]);
  return parts.join("-").length > 180 ? parts.join("/") : parts.join("-");
}
export function setupPath(
  template: Template,
  file: string,
  tags: string[] = [],
): string {
  const custom = file.startsWith("custom:");
  const folder = conditionFolder(template, tags);
  return `setups/${custom ? "files/" : ""}${folder ? folder + "/" : ""}${custom ? file.slice(7) : file}.tex`;
}
export function selectedTags(book: Book): string[] {
  const entry =
    book.entries.find((e) => e.id === book.entry_id) || book.entries[0];
  return [
    "language:" + entry.language_id,
    "output:" + book.output_id,
    ...Object.values(book.tags || {}),
  ];
}
export function sameConditions(a: string[], b: string[]): boolean {
  return (
    a.length === b.length &&
    [...a].sort().join("\0") === [...b].sort().join("\0")
  );
}
export function newTagID(name: string, template: Template): string {
  const used = new Set([
    "language",
    "output",
    ...template.languages.map((l) => l.id),
    ...template.outputs.map((o) => o.id),
    ...(template.tag_categories || []).flatMap((c) => [
      c.id,
      ...c.tags.map((tag) => tag.id),
    ]),
  ]);
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 40) || "tag_" + crypto.randomUUID();
  let id = base,
    n = 2;
  while (used.has(id)) id = `${base}_${n++}`;
  return id;
}
