export interface DocumentNode {
  type: string;
  attrs?: {
    level?: number;
    asset_id?: string;
    caption?: string;
    width?: number;
    reference_id?: string;
    component_id?: string;
    label?: string;
  };
  content?: DocumentNode[];
  text?: string;
  marks?: { type: string }[];
}
export interface WritingLevel {
  id: string;
  name: string;
}
export interface Section {
  level?: number;
  id: string;
  title: string;
  kind: "chapter" | "section" | "subsection" | "text";
  format: "structured" | "context";
  document?: DocumentNode;
  source?: string;
}
export interface Cover {
  fields?: Record<string, string>;
  enabled: boolean;
  title: string;
  subtitle: string;
  author: string;
  date: string;
  image_id?: string;
}
export interface Author {
  name: string;
  organization: string;
  email: string;
}
export type Step =
  | "author"
  | "cover"
  | "references"
  | "media"
  | "fonts"
  | "layout"
  | "symbols"
  | "formulas"
  | "metapost"
  | "languages"
  | "components";
export interface Entry {
  id: string;
  name: string;
  language_id: string;
  sections: Section[];
  cover: Cover;
}
export interface LanguageProfile {
  id: string;
  name: string;
  code: string;
  direction: "" | "ltr" | "rtl";
  typography: string;
}
export interface Book {
  writing_levels?: WritingLevel[];
  tags?: Record<string, string>;
  id: string;
  title: string;
  template_id: string;
  entries: Entry[];
  entry_id: string;
  references?: Reference[];
  images?: string[];
  author: Author;
  output_id: string;
}
export interface SetupFiles {
  layout: string;
  typography: string;
  components: string;
  cover: string;
  references: string;
}
export interface OutputProfile {
  id: string;
  name: string;
  paper_size: "" | "A4" | "A5" | "letter" | "custom";
  width_mm?: number;
  height_mm?: number;
  layout: string;
}
export type GeneralAction =
  | "paragraph"
  | "chapter"
  | "section"
  | "subsection"
  | "bold"
  | "italic"
  | "quote"
  | "code";
export interface GeneralComponent {
  id: string;
  name: string;
  action: GeneralAction;
  source: string;
  enabled: boolean;
}
export interface Component {
  hidden?: boolean;
  id: string;
  name: string;
  kind: "symbol" | "formula" | "metapost" | "command" | "text";
  source: string;
}
export interface Tag {
  id: string;
  name: string;
}
export interface TagCategory {
  id: string;
  name: string;
  tags: Tag[];
}
export interface FileVariant {
  id: string;
  tags: string[];
  source: string;
}
export interface TemplateFile {
  id: string;
  name: string;
  stage: Step;
  source: string;
  variants?: FileVariant[];
}
export interface AssetFolder {
  tags?: string[];
  id: string;
  name: string;
  parent_id?: string;
  language_id?: string;
}
export interface Template {
  direction_setups?: { ltr: string; rtl: string };
  general_components?: GeneralComponent[] | null;
  tag_categories?: TagCategory[];
  file_variants?: Record<string, FileVariant[]>;
  files?: TemplateFile[];
  folders?: AssetFolder[];
  asset_folders?: Record<string, string>;
  id: string;
  name: string;
  setups: SetupFiles;
  assets?: string[];
  images?: string[];
  outputs: OutputProfile[];
  components?: Component[];
  workflow: Step[];
  languages: LanguageProfile[];
  author_defaults: Author;
  cover_defaults: Cover;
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
export interface ProjectFile {
  path: string;
  kind: string;
  text?: string;
  size: number;
}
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
export const emptyDocument = (): DocumentNode => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});
export const emptySetups = (): SetupFiles => ({
  layout: "\\setupwhitespace[medium]\n",
  typography: "\\setupbodyfont[11pt]\n",
  components: "",
  cover: "",
  references: "",
});
export const defaultOutputs = (): OutputProfile[] => [
  { id: "reading", name: "Reading copy", paper_size: "A5", layout: "" },
  { id: "print", name: "Print copy", paper_size: "A4", layout: "" },
];
export const defaultWorkflow = (): Step[] => [
  "languages",
  "layout",
  "fonts",
  "cover",
  "components",
];
