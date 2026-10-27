import { messages as m } from "./messages";
import { useEffect, useRef } from "react";
import { EditorState as CodeState } from "@codemirror/state";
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
  nodes: basicSchema.spec.nodes.remove("image"),
  marks: basicSchema.spec.marks.remove("link"),
});
export function SourceEditor({
  value,
  onChange,
  readOnly = false,
  label,
}: {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<CodeView | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => {
    if (!host.current) return;
    const editor = new CodeView({
      parent: host.current,
      state: CodeState.create({
        doc: value,
        extensions: [
          basicSetup,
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
    return () => {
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
  return <div className="source-editor" ref={host} />;
}
export function WritingEditor({
  value,
  onChange,
}: {
  value: DocumentNode;
  onChange: (value: DocumentNode) => void;
}) {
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
}
