export interface DocumentNode {
  type: string;
  attrs?: { level?: number };
  content?: DocumentNode[];
  text?: string;
  marks?: { type: string }[];
}
export interface Book {
  id: string;
  title: string;
  body: string;
  template_id: string;
  mode: "structured" | "source";
  document?: DocumentNode;
}
export interface Template {
  id: string;
  name: string;
  setup: string;
}
export interface Skill {
  id: string;
  name: string;
  scope: string;
  instructions: string;
}
export interface Workspace {
  schema_version: number;
  revision: number;
  books: Book[];
  templates: Template[];
  skills: Skill[];
}
export interface BuildResult {
  success: boolean;
  log: string;
  pdf_url: string | null;
}
export const emptyDocument = (): DocumentNode => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});
