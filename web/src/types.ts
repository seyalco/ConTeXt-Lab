export interface DocumentNode {
  type: string;
  attrs?: {
    level?: number;
    asset_id?: string;
    caption?: string;
    width?: number;
    reference_id?: string;
  };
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
  references?: Reference[];
}
export interface Template {
  id: string;
  name: string;
  setup: string;
  assets?: string[];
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
  diagnostics?: { line: number; file: string; message: string }[];
}
export const emptyDocument = (): DocumentNode => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});

export interface Reference {
  id: string;
  title: string;
  author: string;
  year: string;
  url: string;
}
export interface Asset {
  id: string;
  name: string;
  media_type: string;
  size: number;
  width: number;
  height: number;
}
