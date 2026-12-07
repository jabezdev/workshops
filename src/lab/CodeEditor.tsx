/**
 * CodeMirror 6, set up for phones: large text, no autocorrect/capitalise, a key bar for the
 * characters phone keyboards hide. Controlled by `value`; external changes (from the visual
 * editor) are applied as a minimal diff so the cursor and undo history survive.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { EditorState, RangeSetBuilder, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, keymap, lineNumbers, type DecorationSet } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, syntaxHighlighting, indentUnit, bracketMatching } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

export type Marks = { hot: number[]; errors: { line: number; message: string }[]; dim?: number[] };

const setMarks = StateEffect.define<Marks>();
const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setMarks)) continue;
      const doc = tr.state.doc;
      const byLine = new Map<number, string[]>();
      const add = (l: number, c: string) => { if (l >= 0 && l < doc.lines) byLine.set(l, [...(byLine.get(l) ?? []), c]); };
      e.value.hot.forEach((l) => add(l, "cm-hot"));
      e.value.errors.forEach((x) => add(x.line, "cm-err"));
      e.value.dim?.forEach((l) => add(l, "cm-dim"));
      const b = new RangeSetBuilder<Decoration>();
      [...byLine.keys()].sort((a, z) => a - z).forEach((l) => {
        b.add(doc.line(l + 1).from, doc.line(l + 1).from, Decoration.line({ class: byLine.get(l)!.join(" ") }));
      });
      deco = b.finish();
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword], color: "var(--code-kw)" },
  { tag: [t.number, t.bool, t.null], color: "var(--code-num)" },
  { tag: [t.string], color: "var(--code-str)" },
  { tag: [t.comment], color: "var(--code-com)", fontStyle: "italic" },
  { tag: [t.function(t.propertyName), t.function(t.variableName)], color: "var(--code-fn)", fontWeight: "600" },
  { tag: [t.propertyName], color: "var(--code-fn)" },
]);

export type CodeEditorHandle = {
  insert: (text: string) => void;
  focus: () => void;
  undo: () => void;
  redo: () => void;
  revealLine: (line: number) => void;
};

type Props = {
  value: string;
  onChange: (v: string) => void;
  onCursorLine?: (line: number) => void;
  marks?: Marks;
  readOnly?: boolean;
  extensions?: Extension[];
};

export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor({ value, onChange, onCursorLine, marks, readOnly }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cb = useRef({ onChange, onCursorLine });
  cb.current = { onChange, onCursorLine };

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          history(),
          bracketMatching(),
          indentUnit.of("    "),
          python(),
          syntaxHighlighting(highlight),
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          marksField,
          EditorView.lineWrapping,
          EditorState.readOnly.of(!!readOnly),
          EditorView.contentAttributes.of({ autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": "Python code" }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cb.current.onChange(u.state.doc.toString());
            if (u.selectionSet || u.docChanged) {
              const line = u.state.doc.lineAt(u.state.selection.main.head).number - 1;
              cb.current.onCursorLine?.(u.view.hasFocus ? line : -1);
            }
          }),
          EditorView.focusChangeEffect.of((state, focusing) => {
            cb.current.onCursorLine?.(focusing ? state.doc.lineAt(state.selection.main.head).number - 1 : -1);
            return null;
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // External value changes → minimal diff.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const cur = v.state.doc.toString();
    if (cur === value) return;
    let a = 0;
    while (a < cur.length && a < value.length && cur[a] === value[a]) a++;
    let z = 0;
    while (z < cur.length - a && z < value.length - a && cur[cur.length - 1 - z] === value[value.length - 1 - z]) z++;
    v.dispatch({ changes: { from: a, to: cur.length - z, insert: value.slice(a, value.length - z) } });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: setMarks.of(marks ?? { hot: [], errors: [] }) });
  }, [marks]);

  useImperativeHandle(ref, () => ({
    insert(text) {
      const v = view.current!;
      const { from, to } = v.state.selection.main;
      v.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true });
      v.focus();
    },
    focus: () => view.current?.focus(),
    undo: () => { if (view.current) undo(view.current); },
    redo: () => { if (view.current) redo(view.current); },
    revealLine(line) {
      const v = view.current;
      if (!v || line < 0 || line >= v.state.doc.lines) return;
      const pos = v.state.doc.line(line + 1).from;
      v.dispatch({ effects: EditorView.scrollIntoView(pos, { y: "nearest" }) });
    },
  }), []);

  return <div className="code-editor" ref={host} />;
});
