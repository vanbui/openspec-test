import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { Box, Button, Field, Flex, Typography } from "@strapi/design-system";
import { Annotation, EditorState, Compartment, Transaction } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { MathfieldElement } from "mathlive";
import { renderMathMarkdown } from "@idambox/math-markdown/render-math-markdown";
import "@idambox/math-markdown/styles.css";
import "mathlive/fonts.css";

/** 08-REVIEW B-WR-07: prop syncs are not edits, so they skip onChange and the undo history. */
const external = Annotation.define<boolean>();
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
type Props = { name: string; value?: string | null; disabled?: boolean; required?: boolean; label?: string; hint?: string; error?: string; onChange: (event: { target: { name: string; type: "text"; value: string } }) => void };

/** The editor takes the admin theme's font and colours so it reads as a Strapi field in light and dark themes. */
const editorTheme = EditorView.theme({
  "&": { fontSize: "1.4rem", backgroundColor: "transparent", color: "inherit" },
  "&.cm-focused": { outline: "none" },
  ".cm-content": { fontFamily: "inherit", minHeight: "8rem", padding: "0.8rem 0", caretColor: "currentColor" },
  ".cm-gutters": { backgroundColor: "transparent", borderRight: "none", color: "inherit", opacity: "0.5" },
});

const MathInput = forwardRef<HTMLDivElement, Props>(function MathInput(props, forwardedRef) {
  const mount = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | undefined>(undefined);
  const callback = useRef(props.onChange);
  callback.current = props.onChange;
  const writable = useRef(new Compartment());
  const [text, setText] = useState(props.value ?? "");
  const [formula, setFormula] = useState(false);
  const [preview, setPreview] = useState(false);
  const [focused, setFocused] = useState(false);
  const previewId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  // Closing without inserting returns focus to the control that opened the entry, so keyboard users keep their place.
  const cancel = () => { setFormula(false); setTimeout(() => trigger.current?.focus(), 0); };
  const mathMount = useRef<HTMLDivElement>(null);
  const math = useRef<MathfieldElement | undefined>(undefined);
  useEffect(() => {
    if (!mount.current) return;
    const view = new EditorView({ parent: mount.current, state: EditorState.create({
      doc: props.value ?? "", extensions: [markdown(), syntaxHighlighting(defaultHighlightStyle), history(), lineNumbers(), editorTheme,
        keymap.of([...defaultKeymap, ...historyKeymap]), EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": props.label ?? props.name, "aria-required": String(props.required ?? false), "aria-multiline": "true" }),
        writable.current.of(EditorState.readOnly.of(props.disabled ?? false)),
        EditorView.focusChangeEffect.of((_state, focusing) => { setFocused(focusing); return null; }),
        EditorView.updateListener.of(update => {
          if (!update.docChanged) return;
          const value = update.state.doc.toString(); setText(value);
          if (!update.transactions.some(transaction => transaction.annotation(external))) callback.current({ target: { name: props.name, type: "text", value } });
        }),
      ],
    }) });
    editor.current = view;
    return () => { view.destroy(); editor.current = undefined; };
  }, [props.name]);
  useEffect(() => { const view = editor.current; if (view && (props.value ?? "") !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: props.value ?? "" },
    annotations: [external.of(true), Transaction.addToHistory.of(false)] }); }, [props.value]);
  useEffect(() => { editor.current?.dispatch({ effects: writable.current.reconfigure(EditorState.readOnly.of(props.disabled ?? false)) }); }, [props.disabled]);
  useEffect(() => {
    if (!formula || !mathMount.current) return;
    const field = new MathfieldElement(); field.setAttribute("aria-label", "Equation");
    field.mathVirtualKeyboardPolicy = "manual";
    // Take the admin theme's surface and text colour so the field reads correctly in Strapi's light and dark themes.
    Object.assign(field.style, { width: "100%", background: "transparent", color: "inherit" });
    mathMount.current.append(field); math.current = field;
    // MathLive builds its editable surface after connection; focusing in the same tick is dropped, stranding keyboard users.
    // A timer, not an animation frame: frames are throttled in background or embedded views and the focus would never land.
    const timer = setTimeout(() => field.focus(), 0);
    return () => { clearTimeout(timer); field.remove(); math.current = undefined; };
  }, [formula]);
  const insert = () => {
    const view = editor.current;
    if (!view || props.disabled) return;
    const latex = math.current?.value ?? "";
    if (latex) view.dispatch(view.state.replaceSelection(`\\(${latex}\\)`));
    setFormula(false); view.focus();
  };
  const border = props.error ? "danger600" : focused ? "primary600" : "neutral200";
  return <Field.Root ref={forwardedRef} name={props.name} hint={props.hint} error={props.error} required={props.required}>
    <Flex direction="column" alignItems="stretch" gap={1}>
      <Field.Label>{props.label ?? props.name}</Field.Label>
      <Box hasRadius borderColor={border} borderStyle="solid" borderWidth="1px" background={props.disabled ? "neutral150" : "neutral0"}
        paddingLeft={2} paddingRight={3} aria-invalid={!!props.error}>
        <div ref={mount} />
      </Box>
      {formula && <Box hasRadius borderColor="neutral200" borderStyle="solid" borderWidth="1px" background="neutral100" padding={3}
        role="group" aria-label="Equation entry">
        <Flex direction="column" alignItems="stretch" gap={2}>
          <div ref={mathMount} />
          <Flex gap={2} justifyContent="flex-end">
            <Button variant="tertiary" size="S" onClick={cancel}>Cancel</Button>
            <Button size="S" onClick={insert}>Insert</Button>
          </Flex>
        </Flex>
      </Box>}
      <Flex gap={2}>
        <Button ref={trigger} variant="secondary" size="S" disabled={props.disabled || formula} onClick={() => setFormula(true)}>Insert equation</Button>
        <Button variant="tertiary" size="S" aria-expanded={preview} aria-controls={previewId} onClick={() => setPreview(!preview)}>
          {preview ? "Hide preview" : "Show preview"}
        </Button>
      </Flex>
      {preview && <Box id={previewId} hasRadius borderColor="neutral200" borderStyle="solid" borderWidth="1px" background="neutral100" padding={3}>
        {text.trim()
          ? <Typography tag="div" variant="omega"><div dangerouslySetInnerHTML={{ __html: renderMathMarkdown(text) }} /></Typography>
          : <Typography variant="pi" textColor="neutral600">Nothing to preview yet.</Typography>}
      </Box>}
      <Field.Hint />
      <Field.Error />
    </Flex>
  </Field.Root>;
});
export default MathInput;
