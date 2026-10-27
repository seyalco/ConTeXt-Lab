import type { GeneralComponent } from "./types";
export const defaultGeneralComponents = (): GeneralComponent[] => [
  {
    id: "paragraph",
    name: "Paragraph",
    action: "paragraph",
    source: "#1\\par",
    enabled: true,
  },
  {
    id: "chapter",
    name: "Chapter",
    action: "chapter",
    source: "\\chapter{#1}",
    enabled: true,
  },
  {
    id: "section",
    name: "Section",
    action: "section",
    source: "\\section{#1}",
    enabled: true,
  },
  {
    id: "bold",
    name: "Bold",
    action: "bold",
    source: "{\\bf #1}",
    enabled: true,
  },
  {
    id: "italic",
    name: "Italic",
    action: "italic",
    source: "{\\em #1}",
    enabled: true,
  },
  {
    id: "quote",
    name: "Quote",
    action: "quote",
    source: "\\startnarrower #1\\stopnarrower",
    enabled: true,
  },
  {
    id: "subsection",
    name: "Subsection",
    action: "subsection",
    source: "\\subsection{#1}",
    enabled: false,
  },
  {
    id: "code",
    name: "Inline code",
    action: "code",
    source: "{\\tt #1}",
    enabled: false,
  },
];
