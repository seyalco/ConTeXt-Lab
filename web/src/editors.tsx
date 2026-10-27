import { messages as m } from "./messages";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { Compartment, EditorState as CodeState } from "@codemirror/state";
import { EditorView as CodeView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { EditorState, TextSelection, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { Schema } from "prosemirror-model";
import { schema as basicSchema } from "prosemirror-schema-basic";
import {
  baseKeymap,
  setBlockType,
  toggleMark,
  wrapIn,
} from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { history, undo, redo } from "prosemirror-history";
import type { DocumentNode } from "./types";

const schema = new Schema({
  nodes: basicSchema.spec.nodes.remove("image").append({
    figure: {
      group: "block",
      atom: true,
      draggable: true,
      attrs: { asset_id: {}, caption: { default: "" }, width: { default: 80 } },
      toDOM(node) {
        return [
          "figure",
          { class: "doc-figure" },
          [
            "img",
            {
              src: "/api/assets/" + encodeURIComponent(node.attrs.asset_id),
              alt: node.attrs.caption || "Figure",
              style: `width:${Number(node.attrs.width)}%`,
            },
          ],
          ["figcaption", {}, node.attrs.caption || "Figure"],
        ];
      },
    },
    component: {
      group: "block",
      atom: true,
      attrs: { component_id: {}, label: { default: "Reusable block" } },
      toDOM(node) {
        return ["div", { class: "doc-component" }, node.attrs.label];
      },
    },
    citation: {
      inline: true,
      group: "inline",
      atom: true,
      marks: "",
      attrs: { reference_id: {} },
      toDOM(node) {
        return [
          "span",
          { class: "doc-citation", "data-reference": node.attrs.reference_id },
          "[source]",
        ];
      },
    },
  }),
  marks: basicSchema.spec.marks.remove("link"),
});
export interface SourceHandle {
  insert(text: string): void;
}
export const SourceEditor = forwardRef<
  SourceHandle,
  {
    value: string;
    onChange?: (value: string) => void;
    readOnly?: boolean;
    label: string;
  }
>(function SourceEditor({ value, onChange, readOnly = false, label }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<CodeView | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => {
    if (!host.current) return;
    const palette = new Compartment();
    const currentPalette = () =>
      CodeView.theme(
        {},
        { dark: document.documentElement.dataset.theme === "dark" },
      );
    const editor = new CodeView({
      parent: host.current,
      state: CodeState.create({
        doc: value,
        extensions: [
          basicSetup,
          palette.of(currentPalette()),
          CodeView.lineWrapping,
          CodeState.readOnly.of(readOnly),
          CodeView.editable.of(!readOnly),
          CodeView.contentAttributes.of({ "aria-label": label, dir: "auto" }),
          CodeView.updateListener.of((update) => {
            if (update.docChanged)
              changed.current?.(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    const observer = new MutationObserver(() =>
      editor.dispatch({ effects: palette.reconfigure(currentPalette()) }),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      observer.disconnect();
      editor.destroy();
      view.current = null;
    };
  }, [readOnly, label]); // Values update below without replacing the cursor or history.
  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== value)
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: value },
      });
  }, [value]);
  useImperativeHandle(
    ref,
    () => ({
      insert(text) {
        const editor = view.current;
        if (editor && !readOnly) {
          const selection = editor.state.selection.main;
          editor.dispatch({
            changes: { from: selection.from, to: selection.to, insert: text },
            selection: { anchor: selection.from + text.length },
          });
          editor.focus();
        }
      },
    }),
    [readOnly],
  );
  return <div className="source-editor" ref={host} />;
});
export interface WritingHandle {
  insertComponent(id: string, label: string): void;
  insertFigure(id: string, caption: string, width: number): void;
  insertCitation(id: string): void;
}
export const WritingEditor = forwardRef<
  WritingHandle,
  { value: DocumentNode; onChange: (value: DocumentNode) => void }
>(function WritingEditor({ value, onChange }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView(host.current, {
      state: EditorState.create({
        schema,
        doc: schema.nodeFromJSON(value),
        plugins: [
          history(),
          keymap({
            "Mod-z": undo,
            "Mod-Shift-z": redo,
            "Mod-b": toggleMark(schema.marks.strong),
            "Mod-i": toggleMark(schema.marks.em),
          }),
          keymap(baseKeymap),
        ],
      }),
      attributes: {
        "aria-label": "Book content",
        role: "textbox",
        "aria-multiline": "true",
        dir: "auto",
        spellcheck: "true",
      },
      dispatchTransaction(transaction) {
        const state = editor.state.apply(transaction);
        editor.updateState(state);
        if (transaction.docChanged)
          changed.current(state.doc.toJSON() as DocumentNode);
      },
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    const editor = view.current;
    if (
      editor &&
      JSON.stringify(editor.state.doc.toJSON()) !== JSON.stringify(value)
    ) {
      const doc = schema.nodeFromJSON(value);
      editor.updateState(
        EditorState.create({
          schema,
          doc,
          plugins: editor.state.plugins,
          selection: TextSelection.atStart(doc),
        }),
      );
    }
  }, [value]);
  useImperativeHandle(
    ref,
    () => ({
      insertFigure(id, caption, width) {
        const editor = view.current;
        if (editor) {
          editor.dispatch(
            editor.state.tr
              .replaceSelectionWith(
                schema.nodes.figure.create({ asset_id: id, caption, width }),
              )
              .scrollIntoView(),
          );
          editor.focus();
        }
      },
      insertComponent(id, label) {
        const editor = view.current;
        if (editor) {
          editor.dispatch(
            editor.state.tr
              .replaceSelectionWith(
                schema.nodes.component.create({ component_id: id, label }),
              )
              .scrollIntoView(),
          );
          editor.focus();
        }
      },
      insertCitation(id) {
        const editor = view.current;
        if (editor) {
          editor.dispatch(
            editor.state.tr
              .replaceSelectionWith(
                schema.nodes.citation.create({ reference_id: id }),
              )
              .scrollIntoView(),
          );
          editor.focus();
        }
      },
    }),
    [],
  );
  function execute(command: Command) {
    const editor = view.current;
    if (editor) {
      command(editor.state, editor.dispatch, editor);
      editor.focus();
    }
  }
  return (
    <>
      <div
        className="format-toolbar"
        role="toolbar"
        aria-label="Text formatting"
      >
        <button
          type="button"
          onClick={() => execute(setBlockType(schema.nodes.paragraph))}
        >
          {m.paragraph}
        </button>
        <button
          type="button"
          onClick={() =>
            execute(setBlockType(schema.nodes.heading, { level: 1 }))
          }
        >
          {m.chapter}
        </button>
        <button
          type="button"
          onClick={() =>
            execute(setBlockType(schema.nodes.heading, { level: 2 }))
          }
        >
          {m.section}
        </button>
        <button
          type="button"
          aria-label={m.bold}
          onClick={() => execute(toggleMark(schema.marks.strong))}
        >
          <b>B</b>
        </button>
        <button
          type="button"
          aria-label={m.italic}
          onClick={() => execute(toggleMark(schema.marks.em))}
        >
          <i>I</i>
        </button>
        <button
          type="button"
          onClick={() => execute(wrapIn(schema.nodes.blockquote))}
        >
          {m.quote}
        </button>
        <button type="button" onClick={() => execute(undo)}>
          {m.undo}
        </button>
        <button type="button" onClick={() => execute(redo)}>
          {m.redo}
        </button>
      </div>
      <div ref={host} className="writing-editor" />
    </>
  );
});
