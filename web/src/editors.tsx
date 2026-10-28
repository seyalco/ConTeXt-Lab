import { apiURL } from "./api";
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
import type {
  DocumentNode,
  Component,
  GeneralComponent,
  GeneralAction,
} from "./types";
import { defaultGeneralComponents } from "./generalComponents";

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
              src: apiURL(
                "/api/assets/" + encodeURIComponent(node.attrs.asset_id),
              ),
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
    component_text: {
      group: "block",
      content: "inline*",
      defining: true,
      attrs: { component_id: {}, label: { default: "Custom text" } },
      toDOM(node) {
        return [
          "div",
          { class: "doc-component doc-component-text" },
          [
            "span",
            { class: "component-label", contenteditable: "false" },
            node.attrs.label,
          ],
          ["div", { class: "component-body", dir: "auto" }, 0],
        ];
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
  insertComponent(id: string, label: string, kind?: Component["kind"]): void;
  insertFigure(id: string, caption: string, width: number): void;
  insertCitation(id: string): void;
}
export const WritingEditor = forwardRef<
  WritingHandle,
  {
    value: DocumentNode;
    onChange: (value: DocumentNode) => void;
    generalComponents?: GeneralComponent[];
    components?: Component[];
    onManageComponents?: () => void;
  }
>(function WritingEditor(
  {
    value,
    onChange,
    generalComponents = defaultGeneralComponents(),
    components = [],
    onManageComponents,
  },
  ref,
) {
  const visibleCustom = components.filter((c) => !c.hidden);
  const general = useRef(generalComponents);
  general.current = generalComponents;
  const permitted = (action: GeneralAction) =>
    general.current.some((c) => c.action === action && c.enabled);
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
            "Mod-b": (state, dispatch, view) =>
              !permitted("bold") ||
              toggleMark(schema.marks.strong)(state, dispatch, view),
            "Mod-i": (state, dispatch, view) =>
              !permitted("italic") ||
              toggleMark(schema.marks.em)(state, dispatch, view),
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
      insertComponent(id, label, kind) {
        insertCustom(id, label, kind);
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
  function insertCustom(
    id: string,
    label: string,
    kind: Component["kind"] = "command",
  ) {
    const editor = view.current;
    if (!editor) return;
    const text = editor.state.doc.textBetween(
      editor.state.selection.from,
      editor.state.selection.to,
      " ",
    );
    const selection = editor.state.selection;
    const slice = selection.content();
    const selected =
      selection.$from.sameParent(selection.$to) &&
      selection.$from.parent.inlineContent
        ? selection.$from.parent.content.cut(
            selection.$from.parentOffset,
            selection.$to.parentOffset,
          )
        : slice.content.childCount === 1 &&
            slice.content.firstChild?.inlineContent
          ? slice.content.firstChild.content
          : text
            ? schema.text(text)
            : undefined;
    const node =
      kind === "text"
        ? schema.nodes.component_text.create(
            { component_id: id, label },
            selected,
          )
        : schema.nodes.component.create({ component_id: id, label });
    const tr = editor.state.tr.replaceSelectionWith(node);
    if (kind === "text") {
      let position = -1;
      tr.doc.descendants((n, pos) => {
        if (
          n.type === schema.nodes.component_text &&
          n.attrs.component_id === id &&
          pos < tr.selection.from
        )
          position = pos;
      });
      if (position >= 0)
        tr.setSelection(
          TextSelection.create(tr.doc, position + 1 + node.content.size),
        );
    }
    editor.dispatch(tr.scrollIntoView());
    editor.focus();
  }
  function runAction(action: GeneralAction) {
    const commands: Record<GeneralAction, Command> = {
      paragraph: setBlockType(schema.nodes.paragraph),
      chapter: setBlockType(schema.nodes.heading, { level: 1 }),
      section: setBlockType(schema.nodes.heading, { level: 2 }),
      subsection: setBlockType(schema.nodes.heading, { level: 3 }),
      bold: toggleMark(schema.marks.strong),
      italic: toggleMark(schema.marks.em),
      code: toggleMark(schema.marks.code),
      quote: wrapIn(schema.nodes.blockquote),
    };
    if (permitted(action)) execute(commands[action]);
  }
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
        className="format-toolbar component-toolbar"
        role="toolbar"
        aria-label="Text formatting"
      >
        <div
          className="toolbar-component-group"
          role="group"
          aria-label="General components"
        >
          <span className="toolbar-group-label">General</span>
          {generalComponents
            .filter((c) => c.enabled)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runAction(c.action)}
              >
                {c.name}
              </button>
            ))}
          {!generalComponents.some((c) => c.enabled) && (
            <small>No general components selected</small>
          )}
        </div>
        <div
          className="toolbar-component-group"
          role="group"
          aria-label="Custom components"
        >
          <span className="toolbar-group-label">Custom</span>
          {visibleCustom.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertCustom(c.id, c.name, c.kind)}
            >
              {c.name}
            </button>
          ))}
          {!visibleCustom.length && (
            <small>Define components in Template</small>
          )}
        </div>
        <div
          className="toolbar-history"
          role="group"
          aria-label="Editing history"
        >
          <button
            type="button"
            aria-label={m.undo}
            title={m.undo}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execute(undo)}
          >
            ↶
          </button>
          <button
            type="button"
            aria-label={m.redo}
            title={m.redo}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execute(redo)}
          >
            ↷
          </button>
          {onManageComponents && (
            <button type="button" onClick={onManageComponents}>
              Edit components
            </button>
          )}
        </div>
      </div>
      <div ref={host} className="writing-editor" />
    </>
  );
});
